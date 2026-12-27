import { createInitialBoard, cloneBoard, getLegalMoves, isInCheck, hasAnyLegalMove } from './rules.js';
import { adjudicate } from './adjudicate.js';

const STORAGE_KEY = 'xq_royal_2p_save_v1';

function validateBoardSchema(board) {
  if (!Array.isArray(board) || board.length !== 10) return false;
  const generals = { red: 0, black: 0 };
  const validSides = new Set(['red', 'black']);
  const validTypes = new Set(['general', 'advisor', 'elephant', 'horse', 'rook', 'cannon', 'pawn']);
  for (let r = 0; r < 10; r++) {
    const row = board[r];
    if (!Array.isArray(row) || row.length !== 9) return false;
    for (let c = 0; c < 9; c++) {
      const cell = row[c];
      if (cell === null) continue;
      if (typeof cell !== 'object') return false;
      if (!validSides.has(cell.side) || !validTypes.has(cell.type)) return false;
      if (cell.col !== c || cell.row !== r) return false;
      if (cell.type === 'general') generals[cell.side]++;
    }
  }
  return generals.red === 1 && generals.black === 1;
}

const isPoint = (p) => Number.isInteger(p?.col) && Number.isInteger(p?.row)
  && p.col >= 0 && p.col < 9 && p.row >= 0 && p.row < 10;
const isMove = (m) => isPoint(m?.from) && isPoint(m?.to) && Boolean(m.piece);

const sameBoard = (a, b) => a.every((row, r) => row.every((cell, c) =>
  cell?.side === b[r][c]?.side && cell?.type === b[r][c]?.type));

function replayedStatus(moveLog) {
  const game = new XiangqiGame();
  game.save = () => {};
  for (const { from, to } of moveLog) game.move(from.col, from.row, to.col, to.row);
  return game.status;
}

// Saves hold the move log but not undo snapshots, so rebuild them by replay.
// Returns null when the log does not lead to the saved position.
function replayHistory(moveLog, board, turn) {
  const game = new XiangqiGame();
  game.save = () => {};
  for (const { from, to } of moveLog) {
    if (!game.move(from.col, from.row, to.col, to.row).ok) return null;
  }
  return game.turn === turn && sameBoard(game.board, board) ? game.history : null;
}


const OVER = ['checkmate', 'stalemate_loss', 'draw', 'resigned',
  'draw_repetition', 'draw_limit', 'draw_material', 'perpetual_check', 'perpetual_chase'];

export class XiangqiGame {
  constructor() {
    this.mode = 'local2p'; // Phase 1: 2-player local only; AI & online reserved as stubs
    this.reset({ persist: false });
  }

  reset({ persist = true } = {}) {
    this.board = createInitialBoard();
    this.turn = 'red';
    this.selected = null;
    this.legalMoves = [];
    this.lastMove = null;
    this.history = [];
    this.moveLog = [];
    this.status = 'playing'; // 'playing', 'check' or one of OVER
    this.winner = null;
    this.captured = { red: [], black: [] };
    this.lastCapture = null;
    if (persist) this.save();
  }

  selectAt(col, row) {
    if (this.isOver()) return { ok: false };
    const cell = this.board[row]?.[col];

    if (this.selected) {
      const legal = this.legalMoves.find((m) => m.col === col && m.row === row);
      if (legal) {
        return this.move(this.selected.col, this.selected.row, col, row);
      }
    }

    if (cell && cell.side === this.turn) {
      this.selected = { col, row };
      this.legalMoves = getLegalMoves(this.board, cell);
      return { ok: true, action: 'select', moves: this.legalMoves };
    }

    this.selected = null;
    this.legalMoves = [];
    return { ok: false, action: 'deselect' };
  }

