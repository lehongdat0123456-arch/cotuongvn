import assert from 'node:assert/strict';
import { createInitialBoard, getLegalMoves, isInCheck, hasAnyLegalMove, generalsFacing } from '../src/engine/rules.js';
import { XiangqiGame } from '../src/engine/gameState.js';

function emptyBoard() {
  return Array.from({ length: 10 }, () => Array(9).fill(null));
}

function makeMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
}

// 1. Opening 32 pieces & Red goes first
{
  const game = new XiangqiGame();
  let count = 0;
  for (let r = 0; r < 10; r++) for (let c = 0; c < 9; c++) if (game.board[r][c]) count++;
  assert.equal(count, 32, 'Must have 32 opening pieces');
  assert.equal(game.turn, 'red', 'Red moves first');
  assert.equal(game.selectAt(4, 0).action, 'deselect', 'Reject selecting black piece on red turn');
}

// 2. All 7 piece types + blocks + captures
{
  // General
  const bG = emptyBoard();
  bG[9][4] = { id: 'rg', side: 'red', type: 'general', col: 4, row: 9 };
  bG[0][4] = { id: 'bg', side: 'black', type: 'general', col: 4, row: 0 };
  bG[1][4] = { id: 'screen', side: 'black', type: 'pawn', col: 4, row: 1 };
  assert.deepEqual(getLegalMoves(bG, bG[9][4]).map((m) => [m.col, m.row]).sort(), [[3, 9], [4, 8], [5, 9]].sort());

  // Advisor
  const bA = emptyBoard();
  bA[9][4] = { id: 'rg', side: 'red', type: 'general', col: 4, row: 9 };
  bA[0][4] = { id: 'bg', side: 'black', type: 'general', col: 4, row: 0 };
  bA[1][4] = { id: 'screen', side: 'black', type: 'pawn', col: 4, row: 1 };
  bA[9][3] = { id: 'ra', side: 'red', type: 'advisor', col: 3, row: 9 };
  assert.deepEqual(getLegalMoves(bA, bA[9][3]).map((m) => [m.col, m.row]), [[4, 8]]);

  // Elephant (eye block + river boundary)
  const bE = emptyBoard();
  bE[9][4] = { id: 'rg', side: 'red', type: 'general', col: 4, row: 9 };
  bE[0][4] = { id: 'bg', side: 'black', type: 'general', col: 4, row: 0 };
  bE[1][4] = { id: 'screen', side: 'black', type: 'pawn', col: 4, row: 1 };
  bE[7][2] = { id: 're', side: 'red', type: 'elephant', col: 2, row: 7 };
  bE[6][3] = { id: 'eye', side: 'black', type: 'pawn', col: 3, row: 6 };
  const eMoves = getLegalMoves(bE, bE[7][2]);
  assert.ok(!eMoves.some((m) => m.col === 4 && m.row === 5), 'Elephant eye blocks');
  assert.ok(eMoves.some((m) => m.col === 0 && m.row === 5), 'Elephant moves to (0,5)');

  // Horse (leg block)
  const bH = emptyBoard();
  bH[9][4] = { id: 'rg', side: 'red', type: 'general', col: 4, row: 9 };
  bH[0][4] = { id: 'bg', side: 'black', type: 'general', col: 4, row: 0 };
  bH[5][4] = { id: 'rh', side: 'red', type: 'horse', col: 4, row: 5 };
  bH[4][4] = { id: 'leg', side: 'black', type: 'pawn', col: 4, row: 4 };
  assert.ok(!getLegalMoves(bH, bH[5][4]).some((m) => m.row === 3), 'Horse leg blocks upward L-jumps');

  // Rook (no jump + capture)
  const bR = emptyBoard();
  bR[9][4] = { id: 'rg', side: 'red', type: 'general', col: 4, row: 9 };
  bR[0][4] = { id: 'bg', side: 'black', type: 'general', col: 4, row: 0 };
  bR[1][4] = { id: 'screen', side: 'black', type: 'pawn', col: 4, row: 1 };
  bR[5][0] = { id: 'rr', side: 'red', type: 'rook', col: 0, row: 5 };
  bR[5][3] = { id: 'blk', side: 'black', type: 'pawn', col: 3, row: 5 };
  const rMoves = getLegalMoves(bR, bR[5][0]);
  assert.ok(rMoves.some((m) => m.col === 3 && m.row === 5 && m.capture));
  assert.ok(!rMoves.some((m) => m.col === 4 && m.row === 5));

  // Cannon (screen required for capture)
  const bC = emptyBoard();
  bC[9][4] = { id: 'rg', side: 'red', type: 'general', col: 4, row: 9 };
  bC[0][4] = { id: 'bg', side: 'black', type: 'general', col: 4, row: 0 };
  bC[1][4] = { id: 'screen', side: 'black', type: 'pawn', col: 4, row: 1 };
  bC[5][0] = { id: 'rc', side: 'red', type: 'cannon', col: 0, row: 5 };
  bC[5][2] = { id: 'scr', side: 'red', type: 'pawn', col: 2, row: 5 };
  bC[5][6] = { id: 'tgt', side: 'black', type: 'rook', col: 6, row: 5 };
  const cMoves = getLegalMoves(bC, bC[5][0]);
  assert.ok(cMoves.some((m) => m.col === 6 && m.row === 5 && m.capture));
  assert.ok(!cMoves.some((m) => m.col === 2 && m.row === 5));

  // Pawn (forward + sideways after river, no backward)
  const bP = emptyBoard();
  bP[9][4] = { id: 'rg', side: 'red', type: 'general', col: 4, row: 9 };
  bP[0][3] = { id: 'bg', side: 'black', type: 'general', col: 3, row: 0 };
  bP[4][4] = { id: 'rp', side: 'red', type: 'pawn', col: 4, row: 4 };
  assert.deepEqual(getLegalMoves(bP, bP[4][4]).map((m) => [m.col, m.row]).sort(), [[3, 4], [4, 3], [5, 4]].sort());
}

