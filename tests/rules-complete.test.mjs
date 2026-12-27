import assert from 'node:assert/strict';
import { XiangqiGame } from '../src/engine/gameState.js';
import { createInitialBoard, getLegalMoves, cloneBoard } from '../src/engine/rules.js';
import { adjudicate, MOVE_LIMIT } from '../src/engine/adjudicate.js';
import { encode, legalMoves, perft } from '../src/ai/search.js';
import { chooseMove } from '../src/ai/bot.js';

const make = (pieces, turn = 'red') => {
  const game = new XiangqiGame();
  game.save = () => {};
  game.board = Array.from({ length: 10 }, () => Array(9).fill(null));
  for (const [col, row, side, type] of pieces) game.board[row][col] = { id: `${side}-${type}-${col}${row}`, side, type, col, row };
  game.turn = turn;
  return game;
};
const play = (game, moves) => { for (const m of moves) assert.equal(game.move(...m).ok, true, `move ${m}`); };

// Published Xiangqi perft counts from the starting position.
const start = encode(createInitialBoard());
assert.deepEqual([1, 2, 3, 4].map((d) => perft(start, 1, d)), [44, 1920, 79666, 3290240]);

// The UI rules and the bot agree on every move along random games.
{
  let seed = 3;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let n = 0; n < 15; n++) {
    const game = new XiangqiGame();
    game.save = () => {};
    for (let ply = 0; ply < 150 && !game.isOver(); ply++) {
      const ui = [];
      for (const row of game.board) for (const p of row) if (p?.side === game.turn) {
        for (const m of getLegalMoves(game.board, p)) ui.push((p.row * 9 + p.col) * 90 + m.row * 9 + m.col);
      }
      const bot = legalMoves(encode(game.board), game.turn === 'red' ? 1 : -1);
      assert.deepEqual(bot.sort((a, b) => a - b), ui.sort((a, b) => a - b));
      const m = ui[rnd(ui.length)];
      const from = (m / 90) | 0, to = m % 90;
      game.move(from % 9, (from / 9) | 0, to % 9, (to / 9) | 0);
    }
  }
}

// Threefold repetition with quiet moves is a draw.
{
  const game = new XiangqiGame();
  game.save = () => {};
  const cycle = [[1, 9, 2, 7], [1, 0, 2, 2], [2, 7, 1, 9], [2, 2, 1, 0]];
  play(game, [...cycle, ...cycle.slice(0, 3)]);
  assert.equal(game.isOver(), false);
  play(game, [cycle[3]]);
  assert.equal(game.status, 'draw_repetition');
  assert.equal(game.undo(), true);
  assert.equal(game.status, 'playing');
}

// Perpetual check loses.
{
  const game = make([[3, 0, 'black', 'general'], [4, 9, 'red', 'general'], [8, 1, 'red', 'rook']]);
  game.board[1][8] = null;
  game.board[2][8] = { id: 'r', side: 'red', type: 'rook', col: 8, row: 2 };
  play(game, [[8, 2, 8, 0]]); // check
  play(game, [[3, 0, 3, 1]]);
  const cycle = [[8, 0, 8, 1], [3, 1, 3, 0], [8, 1, 8, 0], [3, 0, 3, 1]];
  for (let i = 0; i < 12 && !game.isOver(); i++) play(game, [cycle[i % 4]]);
  assert.equal(game.status, 'perpetual_check');
  assert.equal(game.winner, 'black');
}

// Chasing the same unprotected piece for ever loses.
{
  const game = make([[3, 0, 'black', 'general'], [5, 9, 'red', 'general'], [0, 5, 'red', 'rook'], [1, 2, 'black', 'horse'], [8, 3, 'black', 'pawn']]);
  play(game, [[0, 5, 1, 5]]); // attacks the horse
  const cycle = [[1, 2, 2, 4], [1, 5, 2, 5], [2, 4, 1, 2], [2, 5, 1, 5]];
  for (let i = 0; i < 3 && !game.isOver(); i++) {
    for (const m of cycle) { if (game.isOver()) break; play(game, [m]); }
  }
  assert.equal(game.status, 'perpetual_chase');
  assert.equal(game.winner, 'black');
}

// No attacking pieces, and the 60-move limit.
{
  assert.equal(adjudicate([], [], make([[3, 0, 'black', 'general'], [5, 9, 'red', 'general']]).board, 'red').status, 'draw_material');
  const quiet = Array.from({ length: MOVE_LIMIT }, () => ({ captured: null }));
  assert.equal(adjudicate([], quiet, createInitialBoard(), 'red').status, 'draw_limit');
  assert.equal(adjudicate([], quiet.slice(1), createInitialBoard(), 'red'), null);
}

// Medium and hard find mate in one and take a free rook; easy only promises legal moves.
for (const level of ['medium', 'hard']) {
  const mate = make([[4, 0, 'black', 'general'], [3, 1, 'red', 'rook'], [5, 1, 'red', 'rook'], [4, 2, 'red', 'rook'], [8, 0, 'red', 'rook'], [4, 9, 'red', 'general']]);
  const move = chooseMove(mate, level);
  assert.equal(mate.move(move.from.col, move.from.row, move.to.col, move.to.row).status, 'checkmate', level);

  const free = make([[3, 0, 'black', 'general'], [0, 2, 'black', 'rook'], [0, 6, 'red', 'rook'], [5, 9, 'red', 'general'], [8, 3, 'black', 'pawn']], 'black');
  const grab = chooseMove(free, level);
  assert.deepEqual(grab.to, { col: 0, row: 6 }, level);

  const opening = new XiangqiGame();
  opening.save = () => {};
  opening.move(1, 7, 4, 7);
  const before = cloneBoard(opening.board);
  const reply = chooseMove(opening, level);
  assert.deepEqual(opening.board, before, 'bot does not mutate the game');
  assert.equal(opening.move(reply.from.col, reply.from.row, reply.to.col, reply.to.row).ok, true, level);
  console.log(level, 'depth', reply.depth);
}
// Easy: legal over long games, and it takes a free rook only some of the time.
{
  let seed = 11;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const free = make([[3, 0, 'black', 'general'], [0, 2, 'black', 'rook'], [0, 6, 'red', 'rook'], [5, 9, 'red', 'general'], [8, 3, 'black', 'pawn']], 'black');
  let taken = 0;
  for (let i = 0; i < 300; i++) {
    const { to } = chooseMove(free, 'easy', random);
    if (to.col === 0 && to.row === 6) taken++;
  }
  assert.ok(taken > 60 && taken < 210, `free rook taken ${taken}/300`);

  const game = new XiangqiGame();
  game.save = () => {};
  for (let ply = 0; ply < 120 && !game.isOver(); ply++) {
    const { from, to } = chooseMove(game, 'easy', random);
    assert.equal(game.move(from.col, from.row, to.col, to.row).ok, true);
  }
  console.log('easy takes a free rook', taken, 'of 300');
}
console.log('RULES_COMPLETE_TEST_SUITE_COMPLETE');
