/**
 * The lights on the water of the traffic river. Each one is a body of its own: it has a place, a speed and a weight,
 * and the water around it carries it. There is no React in this file.
 */

/** A stream from left to right, at evenly spread points: its middle, half its height and its width. All in pixels. */
export type Stream = { middle: number[]; half: number[]; wide: number[] };

export type Light = {
  /** The stream it came in with. It may drift into another one once they have joined. */
  lane: number;
  x: number; y: number; vx: number; vy: number;
  /** From 0 to 1. A heavy one is bigger, and takes longer to do what the water does. */
  weight: number;
  /** How visible it is, from 0 to 1. */
  glow: number;
  /** True once its water has dried up. */
  lost: boolean;
};

export type Lights = {
  clock: number;
  all: Light[];
  /** How many came down each stream, and how much of the next one is due. */
  made: number[]; due: number[];
  /** The whirls behind the pointer. They turn one way and the other, by turns. */
  whirls: { x: number; y: number; spin: number; age: number }[];
  next: number; side: 1 | -1;
  /** Where the pointer is, following the real one a little behind. */
  hand: { x: number; y: number; toX: number; toY: number; size: number; on: boolean };
};

export const noLights = (lanes: number): Lights => ({
  clock: 0, all: [], made: Array(lanes).fill(0), due: Array(lanes).fill(0), whirls: [], next: 0, side: 1,
  hand: { x: 0, y: 0, toX: 0, toY: 0, size: 0, on: false },
});

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

const DRIFT = 54; // px a second in the middle of a full river
const FULL = 114; // px from bank to bank when the river is full
const AREA = 400; // px² of water for each light
const HAND = 17; // px, the size of the pointer in the water
const CALM = 1.8; // seconds until a whirl has faded

type Banks = { top: number[]; bottom: number[]; wide: number[] };

/** The water at one place: which way it runs and how fast, and how far it is to the banks. */
function waterAt(streams: Banks[], width: number, x: number, y: number) {
  if (!streams.length) return null;
  const last = streams[0]!.top.length - 1, at = clamp(x / width, 0, 1) * last, k = Math.min(last - 1, Math.floor(at)), f = at - k;
  const mix = (list: number[]) => list[k]! + (list[k + 1]! - list[k]!) * f;
  let here = -1, off = Infinity;
  const wet: { top: number; bottom: number; wide: number; from: Banks }[] = [];
  for (const from of streams) {
    const wide = mix(from.wide);
    if (wide < 3.5) continue;
    const top = mix(from.top), bottom = mix(from.bottom), away = Math.max(top - y, y - bottom, 0);
    if (away < off) { off = away; here = wet.length; }
    wet.push({ top, bottom, wide, from });
  }
  if (here < 0 || off > 24) return null;
  // Streams that touch are one water, from the first bank to the last.
  let first = here, end = here;
  while (first > 0 && wet[first]!.top - wet[first - 1]!.bottom < 1.5) first--;
  while (end < wet.length - 1 && wet[end + 1]!.top - wet[end]!.bottom < 1.5) end++;
  let wide = 0;
  for (let i = first; i <= end; i++) wide += wet[i]!.wide;
  const top = wet[first]!.top, bottom = wet[end]!.bottom, own = wet[here]!, step = width / last;
  // It runs along both edges of its stream, and in between somewhere in between.
  const part = clamp((y - own.top) / (own.bottom - own.top), 0, 1);
  const slope = ((own.from.top[k + 1]! - own.from.top[k]!) * (1 - part) + (own.from.bottom[k + 1]! - own.from.bottom[k]!) * part) / step;
  // Faster where there is more water, and in the middle. The banks hold it back.
  const side = clamp((2 * (y - top)) / (bottom - top) - 1, -1, 1);
  const speed = DRIFT * (0.6 + 0.4 * Math.sqrt(Math.min(1, wide / FULL))) * (1.12 - 0.5 * side * side);
  const lean = Math.hypot(1, slope);
  return { vx: speed / lean, vy: (speed / lean) * slope, speed, top, bottom, mixed: end > first };
}

