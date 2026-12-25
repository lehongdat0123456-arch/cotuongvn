import { COLS, ROWS, STAR_MARKERS, findGeneral, isInCheck } from '../engine/rules.js';

export const CELL = 40.5;
export const PAD = 21;
export const VB_W = PAD * 2 + (COLS - 1) * CELL; // 366
export const VB_H = PAD * 2 + (ROWS - 1) * CELL; // 406.5

export function gridToCoords(col, row) {
  return { x: PAD + col * CELL, y: PAD + row * CELL };
}

function starPath(col, row) {
  const { x, y } = gridToCoords(col, row);
  const g = 3.2, l = 6.2, d = [];
  if (col > 0) {
    d.push(`M ${x - g - l} ${y - g} H ${x - g} V ${y - g - l}`);
    d.push(`M ${x - g - l} ${y + g} H ${x - g} V ${y + g + l}`);
  }
  if (col < COLS - 1) {
    d.push(`M ${x + g + l} ${y - g} H ${x + g} V ${y - g - l}`);
    d.push(`M ${x + g + l} ${y + g} H ${x + g} V ${y + g + l}`);
  }
  return `<path d="${d.join(' ')}"/>`;
}

export function renderBoardSVG() {
  const x0 = PAD, y0 = PAD;
  const x1 = PAD + (COLS - 1) * CELL, y1 = PAD + (ROWS - 1) * CELL;
  const hLines = Array.from({ length: ROWS }, (_, r) => `<line x1="${x0}" y1="${y0 + r * CELL}" x2="${x1}" y2="${y0 + r * CELL}"/>`).join('');
  const vLines = Array.from({ length: COLS }, (_, c) => {
    const x = x0 + c * CELL;
    if (c === 0 || c === COLS - 1) return `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y1}"/>`;
    return `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y0 + 4 * CELL}"/><line x1="${x}" y1="${y0 + 5 * CELL}" x2="${x}" y2="${y1}"/>`;
  }).join('');
  const palaces = `
    <line x1="${x0 + 3 * CELL}" y1="${y0}" x2="${x0 + 5 * CELL}" y2="${y0 + 2 * CELL}"/>
    <line x1="${x0 + 5 * CELL}" y1="${y0}" x2="${x0 + 3 * CELL}" y2="${y0 + 2 * CELL}"/>
    <line x1="${x0 + 3 * CELL}" y1="${y0 + 7 * CELL}" x2="${x0 + 5 * CELL}" y2="${y0 + 9 * CELL}"/>
    <line x1="${x0 + 5 * CELL}" y1="${y0 + 7 * CELL}" x2="${x0 + 3 * CELL}" y2="${y0 + 9 * CELL}"/>
  `;
  const stars = STAR_MARKERS.map(({ col, row }) => starPath(col, row)).join('');
  const riverY = y0 + 4.5 * CELL;

  return `
    <svg class="xq-board-svg" viewBox="0 0 ${VB_W} ${VB_H}" role="img" aria-label="Xiangqi Royal Board">
      <rect x="6" y="6" width="${VB_W - 12}" height="${VB_H - 12}" rx="4" fill="none" stroke="var(--xq-gold)" stroke-width="1.2" opacity="0.7"/>
      <g stroke="var(--xq-board-ink)" stroke-width="1.35" fill="none">${hLines}${vLines}${palaces}</g>
      <g stroke="var(--xq-board-ink)" stroke-width="1.2" fill="none">${stars}</g>
      <text x="${x0 + 2 * CELL}" y="${riverY}" class="xq-river-zh" text-anchor="middle" dominant-baseline="central">楚河</text>
      <text x="${x0 + 6 * CELL}" y="${riverY}" class="xq-river-zh" text-anchor="middle" dominant-baseline="central">漢界</text>
      <text x="${x0 + 2 * CELL}" y="${riverY}" class="xq-river-vi" text-anchor="middle" dominant-baseline="central">SỞ HÀ</text>
      <text x="${x0 + 6 * CELL}" y="${riverY}" class="xq-river-vi" text-anchor="middle" dominant-baseline="central">HÁN GIỚI</text>
    </svg>
  `;
}

export function renderOverlaySVG(game) {
  const parts = [];
  if (game.lastMove) {
    for (const pt of [game.lastMove.from, game.lastMove.to]) {
      const { x, y } = gridToCoords(pt.col, pt.row);
      parts.push(`<rect class="xq-ov-last" x="${x - 18}" y="${y - 18}" width="36" height="36" rx="6"/>`);
    }
  }
  if (game.selected) {
    const { x, y } = gridToCoords(game.selected.col, game.selected.row);
    parts.push(`<circle class="xq-ov-selected" cx="${x}" cy="${y}" r="20"/>`);
  }
  if (game.status === 'check' || game.status === 'checkmate' || game.status === 'stalemate_loss') {
    const checkedSide = game.turn;
    const g = findGeneral(game.board, checkedSide);
    if (g && isInCheck(game.board, checkedSide)) {
      const { x, y } = gridToCoords(g.col, g.row);
      parts.push(`<circle class="xq-ov-check" cx="${x}" cy="${y}" r="21.5"/>`);
    }
  }
  if (game.lastCapture) {
    const { x, y } = gridToCoords(game.lastCapture.col, game.lastCapture.row);
    parts.push(`<circle class="xq-ov-capture" cx="${x}" cy="${y}" r="20"/>`);
  }
  for (const m of game.legalMoves) {
    const { x, y } = gridToCoords(m.col, m.row);
    parts.push(m.capture
      ? `<circle class="xq-ov-legal-ring" cx="${x}" cy="${y}" r="19"/>`
      : `<circle class="xq-ov-legal-dot" cx="${x}" cy="${y}" r="5.5"/>`);
  }
  return `<svg class="xq-overlay-svg" viewBox="0 0 ${VB_W} ${VB_H}" aria-hidden="true">${parts.join('')}</svg>`;
}

export function renderPiecesHTML(game) {
  const checkedSide = game.status === 'check' || game.status === 'checkmate' ? game.turn : null;
  const html = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = game.board[r][c];
      if (!p) continue;
      const { x, y } = gridToCoords(c, r);
      const selected = game.selected && game.selected.col === c && game.selected.row === r;
      const isCheck = checkedSide === p.side && p.type === 'general';
      const prefix = p.side === 'red' ? 'r' : 'b';
      html.push(`
        <button type="button"
          class="xq-piece xq-piece--${p.side} ${selected ? 'is-selected' : ''} ${isCheck ? 'is-check' : ''}"
          style="left:${(x / VB_W) * 100}%;top:${(y / VB_H) * 100}%"
          data-col="${c}" data-row="${r}" aria-label="${p.side} ${p.type}">
          <svg class="xq-piece-svg" viewBox="0 0 100 100">
            <use href="#xq-piece-base"/>
            <use class="xq-glyph-zh" href="#xq-glyph-${prefix}-${p.type}-zh"/>
            <use class="xq-glyph-vi" href="#xq-glyph-${prefix}-${p.type}-vi"/>
          </svg>
        </button>
      `);
    }
  }
  return html.join('');
}