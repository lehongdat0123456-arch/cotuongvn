import assert from 'node:assert/strict';
import { XiangqiGame } from '../src/engine/gameState.js';
import { formatMove, moveList } from '../src/engine/notation.js';

const game = new XiangqiGame();
game.move(7, 7, 4, 7); // 炮二平五
game.move(7, 0, 6, 2); // 馬8進7
game.move(7, 9, 6, 7); // 傌二進三
game.move(8, 0, 7, 0); // 車9平8
assert.deepEqual(moveList(game, 'zh'), ['炮二平五', '馬8進7', '傌二進三', '車9平8']);
assert.deepEqual(moveList(game, 'vi'), ['P2-5', 'M8.7', 'M2.3', 'X9-8']);

const board = Array.from({ length: 10 }, () => Array(9).fill(null));
board[3][4] = { side: 'red', type: 'rook' };
board[6][4] = { side: 'red', type: 'rook' };
const piece = { side: 'red', type: 'rook' };
assert.equal(formatMove({ from: { col: 4, row: 3 }, to: { col: 4, row: 2 }, piece }, board), '前俥進一');
assert.equal(formatMove({ from: { col: 4, row: 6 }, to: { col: 4, row: 8 }, piece }, board), '後俥退二');
console.log('NOTATION_TEST_SUITE_COMPLETE');
