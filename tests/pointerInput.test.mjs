import assert from 'node:assert/strict';
import { mapClientPointToCell, attachBoardPointerInput } from '../src/ui/pointerInput.js';

class FakeEventTarget {
  constructor() { this.listeners = new Map(); }
  addEventListener(type, callback, options) {
    const list = this.listeners.get(type) || [];
    list.push({ callback, options });
    this.listeners.set(type, list);
  }
  removeEventListener(type, callback) {
    const list = this.listeners.get(type) || [];
    this.listeners.set(type, list.filter((entry) => entry.callback !== callback));
  }
  dispatch(type, event = {}) {
    for (const entry of [...(this.listeners.get(type) || [])]) entry.callback(event);
  }
}

const rect = { left: 100, top: 50, width: 366, height: 406.5 };

// Coordinate mapping and strict viewport bounds.
{
  assert.deepEqual(mapClientPointToCell(100 + 21 + 4 * 40.5, 50 + 21 + 7 * 40.5, rect), { col: 4, row: 7 });
  assert.equal(mapClientPointToCell(99.9, 200, rect), null, 'Reject point just left of board');
  assert.equal(mapClientPointToCell(466, 200, rect), null, 'Reject point on right-exclusive edge');
  assert.equal(mapClientPointToCell(200, 50 + 406.5, rect), null, 'Reject point on bottom-exclusive edge');
  assert.equal(mapClientPointToCell(100, 200, rect), null, 'Reject board padding outside the first intersection hit area');
  assert.equal(mapClientPointToCell(200, 200, { ...rect, width: 0 }), null, 'Reject zero-size board');
  assert.equal(mapClientPointToCell(Number.NaN, 200, rect), null, 'Reject non-finite coordinates');
}

// Pointer lifecycle: primary pointer only, matching pointer ID, outside release cleanup.
{
  const board = new FakeEventTarget();
  const doc = new FakeEventTarget();
  const win = new FakeEventTarget();
  board.getBoundingClientRect = () => rect;
  const captured = [];
  board.setPointerCapture = (id) => captured.push(id);
  const selected = [];
  const dispose = attachBoardPointerInput(board, doc, win, (cell) => selected.push(cell));

  let prevented = false;
  board.dispatch('pointerdown', { pointerId: 1, pointerType: 'touch', isPrimary: true, cancelable: true, preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true, 'Prevent default touch gesture on board');
  assert.deepEqual(captured, [1], 'Attempt pointer capture on board wrapper');
  doc.dispatch('pointerup', { pointerId: 2, clientX: 100 + 21, clientY: 50 + 21 });
  assert.equal(selected.length, 0, 'Ignore pointerup from a different pointer');
  doc.dispatch('pointerup', { pointerId: 1, clientX: 100 + 21 + 2 * 40.5, clientY: 50 + 21 + 6 * 40.5 });
  assert.deepEqual(selected, [{ col: 2, row: 6 }]);

  // Pointer released outside: no selection, but active state is cleared for next gesture.
  board.dispatch('pointerdown', { pointerId: 3, pointerType: 'touch', isPrimary: true, cancelable: false });
  doc.dispatch('pointerup', { pointerId: 3, clientX: 99, clientY: 200 });
  board.dispatch('pointerdown', { pointerId: 4, pointerType: 'touch', isPrimary: true, cancelable: false });
  doc.dispatch('pointerup', { pointerId: 4, clientX: 100 + 21 + 3 * 40.5, clientY: 50 + 21 + 5 * 40.5 });
  assert.deepEqual(selected.at(-1), { col: 3, row: 5 }, 'Accept next pointer after outside release');

  // Cancel, lost capture, blur, and hidden document all clear stale state.
  board.dispatch('pointerdown', { pointerId: 5, pointerType: 'touch', isPrimary: true, cancelable: false });
  doc.dispatch('pointercancel', { pointerId: 5 });
  board.dispatch('pointerdown', { pointerId: 6, pointerType: 'touch', isPrimary: true, cancelable: false });
  board.dispatch('lostpointercapture', { pointerId: 6 });
  board.dispatch('pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: true, cancelable: false });
  win.dispatch('blur');
  board.dispatch('pointerdown', { pointerId: 8, pointerType: 'touch', isPrimary: true, cancelable: false });
  doc.visibilityState = 'hidden';
  doc.dispatch('visibilitychange');
  board.dispatch('pointerdown', { pointerId: 9, pointerType: 'touch', isPrimary: true, cancelable: false });
  doc.dispatch('pointerup', { pointerId: 9, clientX: 100 + 21, clientY: 50 + 21 });
  assert.deepEqual(selected.at(-1), { col: 0, row: 0 }, 'Lifecycle cleanup permits a later gesture');

  // Secondary pointers and non-primary mouse buttons are ignored.
  board.dispatch('pointerdown', { pointerId: 10, pointerType: 'touch', isPrimary: false, cancelable: false });
  doc.dispatch('pointerup', { pointerId: 10, clientX: 121, clientY: 71 });
  board.dispatch('pointerdown', { pointerId: 11, pointerType: 'mouse', button: 2, isPrimary: true, cancelable: false });
  doc.dispatch('pointerup', { pointerId: 11, clientX: 121, clientY: 71 });
  assert.equal(selected.length, 3, 'Ignore secondary pointer and right-click');

  dispose();
  board.dispatch('pointerdown', { pointerId: 12, pointerType: 'touch', isPrimary: true, cancelable: false });
  doc.dispatch('pointerup', { pointerId: 12, clientX: 121, clientY: 71 });
  assert.equal(selected.length, 3, 'Teardown removes handlers');
}

// Capture failure still works because pointerup is observed on document.
{
  const board = new FakeEventTarget();
  const doc = new FakeEventTarget();
  const win = new FakeEventTarget();
  board.getBoundingClientRect = () => rect;
  board.setPointerCapture = () => { throw new Error('capture unavailable'); };
  const selected = [];
  attachBoardPointerInput(board, doc, win, (cell) => selected.push(cell));
  board.dispatch('pointerdown', { pointerId: 21, pointerType: 'touch', isPrimary: true, cancelable: false });
  doc.dispatch('pointerup', { pointerId: 21, clientX: 100 + 21 + 8 * 40.5, clientY: 50 + 21 + 9 * 40.5 });
  assert.deepEqual(selected, [{ col: 8, row: 9 }], 'Document fallback handles pointerup when capture fails');
}

console.log('POINTER_INPUT_TEST_SUITE_COMPLETE');
