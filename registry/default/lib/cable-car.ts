/** The two wheels: how far down they are, in px. The cable runs from the left one up to the right one. */
export const FOOT = 132, TOP = 54, WHEEL = 8;
const GRIP = 54; // px from one cabin to the next
const SWING = 15; // how fast a cabin swings: about 1.6 seconds there and back
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export type Rider = {
  id: string;
  /** From 0 to 1. The cable sags under it. */
  weight: number;
  /** Where it should be: 0 is the station at the foot, 1 the one at the top. */
  goal: number;
  x: number;
  speed: number;
  /** How far it swings out, in radians. */
  angle: number;
  spin: number;
};

/** Small files weigh something too, and 1 GB is as heavy as it gets. */
export const weightOf = (bytes: number) => clamp(0.3 + 0.7 * (Math.log10(Math.max(1, bytes) / 2e5) / 3.7), 0.3, 1);

/** How low the cable hangs at `x`. Each load pulls it down most where it hangs, in a straight line to both wheels. */
export function cableAt(x: number, riders: Iterable<Pick<Rider, "x" | "weight">> = []) {
  let load = 0, pull = 0;
  for (const rider of riders) {
    const at = clamp(rider.x, 0, 1);
    load += rider.weight;
    pull += rider.weight * 4 * (x < at ? x * (1 - at) : at * (1 - x));
  }
  return FOOT + (TOP - FOOT) * x + 7 * 4 * x * (1 - x) + (24 * pull) / (1 + 0.35 * load); // the more there is, the tighter it gets
}

/** The cabins on the cable. Real loads and real pendulums, without a physics library. */
export class Ropeway {
  riders = new Map<string, Rider>();
  /** From wheel to wheel, in px. */
  span = 290;
  /** How far the wheels have turned, in radians. */
  turn = 0;

  /** Says who is on the cable and how far they should be. New ones start at the foot, or at `from`. */
  set(list: { id: string; weight: number; goal: number }[], arrive = false) {
    const ids = new Set(list.map((one) => one.id));
    for (const id of this.riders.keys()) if (!ids.has(id)) this.riders.delete(id);
    // Nobody hangs in front of the next one: whoever is behind waits.
    let ahead = Infinity;
    for (const { id, weight, goal } of [...list].sort((a, b) => b.goal - a.goal)) {
      const free = goal >= 1 || goal <= 0 ? goal : Math.max(0, Math.min(goal, ahead - GRIP / this.span));
      if (goal > 0 && goal < 1) ahead = free;
      const known = this.riders.get(id);
      if (known) Object.assign(known, { weight, goal: free });
      else this.riders.set(id, { id, weight, goal: free, x: arrive ? free : 0, speed: 0, angle: 0, spin: 0 });
    }
  }

  /** Moves everything on by `dt` seconds. Returns false once nothing moves any more. */
  step(dt: number) {
    if (dt <= 0) return true; // two frames at the same moment, where a browser rounds its clock
    let moving = false, run = 0;
    for (const rider of this.riders.values()) {
      // Speeds up and slows down gently, and never goes past its goal.
      const back = rider.goal < rider.x, stiff = back ? 5 : 11, most = back ? 0.42 : 0.7;
      const wanted = stiff * (rider.goal - rider.x) - 2 * Math.sqrt(stiff) * rider.speed;
      const before = rider.speed;
      rider.speed = clamp(rider.speed + clamp(wanted, -1.4, 1.4) * dt, -most, most);
      rider.x += rider.speed * dt;
      const push = clamp((((rider.speed - before) / dt) * this.span) / 90, -2.6, 2.6);
      rider.spin += (-SWING * Math.sin(rider.angle) - 1.4 * rider.spin - push * Math.cos(rider.angle)) * dt;
      rider.angle += rider.spin * dt;
      run += rider.speed;
      if (Math.abs(rider.goal - rider.x) > 4e-4 || Math.abs(rider.speed) > 1e-3 || Math.abs(rider.angle) > 2e-3 || Math.abs(rider.spin) > 6e-3) moving = true;
    }
    if (this.riders.size) this.turn += ((run / this.riders.size) * dt * this.span) / WHEEL;
    return moving;
  }
}