// 3. Facing generals & self-check prevention
{
  const b = emptyBoard();
  b[9][4] = { id: 'rg', side: 'red', type: 'general', col: 4, row: 9 };
  b[0][4] = { id: 'bg', side: 'black', type: 'general', col: 4, row: 0 };
  b[5][4] = { id: 'rp', side: 'red', type: 'pawn', col: 4, row: 5 };
  assert.equal(generalsFacing(b), false);
  assert.ok(!getLegalMoves(b, b[5][4]).some((m) => m.col === 3 && m.row === 5));
}

// 4. Checkmate test (no stray pre-move)
{
  const g = new XiangqiGame();
  const b = emptyBoard();
  b[0][4] = { id: 'bg', side: 'black', type: 'general', col: 4, row: 0 };
  b[1][3] = { id: 'rr1', side: 'red', type: 'rook', col: 3, row: 1 };
  b[1][5] = { id: 'rr2', side: 'red', type: 'rook', col: 5, row: 1 };
  b[2][4] = { id: 'rr3', side: 'red', type: 'rook', col: 4, row: 2 };
  b[0][8] = { id: 'rr4', side: 'red', type: 'rook', col: 8, row: 0 };
  b[9][4] = { id: 'rg', side: 'red', type: 'general', col: 4, row: 9 };
  g.board = b;
  g.turn = 'red';
  g.status = 'playing';
  g.winner = null;
  g.history = [];
  g.moveLog = [];
  const cm = g.move(8, 0, 5, 0);
  assert.equal(cm.ok, true);
  assert.equal(cm.status, 'checkmate');
  assert.equal(cm.winner, 'red');
  assert.equal(g.move(3, 1, 3, 0).ok, false, 'Cannot move after checkmate');
}

// 5. Stalemate loss (no legal moves, not in check -> stalemate_loss)
{
  const g = new XiangqiGame();
  const b = emptyBoard();
  b[0][3] = { id: 'bg', side: 'black', type: 'general', col: 3, row: 0 };
  // Cover the three palace exits without attacking the general's current square.
  b[2][2] = { id: 'rr1', side: 'red', type: 'rook', col: 2, row: 2 };
  b[2][4] = { id: 'rr2', side: 'red', type: 'rook', col: 4, row: 2 };
  b[1][1] = { id: 'rr3', side: 'red', type: 'rook', col: 1, row: 1 };
  b[9][4] = { id: 'rg', side: 'red', type: 'general', col: 4, row: 9 };
  b[9][8] = { id: 'rp', side: 'red', type: 'pawn', col: 8, row: 9 };
  g.board = b;
  g.turn = 'red';
  g.status = 'playing';
  g.winner = null;
  const res = g.move(8, 9, 8, 8);
  assert.equal(res.ok, true);
  assert.equal(isInCheck(g.board, 'black'), false);
  assert.equal(hasAnyLegalMove(g.board, 'black'), false);
  assert.equal(res.status, 'stalemate_loss');
  assert.equal(res.winner, 'red');
}

// 6. Undo after capture, multi-step undo, turn restore, check state restore
{
  const g = new XiangqiGame();
  const b = emptyBoard();
  b[9][4] = { id: 'rg', side: 'red', type: 'general', col: 4, row: 9 };
  b[0][4] = { id: 'bg', side: 'black', type: 'general', col: 4, row: 0 };
  b[4][4] = { id: 'screen', side: 'black', type: 'pawn', col: 4, row: 4 };
  b[5][0] = { id: 'rr', side: 'red', type: 'rook', col: 0, row: 5 };
  b[5][5] = { id: 'bp', side: 'black', type: 'pawn', col: 5, row: 5 };
  g.board = b;
  g.turn = 'red';
  assert.equal(g.move(0, 5, 5, 5).ok, true);
  assert.equal(g.captured.black.length, 1);
  assert.equal(g.lastCapture.id, 'bp');
  assert.equal(g.move(4, 0, 3, 0).ok, true);
  assert.equal(g.move(5, 5, 5, 0).ok, true); // check
  assert.equal(g.status, 'check');
  assert.equal(g.undo(), true);
  assert.equal(g.status, 'playing');
  assert.equal(g.turn, 'red');
  assert.equal(g.undo(), true);
  assert.equal(g.turn, 'black');
  assert.equal(g.undo(), true);
  assert.equal(g.captured.black.length, 0);
  assert.equal(g.lastCapture, null);
  assert.equal(g.moveLog.length, 0);
}