/** Moves everything on by `dt` seconds. */
export function flow(lights: Lights, streams: Stream[], width: number, dt: number, picked: number | null) {
  const { hand, all, whirls } = lights;
  const clock = (lights.clock += dt);
  const banks = streams.map(({ middle, half, wide }) => ({ top: middle.map((y, k) => y - half[k]!), bottom: middle.map((y, k) => y + half[k]!), wide }));

  const follow = Math.min(1, dt * 14), was = { x: hand.x, y: hand.y };
  hand.size += ((hand.on ? HAND : 0) - hand.size) * Math.min(1, dt * 6);
  hand.x += (hand.toX - hand.x) * follow;
  hand.y += (hand.toY - hand.y) * follow;
  // A moving hand takes some of the water along, but never much.
  const stir = Math.min(1, 46 / (Math.hypot(hand.x - was.x, hand.y - was.y) / dt || 1)) * 0.6;
  const push = { x: ((hand.x - was.x) / dt) * stir, y: ((hand.y - was.y) / dt) * stir };

  /* New lights come in with the water */
  const add = (lane: number, x: number) => {
    const n = lights.made[lane]!++, part = (n * 0.618034 + lane * 0.29) % 1, water = waterAt([banks[lane]!], width, x, along(streams[lane]!.middle, x, width));
    if (!water) return;
    all.push({ lane, x, y: water.top + (water.bottom - water.top) * (0.07 + 0.86 * part), vx: water.vx, vy: water.vy, weight: (n * 0.7548 + lane * 0.41) % 1, glow: 0, lost: false });
  };
  banks.forEach(({ wide }, i) => {
    if (wide[0]! < 4.5) return; // a thin stream has no room for them
    const every = AREA / wide[0]!;
    if (!lights.made[i]) for (let x = width; x > 0; x -= every) add(i, x - ((i * 0.37) % 1) * every);
    lights.due[i]! += (dt * DRIFT * 0.85) / every;
    while (lights.due[i]! > 1) { lights.due[i]!--; add(i, 0); }
  });

  /* Whirls leave the pointer on one side, then on the other */
  const round = hand.size > 1 ? waterAt(banks, width, hand.x, hand.y) : null;
  if (round && hand.size > HAND * 0.7 && clock > lights.next) {
    lights.next = clock + 0.62;
    lights.side = lights.side > 0 ? -1 : 1;
    whirls.push({ x: hand.x + hand.size * 0.9, y: hand.y + lights.side * hand.size * 0.62, spin: lights.side * round.speed * hand.size * 2.1, age: 0 });
  }
  for (const whirl of whirls) {
    const water = waterAt(banks, width, whirl.x, whirl.y);
    whirl.age += dt;
    if (water) { whirl.x += water.vx * 0.85 * dt; whirl.y += water.vy * 0.85 * dt; } else whirl.age = CALM;
  }
  lights.whirls = whirls.filter(({ age, x }) => age < CALM && x < width + 20);

  /* Every light on its own */
  all.sort((a, b) => a.x - b.x);
  all.forEach((light, n) => {
    const { x, y, weight } = light, water = waterAt(banks, width, x, y);
    // When the water goes down, the ones near the edge stay behind and fade.
    light.lost ||= !water || y < water.top - 0.7 || y > water.bottom + 0.7;
    light.glow += ((light.lost ? 0 : picked !== null && picked !== light.lane ? 0.12 : 1) - light.glow) * Math.min(1, dt * (light.lost ? 7 : 4));
    if (!water || light.lost) { light.x += light.vx * dt; light.y += light.vy * dt; return; }
    let vx = water.vx * (1 - 0.16 * weight), vy = water.vy * (1 - 0.16 * weight);

    // Water is never quite even, and least of all where streams have just met.
    const rough = water.mixed ? 6 : 2.5;
    vx += rough * 1.6 * Math.sin(x * 0.06 - clock * 2.3) * Math.cos(y * 0.1 + clock * 0.8);
    vy -= rough * Math.cos(x * 0.06 - clock * 2.3) * Math.sin(y * 0.1 + clock * 0.8);

    // Round the pointer, the way water goes round a stone.
    if (round && hand.size > 1) {
      const dx = x - hand.x, dy = y - hand.y, far = Math.max(1, Math.hypot(dx, dy)), size = hand.size, lean = Math.hypot(water.vx, water.vy) || 1;
      const ex = water.vx / lean, ey = water.vy / lean, ahead = dx * ex + dy * ey, beside = dy * ex - dx * ey;
      const r = Math.max(far, size * 0.9), bend = (lean * size * size) / r ** 4;
      const slow = -bend * (ahead * ahead - beside * beside);
      let turn = -2 * bend * ahead * beside;
      // Head-on it would stop there. It slips to one side instead.
      if (ahead < 0 && far < size * 2.4) turn += Math.sign(beside || weight - 0.5) * lean * 0.5 * (1 - far / (size * 2.4)) * Math.exp(-((beside / size) ** 2) * 2);
      vx += slow * ex - turn * ey;
      vy += slow * ey + turn * ex;
      const inside = Math.max(0, 1 - far / size) * 150, near = Math.exp(-((far / (size * 1.5)) ** 2));
      vx += (dx / far) * inside + push.x * near;
      vy += (dy / far) * inside + push.y * near;
    }
    for (const whirl of whirls) {
      const dx = x - whirl.x, dy = y - whirl.y, r2 = dx * dx + dy * dy;
      if (r2 > 3000) continue;
      const core = 60 + whirl.age * 70, turn = ((whirl.spin * (1 - whirl.age / CALM)) / (2 * Math.PI * (r2 + 4))) * (1 - Math.exp(-r2 / core));
      vx -= turn * dy;
      vy += turn * dx;
    }

    // They leave each other some room.
    for (let i = n + 1; i < all.length && all[i]!.x - x < 15; i++) {
      const other = all[i]!, gap = Math.hypot((other.x - x) / 15, (other.y - y) / 7);
      if (gap >= 1) continue;
      const away = (1 - gap) * 90 * dt, up = other.y > y || (other.y === y && n % 2) ? 1 : -1;
      light.vy -= up * away; other.vy += up * away;
      light.vx -= away * 0.4; other.vx += away * 0.4;
    }

    // The banks turn them back, gently at first.
    const bank = Math.min(5, (water.bottom - water.top) * 0.22);
    vy += Math.max(0, water.top + bank - y) * 9 - Math.max(0, y - water.bottom + bank) * 9;

    const answer = 1 - Math.exp(-dt / (0.05 + 0.17 * weight));
    light.vx += (vx - light.vx) * answer;
    light.vy += (vy - light.vy) * answer;
    light.x += light.vx * dt;
    light.y = clamp(y + light.vy * dt, Math.min(y, water.top + 1.5), Math.max(y, water.bottom - 1.5)); // never over a bank by itself
  });
  lights.all = all.filter(({ x, lost, glow }) => x < width + 26 && !(lost && glow < 0.03));
}

