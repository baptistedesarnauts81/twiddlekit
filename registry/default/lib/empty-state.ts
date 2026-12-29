/**
 * What the character of the empty state does all day. How it looks and rolls is in yarn.ts.
 * No React in here. To change what it does, edit `day` below: it reads like a script.
 */
import { between, clamp, drawYarn, FAST, glide, makeYarn, middle, R, soft, stepYarn, type Soft, type Yarn } from "@/registry/default/lib/yarn";

/** Where things are, in pixels from the top left. */
export type Room = { width: number; floor: number; button: { left: number; right: number; top: number; bottom: number; radius: number } | null };
export type Look = { color: string; line: string };
type Point = { x: number; y: number };

type Pose = "rest" | "shade" | "shrug" | "point" | "hold" | "down" | "cheer" | "peel";
/** What it waits for before the script goes on: a number of seconds, or something to become true. */
type Wait = number | (() => boolean);

export type Scout = {
  x: number; pace: number; goal: number;
  /** Pulled up on the button's edge, crouched, sitting, gone through the floor: all from 0 to 1. */
  up: Soft; low: Soft; sit: Soft; gone: Soft;
  lookX: Soft; lookY: Soft; tilt: Soft; lid: Soft; smile: Soft;
  pose: Pose; poke: number;
  /** The end of the floor that is lifted up, and how far. */
  side: 1 | -1; peel: Soft;
  blink: number; time: number; drawn: Soft;
  script: Iterator<Wait, void>; wait: Wait; waited: number; doing: "day" | "cheer" | "hide" | "leave";
  yarn: Yarn;
  /** The button it saw last. */
  last: Room["button"];
};

const SIDE = R + 26; // the room it needs on each side, thread included
const FALL = 34; // px of the floor that bend when an end is lifted

export function makeScout(room: Room): Scout {
  const x = room.button ? (room.button.left + room.button.right) / 2 : room.width / 2;
  const scout: Scout = {
    x, pace: 0, goal: x, up: soft(0), low: soft(0), sit: soft(0), gone: soft(room.button ? 0 : 1),
    lookX: soft(0), lookY: soft(0), tilt: soft(0), lid: soft(0), smile: soft(0.4),
    pose: "rest", poke: 0, side: 1, peel: soft(0),
    blink: 2, time: 0, drawn: soft(0), script: [][Symbol.iterator](), wait: 0, waited: 0, doing: "day", yarn: makeYarn(x, room.floor), last: room.button,
  };
  scout.script = day(scout, () => room);
  return scout;
}

/* ---------- what it does ---------- */

type Where = () => Room;
const ends = (room: Room) => [SIDE, room.width - SIDE] as const;
/** Next to the button, on the side with the most room. Null when the button takes all of it. */
function beside(s: Scout, room: Room) {
  const { x } = s, { button } = room;
  if (!button) return room.width / 2;
  const left = button.left, right = room.width - button.right, need = R * 2 + 6;
  if (Math.max(left, right) < need) return null;
  const goLeft = right < need || (left >= need && Math.abs(x - left) < Math.abs(x - button.right));
  return goLeft ? Math.max(SIDE - 14, button.left - SIDE - 4) : Math.min(room.width - SIDE + 14, button.right + SIDE + 4);
}
const face = (s: Scout, x: number, y = 0) => { s.lookX.to = x; s.lookY.to = y; };
const relax = (s: Scout) => { s.pose = "rest"; s.low.to = s.up.to = s.sit.to = s.tilt.to = s.peel.to = 0; s.lid.to = 0; s.smile.to = 0.4; };

function* walk(s: Scout, x: number): Generator<Wait> {
  s.goal = x;
  if (Math.abs(x - s.x) > 4) face(s, Math.sign(x - s.x) * 0.8, 0.1);
  yield () => s.x === s.goal;
}

/** Lifts the end of the floor to look under it, like a carpet. */
function* underTheFloor(s: Scout, where: Where, side: 1 | -1): Generator<Wait> {
  yield* walk(s, side < 0 ? SIDE + 6 : where().width - SIDE - 6);
  s.side = side; s.pose = "peel"; s.low.to = 1; s.smile.to = 0; s.tilt.to = side * 7;
  face(s, side, 1);
  yield 0.5;
  s.peel.to = 1;
  yield between(1.1, 1.6);
  face(s, 0, 0.1); // did you see that? nothing
  yield 0.8;
  s.peel.to = 0;
  face(s, side, 1);
  yield 0.45;
  relax(s);
  yield 0.3;
}