  move(fromCol, fromRow, toCol, toRow) {
    if (this.isOver()) return { ok: false };
    const piece = this.board[fromRow]?.[fromCol];
    if (!piece || piece.side !== this.turn) return { ok: false };
    const legal = getLegalMoves(this.board, piece).find((m) => m.col === toCol && m.row === toRow);
    if (!legal) return { ok: false };

    this.history.push(this.snapshot());

    const target = this.board[toRow][toCol];
    if (target) {
      this.captured[target.side].push(target);
      this.lastCapture = { ...target, col: toCol, row: toRow };
    } else {
      this.lastCapture = null;
    }

    const movedPiece = { ...piece, col: toCol, row: toRow };
    this.board[fromRow][fromCol] = null;
    this.board[toRow][toCol] = movedPiece;
    this.lastMove = { from: { col: fromCol, row: fromRow }, to: { col: toCol, row: toRow }, piece: movedPiece };
    this.moveLog.push({ from: { col: fromCol, row: fromRow }, to: { col: toCol, row: toRow }, piece: movedPiece, captured: target || null });
    this.selected = null;
    this.legalMoves = [];

    const nextTurn = this.turn === 'red' ? 'black' : 'red';
    const nextInCheck = isInCheck(this.board, nextTurn);
    const nextHasMoves = hasAnyLegalMove(this.board, nextTurn);

    if (!nextHasMoves) {
      this.winner = this.turn;
      this.status = nextInCheck ? 'checkmate' : 'stalemate_loss';
    } else {
      this.status = nextInCheck ? 'check' : 'playing';
      this.winner = null;
    }

    this.turn = nextTurn;
    const ruling = nextHasMoves && adjudicate(this.history, this.moveLog, this.board, nextTurn);
    if (ruling) ({ status: this.status, winner: this.winner } = ruling);
    this.save();
    return { ok: true, action: 'move', captured: target, status: this.status, winner: this.winner };
  }

  isOver() {
    return OVER.includes(this.status);
  }

  snapshot() {
    return {
      board: cloneBoard(this.board),
      turn: this.turn,
      lastMove: this.lastMove ? { ...this.lastMove } : null,
      lastCapture: this.lastCapture ? { ...this.lastCapture } : null,
      captured: { red: [...this.captured.red], black: [...this.captured.black] },
      moveLog: [...this.moveLog],
      status: this.status,
      winner: this.winner,
    };
  }

  /** Both players agree to a draw. */
  agreeDraw() {
    return this.finish('draw', null);
  }

  /** The side to move resigns. */
  resign() {
    return this.finish('resigned', this.turn === 'red' ? 'black' : 'red');
  }

  finish(status, winner) {
    if (this.isOver()) return false;
    this.history.push(this.snapshot());
    this.status = status;
    this.winner = winner;
    this.selected = null;
    this.legalMoves = [];
    this.save();
    return true;
  }

  undo() {
    const prev = this.history.pop();
    if (!prev) return false;
    this.board = prev.board;
    this.turn = prev.turn;
    this.lastMove = prev.lastMove;
    this.lastCapture = prev.lastCapture;
    this.captured = prev.captured;
    this.moveLog = prev.moveLog;
    this.status = prev.status;
    this.winner = prev.winner;
    this.selected = null;
    this.legalMoves = [];
    this.save();
    return true;
  }

  save() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        board: this.board,
        turn: this.turn,
        lastMove: this.lastMove,
        lastCapture: this.lastCapture,
        captured: this.captured,
        moveLog: this.moveLog,
        status: this.status,
        winner: this.winner,
      }));
    } catch (_) {}
  }

  load() {
    try {
      if (typeof localStorage === 'undefined') return false;
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!validateBoardSchema(data.board)) return false;
      this.board = data.board;
      this.turn = data.turn === 'black' ? 'black' : 'red';
      this.lastMove = isMove(data.lastMove) ? data.lastMove : null;
      this.lastCapture = isPoint(data.lastCapture) ? data.lastCapture : null;
      this.captured = data.captured && Array.isArray(data.captured.red) && Array.isArray(data.captured.black)
        ? data.captured : { red: [], black: [] };
      this.moveLog = Array.isArray(data.moveLog) && data.moveLog.every(isMove) ? data.moveLog : [];
      this.history = replayHistory(this.moveLog, this.board, this.turn) || [];
      this.status = ['playing', 'check', ...OVER].includes(data.status) ? data.status : 'playing';
      this.winner = data.winner === 'red' || data.winner === 'black' ? data.winner : null;
      // A draw or resignation is its own undo step, after the last move.
      if (this.status === 'draw' || this.status === 'resigned') {
        const before = replayedStatus(this.moveLog);
        this.history.push({ ...this.snapshot(), status: before, winner: null });
      }
      this.selected = null;
      this.legalMoves = [];
      return true;
    } catch (_) {
      return false;
    }
  }
}