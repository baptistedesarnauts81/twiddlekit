/**
 * The boat of the invite form: who sits where, how deep it lies in the water, and how it is
 * drawn. No React in here, only a canvas. The people are the ones from the visitor jar.
 */
import { clamp, countCrowd, drawPerson, drawTop, makePerson, nextId, type Look as Faces, type Person } from "@/registry/default/lib/visitor-jar";

export type Teammate = {
  email: string;
  name?: string;
  /** False while the invite waits for an answer. They sleep until then. */
  joined?: boolean;
  /** Can't be removed. For yourself, or whoever owns the account. */
  owner?: boolean;
};
/** `pale` is for people who haven't joined yet, `crew` for those who have. `corner` is the radius of the lower corners. */
export type Look = { pale: string; crew: string; water: string; line: string; paper: string; font: string; corner: number };
type Point = { x: number; y: number };

/** A value that glides to where it is sent, and never goes past it. */
type Soft = { at: number; to: number; speed: number };
const soft = (at: number): Soft => ({ at, to: at, speed: 0 });
function glide(s: Soft, dt: number, hurry: number) {
  if (Number.isNaN(s.at)) { s.at = s.to; s.speed = 0; return; } // the first time, it is already there
  const off = s.at - s.to, pull = (s.speed + hurry * off) * dt, left = Math.exp(-hurry * dt);
  s.at = s.to + (off + pull) * left;
  s.speed = (s.speed - hurry * pull) * left;
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const between = (a: number, b: number) => a + Math.random() * (b - a);
/** Up, a moment there, and down again. */
const bump = (t: number) => Math.sin(clamp(t, 0, 1) * Math.PI) ** 0.7;

/**
 * They hop onto the dock, then on board, and sit. The way out is the same, backwards.
 * While `t` is below zero they get ready: out of sight before they walk, crouched before a hop.
 */
type Stage = "walk" | "board" | "sit" | "ashore" | "away" | "shrink" | "gone";
type Act = { kind: "nudge" | "lean" | "stretch" | "cheer"; t: number; long: number; side: number };
export type Passenger = {
  /** Null for a group of people. */
  who: Teammate | null; level: number; face: Person;
  stage: Stage; t: number;
  hop: { from: Point; aim: number; rise: number; air: number } | null;
  /** Their seat, measured from the middle of the boat's rim. */
  row: number; x: Soft; y: Soft; r: Soft;
  tilt: Soft; lid: Soft; awake: number; act: Act | null; nap: number;
};
export type Boat = {
  crew: Passenger[]; counts: number[] | null; known: Set<string>; seats: number | undefined;
  /** The middle of its rim, how fast it goes down, and its roll in radians. */
  x: number; y: number; fall: number; roll: number; turn: number;
  wave: Float32Array; rush: Float32Array; hand: Point | null; eyes: Point | null;
  /** Whoever the tooltip is about, and whoever has the keyboard's focus. */
  picked: Passenger | null; focused: Passenger | null;
  nextAct: number; time: number; calm: boolean; gone: number | null;
};

/** Most characters in the boat. Past that, ten people join into one with its number on it. */
export const MOST = 24;
const DEPTH = 74; // water under the surface
const HULL = 52, SHEER = 12; // the height of its side, and how much higher its two ends are
const EMPTY = 11, FULL = 44; // how deep it lies with nobody on board, and with every seat taken
const DOCK = 40, DECK = 30; // the dock's length, and its height above the water
const GRAVITY = 1500, HOP = 24, CROUCH = 0.09; // seconds they crouch before a hop
const COLUMNS = 64, SPEED = 170, WEIGHT = 80, HIGHEST = 9;

export const makeBoat = (): Boat => ({
  crew: [], counts: null, known: new Set(), seats: undefined, x: 0, y: NaN, fall: 0, roll: 0, turn: 0,
  wave: new Float32Array(COLUMNS), rush: new Float32Array(COLUMNS), hand: null, eyes: null, picked: null, focused: null,
  nextAct: 3, time: 0, calm: false, gone: null,
});

/* ---------- who is on board ---------- */

const staying = (p: Passenger) => p.stage === "walk" || p.stage === "board" || p.stage === "sit";
const cheer = (p: Passenger) => { p.act = { kind: "cheer", t: 0, long: 0.34, side: 1 }; };

function makePassenger(who: Teammate | null, level: number): Passenger {
  const face = makePerson({ id: who?.email ?? nextId("group"), bought: !!who?.joined }, 0, 0, level);
  Object.assign(face, { grown: 1, tilt: 0, edge: 0.8, size: level ? 1.6 : face.size, lid: Math.min(face.lid, 0.24) });
  return { who, level, face, stage: "sit", t: 0, hop: null, row: 0, x: soft(NaN), y: soft(NaN), r: soft(NaN), tilt: soft(0), lid: soft(who && !who.joined ? 1 : 0), awake: 0, act: null, nap: between(0, 6) };
}

/** Compares the list with who is in the boat. New people come over the dock, and whoever left the list hops out. */
export function muster(b: Boat, people: Teammate[], seats: number | undefined, calm: boolean) {
  const first = !b.counts, before = b.known.size;
  const counts = (b.counts = countCrowd(people.length, MOST, b.counts));
  const listed = new Set(people.map((one) => one.email));
  b.seats = seats; b.calm = calm;

  const arrivals: Passenger[] = [];
  const arrive = (who: Teammate | null, level: number, isNew: boolean) => {
    const p = makePassenger(who, level);
    if (first || calm) return p;
    if (isNew) { p.stage = "walk"; p.lid.at = 0; p.awake = 1.4; arrivals.push(p); } else p.face.grown = 0;
    return p;
  };

  const crew: Passenger[] = [];
  counts.slice(1).forEach((n, i) => {
    const level = i + 1, old = b.crew.filter((p) => !p.who && p.level === level && staying(p));
    for (let k = 0; k < n; k++) crew.unshift(old[k] ?? arrive(null, level, people.length - before >= 10 ** level));
  });
  // Who sits by themselves: whoever just came, or the ones who already did when too many came at once.
  const alone = new Set(b.crew.filter((p) => p.who && staying(p)).map((p) => p.who!.email));
  const old = people.filter((one) => alone.has(one.email)), fresh = people.filter((one) => !alone.has(one.email));
  const [one, two] = fresh.length > counts[0] ? [old, fresh] : [fresh, old], room = Math.max(0, counts[0] - one.length);
  const shown = new Set([...one.slice(-counts[0] || one.length), ...two.slice(two.length - room)]);
  for (const who of people) {
    if (!shown.has(who)) continue;
    const p = b.crew.find((one) => one.who?.email === who.email && staying(one)) ?? arrive(who, 0, !b.known.has(who.email));
    if (who.joined && !p.who!.joined && !calm) { p.face.joy = 1.6; if (p.stage === "sit") cheer(p); } // their answer is in: they wake up
    p.who = who; p.face.bought = !!who.joined;
    if (!who.joined) p.face.green = 0;
    crew.push(p);
  }
  // One after the other, and closer together when there are many.
  const wait = Math.max(0, ...b.crew.map((p) => (p.stage === "walk" ? 0.2 - p.t : 0))), gap = Math.min(0.26, 2.2 / arrivals.length);
  arrivals.forEach((p, i) => { p.t = -Math.min(wait, 1.5) - i * gap; });

  const joined = people.filter((one) => one.joined).length / Math.max(1, people.length);
  for (const p of crew) if (p.level) p.face.green = joined;

  const kept = new Set(crew);
  let leaving = 0;
  for (const p of b.crew) {
    if (kept.has(p)) continue;
    if (staying(p)) {
      if (calm || (p.stage === "walk" && p.t < 0)) continue; // nobody has seen them yet
      const merged = !p.who || listed.has(p.who.email);
      p.stage = merged ? "shrink" : p.stage === "walk" ? "away" : "ashore";
      p.t = p.hop || merged ? 0 : -CROUCH - Math.min(0.9, 0.07 * leaving++); p.hop = null; p.act = null; p.awake = 9;
    }
    crew.unshift(p);
  }
  b.crew = crew; b.known = listed;
  if (b.picked && !kept.has(b.picked)) b.picked = null;
  if (b.focused && !kept.has(b.focused)) b.focused = null;
}

/** Someone who is already in the boat gets up for a moment, to be seen. */
export function greet(b: Boat, email: string) {
  const p = b.crew.find((one) => one.who?.email === email && one.stage === "sit");
  if (p && !b.calm) { cheer(p); p.awake = 2.4; }
}

/** The person at a point of the canvas, if any. */
export const whoIsAt = (b: Boat, x: number, y: number, reach = 5) => {
  let best: Passenger | null = null, near = Infinity;
  for (const p of b.crew) {
    const d = Math.hypot(p.face.x - x, p.face.y - y) - p.face.r;
    if (p.stage === "sit" && d < reach && d < near) { best = p; near = d; }
  }
  return best;
};

/* ---------- the boat and the water ---------- */

const halfOf = (width: number) => Math.min(260, width - DOCK - 48) / 2;
/** The rim is lowest in the middle. */
const rim = (x: number, half: number) => -SHEER * (x / half) ** 2;

/**
 * Gives everyone a seat: in one row while there is room, then in two or three, always balanced
 * around the middle. Groups stand in the back, high enough to read their numbers.
 */
function seat(b: Boat, half: number) {
  const crew = b.crew.filter((p) => staying(p) && !(p.stage === "walk" && p.t < 0));
  const singles = crew.filter((p) => !p.level), groups = crew.filter((p) => p.level), n = singles.length, bench = half * 2 - 38;
  let rows = 0, r = 20;
  while (n && (!rows || (rows < 3 && r < [15.5, 12][rows - 1]))) {
    rows++;
    r = Math.min(20, bench / ((Math.ceil(n / rows) + (rows > 1 ? 0.5 : 0)) * 1.86));
  }
  const at = (i: number) => Math.floor(i / rows) + ((i % rows) % 2) / 2; // every other row sits half a place further
  let middle = 0;
  for (let i = 0; i < n; i++) middle += at(i) / n;
  const big = Math.min(23, 1.6 * r, bench / groups.length / 1.75);
  const put = (p: Passenger, row: number, x: number, up: number) => { p.row = row; p.r.to = p.level ? big / p.face.size : r; p.x.to = x; p.y.to = rim(x, half) - up * r; };
  singles.forEach((p, i) => put(p, i % rows, (at(i) - middle) * 1.86 * r, 0.42 + 1.12 * (i % rows)));
  groups.forEach((p, i) => put(p, rows, (i - (groups.length - 1) / 2) * 1.86 * big, rows ? 0.42 + 1.12 * (rows - 1) + 1 + (0.7 * big) / r : 0.5));
}

/** Presses the water down at one place. What goes down there comes up elsewhere. */
function press(b: Boat, at: number, power: number, wide: number) {
  let mean = 0;
  const dent = Array.from(b.rush, (_, i) => { const d = Math.exp(-(((i / (COLUMNS - 1) - at) / wide) ** 2)); mean += d / COLUMNS; return d; });
  dent.forEach((d, i) => { b.rush[i] += (d - mean) * power; });
}

/** Drags the water sideways: it rises ahead of the hand and sinks behind it. */
function drag(b: Boat, at: number, power: number) {
  for (let i = 0; i < COLUMNS; i++) { const d = (i / (COLUMNS - 1) - at) / 0.06; b.rush[i] -= power * d * Math.exp(-d * d); }
}

/** Waves that cross the water, come back from its sides and die out. */
function flow(b: Boat, width: number, dt: number) {
  const dx = width / (COLUMNS - 1), steps = Math.max(1, Math.ceil((SPEED * dt) / dx / 0.5)), h = dt / steps, pull = (SPEED / dx) ** 2, slow = Math.exp(-1.7 * h);
  for (let s = 0; s < steps; s++) {
    for (let i = 0; i < COLUMNS; i++) {
      const l = b.wave[Math.max(0, i - 1)], r = b.wave[Math.min(COLUMNS - 1, i + 1)];
      b.rush[i] = (b.rush[i] + (pull * (l + r - 2 * b.wave[i]) - WEIGHT * b.wave[i]) * h) * slow;
    }
    for (let i = 0; i < COLUMNS; i++) b.wave[i] = clamp(b.wave[i] + b.rush[i] * h, -HIGHEST, HIGHEST);
  }
}

/** The pointer moves through the water. */
export function stir(b: Boat, width: number, height: number, to: Point | null) {
  const from = b.hand;
  b.hand = to;
  if (!from || !to || b.calm) return;
  const near = Math.exp(-Math.abs(to.y - (height - DEPTH)) / 26);
  drag(b, to.x / width, clamp((to.x - from.x) * 5 * near, -46, 46));
}

/* ---------- one step in time ---------- */

/** Starts a hop, or carries on with it. True on landing. The target may move meanwhile. */
function hop(p: Passenger, to: Point) {
  const f = p.face;
  if (!p.hop) {
    const top = Math.min(f.y, to.y) - HOP, rise = Math.sqrt(2 * GRAVITY * (f.y - top));
    p.hop = { from: { x: f.x, y: f.y }, aim: to.y, rise, air: rise / GRAVITY + Math.sqrt((2 * (to.y - top)) / GRAVITY) };
  }
  const { from, aim, rise, air } = p.hop, t = Math.min(p.t, air), part = t / air;
  f.x = mix(from.x, to.x, part);
  f.y = from.y - rise * t + (GRAVITY * t * t) / 2 + (to.y - aim) * part;
  p.tilt.to = clamp((to.x - from.x) / 260, -0.3, 0.3) * Math.sin(part * Math.PI);
  if (p.t < air) return false;
  p.hop = null;
  f.squashAt = Math.PI / 2; f.squashV = 1.9;
  return true;
}

export function step(b: Boat, width: number, height: number, dt: number) {
  const water = height - DEPTH, half = halfOf(width), hurry = b.calm ? 1e4 : 7;
  b.time += dt;
  for (const p of b.crew) { p.t += dt; p.awake -= dt; }
  seat(b, half);

  // The more people on board, the deeper it lies. A person who lands gives it a push.
  let load = 0, lean = 0;
  for (const p of b.crew) if (p.stage === "sit") { const n = 10 ** p.level; load += n; lean += (p.x.at || 0) / half / b.crew.length; }
  const full = b.seats ? Math.min(1.06, load / b.seats) : 1 - Math.exp(-load / 9);
  const rest = water - HULL + EMPTY + (FULL - EMPTY) * full;
  if (Number.isNaN(b.y) || b.calm) { b.y = rest; b.fall = b.roll = b.turn = 0; } else {
    b.fall += (-24 * (b.y - rest) - 7.4 * b.fall) * dt; b.y += b.fall * dt;
    if (b.y > water - 3) { b.y = water - 3; b.fall = Math.min(0, b.fall); } // never goes under
    b.turn += (-11 * (b.roll - clamp(lean * 0.14, -0.05, 0.05)) - 2.6 * b.turn) * dt; b.roll += b.turn * dt;
  }
  const away = b.gone === null ? 0 : (b.gone += dt);
  b.x = (width - DOCK) / 2 - (width * 0.75 + half) * (away / 0.95) ** 2;
  if (b.calm) { b.wave.fill(0); b.rush.fill(0); } else {
    // Water that the hull pushes away comes up beside it.
    for (const side of [-1, 1]) press(b, (b.x + side * half) / width, -b.fall * 4.2 * dt, 0.045);
    if (away && b.x > -half) press(b, (b.x + half * 0.8) / width, 260 * dt * away, 0.06);
    flow(b, width, dt);
  }

  const swell = b.calm ? 0 : 1, y = b.y + swell * 1.1 * Math.sin(b.time * 1.15), roll = b.roll + swell * 0.008 * Math.sin(b.time * 0.83 + 1) + Math.min(0.05, away * 0.12);
  const cos = Math.cos(roll), sin = Math.sin(roll);
  const onDock = (p: Passenger): Point => ({ x: width - 21, y: water - DECK - p.r.at * p.face.size });
  const offside = (p: Passenger): Point => ({ x: width + p.r.at * p.face.size * 1.5 + 6, y: onDock(p).y });
  const land = (x: number, n: number) => { b.fall += 58 * Math.min(1.5, n ** 0.25); b.turn += 0.2 * (x / half); };

  if (!b.calm && away === 0 && (b.nextAct -= dt) < 0) { b.nextAct = between(1.6, 4.2); something(b, half); }
  const comer = b.crew.find((p) => (p.stage === "walk" || p.stage === "board") && (p.stage === "board" || p.t >= 0)) ?? b.crew.find((p) => p.stage === "ashore" || p.stage === "away");

  for (const p of b.crew) {
    const f = p.face, asleep = !!p.who && !p.who.joined && p.awake <= 0 && p !== b.picked && !away;
    glide(p.x, dt, hurry); glide(p.y, dt, hurry); glide(p.r, dt, hurry);
    f.r = p.r.at * f.size;
    f.grown = p.stage === "shrink" ? Math.max(0, f.grown - dt / 0.25) : Math.min(1, f.grown + dt / 0.3);

    // Where they are. A seat moves with the boat.
    let lx = p.x.at, ly = p.y.at - (p === b.picked ? 2 : 0), tilt = asleep ? 0.2 * Math.sin(b.time * 0.45 + p.nap * 5) : 0;
    if (p.act) {
      const { kind, side, long } = p.act, k = (p.act.t += dt) / long;
      if (kind === "cheer") ly -= 11 * 4 * k * (1 - k);
      if (kind === "stretch") ly -= f.r * 0.5 * bump(k);
      if (kind === "nudge") { lx += side * f.r * 0.34 * bump((k * 2) % 1); tilt = side * 0.24 * bump(k); }
      if (kind === "lean") { lx += side * f.r * 0.5 * bump(k); tilt = side * 0.42 * bump(k); }
      if (k >= 1) { if (kind === "cheer") { b.fall += 13; f.squashAt = Math.PI / 2; f.squashV = 1.2; } p.act = null; }
    }
    const spot = { x: b.x + lx * cos - ly * sin, y: y + lx * sin + ly * cos };
    const crouch = () => { f.squashAt = Math.PI / 2; f.squash += (0.13 - f.squash) * Math.min(1, dt * 26); f.squashV = 0; };
    p.tilt.to = tilt;
    if (p.stage === "sit" || p.stage === "shrink" || (p.stage === "ashore" && p.t < 0)) { f.x = spot.x; f.y = spot.y; if (p.stage === "ashore" && p.t > -CROUCH) crouch(); }
    else if (p.stage === "walk") {
      if (p.t < 0) continue;
      if (!p.hop) Object.assign(f, offside(p));
      if (hop(p, onDock(p))) { p.stage = "board"; p.t = -0.12; }
    } else if (p.stage === "board") {
      if (p.t < 0) { Object.assign(f, onDock(p)); crouch(); }
      else if (hop(p, spot)) { p.stage = "sit"; p.t = 0; land(p.x.at, 10 ** p.level); for (const o of b.crew) if (o !== p && Math.random() < 0.6) o.awake = Math.max(o.awake, between(0.5, 1.1)); }
    } else if (p.stage === "ashore") { if (hop(p, onDock(p))) { p.stage = "away"; p.t = -0.07; } }
    else if (p.t < 0) { Object.assign(f, onDock(p)); crouch(); }
    else if (hop(p, offside(p))) p.stage = "gone";

    // What they look at: you, else whoever comes or goes, else nothing much.
    let to = { x: Math.sin(b.time / 2.3 + p.nap * 2.4) * 40, y: Math.cos(b.time / 3.1 + p.nap * 1.7) * 14 };
    if (p.act?.kind === "nudge") to = { x: p.act.side * 40, y: 4 };
    else if (p.act?.kind === "lean") to = { x: p.act.side * 26, y: 32 };
    else if (away) to = { x: -40, y: -4 };
    else if (p.hop) to = { x: (p.stage === "walk" || p.stage === "board" ? -1 : 1) * 36, y: 12 };
    else if (b.eyes && p === b.picked) to = { x: 0, y: -36 };
    else if (b.eyes) to = { x: b.eyes.x - f.x, y: b.eyes.y - f.y };
    else if (comer && comer !== p) to = { x: comer.face.x - f.x, y: comer.face.y - f.y };
    const far = Math.max(36, Math.hypot(to.x, to.y)), quick = Math.min(1, dt * (b.calm ? 60 : 9));
    f.lookX += (to.x / far - f.lookX) * quick; f.lookY += (to.y / far - f.lookY) * quick;

    f.blink -= dt; if (f.blink < -0.16) f.blink = b.calm ? 1e9 : between(1.8, 6);
    p.lid.to = asleep ? 1 : p.who && !p.who.joined && p !== b.picked && p.stage === "sit" ? 0.42 : 0;
    glide(p.lid, dt, b.calm ? 1e4 : 11); f.lid = p.lid.at > 0.93 ? 1 : p.lid.at * 0.9;
    f.joy = Math.max(0, f.joy - dt);
    if (p.who) f.green = p.who.joined ? Math.min(1, f.green + dt / (b.calm ? 0.01 : 0.6)) : 0;
    glide(p.tilt, dt, b.calm ? 1e4 : 9); f.tilt = p.tilt.at + (p.stage === "sit" ? roll * 0.5 : 0);
    f.squashV += (-f.squash * 420 - f.squashV * 38) * dt; f.squash = clamp(f.squash + f.squashV * dt, -0.05, 0.14);
    if (p.stage === "shrink" && f.grown <= 0) p.stage = "gone";
  }
  if (b.crew.some((p) => p.stage === "gone")) b.crew = b.crew.filter((p) => p.stage !== "gone");
  return away > 0.95;
}

/** Someone does something, for no reason at all. */
function something(b: Boat, half: number) {
  const crew = b.crew.filter((p) => p.stage === "sit" && !p.act && p !== b.picked), up = crew.filter((p) => !p.who || p.who.joined);
  const p = up[Math.floor(Math.random() * up.length)];
  if (!p) { const one = crew[Math.floor(Math.random() * crew.length)]; if (one) one.awake = between(0.7, 1.5); return; } // all asleep: one of them peeks
  const next = crew.find((o) => o !== p && o.who && !o.who.joined && o.awake <= 0 && Math.hypot(o.x.at - p.x.at, o.y.at - p.y.at) < p.r.at * 2.3);
  const end = !crew.some((o) => o.row === p.row && o !== p && Math.sign(o.x.at - p.x.at) === (Math.sign(p.x.at) || 1));
  if (next) { p.act = { kind: "nudge", t: 0, long: 0.9, side: Math.sign(next.x.at - p.x.at) || 1 }; next.awake = 1.7; }
  else if (end && p.row === 0 && Math.random() < 0.6) p.act = { kind: "lean", t: 0, long: 2.2, side: Math.sign(p.x.at) || 1 };
  else p.act = { kind: "stretch", t: 0, long: 1.6, side: p.x.at > half ? 1 : -1 };
}

/* ---------- drawing ---------- */

export function draw(g: CanvasRenderingContext2D, b: Boat, width: number, height: number, look: Look) {
  const water = height - DEPTH, half = halfOf(width), swell = b.calm ? 0 : 1;
  const surface = (side: 1 | -1) => {
    g.beginPath(); g.moveTo(0, height + 1);
    for (let i = 0; i < COLUMNS; i++) {
      const f = i / (COLUMNS - 1), own = 1.3 * swell * (Math.sin(f * 9 * side + b.time * 1.3) + 0.5 * Math.sin(f * 15 * side - b.time * 0.9 + side));
      g.lineTo(f * width, water + own + (side > 0 ? b.wave[i] : b.wave[i] * -0.5 - 1.5));
    }
    g.lineTo(width, height + 1); g.closePath();
  };
  g.save();
  g.beginPath(); g.roundRect(0, -look.corner, width, height + look.corner, look.corner); g.clip();
  g.lineCap = g.lineJoin = "round";
  g.fillStyle = look.water; g.globalAlpha = 0.14; surface(-1); g.fill(); g.globalAlpha = 1;

  const away = b.gone ?? 0, y = b.y + swell * 1.1 * Math.sin(b.time * 1.15), roll = b.roll + swell * 0.008 * Math.sin(b.time * 0.83 + 1) + Math.min(0.05, away * 0.12);
  const deck = water - DECK, post = width - DOCK + 9;
  g.strokeStyle = look.line; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(post, deck + 2); g.lineTo(post, water + 34); g.moveTo(width - 7, deck + 2); g.lineTo(width - 7, water + 34); g.stroke();
  g.lineWidth = 5; g.beginPath(); g.moveTo(width - DOCK + 3, deck + 2.5); g.lineTo(width + 6, deck + 2.5); g.stroke();
  if (!away) { // the rope hangs lower the closer the boat is
    const x = b.x + (half - 5) * Math.cos(roll), from = y + rim(half - 5, half) + 5 + (half - 5) * Math.sin(roll);
    g.lineWidth = 1.5; g.beginPath(); g.moveTo(post, deck + 12); g.quadraticCurveTo((post + x) / 2, Math.max(from, deck + 12) + 12, x, from); g.stroke();
  }

  const faces: Faces = { visitor: look.pale, sale: look.crew, line: look.line, paper: look.paper, font: look.font };
  for (const p of [...b.crew].sort((a, c) => c.row - a.row)) {
    if (p.stage === "walk" && p.t < 0) continue;
    drawTop(g, p.face, faces); drawPerson(g, p.face, false, faces);
  }
  if (b.focused) { const { x, y, r } = b.focused.face; g.strokeStyle = look.line; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r + 3.5, 0, 7); g.stroke(); }

  g.save(); g.translate(b.x, y); g.rotate(roll);
  g.beginPath(); g.moveTo(-half, -SHEER); g.quadraticCurveTo(0, SHEER, half, -SHEER);
  g.bezierCurveTo(half * 0.96, HULL * 0.5, half * 0.84, HULL, half * 0.6, HULL);
  g.lineTo(-half * 0.6, HULL); g.bezierCurveTo(-half * 0.84, HULL, -half * 0.96, HULL * 0.5, -half, -SHEER); g.closePath();
  g.fillStyle = look.paper; g.fill(); g.strokeStyle = look.line; g.lineWidth = 2.5; g.stroke();
  if (b.seats) { // one mark for each seat: those above the water are still free
    const every = Math.ceil(b.seats / 12);
    g.lineWidth = 1.5; g.globalAlpha = 0.45; g.beginPath();
    for (let n = every; n <= b.seats; n += every) { const at = HULL - EMPTY - ((FULL - EMPTY) * n) / b.seats, long = n === b.seats ? 13 : 7; g.moveTo(-half * 0.66, at); g.lineTo(-half * 0.66 + long, at); }
    g.stroke(); g.globalAlpha = 1;
  }
  g.restore();
  g.fillStyle = look.water; g.globalAlpha = 0.3; surface(1); g.fill();
  g.restore();
}
