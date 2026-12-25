export const COLS = 9;
export const ROWS = 10;

export const STAR_MARKERS = Object.freeze([
  { col: 1, row: 2 }, { col: 7, row: 2 },
  { col: 1, row: 7 }, { col: 7, row: 7 },
  { col: 0, row: 3 }, { col: 2, row: 3 }, { col: 4, row: 3 }, { col: 6, row: 3 }, { col: 8, row: 3 },
  { col: 0, row: 6 }, { col: 2, row: 6 }, { col: 4, row: 6 }, { col: 6, row: 6 }, { col: 8, row: 6 },
]);

export function createInitialBoard() {
  const board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  const place = (col, row, side, type, id) => {
    board[row][col] = { id, side, type, col, row };
  };

  // Black (top: rows 0..3)
  const backRank = ['rook', 'horse', 'elephant', 'advisor', 'general', 'advisor', 'elephant', 'horse', 'rook'];
  backRank.forEach((type, col) => {
    place(col, 0, 'black', type, `b-${type[0]}-${col}`);
    place(col, 9, 'red', type, `r-${type[0]}-${col}`);
  });
  [1, 7].forEach((col, i) => {
    place(col, 2, 'black', 'cannon', `b-c-${i}`);
    place(col, 7, 'red', 'cannon', `r-c-${i}`);
  });
  [0, 2, 4, 6, 8].forEach((col, i) => {
    place(col, 3, 'black', 'pawn', `b-p-${i}`);
    place(col, 6, 'red', 'pawn', `r-p-${i}`);
  });
  return board;
}

export function cloneBoard(board) {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function inBounds(col, row) {
  return col >= 0 && col < COLS && row >= 0 && row < ROWS;
}

function inPalace(col, row, side) {
  if (col < 3 || col > 5) return false;
  return side === 'black' ? row >= 0 && row <= 2 : row >= 7 && row <= 9;
}

function crossedRiver(row, side) {
  return side === 'black' ? row >= 5 : row <= 4;
}

function countBetween(board, c1, r1, c2, r2) {
  let count = 0;
  if (r1 === r2) {
    const step = c2 > c1 ? 1 : -1;
    for (let c = c1 + step; c !== c2; c += step) {
      if (board[r1][c]) count++;
    }
  } else if (c1 === c2) {
    const step = r2 > r1 ? 1 : -1;
    for (let r = r1 + step; r !== r2; r += step) {
      if (board[r][c1]) count++;
    }
  }
  return count;
}

export function getPseudoLegalMoves(board, piece) {
  if (!piece) return [];
  const { col: c0, row: r0, side, type } = piece;
  const moves = [];
  const addIfValid = (c, r) => {
    if (!inBounds(c, r)) return;
    const target = board[r][c];
    if (!target || target.side !== side) {
      moves.push({ col: c, row: r, capture: Boolean(target) });
    }
  };

  if (type === 'general') {
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c = c0 + dc, r = r0 + dr;
      if (inPalace(c, r, side)) addIfValid(c, r);
    }
  } else if (type === 'advisor') {
    for (const [dc, dr] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const c = c0 + dc, r = r0 + dr;
      if (inPalace(c, r, side)) addIfValid(c, r);
    }
  } else if (type === 'elephant') {
    for (const [dc, dr] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) {
      const c = c0 + dc, r = r0 + dr;
      const eyeC = c0 + dc / 2, eyeR = r0 + dr / 2;
      if (!inBounds(c, r) || crossedRiver(r, side)) continue;
      if (!board[eyeR][eyeC]) addIfValid(c, r);
    }
  } else if (type === 'horse') {
    const jumps = [
      { leg: [0, -1], dst: [1, -2] }, { leg: [0, -1], dst: [-1, -2] },
      { leg: [0, 1], dst: [1, 2] },   { leg: [0, 1], dst: [-1, 2] },
      { leg: [-1, 0], dst: [-2, -1] }, { leg: [-1, 0], dst: [-2, 1] },
      { leg: [1, 0], dst: [2, -1] },  { leg: [1, 0], dst: [2, 1] },
    ];
    for (const j of jumps) {
      const lc = c0 + j.leg[0], lr = r0 + j.leg[1];
      if (!inBounds(lc, lr) || board[lr][lc]) continue;
      addIfValid(c0 + j.dst[0], r0 + j.dst[1]);
    }
  } else if (type === 'rook') {
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let c = c0 + dc, r = r0 + dr;
      while (inBounds(c, r)) {
        const t = board[r][c];
        if (!t) {
          moves.push({ col: c, row: r, capture: false });
        } else {
          if (t.side !== side) moves.push({ col: c, row: r, capture: true });
          break;
        }
        c += dc; r += dr;
      }
    }
  } else if (type === 'cannon') {
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let c = c0 + dc, r = r0 + dr;
      let screenFound = false;
      while (inBounds(c, r)) {
        const t = board[r][c];
        if (!screenFound) {
          if (!t) moves.push({ col: c, row: r, capture: false });
          else screenFound = true;
        } else if (t) {
          if (t.side !== side) moves.push({ col: c, row: r, capture: true });
          break;
        }
        c += dc; r += dr;
      }
    }
  } else if (type === 'pawn') {
    const forward = side === 'black' ? 1 : -1;
    addIfValid(c0, r0 + forward);
    if (crossedRiver(r0, side)) {
      addIfValid(c0 - 1, r0);
      addIfValid(c0 + 1, r0);
    }
  }
  return moves;
}

export function findGeneral(board, side) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (p && p.side === side && p.type === 'general') return p;
    }
  }
  return null;
}

export function generalsFacing(board) {
  const redG = findGeneral(board, 'red');
  const blackG = findGeneral(board, 'black');
  if (!redG || !blackG || redG.col !== blackG.col) return false;
  return countBetween(board, redG.col, redG.row, blackG.col, blackG.row) === 0;
}

export function isInCheck(board, side) {
  const general = findGeneral(board, side);
  if (!general) return true;
  if (generalsFacing(board)) return true;
  const enemy = side === 'red' ? 'black' : 'red';
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p || p.side !== enemy) continue;
      const moves = getPseudoLegalMoves(board, p);
      if (moves.some((m) => m.col === general.col && m.row === general.row)) {
        return true;
      }
    }
  }
  return false;
}

export function getLegalMoves(board, piece) {
  if (!piece) return [];
  const pseudo = getPseudoLegalMoves(board, piece);
  return pseudo.filter((m) => {
    const next = cloneBoard(board);
    const moving = { ...next[piece.row][piece.col], col: m.col, row: m.row };
    next[piece.row][piece.col] = null;
    next[m.row][m.col] = moving;
    return !isInCheck(next, piece.side);
  });
}

export function hasAnyLegalMove(board, side) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (p && p.side === side && getLegalMoves(board, p).length > 0) {
        return true;
      }
    }
  }
  return false;
}