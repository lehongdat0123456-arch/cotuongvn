// Compact Xiangqi search used by the bot. Board: Int8Array(90), red positive, black negative.
export const TYPES = [null, 'general', 'advisor', 'elephant', 'horse', 'rook', 'cannon', 'pawn'];
const GENERAL = 1, ADVISOR = 2, ELEPHANT = 3, HORSE = 4, ROOK = 5, CANNON = 6, PAWN = 7;
const VALUE = [0, 0, 200, 200, 400, 900, 450, 100];
export const MATE = 30000;
const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const HORSE_JUMPS = [[0, -1, 1, -2], [0, -1, -1, -2], [0, 1, 1, 2], [0, 1, -1, 2], [-1, 0, -2, -1], [-1, 0, -2, 1], [1, 0, 2, -1], [1, 0, 2, 1]];
const on = (c, r) => c >= 0 && c < 9 && r >= 0 && r < 10;
const palace = (c, r, side) => c >= 3 && c <= 5 && (side > 0 ? r >= 7 && r <= 9 : r >= 0 && r <= 2);

/** Converts the UI board; side is 1 for red, -1 for black. */
export function encode(board) {
  const b = new Int8Array(90);
  board.forEach((row, r) => row.forEach((p, c) => {
    if (p) b[r * 9 + c] = TYPES.indexOf(p.type) * (p.side === 'red' ? 1 : -1);
  }));
  return b;
}

export function genMoves(b, side, capturesOnly = false) {
  const moves = [];
  for (let from = 0; from < 90; from++) {
    const v = b[from];
    if (v * side <= 0) continue;
    const type = v * side;
    const c0 = from % 9, r0 = (from / 9) | 0;
    const add = (c, r) => {
      const to = r * 9 + c;
      if (b[to] * side > 0 || (capturesOnly && !b[to])) return;
      moves.push(from * 90 + to);
    };
    if (type === ROOK || type === CANNON) {
      for (const [dc, dr] of ORTHO) {
        let screen = false;
        for (let c = c0 + dc, r = r0 + dr; on(c, r); c += dc, r += dr) {
          const t = b[r * 9 + c];
          if (!screen) {
            if (!t) add(c, r);
            else if (type === ROOK) { add(c, r); break; }
            else screen = true;
          } else if (t) { add(c, r); break; }
        }
      }
    } else if (type === HORSE) {
      for (const [lc, lr, dc, dr] of HORSE_JUMPS) {
        if (on(c0 + dc, r0 + dr) && !b[(r0 + lr) * 9 + c0 + lc]) add(c0 + dc, r0 + dr);
      }
    } else if (type === PAWN) {
      const r1 = r0 - side;
      if (on(c0, r1)) add(c0, r1);
      if (side > 0 ? r0 <= 4 : r0 >= 5) {
        if (c0 > 0) add(c0 - 1, r0);
        if (c0 < 8) add(c0 + 1, r0);
      }
    } else if (type === ELEPHANT) {
      for (const [dc, dr] of DIAG) {
        const c = c0 + dc * 2, r = r0 + dr * 2;
        if (on(c, r) && (side > 0 ? r >= 5 : r <= 4) && !b[(r0 + dr) * 9 + c0 + dc]) add(c, r);
      }
    } else {
      for (const [dc, dr] of type === GENERAL ? ORTHO : DIAG) {
        if (palace(c0 + dc, r0 + dr, side)) add(c0 + dc, r0 + dr);
      }
    }
  }
  return moves;
}

/** Looks outward from the general, including the facing-generals rule. */
export function inCheck(b, side) {
  const g = b.indexOf(GENERAL * side);
  const c0 = g % 9, r0 = (g / 9) | 0;
  for (const [dc, dr] of ORTHO) {
    let screens = 0;
    for (let c = c0 + dc, r = r0 + dr; on(c, r); c += dc, r += dr) {
      const t = -b[r * 9 + c] * side;
      if (!b[r * 9 + c]) continue;
      if (screens === 0 && (t === ROOK || (t === GENERAL && dc === 0))) return true;
      if (screens === 1) { if (t === CANNON) return true; break; }
      screens++;
    }
  }
  for (const [lc, lr, dc, dr] of HORSE_JUMPS) {
    // A horse at (c0 - dc, r0 - dr) reaches the general; its leg is next to the horse.
    const c = c0 - dc, r = r0 - dr;
    if (on(c, r) && b[r * 9 + c] === -HORSE * side && !b[(r + lr) * 9 + c + lc]) return true;
  }
  const ahead = r0 - side;
  if (on(c0, ahead) && b[ahead * 9 + c0] === -PAWN * side) return true;
  if (c0 > 0 && b[g - 1] === -PAWN * side) return true;
  if (c0 < 8 && b[g + 1] === -PAWN * side) return true;
  return false;
}

