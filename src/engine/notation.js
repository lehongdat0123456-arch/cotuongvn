// Standard Xiangqi move notation, derived from the move log and the undo snapshots.
const RED_NAMES = { general: '帥', advisor: '仕', elephant: '相', horse: '傌', rook: '俥', cannon: '炮', pawn: '兵' };
const BLACK_NAMES = { general: '將', advisor: '士', elephant: '象', horse: '馬', rook: '車', cannon: '炮', pawn: '卒' };
const VI_LETTERS = { general: 'Tg', advisor: 'S', elephant: 'T', horse: 'M', rook: 'X', cannon: 'P', pawn: 'B' };
const HAN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const DIAGONAL = new Set(['advisor', 'elephant', 'horse']);

export function pieceName(side, type) {
  return (side === 'red' ? RED_NAMES : BLACK_NAMES)[type];
}

/** `board` is the position before the move; without it, tandem prefixes are omitted. */
export function formatMove({ from, to, piece }, board, lang = 'zh') {
  const red = piece.side === 'red';
  const file = (col) => (red ? 9 - col : col + 1);
  const num = (n) => (lang === 'zh' && red ? HAN[n] : String(n));
  const advance = red ? from.row - to.row : to.row - from.row;
  const action = advance === 0 ? 'side' : advance > 0 ? 'forward' : 'back';
  const amount = advance === 0 || DIAGONAL.has(piece.type) ? file(to.col) : Math.abs(advance);

  // Rows of same-kind pieces sharing the file, front-most first.
  const rows = board
    ? board.map((r, i) => (r[from.col]?.side === piece.side && r[from.col]?.type === piece.type ? i : -1)).filter((i) => i >= 0)
    : [];
  if (!red) rows.reverse();
  const index = rows.indexOf(from.row);
  const tandem = rows.length > 1 && index >= 0
    ? (index === 0 ? 0 : index === rows.length - 1 ? 2 : 1)
    : null;

  if (lang !== 'zh') {
    const mark = { side: '-', forward: '.', back: '/' }[action];
    const suffix = tandem === null ? String(file(from.col)) : ['t', 'g', 's'][tandem];
    return `${VI_LETTERS[piece.type]}${suffix}${mark}${amount}`;
  }
  const name = pieceName(piece.side, piece.type);
  const head = tandem === null ? name + num(file(from.col)) : ['前', '中', '後'][tandem] + name;
  return head + { side: '平', forward: '進', back: '退' }[action] + num(amount);
}

export function moveList(game, lang) {
  return game.moveLog.map((move, i) => formatMove(move, game.history[i]?.board, lang));
}