/** Draws every light as a round speck. Nothing shows outside the water. */
export function draw(g: CanvasRenderingContext2D, lights: Lights, streams: Stream[], width: number, shown: number) {
  g.save();
  g.beginPath();
  for (const { middle, half, wide } of streams) {
    if (!wide.some((w) => w > 0)) continue;
    const last = middle.length - 1;
    for (let k = 0; k <= last; k++) g.lineTo((k / last) * width, middle[k]! - half[k]! - 0.3);
    for (let k = last; k >= 0; k--) g.lineTo((k / last) * width, middle[k]! + half[k]! + 0.3);
    g.closePath();
  }
  g.clip();
  for (const { x, y, weight, glow } of lights.all) {
    // Each one glimmers a little, in its own time, as light on water does.
    g.globalAlpha = shown * glow * (0.35 + 0.45 * weight) * (0.78 + 0.22 * Math.sin(lights.clock * 1.4 + weight * 40));
    g.beginPath();
    g.arc(x, y, 0.7 + 1.1 * weight, 0, 2 * Math.PI);
    g.fill();
  }
  g.restore();
}

/** A value somewhere along a list of evenly spread ones. */
export function along(list: number[], x: number, width: number) {
  const at = clamp(x / width, 0, 1) * (list.length - 1), i = Math.min(list.length - 2, Math.floor(at));
  return list[i]! + (list[i + 1]! - list[i]!) * (at - i);
}