/** Looks far away, through a loop of its own thread. */
function* farAway(s: Scout, where: Where, side: 1 | -1): Generator<Wait> {
  yield* walk(s, side < 0 ? ends(where())[0] : ends(where())[1]);
  s.pose = "shade"; s.side = side; s.smile.to = 0;
  face(s, side, -0.2);
  yield 1.4;
  face(s, side * 0.2, -0.9);
  yield 0.8;
  face(s, -side, -0.2);
  yield 1.1;
  relax(s);
  yield 0.2;
}

function* shrug(s: Scout): Generator<Wait> {
  face(s, 0, 0);
  yield 0.4;
  s.pose = "shrug"; s.smile.to = -0.6; s.tilt.to = Math.random() < 0.5 ? 6 : -6;
  yield 1.9;
  relax(s);
  yield 0.3;
}

/** Points at the button, checks if you are looking, and points again. */
function* showIt(s: Scout, where: Where): Generator<Wait> {
  const at = beside(s, where());
  if (at === null) { yield* overTheTop(s, where); return; }
  yield* walk(s, at);
  const { button } = where();
  if (!button) { yield 2; return; }
  const side = Math.sign((button.left + button.right) / 2 - s.x);
  face(s, side, 0.4);
  s.pose = "point"; s.smile.to = 0.8;
  yield 1;
  for (let i = 0; i < 3; i++) {
    face(s, 0, 0);
    yield between(0.9, 1.6);
    face(s, side, 0.5);
    s.poke = 1; // two little pokes in the air
    yield between(1.4, 2.2);
  }
  relax(s);
  yield 0.4;
}

/** Goes behind the button, pulls itself up on the edge, and points down at it. */
function* overTheTop(s: Scout, where: Where): Generator<Wait> {
  const { button } = where();
  if (!button) return;
  const room = Math.max(0, (button.right - button.left) / 2 - R - 6);
  yield* walk(s, (button.left + button.right) / 2 + between(-room, room) * 0.7);
  s.pose = "hold"; s.side = Math.random() < 0.5 ? 1 : -1;
  yield 0.35;
  s.up.to = 1;
  face(s, -0.8, 0.1);
  yield 1;
  face(s, 0.8, 0.1);
  yield 0.9;
  face(s, 0, 0);
  s.smile.to = 0.8;
  yield 0.6;
  s.pose = "down";
  yield 0.7;
  face(s, 0, 1);
  s.poke = 1;
  yield 1.2;
  face(s, 0, 0);
  yield 1.2;
  s.pose = "hold";
  yield 0.3;
  s.up.to = 0;
  yield 0.5;
  relax(s);
}

/** All day long. It looks for something, finds nothing, and shows you the button. */
function* day(s: Scout, where: Where): Generator<Wait> {
  if (where().button) yield* overTheTop(s, where); else s.gone.to = 0;
  for (let round = 0; ; round++) {
    const side = Math.random() < 0.5 ? 1 : -1, tight = beside(s, where()) === null;
    if (tight) { yield* overTheTop(s, where); yield between(0.6, 1.4); continue; }
    if (round % 2) { yield* farAway(s, where, side); yield* underTheFloor(s, where, side === 1 ? -1 : 1); }
    else { yield* underTheFloor(s, where, side); yield* farAway(s, where, side === 1 ? -1 : 1); }
    yield* shrug(s);
    yield* showIt(s, where);
    if (round % 2) yield* overTheTop(s, where);
    if (round < 2) continue;
    // Nobody comes. It sits down next to the button until something moves.
    yield* walk(s, beside(s, where()) ?? s.x);
    s.sit.to = 1; s.lid.to = 0.55; s.smile.to = 0;
    face(s, 0, 0.5);
    const since = s.time;
    yield () => s.time - since > 25;
    relax(s);
    yield 0.6;
  }
}

function* cheer(s: Scout, where: Where): Generator<Wait> {
  relax(s);
  s.goal = s.x; s.smile.to = 1;
  const { button } = where();
  const side = button ? clamp(((button.left + button.right) / 2 - s.x) / 40, -1, 1) : 0;
  const behind = !!button && s.x > button.left - R * 0.6 && s.x < button.right + R * 0.6;
  if (behind) s.up.to = 1;
  s.pose = "cheer";
  for (;;) { face(s, side * 0.9, 0.5); yield 1.4; face(s, 0, 0); yield 0.9; }
}

