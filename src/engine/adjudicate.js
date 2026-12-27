// Draw and repetition rules applied after a move that did not end the game by itself.
import { cloneBoard, getLegalMoves, isInCheck } from './rules.js';

export const MOVE_LIMIT = 120; // plies without a capture (60 moves per side)
const ATTACKERS = new Set(['rook', 'horse', 'cannon', 'pawn']);
const other = (side) => (side === 'red' ? 'black' : 'red');

export function positionKey(board, turn) {
  let key = turn[0];
  for (const row of board) for (const p of row) key += p ? `${p.side[0]}${p.type[0]}${p.type[1]}` : '.';
  return key;
}

function captures(board, side) {
  const found = [];
  for (const row of board) {
    for (const attacker of row) {
      if (!attacker || attacker.side !== side) continue;
      for (const m of getLegalMoves(board, attacker)) {
        if (m.capture) found.push({ attacker, victim: board[m.row][m.col] });
      }
    }
  }
  return found;
}

const pieceId = (p) => p.id || `${p.side}-${p.type}-${p.col}-${p.row}`;

/** Can the victim's side legally recapture after the attacker takes it? */
function isProtected(board, attacker, victim) {
  const next = cloneBoard(board);
  next[victim.row][victim.col] = { ...attacker, col: victim.col, row: victim.row };
  next[attacker.row][attacker.col] = null;
  return captures(next, victim.side).some((c) => c.victim.col === victim.col && c.victim.row === victim.row);
}

/** Ids of enemy pieces that the move from `before` to `after` started to chase. */
export function chasedBy(before, after, side) {
  const old = new Set(captures(before, side).map((c) => `${pieceId(c.attacker)}>${pieceId(c.victim)}`));
  const chased = new Set();
  for (const { attacker, victim } of captures(after, side)) {
    if (old.has(`${pieceId(attacker)}>${pieceId(victim)}`)) continue;
    if (attacker.type === 'general' || attacker.type === 'pawn' || victim.type === 'general') continue;
    const crossed = victim.side === 'black' ? victim.row >= 5 : victim.row <= 4;
    if (victim.type === 'pawn' && !crossed) continue;
    // Offering to trade like for like is not a chase.
    if (victim.type === attacker.type && getLegalMoves(after, victim).some((m) => m.col === attacker.col && m.row === attacker.row)) continue;
    const rookUnderFire = victim.type === 'rook' && (attacker.type === 'horse' || attacker.type === 'cannon');
    if (rookUnderFire || !isProtected(after, attacker, victim)) chased.add(pieceId(victim));
  }
  return chased;
}

/** 2 = perpetual check, 1 = perpetual chase (or check mixed with chase), 0 = neither. */
function offence(boards, side, turns) {
  let allCheck = true;
  let target = null;
  let chasing = true;
  let moved = false;
  for (let i = 0; i < turns.length; i++) {
    if (turns[i] !== side) continue;
    moved = true;
    if (isInCheck(boards[i + 1], other(side))) continue;
    allCheck = false;
    const chased = chasedBy(boards[i], boards[i + 1], side);
    target = target ? new Set([...target].filter((id) => chased.has(id))) : chased;
    if (!target.size) chasing = false;
  }
  if (!moved) return 0;
  return allCheck ? 2 : chasing ? 1 : 0;
}

/**
 * history[i] is the position before move i; `board`/`turn` is the current position.
 * Returns { status, winner } when a rule ends the game, otherwise null.
 */
export function adjudicate(history, moveLog, board, turn) {
  if (!board.some((row) => row.some((p) => p && ATTACKERS.has(p.type)))) return { status: 'draw_material', winner: null };

  if (history.length === moveLog.length) {
    const key = positionKey(board, turn);
    const seen = [];
    history.forEach((h, i) => { if (positionKey(h.board, h.turn) === key) seen.push(i); });
    if (seen.length >= 2) {
      const boards = [...history.slice(seen[0]).map((h) => h.board), board];
      const turns = history.slice(seen[0]).map((h) => h.turn);
      const red = offence(boards, 'red', turns);
      const black = offence(boards, 'black', turns);
      if (red === black) return { status: 'draw_repetition', winner: null };
      return {
        status: Math.max(red, black) === 2 ? 'perpetual_check' : 'perpetual_chase',
        winner: red > black ? 'black' : 'red',
      };
    }
  }

  const quiet = moveLog.length - 1 - moveLog.findLastIndex((m) => m.captured);
  return quiet >= MOVE_LIMIT ? { status: 'draw_limit', winner: null } : null;
}
