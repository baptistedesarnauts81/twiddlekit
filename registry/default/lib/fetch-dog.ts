/** The dog of FetchDog: how it stands, runs and stretches, and the ball it runs after. All lengths are in px. */

export type Bubble = { x1: number; y1: number; x2: number; y2: number; width: number; far?: boolean };
type Sway = { at: number; speed: number };

/** Its eye, from where the head sits on the neck. */
export const EYE = { x: 13.7, y: -4 };
export const BODY = 50, LEG = 33, FOOT = 6.5, BALL = 11;
export const between = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Its two ends move on their own, and the body stretches between them.
 * They run on a loop that is a little longer than the yard: whoever leaves on the right comes back in on the left.
 */
export type Dog = {
  rear: number; front: number;
  rearSpeed: number; frontSpeed: number;
  /** How far each end has walked, for the steps. */
  rearWay: number; frontWay: number;
  /** From 0 to 1: how much its legs move, and how low it bows when it wants to play. */
  rearStep: number; frontStep: number; bow: number;
  wag: number; joy: number;
  ears: Sway; tail: Sway; sag: Sway;
  /** Where its head points: 0 is straight ahead, more is down. */
  nod: number;
  blink: number;
};
export const newDog = (front: number): Dog => ({
  rear: front - BODY, front, rearSpeed: 0, frontSpeed: 0, rearWay: 0, frontWay: 0, rearStep: 0, frontStep: 0, bow: 0, wag: 0, joy: 0,
  ears: { at: 0, speed: 0 }, tail: { at: 0, speed: 0 }, sag: { at: 0, speed: 0 }, nod: 0.08, blink: 0,
});

const sway = (s: Sway, to: number, stiff: number, damp: number, dt: number) => { s.speed += ((to - s.at) * stiff - s.speed * damp) * dt; s.at += s.speed * dt; };

/** Moves what follows by itself: legs, ears, tail and belly. */
export function follow(dog: Dog, dt: number, want: { bow: number; joy: number; nod: number }) {
  const soft = (hurry: number) => 1 - Math.exp(-hurry * dt), had = dog.front;
  dog.rear += dog.rearSpeed * dt; dog.front += dog.frontSpeed * dt;
  dog.rearWay += Math.abs(dog.rearSpeed) * dt; dog.frontWay += Math.abs(dog.frontSpeed) * dt;
  dog.rearStep += (between(Math.abs(dog.rearSpeed) / 160, 0, 1) - dog.rearStep) * soft(18);
  dog.frontStep += (between(Math.abs(dog.frontSpeed) / 160, 0, 1) - dog.frontStep) * soft(18);
  dog.bow += (want.bow - dog.bow) * soft(9); dog.joy += (want.joy - dog.joy) * soft(6); dog.nod += (want.nod - dog.nod) * soft(10);
  dog.wag += dt * (10 + 14 * dog.joy);
  // Light things lag behind, and swing back.
  sway(dog.ears, between(-(dog.front - had) / Math.max(dt, 0.001) / 700, -1.1, 1.1), 130, 13, dt);
  sway(dog.tail, between(-dog.rearSpeed / 900, -0.8, 0.8), 110, 12, dt);
  sway(dog.sag, between((dog.front - dog.rear - BODY) * 0.035, 0, 15), 90, 7, dt);
}

export type Pose = {
  bubbles: Record<"tail" | "hindFar" | "foreFar" | "hind" | "fore" | "neck" | "ear", Bubble>;
  body: { d: string; width: number; shine: string };
  /** Where its head sits on the neck and which way it points, and where that puts its eye and its mouth. */
  head: { x: number; y: number; way: number }; eye: { x: number; y: number }; mouth: { x: number; y: number };
};