/** Someone poked it. It hides behind the button, and peeks out to see if they are gone. */
function* hide(s: Scout, where: Where): Generator<Wait> {
  relax(s);
  s.smile.to = -0.8;
  const { button } = where();
  if (!button) { s.low.to = 1; s.lid.to = 1; yield 1.2; relax(s); return; }
  yield* walk(s, (button.left + button.right) / 2);
  s.pose = "hold"; s.low.to = 1;
  yield 1;
  s.low.to = 0; s.up.to = 0.62;
  yield 1.5;
  s.smile.to = 0.4; s.up.to = 1;
  yield 1.2;
  s.up.to = 0;
  yield 0.5;
  relax(s);
}

function* leave(s: Scout): Generator<Wait> {
  const up = s.up.to;
  s.goal = s.x; relax(s); s.smile.to = 1; s.up.to = up;
  face(s, 0, 0);
  yield () => false;
}

/** Drops what it is doing for something else. */
export function tell(s: Scout, what: Scout["doing"], where: Where) {
  if (s.doing === what || s.doing === "leave") return;
  s.doing = what;
  s.wait = 0; s.waited = 0;
  if (what === "day") relax(s);
  s.script = what === "cheer" ? cheer(s, where) : what === "hide" ? hide(s, where) : what === "leave" ? leave(s) : day(s, where);
}
/** True when a place is on the character. */
export const touches = (s: Scout, room: Room, x: number, y: number) => Math.hypot(x - s.x, y - middle(s, room)) < R + 6;

/* ---------- how it moves ---------- */

export function step(s: Scout, room: Room, dt: number, eye: Point | null, where: Where) {
  s.time += dt;
  if (room.button) s.last = room.button;
  // The button was taken away under it: it comes down, and finds something else to do.
  else if (s.up.to && s.doing !== "leave") { relax(s); s.doing = "day"; s.script = day(s, where); s.wait = s.waited = 0; }
  // The script goes on once what it waits for has happened.
  s.waited += dt;
  while (typeof s.wait === "number" ? s.waited >= s.wait : s.wait()) {
    const next = s.script.next();
    s.waited = 0;
    if (next.done) { s.doing = "day"; s.script = day(s, where); s.wait = 0; break; }
    s.wait = next.value;
  }

  // Walking: it speeds up, slows down in time, and stops exactly where it wants to be.
  const [low, high] = ends(room), goal = clamp(s.goal, Math.min(low, high) - 18, Math.max(low, high) + 18), left = goal - s.x;
  s.goal = goal;
  const top = FAST * (s.doing === "hide" ? 2 : 1), wish = Math.sign(left) * Math.min(top, Math.sqrt(2 * 240 * Math.abs(left)));
  s.pace += clamp(wish - s.pace, -520 * dt, 520 * dt);
  if (Math.abs(left) < 0.6 && Math.abs(s.pace) < 30) { s.x = goal; s.pace = 0; } else s.x += s.pace * dt;

  if (eye && s.doing !== "hide" && s.pose !== "peel" && !s.pace) face(s, eye.x, eye.y);
  for (const [value, hurry] of [[s.up, 9], [s.low, 11], [s.sit, 7], [s.gone, 10], [s.lookX, 9], [s.lookY, 9], [s.tilt, 8], [s.lid, 9], [s.smile, 9], [s.peel, 10], [s.drawn, 5]] as const) glide(value, dt, hurry);
  s.drawn.to = 1;
  s.poke = Math.max(0, s.poke - dt / 0.9);
  if ((s.blink -= dt) < -0.16) s.blink = between(1.8, 5);
  stepYarn(s, s.yarn, room, dt);
}

/* ---------- how it is drawn ---------- */

export function draw(g: CanvasRenderingContext2D, s: Scout, room: Room, look: Look) {
  const { width, floor, button } = room, half = (width / 2 - 3) * s.drawn.at;
  g.lineCap = g.lineJoin = "round"; g.strokeStyle = look.line; g.lineWidth = 2;
  g.beginPath();
  for (let i = 0; i <= 60; i++) {
    const x = width / 2 - half + (half * 2 * i) / 60, near = 1 - (s.side < 0 ? x - 3 : width - 3 - x) / FALL;
    const up = near > 0 ? s.peel.at * 19 * near * near : 0;
    if (i) g.lineTo(x, floor + 1 - up); else g.moveTo(x, floor + 1 - up);
  }
  g.stroke();
  // Nothing shows below the floor, or in front of the button.
  g.save();
  g.beginPath(); g.rect(-60, -60, width + 120, floor + 60); g.clip();
  if (button) {
    g.beginPath(); g.rect(-60, -60, width + 120, floor + 120);
    g.roundRect(button.left, button.top, button.right - button.left, button.bottom - button.top, button.radius);
    g.clip("evenodd");
  }
  drawYarn(g, s, s.yarn, room, look.color, false);
  g.restore();
  drawYarn(g, s, s.yarn, room, look.color, true);
}