export function legalMoves(b, side, capturesOnly = false) {
  return genMoves(b, side, capturesOnly).filter((m) => {
    const from = (m / 90) | 0, to = m % 90, taken = b[to];
    b[to] = b[from];
    b[from] = 0;
    const ok = !inCheck(b, side);
    b[from] = b[to];
    b[to] = taken;
    return ok;
  });
}

export function perft(b, side, depth) {
  const moves = legalMoves(b, side);
  if (depth === 1) return moves.length;
  let n = 0;
  for (const m of moves) {
    const from = (m / 90) | 0, to = m % 90, taken = b[to];
    b[to] = b[from];
    b[from] = 0;
    n += perft(b, -side, depth - 1);
    b[from] = b[to];
    b[to] = taken;
  }
  return n;
}

function pieceScore(v, sq) {
  const side = v > 0 ? 1 : -1;
  const type = v * side;
  const c = sq % 9, r = (sq / 9) | 0;
  const rank = side > 0 ? 9 - r : r; // 0 = own back rank
  const centre = 4 - Math.abs(c - 4);
  let s = VALUE[type];
  if (type === PAWN && rank >= 5) s += 80 + centre * 12 + (rank === 9 ? -60 : (rank - 5) * 12);
  else if (type === HORSE) s += centre * 8 + Math.min(rank, 7) * 6 - (rank === 0 ? 20 : 0);
  else if (type === ROOK) s += centre * 3 + rank * 4 + (rank === 0 && (c === 0 || c === 8) ? -12 : 0);
  else if (type === CANNON) s += centre * 6 + (rank === 2 ? 10 : 0);
  return s * side;
}

export function evaluate(b) {
  let s = 0;
  for (let i = 0; i < 90; i++) if (b[i]) s += pieceScore(b[i], i);
  return s;
}

const rand32 = (() => {
  let x = 0x9e3779b9;
  return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return x | 0; };
})();
const Z1 = Array.from({ length: 15 * 90 }, rand32);
const Z2 = Array.from({ length: 15 * 90 }, rand32);
const SIDE1 = rand32(), SIDE2 = rand32();

const TIMEOUT = Symbol('timeout');

/**
 * Picks a move for `side`. `seen` holds positions already played (boards with the side to move),
 * `exclude` holds root moves the game rules would punish.
 */
