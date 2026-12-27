import { chooseMove } from './bot.js';

self.onmessage = ({ data }) => self.postMessage({ id: data.id, move: chooseMove(data.state, data.level) });
