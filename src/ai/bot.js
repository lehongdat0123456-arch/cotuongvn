// Turns a game position into a bot move, applying the repetition rules of the UI engine.
import { XiangqiGame } from '../engine/gameState.js';
import { positionKey } from '../engine/adjudicate.js';
import { encode, legalMoves, search } from './search.js';

export const EASY_NOTICE = 0.4; // chance that an available capture attracts the easy bot

export const LEVELS = {
  medium: { depth: 4, timeMs: 1200, spread: 0 },
  hard: { depth: 32, timeMs: 3000, spread: 0 },
};

const sideOf = (turn) => (turn === 'red' ? 1 : -1);
const cell = (i) => ({ col: i % 9, row: (i / 9) | 0 });

// Worth of a captured piece by type code (see TYPES in search.js).
const PRIZE = [0, 0, 2, 2, 4, 9, 4.5, 1];

/** Beginner play: no look-ahead, so it leaves pieces hanging and often misses captures. */
function easyMove(board, side, exclude, random) {
  const all = legalMoves(Int8Array.from(board), side);
  const moves = all.filter((m) => !exclude.includes(m));
  let best = null;
  let top = -Infinity;
  for (const m of moves.length ? moves : all) {
    const prize = PRIZE[Math.abs(board[m % 90])];
    const attracted = prize && random() < EASY_NOTICE ? prize : 0;
    // Aimless general and advisor shuffles look broken, so they are rarer.
    const idle = Math.abs(board[(m / 90) | 0]) <= 2 ? -0.6 : 0;
    const score = attracted + idle + random();
    if (score > top) { top = score; best = m; }
  }
  return best === null ? null : { move: best, depth: 0 };
}

/** state = { board, turn, history, moveLog }. Returns { from, to } or null. */
export function chooseMove(state, level = 'medium', random = Math.random) {
  const side = sideOf(state.turn);
  const board = encode(state.board);
  const seenKeys = new Set(state.history.map((h) => positionKey(h.board, h.turn)));

  // Drop moves that would lose by perpetual check or chase.
  const exclude = [];
  const trial = new XiangqiGame();
  trial.save = () => {};
  for (const row of state.board) {
    for (const piece of row) {
      if (!piece || piece.side !== state.turn) continue;
      Object.assign(trial, { board: state.board, turn: state.turn, status: 'playing', selected: null, captured: { red: [], black: [] } });
      for (const to of trial.selectAt(piece.col, piece.row).moves) {
        const next = state.board.map((r) => r.slice());
        next[piece.row][piece.col] = null;
        next[to.row][to.col] = { ...piece, col: to.col, row: to.row };
        if (!seenKeys.has(positionKey(next, state.turn === 'red' ? 'black' : 'red'))) continue;
        Object.assign(trial, {
          board: state.board.map((r) => r.slice()), turn: state.turn, status: 'playing', selected: null,
          history: [...state.history], moveLog: [...state.moveLog], captured: { red: [], black: [] },
        });
        trial.move(piece.col, piece.row, to.col, to.row);
        if (trial.winner && trial.winner !== state.turn && trial.status.startsWith('perpetual')) {
          exclude.push((piece.row * 9 + piece.col) * 90 + to.row * 9 + to.col);
        }
      }
    }
  }

  const found = level === 'easy'
    ? easyMove(board, side, exclude, random)
    : search(board, side, {
      ...LEVELS[level] || LEVELS.medium,
      seen: state.history.map((h) => [encode(h.board), sideOf(h.turn)]),
      exclude,
    });
  return found && { from: cell((found.move / 90) | 0), to: cell(found.move % 90), depth: found.depth };
}