// 7. Save/Load valid + malformed JSON + bad dimensions + bad type + bad coords (preserve active game)
{
  const prevStorage = globalThis.localStorage;
  const mem = makeMemoryStorage();
  globalThis.localStorage = mem;
  try {
    const g = new XiangqiGame();
    assert.equal(g.move(1, 7, 4, 7).ok, true);
    g.save();

    const g2 = new XiangqiGame();
    assert.equal(g2.load(), true);
    assert.equal(g2.turn, 'black');
    assert.equal(g2.moveLog.length, 1);

    // Malformed JSON
    mem.setItem('xq_royal_2p_save_v1', '{bad json');
    assert.equal(g2.load(), false);
    assert.equal(g2.moveLog.length, 1, 'Active game preserved on bad JSON');

    // Bad board size
    mem.setItem('xq_royal_2p_save_v1', JSON.stringify({ board: [] }));
    assert.equal(g2.load(), false);

    // Bad piece type
    const badType = createInitialBoard();
    badType[0][0].type = 'dragon';
    mem.setItem('xq_royal_2p_save_v1', JSON.stringify({ board: badType }));
    assert.equal(g2.load(), false);

    // Bad piece coords
    const badCoord = createInitialBoard();
    badCoord[0][0].col = 5;
    mem.setItem('xq_royal_2p_save_v1', JSON.stringify({ board: badCoord }));
    assert.equal(g2.load(), false);
    assert.equal(g2.moveLog.length, 1);
  } finally {
    globalThis.localStorage = prevStorage;
  }
}

// 8. Undo survives reload; damaged saves are rejected or sanitized
{
  const prevStorage = globalThis.localStorage;
  const mem = makeMemoryStorage();
  globalThis.localStorage = mem;
  const key = 'xq_royal_2p_save_v1';
  try {
    const g = new XiangqiGame();
    assert.equal(g.move(1, 7, 4, 7).ok, true);
    assert.equal(g.move(1, 2, 4, 2).ok, true);
    assert.equal(g.move(4, 7, 4, 3).ok, true); // capture
    const saved = mem.getItem(key);

    const g2 = new XiangqiGame();
    assert.equal(g2.load(), true);
    assert.equal(mem.getItem(key), saved, 'Loading must not rewrite the save');
    assert.equal(g2.undo(), true);
    assert.equal(g2.turn, 'red');
    assert.equal(g2.captured.black.length, 0);
    assert.equal(g2.undo() && g2.undo(), true);
    assert.deepEqual(g2.board, createInitialBoard());
    assert.equal(g2.undo(), false);

    // Log that does not match the board: keep the position, offer no undo
    const mismatch = JSON.parse(saved);
    mismatch.moveLog.pop();
    mem.setItem(key, JSON.stringify(mismatch));
    assert.equal(g2.load(), true);
    assert.equal(g2.undo(), false);

    // Malformed log entries
    mem.setItem(key, JSON.stringify({ ...JSON.parse(saved), moveLog: [null], lastMove: {} }));
    assert.equal(g2.load(), true);
    assert.deepEqual(g2.moveLog, []);
    assert.equal(g2.lastMove, null);

    // Missing generals
    mem.setItem(key, JSON.stringify({ board: emptyBoard() }));
    assert.equal(g2.load(), false);
  } finally {
    globalThis.localStorage = prevStorage;
  }
}

// 9. Draw and resignation end the game, survive reload and can be undone
{
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = makeMemoryStorage();
  try {
    for (const [action, status, winner] of [['agreeDraw', 'draw', null], ['resign', 'resigned', 'red']]) {
      const g = new XiangqiGame();
      g.reset();
      g.move(1, 7, 4, 7);
      assert.equal(g[action](), true);
      assert.equal(g.status, status);
      assert.equal(g.winner, winner);
      assert.equal(g.move(1, 2, 4, 2).ok, false);
      assert.equal(g[action](), false);
      const g2 = new XiangqiGame();
      assert.equal(g2.load(), true);
      assert.equal(g2.status, status);
      assert.equal(g2.undo(), true);
      assert.equal(g2.status, 'playing');
      assert.equal(g2.turn, 'black');
      assert.equal(g2.moveLog.length, 1);
    }
  } finally {
    globalThis.localStorage = prevStorage;
  }
}

console.log('EXEC09_RULES_TEST_SUITE_COMPLETE');