export function search(board, side, { depth = 3, timeMs = 1000, spread = 0, seen = [], exclude = [] } = {}) {
  const b = Int8Array.from(board);
  let h1 = 0, h2 = 0, score = evaluate(b);
  const hashOf = (cells, turn) => {
    let a = turn < 0 ? SIDE1 : 0, c = turn < 0 ? SIDE2 : 0;
    for (let i = 0; i < 90; i++) if (cells[i]) { const k = (cells[i] + 7) * 90 + i; a ^= Z1[k]; c ^= Z2[k]; }
    return [a, c];
  };
  [h1, h2] = hashOf(b, side);
  const played = new Set(seen.map(([cells, turn]) => hashOf(cells, turn).join()));
  const path = new Set();
  const table = new Map();
  let deadline = Infinity, nodes = 0;

  const make = (m) => {
    const from = (m / 90) | 0, to = m % 90, v = b[from], taken = b[to];
    const undo = [from, to, taken, h1, h2, score];
    const a = (v + 7) * 90 + from, c = (v + 7) * 90 + to;
    h1 ^= Z1[a] ^ Z1[c] ^ SIDE1;
    h2 ^= Z2[a] ^ Z2[c] ^ SIDE2;
    score += pieceScore(v, to) - pieceScore(v, from);
    if (taken) {
      const t = (taken + 7) * 90 + to;
      h1 ^= Z1[t];
      h2 ^= Z2[t];
      score -= pieceScore(taken, to);
    }
    b[to] = v;
    b[from] = 0;
    return undo;
  };
  const unmake = ([from, to, taken, a, c, s]) => {
    b[from] = b[to];
    b[to] = taken;
    h1 = a; h2 = c; score = s;
  };
  const order = (moves, first) => moves
    .map((m) => {
      const victim = Math.abs(b[m % 90]);
      return [m, m === first ? 1e6 : victim ? 1e4 + VALUE[victim] - VALUE[Math.abs(b[(m / 90) | 0])] / 10 : 0];
    })
    .sort((x, y) => y[1] - x[1])
    .map((x) => x[0]);
  const tick = () => {
    if ((++nodes & 1023) === 0 && Date.now() > deadline) throw TIMEOUT;
  };

  function quiesce(turn, alpha, beta, ply) {
    tick();
    const checked = ply < 24 && inCheck(b, turn);
    if (!checked) {
      const stand = score * turn;
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
      if (ply >= 24) return alpha;
    }
    const moves = order(genMoves(b, turn, !checked));
    let legal = 0;
    for (const m of moves) {
      const u = make(m);
      if (!inCheck(b, turn)) {
        legal++;
        const v = -quiesce(-turn, -beta, -alpha, ply + 1);
        unmake(u);
        if (v >= beta) return v;
        if (v > alpha) alpha = v;
      } else unmake(u);
    }
    return checked && !legal ? -MATE + ply : alpha;
  }

  function negamax(turn, d, alpha, beta, ply) {
    tick();
    const key = `${h1},${h2}`;
    if (path.has(key) || played.has(key)) return 0;
    const checked = inCheck(b, turn);
    if (checked && ply < 16) d++;
    if (d <= 0) return quiesce(turn, alpha, beta, ply);
    const hit = table.get(key);
    if (hit && hit.d >= d && Math.abs(hit.v) < MATE - 100) {
      if (hit.flag === 0) return hit.v;
      if (hit.flag > 0 && hit.v >= beta) return hit.v;
      if (hit.flag < 0 && hit.v <= alpha) return hit.v;
    }
    const start = alpha;
    let best = -Infinity, bestMove = 0;
    path.add(key);
    for (const m of order(genMoves(b, turn), hit?.move)) {
      const u = make(m);
      if (inCheck(b, turn)) { unmake(u); continue; }
      const v = -negamax(-turn, d - 1, -beta, -alpha, ply + 1);
      unmake(u);
      if (v > best) { best = v; bestMove = m; }
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    path.delete(key);
    if (best === -Infinity) return -MATE + ply; // no legal move loses, checked or not
    table.set(key, { d, v: best, move: bestMove, flag: best <= start ? -1 : best >= beta ? 1 : 0 });
    return best;
  }

  let root = legalMoves(b, side).filter((m) => !exclude.includes(m));
  if (!root.length) root = legalMoves(b, side);
  if (!root.length) return null;
  for (let i = root.length - 1; i > 0; i--) { // vary equal choices between games
    const j = (Math.random() * (i + 1)) | 0;
    [root[i], root[j]] = [root[j], root[i]];
  }
  root = order(root);
  const rootKey = `${h1},${h2}`;
  const start = Date.now();
  let best = { move: root[0], score: 0, depth: 0 };
  for (let d = 1; d <= depth; d++) {
    const scores = [];
    let alpha = -Infinity;
    try {
      path.add(rootKey);
      for (const m of root) {
        const u = make(m);
        // With a spread every move needs an exact score; otherwise alpha-beta may prune.
        const v = -negamax(-side, d - 1, -Infinity, spread ? Infinity : -alpha, 1);
        unmake(u);
        scores.push([m, v]);
        if (v > alpha) alpha = v;
      }
    } catch (e) {
      if (e !== TIMEOUT) throw e;
      break;
    }
    path.clear();
    const top = scores.reduce((a, c) => (c[1] > a[1] ? c : a));
    const pool = spread && top[1] < MATE - 100 ? scores.filter((s) => s[1] >= top[1] - spread) : [top];
    const pick = pool[(Math.random() * pool.length) | 0];
    best = { move: pick[0], score: pick[1], depth: d };
    root = [top[0], ...root.filter((m) => m !== top[0])];
    if (Math.abs(top[1]) > MATE - 100) break;
    deadline = start + timeMs; // depth 1 always completes
  }
  return best;
}