/** Where each balloon is, for a dog that looks to the right. */
export function pose(dog: Dog, ground: number): Pose {
  const high = ground - LEG, beat = (way: number, i: number) => 2 * Math.PI * (way / 74 + i / 2);
  const bob = (way: number, step: number) => -Math.abs(Math.sin(beat(way, 0))) * 3.5 * step;
  const hip = { x: dog.rear, y: high + bob(dog.rearWay, dog.rearStep) - dog.bow * 2 }, chest = { x: dog.front, y: high + bob(dog.frontWay, dog.frontStep) + dog.bow * 12 };
  const leg = (top: { x: number; y: number }, way: number, step: number, i: number, rest: number, reach: number): Bubble => {
    const turn = beat(way, i), lift = Math.max(0, Math.cos(turn)) * 11 * step;
    return { x1: top.x, y1: top.y + 4, x2: top.x + rest + reach + Math.sin(turn) * 19 * step, y2: ground - lift, width: 13, far: i === 1 };
  };
  const nod = dog.nod, neck = { x: chest.x + 11 + dog.bow * 5, y: chest.y - 29 + dog.bow * 4 };
  const on = (x: number, y: number) => ({ x: neck.x + Math.cos(nod) * x - Math.sin(nod) * y, y: neck.y + Math.sin(nod) * x + Math.cos(nod) * y });
  // The ear hangs down from the top of its head, and flies behind it when it runs.
  const top = on(-1.2, -15.3), hang = Math.max(1.62, 1.92 + nod * 0.4 - dog.ears.at);
  const back = -2.05 + Math.sin(dog.wag) * (0.1 + 0.42 * dog.joy) * (0.25 + 0.75 * dog.joy) + dog.tail.at * 0.6;
  // The longer it gets, the thinner.
  const long = Math.max(1, dog.front - dog.rear), width = Math.max(12.5, 20 * (BODY / Math.max(BODY, long)) ** 0.22), a = { x: hip.x + width * 0.32, y: hip.y }, b = { x: chest.x - width * 0.32, y: chest.y }, low = dog.sag.at * 1.33;
  const line = (up: number) => `M${a.x.toFixed(1)} ${(a.y + up).toFixed(1)}C${mix(a.x, b.x, 0.33).toFixed(1)} ${(mix(a.y, b.y, 0.33) + up + low).toFixed(1)} ${mix(a.x, b.x, 0.67).toFixed(1)} ${(mix(a.y, b.y, 0.67) + up + low).toFixed(1)} ${b.x.toFixed(1)} ${(b.y + up).toFixed(1)}`;
  return {
    bubbles: {
      tail: { x1: hip.x - 3, y1: hip.y - 3, x2: hip.x - 3 + Math.cos(back) * 28, y2: hip.y - 3 + Math.sin(back) * 28, width: 8.5 },
      hindFar: leg(hip, dog.rearWay, dog.rearStep, 1, 6, 0), foreFar: leg(chest, dog.frontWay, dog.frontStep, 1, 5, dog.bow * 15),
      hind: leg(hip, dog.rearWay, dog.rearStep, 0, -5, 0), fore: leg(chest, dog.frontWay, dog.frontStep, 0, -4, dog.bow * 15),
      neck: { x1: chest.x + 1, y1: chest.y, x2: neck.x, y2: neck.y, width: 13.5 },
      ear: { x1: top.x, y1: top.y, x2: top.x + Math.cos(hang) * 27.6, y2: top.y + Math.sin(hang) * 27.6, width: 15 },
    },
    body: { d: line(0), width, shine: line(-width * 0.24) },
    head: { ...neck, way: nod }, eye: on(EYE.x, EYE.y), mouth: on(25, 6),
  };
}

/** The ends of a balloon, so that its round tips end where the next one begins. `up` moves it to its lit side. */
export function ends({ x1, y1, x2, y2, width }: Bubble, up = 0, short = 0) {
  const long = Math.hypot(x2 - x1, y2 - y1) || 1, x = (x2 - x1) / long, y = (y2 - y1) / long, cut = Math.min(long / 2 - 0.1, width * 0.46 + short);
  // Light comes from above, a little from the left.
  const side = y * -0.55 - x * -0.83 > 0 ? -1 : 1, dx = -y * side * up, dy = x * side * up;
  return { x1: (x1 + x * cut + dx).toFixed(2), y1: (y1 + y * cut + dy).toFixed(2), x2: (x2 - x * cut + dx).toFixed(2), y2: (y2 - y * cut + dy).toFixed(2) };
}

export type Ball = { x: number; y: number; vx: number; vy: number; turn: number };
const PULL = 1500; // px per second squared: the dog is about 40 cm tall
/** The ball flies, bounces and rolls. True while it moves. */
export function roll(ball: Ball, ground: number, dt: number): boolean {
  const floor = ground - BALL;
  ball.vy += PULL * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.turn += (ball.vx / BALL) * dt;
  if (ball.y >= floor) {
    ball.y = floor;
    if (ball.vy > 60) { ball.vy *= -0.6; ball.vx *= 0.94; } else { ball.vy = 0; ball.vx -= Math.sign(ball.vx) * Math.min(Math.abs(ball.vx), 190 * dt); }
  }
  return ball.vx !== 0 || ball.vy !== 0 || ball.y < floor;
}
