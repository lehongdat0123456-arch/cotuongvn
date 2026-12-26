import { CELL, PAD, VB_H, VB_W } from '../render/boardRenderer.js';

const COLS = 9;
const ROWS = 10;

/** Map a viewport point to the nearest board intersection, rejecting points outside the board. */
export function mapClientPointToCell(clientX, clientY, rect) {
  if (!rect) return null;
  const { left, top, width, height } = rect;
  if (![clientX, clientY, left, top, width, height].every(Number.isFinite)) return null;
  if (width <= 0 || height <= 0) return null;
  if (clientX < left || clientX >= left + width || clientY < top || clientY >= top + height) return null;

  const x = ((clientX - left) / width) * VB_W;
  const y = ((clientY - top) / height) * VB_H;
  const col = Math.round((x - PAD) / CELL);
  const row = Math.round((y - PAD) / CELL);
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return null;

  // Reject points that are not within the half-cell hit area of an intersection.
  const targetX = PAD + col * CELL;
  const targetY = PAD + row * CELL;
  const tolerance = CELL / 2 + 1e-6;
  if (Math.abs(x - targetX) > tolerance || Math.abs(y - targetY) > tolerance) return null;
  return { col, row };
}

/**
 * Attach one-pointer input to the board. Pointer-up/cancel are observed at document
 * capture phase so the lifecycle still completes when pointer capture is unavailable
 * or the pointer is released outside the board.
 */
export function attachBoardPointerInput(boardWrap, documentRef, windowRef, onCell, mapPoint = mapClientPointToCell) {
  if (!boardWrap || !documentRef || !windowRef || typeof onCell !== 'function') {
    throw new TypeError('attachBoardPointerInput requires a board, document, window, and onCell callback');
  }

  let activePointerId = null;

  const clearActivePointer = (pointerId) => {
    if (activePointerId !== null && pointerId === activePointerId) {
      activePointerId = null;
    }
  };

  const handlePointerDown = (event) => {
    if (event.isPrimary === false) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (activePointerId !== null || !Number.isFinite(event.pointerId)) return;

    activePointerId = event.pointerId;
    if (event.cancelable && typeof event.preventDefault === 'function') event.preventDefault();
    try {
      if (typeof boardWrap.setPointerCapture === 'function') {
        boardWrap.setPointerCapture(event.pointerId);
      }
    } catch (_) {
      // Document-level pointerup/pointercancel listeners remain the fallback.
    }
  };

  const handlePointerUp = (event) => {
    if (activePointerId === null || event.pointerId !== activePointerId) return;
    activePointerId = null;

    const rect = boardWrap.getBoundingClientRect();
    const cell = mapPoint(event.clientX, event.clientY, rect);
    if (cell) onCell(cell);
  };

  const handlePointerCancel = (event) => clearActivePointer(event.pointerId);
  const handleLostPointerCapture = (event) => clearActivePointer(event.pointerId);
  const handleWindowBlur = () => { activePointerId = null; };
  const handleVisibilityChange = () => {
    if (documentRef.visibilityState === 'hidden') activePointerId = null;
  };

  boardWrap.addEventListener('pointerdown', handlePointerDown, { passive: false });
  boardWrap.addEventListener('lostpointercapture', handleLostPointerCapture);
  documentRef.addEventListener('pointerup', handlePointerUp, true);
  documentRef.addEventListener('pointercancel', handlePointerCancel, true);
  documentRef.addEventListener('visibilitychange', handleVisibilityChange);
  windowRef.addEventListener('blur', handleWindowBlur);

  return () => {
    activePointerId = null;
    boardWrap.removeEventListener('pointerdown', handlePointerDown, { passive: false });
    boardWrap.removeEventListener('lostpointercapture', handleLostPointerCapture);
    documentRef.removeEventListener('pointerup', handlePointerUp, true);
    documentRef.removeEventListener('pointercancel', handlePointerCancel, true);
    documentRef.removeEventListener('visibilitychange', handleVisibilityChange);
    windowRef.removeEventListener('blur', handleWindowBlur);
  };
}
