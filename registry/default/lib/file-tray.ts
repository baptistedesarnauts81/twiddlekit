/**
 * How the files in the tray move. Loose files are rigid boxes with real weight: they fall, turn,
 * push each other and come to rest. Sorted files stand in decks, one for each kind. No React and
 * no drawing in here: it only works out where every file is.
 */
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

/* ---------- physics: rigid boxes, solved with impulses ---------- */

type Box = {
  id: number;
  x: number; y: number; angle: number; vx: number; vy: number; spin: number;
  w: number; h: number; // half sizes
  im: number; ii: number; // one divided by the mass, and by the resistance to turning. Zero never moves.
  px: number; py: number; pspin: number; // pushes that only undo overlap, and never become speed
};
type Touch = {
  key: number; x: number; y: number; nx: number; ny: number; gap: number;
  jn: number; jt: number; jp: number; mn: number; mt: number; push: number;
};
type Pair = { a: Box; b: Box; touches: Touch[] };
type Pairs = Map<number, Pair>;

const START = -110; // files never start higher above the rim than this
const GRAVITY = 1700, GRIP = 0.5, STEP = 1 / 120, PASSES = 12;
const SLOP = 0.4; // overlap left in place so touching files stay in contact

function box(id: number, x: number, y: number, w: number, h: number, weight: number, angle = 0): Box {
  const mass = weight * w * h, turn = (mass * (w * w + h * h)) / 3;
  return { id, x, y, angle, vx: 0, vy: 0, spin: 0, w, h, im: weight ? 1 / mass : 0, ii: weight ? 1 / turn : 0, px: 0, py: 0, pspin: 0 };
}

type Corner = { x: number; y: number; key: number };
/** Cuts an edge off at a line. */
function clip([a, b]: Corner[], nx: number, ny: number, offset: number, key: number) {
  const da = nx * a.x + ny * a.y - offset, db = nx * b.x + ny * b.y - offset, out: Corner[] = [];
  if (da <= 0) out.push(a);
  if (db <= 0) out.push(b);
  if (da * db < 0) { const t = da / (da - db); out.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), key: (da > 0 ? a.key : b.key) * 4 + key }); }
  return out;
}

/** Where two boxes touch: up to two points, with the direction from a to b. */
function collide(a: Box, b: Box): Omit<Touch, "jn" | "jt" | "jp" | "mn" | "mt" | "push">[] {
  const dx = b.x - a.x, dy = b.y - a.y, reach = Math.hypot(a.w, a.h) + Math.hypot(b.w, b.h);
  if (dx * dx + dy * dy > reach * reach) return [];
  const ca = Math.cos(a.angle), sa = Math.sin(a.angle), cb = Math.cos(b.angle), sb = Math.sin(b.angle);
  const ax = ca * dx + sa * dy, ay = -sa * dx + ca * dy, bx = cb * dx + sb * dy, by = -sb * dx + cb * dy;
  const c = Math.abs(ca * cb + sa * sb), s = Math.abs(sa * cb - ca * sb);
  const gaps = [Math.abs(ax) - a.w - c * b.w - s * b.h, Math.abs(ay) - a.h - s * b.w - c * b.h, Math.abs(bx) - b.w - c * a.w - s * a.h, Math.abs(by) - b.h - s * a.w - c * a.h];
  if (gaps.some((gap) => gap > 0)) return [];
  // The side with the least overlap. Prefers the one before, so it doesn't flip between equals.
  let side = 0;
  for (let i = 1; i < 4; i++) if (gaps[i] > 0.95 * gaps[side] + 0.01 * [a.w, a.h, b.w, b.h][i]) side = i;
  const mine = side < 2, one = mine ? a : b, two = mine ? b : a; // `one` has the flat side
  const c1 = mine ? ca : cb, s1 = mine ? sa : sb, c2 = mine ? cb : ca, s2 = mine ? sb : sa;
  const flat = side % 2 === 0, sign = [ax, ay, -bx, -by][side] > 0 ? 1 : -1;
  const nx = sign * (flat ? c1 : -s1), ny = sign * (flat ? s1 : c1); // points from `one` to `two`
  // The edge of `two` that faces it.
  const lx = -(c2 * nx + s2 * ny), ly = -(-s2 * nx + c2 * ny);
  const ends: [number, number, number][] = Math.abs(lx) > Math.abs(ly)
    ? (lx > 0 ? [[two.w, -two.h, 1], [two.w, two.h, 2]] : [[-two.w, two.h, 3], [-two.w, -two.h, 4]])
    : (ly > 0 ? [[two.w, two.h, 2], [-two.w, two.h, 3]] : [[-two.w, -two.h, 4], [two.w, -two.h, 1]]);
  let edge: Corner[] = ends.map(([x, y, key]) => ({ x: two.x + c2 * x - s2 * y, y: two.y + s2 * x + c2 * y, key }));
  const tx = -ny, ty = nx, half = flat ? one.h : one.w, front = nx * one.x + ny * one.y + (flat ? one.w : one.h), along = tx * one.x + ty * one.y;
  edge = clip(edge, -tx, -ty, half - along, 1);
  if (edge.length < 2) return [];
  edge = clip(edge, tx, ty, half + along, 2);
  if (edge.length < 2) return [];
  return edge.flatMap((point) => {
    const gap = nx * point.x + ny * point.y - front;
    return gap > 0 ? [] : [{ key: point.key * 8 + side, x: point.x - gap * nx, y: point.y - gap * ny, nx: mine ? nx : -nx, ny: mine ? ny : -ny, gap }];
  });
}

/** Moves the boxes on by one step. `before` holds the touches of the last step, so a pile starts from what held it up. */
function solve(boxes: Box[], fixed: Box[], before: Pairs, grab: Grab | null) {
  const pairs: Pairs = new Map();
  const look = (a: Box, b: Box) => {
    const found = collide(a, b);
    if (!found.length) return;
    const name = a.id * 1e6 + b.id, old = before.get(name)?.touches;
    pairs.set(name, { a, b, touches: found.map((touch) => {
      const was = old?.find((one) => one.key === touch.key);
      const ax = touch.x - a.x, ay = touch.y - a.y, bx = touch.x - b.x, by = touch.y - b.y, { nx, ny } = touch;
      const an = ax * ny - ay * nx, bn = bx * ny - by * nx, at = ax * nx + ay * ny, bt = bx * nx + by * ny;
      return {
        ...touch, jn: was?.jn ?? 0, jt: was?.jt ?? 0, jp: 0,
        mn: 1 / (a.im + b.im + a.ii * an * an + b.ii * bn * bn), mt: 1 / (a.im + b.im + a.ii * at * at + b.ii * bt * bt),
        push: Math.min(160, (0.2 / STEP) * Math.max(0, -touch.gap - SLOP)),
      };
    }) });
  };
  boxes.forEach((a, i) => {
    for (let j = i + 1; j < boxes.length; j++) look(a, boxes[j]);
    for (const b of fixed) look(a, b);
  });
  const hit = (b: Box, sign: number, x: number, y: number, jx: number, jy: number) => {
    b.vx += sign * b.im * jx; b.vy += sign * b.im * jy; b.spin += sign * b.ii * ((x - b.x) * jy - (y - b.y) * jx);
  };
  for (const { a, b, touches } of pairs.values()) for (const t of touches) {
    const jx = t.jn * t.nx - t.jt * t.ny, jy = t.jn * t.ny + t.jt * t.nx;
    hit(a, -1, t.x, t.y, jx, jy); hit(b, 1, t.x, t.y, jx, jy);
  }
  if (grab) grab.jx = grab.jy = 0; // the hand has its full strength again in every step
  for (let pass = 0; pass < PASSES; pass++) {
    if (grab) hold(grab);
    for (const { a, b, touches } of pairs.values()) for (const t of touches) {
      const ax = t.x - a.x, ay = t.y - a.y, bx = t.x - b.x, by = t.y - b.y, { nx, ny } = t;
      let vx = b.vx - b.spin * by - a.vx + a.spin * ay, vy = b.vy + b.spin * bx - a.vy - a.spin * ax;
      const jn = Math.max(0, t.jn - t.mn * (vx * nx + vy * ny)), dn = jn - t.jn;
      t.jn = jn;
      hit(a, -1, t.x, t.y, dn * nx, dn * ny); hit(b, 1, t.x, t.y, dn * nx, dn * ny);
      vx = b.vx - b.spin * by - a.vx + a.spin * ay; vy = b.vy + b.spin * bx - a.vy - a.spin * ax;
      const jt = clamp(t.jt - t.mt * (vy * nx - vx * ny), -GRIP * t.jn, GRIP * t.jn), dt = jt - t.jt;
      t.jt = jt;
      hit(a, -1, t.x, t.y, -dt * ny, dt * nx); hit(b, 1, t.x, t.y, -dt * ny, dt * nx);
      // Overlap is undone on the side, or it would throw the files up.
      const pn = (b.px - b.pspin * by - a.px + a.pspin * ay) * nx + (b.py + b.pspin * bx - a.py - a.pspin * ax) * ny;
      const jp = Math.max(0, t.jp + t.mn * (t.push - pn)), dp = jp - t.jp;
      t.jp = jp;
      a.px -= a.im * dp * nx; a.py -= a.im * dp * ny; a.pspin -= a.ii * dp * (ax * ny - ay * nx);
      b.px += b.im * dp * nx; b.py += b.im * dp * ny; b.pspin += b.ii * dp * (bx * ny - by * nx);
    }
  }
  return pairs;
}

/** A hand on a file. It pulls with limited strength, so nobody can slam a file through the others. */
const PULL = 28; // how closely it follows, per second
type Grab = { box: Box; x: number; y: number; lx: number; ly: number; jx: number; jy: number };
function hold(grab: Grab) {
  const { box: b } = grab, c = Math.cos(b.angle), s = Math.sin(b.angle);
  const rx = c * grab.lx - s * grab.ly, ry = s * grab.lx + c * grab.ly;
  const most = (15000 * STEP) / b.im;
  const vx = b.vx - b.spin * ry + (b.x + rx - grab.x) * PULL, vy = b.vy + b.spin * rx + (b.y + ry - grab.y) * PULL;
  const k = 0.8 / (b.im + b.ii * (rx * rx + ry * ry));
  let jx = grab.jx - k * vx, jy = grab.jy - k * vy;
  const size = Math.hypot(jx, jy);
  if (size > most) { jx *= most / size; jy *= most / size; }
  const dx = jx - grab.jx, dy = jy - grab.jy;
  grab.jx = jx; grab.jy = jy;
  b.vx += b.im * dx; b.vy += b.im * dy; b.spin += b.ii * (rx * dy - ry * dx);
}

/* ---------- the tray ---------- */

export type Pose = { x: number; y: number; angle: number; sx: number; sy: number; z: number; opacity: number };
type Leaving = "thrown" | "closed";
type Item = {
  id: string; kind: string; w: number; h: number; // full size, before the tray scales it
  weight: number; box: Box; pose: Pose;
  /** Seconds until it is let go above the tray. */
  wait: number; age: number; landed: boolean; seed: number;
  /** On its way to a place in a deck, or back into the pile. */
  trip: { from: Pose; to: Pose; time: number; wait: number; lasts: number } | null;
  leaving: Leaving | null; out: number;
  /** Seconds a thrown file stays in sight. */
  flight: number;
};

export type TrayEntry = { id: string; kind: string; size: number; /** Where it was dropped, in the tray. */ from?: { x: number; y: number } };

/** Bigger files are a bit larger, and a lot heavier. From 0 for a kilobyte to 1 for a gigabyte. */
const bulk = (bytes: number) => clamp((Math.log10(Math.max(1, bytes)) - 3) / 6, 0, 1);
export const measure = (bytes: number) => { const w = 42 + 14 * bulk(bytes); return { w, h: w * 1.26, weight: 1 + 2.2 * bulk(bytes) }; };

export class Tray {
  width = 0; height = 0;
  /** Space under the decks, for their labels. */
  label = 48;
  sorted = false;
  /** How far the tray gives under a landing, in px. */
  dip = 0;
  private dipSpeed = 0;
  private items = new Map<string, Item>();
  /** How many files each deck stands for. With thousands, only the front ones are handed over. */
  private counts = new Map<string, number>();
  private pairs = new Map() as Pairs;
  private fixed: Box[] = [];
  private grab: Grab | null = null;
  /** Where the pointer is. The held file follows it, but goes over the rim instead of through the side. */
  private hand = { x: 0, y: 0 };
  private around = false; // on its way over the rim, which it takes more calmly
  private held: Item | null = null;
  private scale = 1;
  private calmFor = 0;
  private left = 0; // time not yet simulated
  private made = 0;
  private still = false;
  private onGone: (id: string) => void = () => {};

  /** `still` is for people who prefer less motion: everything is in its place at once. `onGone` tells that a removed file has left the screen. */
  setup(still: boolean, onGone: (id: string) => void) { this.still = still; this.onGone = onGone; }

  resize(width: number, height: number) {
    if (!width || (width === this.width && height === this.height)) return;
    const first = !this.width, by = width / (this.width || width);
    this.width = width; this.height = height;
    this.fixed = [box(0, width / 2, height + 100, width / 2 + 8, 100, 0), box(1, -4, height / 2 + 20, 4, height / 2 + 20, 0), box(2, width + 4, height / 2 + 20, 4, height / 2 + 20, 0)];
    for (const item of this.items.values()) item.box.x = clamp(item.box.x * by, item.box.w, width - item.box.w);
    if (first && !this.items.size) return;
    if (this.sorted) this.arrange(0); else this.settle(0);
  }

  /** Tells the tray which files there are. New ones fall in, missing ones close. */
  set(entries: TrayEntry[], sorted: boolean, counts: Map<string, number>, at: "drop" | "rest" = "drop") {
    this.counts = counts;
    const known = new Set(entries.map((entry) => entry.id));
    for (const item of this.items.values()) if (!known.has(item.id) && !item.leaving) this.close(item, "closed");
    let late = Math.max(0, ...[...this.items.values()].map((item) => item.wait));
    const fresh: Item[] = [];
    for (const { id, kind, size, from } of entries) {
      const known = this.items.get(id);
      if (known) { known.kind = kind; continue; }
      const { w, h, weight } = measure(size), seed = this.made++;
      // The same file always falls the same way, a little to the left or right of the drop.
      const random = ((seed * 0.618) % 1) - 0.5;
      const x = clamp((from?.x ?? this.width / 2) + random * Math.min(this.width * 0.8, 40 + entries.length * 24), w / 2 + 4, this.width - w / 2 - 4);
      const item: Item = {
        id, kind, w, h, weight, seed, age: 0, landed: false, wait: fresh.length || late ? (late += entries.length > 30 ? 0.018 : 0.09) : 0, trip: null, leaving: null, out: 0, flight: 0.55,
        box: box(seed + 3, x, from ? Math.max(START, from.y) : START + 20 + random * 20, w / 2, h / 2, weight, random * 0.7),
        pose: { x, y: -h, angle: 0, sx: 1, sy: 1, z: seed, opacity: 0 },
      };
      item.pose.y = item.box.y; item.pose.angle = item.box.angle;
      this.items.set(id, item); fresh.push(item);
    }
    const turned = sorted !== this.sorted;
    this.sorted = sorted;
    if (!this.width) return;
    if (at === "rest" || this.still) { if (sorted) this.arrange(0); else this.settle(0); }
    else if (sorted) this.arrange(turned ? 0.7 : 0.6);
    else if (turned) this.settle(0.75);
    this.fit(at === "rest");
    this.calmFor = 0;
  }

  private list() { return [...this.items.values()].filter((item) => !item.leaving); }

  /** Many files get a little smaller, so the pile stays inside. */
  private room() {
    const area = this.list().reduce((sum, item) => sum + item.w * item.h, 0);
    return Math.min(1, Math.sqrt((0.52 * this.width * this.height) / Math.max(1, area)));
  }
  private fit(now: boolean, dt = 0) {
    const to = this.room();
    const next = now ? to : this.scale + clamp(to - this.scale, -dt * 0.35, dt * 0.35);
    if (next === this.scale && dt) return false;
    this.scale = next;
    for (const item of this.items.values()) this.shape(item);
    return next !== to;
  }
  private shape(item: Item) {
    const { x, y, angle, vx, vy, spin } = item.box;
    Object.assign(item.box, box(item.box.id, x, y, (item.w / 2) * this.scale, (item.h / 2) * this.scale, item.weight, angle), { vx, vy, spin });
  }

  /* ---------- decks ---------- */

  /** The size of a file in a deck. */
  private card() { const w = Math.min(46, Math.min(96, this.width / Math.max(1, this.counts.size)) - 10); return { w, h: w * 1.26 }; }
  private arrange(lasts: number) {
    const { w, h } = this.card(), decks = this.counts.size, all = this.list();
    const floor = this.height - this.label, most = Math.max(...this.counts.values()), step = Math.min(9, (floor - h - 14) / Math.max(1, most - 1));
    [...this.counts].forEach(([kind, count], column) => {
      const own = all.filter((item) => item.kind === kind);
      const x = this.width / 2 + (column - (decks - 1) / 2) * Math.min(96, this.width / decks);
      // The height tells how many there are. Sheets that would be too close together stay out of sight.
      const tall = step * (count - 1), seen = Math.min(own.length, 1 + Math.floor(tall / 3.5)), apart = tall / Math.max(1, seen - 1);
      own.forEach((item, i) => {
        const behind = own.length - 1 - i; // the newest is in front
        if (item === this.held) return;
        this.send(item, { x, y: floor - h / 2 - Math.min(behind, seen - 1) * apart, angle: 0, sx: w / item.w, sy: h / item.h, z: 1000 - behind, opacity: behind < seen ? 1 : 0 }, lasts, item.wait || (lasts ? behind * Math.min(0.012, 0.3 / own.length) : 0));
      });
    });
    this.pairs.clear();
  }
  /** Finds a place for everything in the pile, by letting it all fall where nobody can see it, then brings the files there. */
  private settle(lasts: number) {
    const items = this.list().filter((item) => item !== this.held);
    this.scale = this.room();
    for (const item of items) this.shape(item);
    let x = 0, y = -30, row = 0;
    for (const item of [...items].sort((a, b) => a.seed - b.seed)) {
      const { box: b } = item, reach = Math.hypot(b.w, b.h) * 2 + 2;
      if (x + reach > this.width) { x = 0; y -= row; row = 0; }
      Object.assign(b, { x: x + reach / 2, y: y - reach / 2, angle: (((item.seed * 0.618) % 1) - 0.5) * 1.1, vx: 0, vy: 0, spin: 0 });
      x += reach; row = Math.max(row, reach);
    }
    let pairs = new Map() as Pairs;
    const boxes = items.map((item) => item.box);
    for (let i = 0, calm = 0; i < 2400 && calm < 60; i++) { pairs = this.advance(boxes, pairs); calm = i > 60 && boxes.every((b) => Math.hypot(b.vx, b.vy) < 2 && Math.abs(b.spin) < 0.04) ? calm + 1 : 0; }
    for (const item of items) {
      const { box: b } = item;
      item.wait = 0; item.landed = true;
      this.send(item, { x: b.x, y: b.y, angle: b.angle, sx: this.scale, sy: this.scale, z: item.seed, opacity: 1 }, lasts, lasts ? (item.seed % 7) * 0.02 : 0);
      Object.assign(b, { vx: 0, vy: 0, spin: 0 });
    }
    this.pairs = pairs;
  }
  private send(item: Item, to: Pose, lasts: number, wait: number) {
    if (!lasts) { item.trip = null; item.wait = 0; item.pose = to; return; }
    item.trip = { from: { ...item.pose }, to, time: 0, wait, lasts };
    item.wait = 0;
  }

  /* ---------- hands ---------- */

  take(id: string, x: number, y: number) {
    const item = this.items.get(id);
    if (!item || item.leaving || item.wait > 0) return false;
    const { pose } = item, c = Math.cos(pose.angle), s = Math.sin(pose.angle), dx = x - pose.x, dy = y - pose.y;
    Object.assign(item.box, { x: pose.x, y: pose.y, angle: pose.angle });
    this.held = item; item.trip = null; item.landed = true;
    this.grab = { box: item.box, x, y, lx: c * dx + s * dy, ly: -s * dx + c * dy, jx: 0, jy: 0 };
    this.hand = { x, y };
    this.calmFor = 0;
    return true;
  }
  drag(x: number, y: number) { if (this.grab) { this.hand = { x, y }; this.calmFor = 0; } }

  /** How far a turned box reaches from its centre. */
  private reach({ angle, w, h }: Box) { const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle)); return { x: c * w + s * h, y: s * w + c * h }; }
  /** Finds the point to pull the held file to. Between inside and outside, the way is over the rim. */
  private aim(grab: Grab) {
    const { box: b } = grab, { hand, width } = this, reach = this.reach(b), c = Math.cos(b.angle), s = Math.sin(b.angle);
    const dx = c * grab.lx - s * grab.ly, dy = s * grab.lx + c * grab.ly; // from the centre to the fingers
    const wants = hand.x < 0 ? -1 : hand.x > width ? 1 : 0, is = b.x < 0 ? -1 : b.x > width ? 1 : 0;
    const clear = is ? Math.abs(b.x - width / 2) - reach.x > width / 2 + 8 : b.x - reach.x > -5 && b.x + reach.x < width + 5; // not above the rim itself
    grab.x = hand.x; grab.y = hand.y;
    this.around = is !== wants || !clear;
    if (!this.around) return;
    grab.y = Math.min(hand.y, dy - reach.y - 8);
    if (b.y + reach.y < -1) return;
    const x = hand.x - dx;
    grab.x = dx + (is === 0 ? clamp(x, reach.x + 1, width - reach.x - 1) : is < 0 ? Math.min(x, -reach.x - 9) : Math.max(x, width + reach.x + 9));
  }
  /** True when the held file goes out if it is let go here: beside the tray, or well above it. */
  leaves() { return this.held !== null && (this.hand.x < -10 || this.hand.x > this.width + 10 || this.held.box.y < -this.height * 0.45); }
  /** Lets the file go. Returns true when it leaves the tray, also when it was thrown over the rim. */
  release() {
    const { held } = this;
    if (!held) return false;
    const { box: b } = held, speed = Math.hypot(b.vx, b.vy), out = this.leaves();
    if (speed > 1100) { b.vx *= 1100 / speed; b.vy *= 1100 / speed; }
    // Will it fly over the side? It does when it is above the rim by the time it gets there.
    const time = (b.vx > 0 ? this.width - b.x : b.x) / Math.max(1, Math.abs(b.vx)), over = Math.abs(b.vx) > 60 && time > 0 && b.y + b.vy * time + (GRAVITY / 2) * time * time < -b.h * 0.4;
    const side = this.hand.x < 0 ? -1 : 1, reach = this.reach(b), depth = b.y + reach.y + 10;
    this.held = null; this.grab = null; this.calmFor = 0;
    if (out || over) {
      held.flight = 0.55;
      if (out && depth > 0 && b.x > -reach.x && b.x < this.width + reach.x) {
        // Still behind the side: it hops over the rim.
        const up = Math.sqrt(2 * GRAVITY * depth) / GRAVITY, way = (side > 0 ? this.width - b.x : b.x) + reach.x;
        b.vy = Math.min(b.vy, -up * GRAVITY); b.vx = (side * Math.max(0, way)) / up; held.flight = up + 0.35;
      }
      this.close(held, "thrown");
      return true;
    }
    held.pose.x = b.x; held.pose.y = b.y;
    if (this.sorted) this.arrange(0.5);
    return false;
  }
  private close(item: Item, leaving: Leaving) {
    item.leaving = this.still ? "closed" : leaving; item.out = 0; item.trip = null;
    this.calmFor = 0; this.pairs.clear();
  }
  /** Takes a file out by itself, without a hand. */
  remove(id: string) { const item = this.items.get(id); if (item && !item.leaving) this.close(item, "closed"); }

  /* ---------- time ---------- */

  private advance(boxes: Box[], pairs: Pairs) {
    for (const b of boxes) {
      b.vy += GRAVITY * STEP;
      const slow = Math.exp(-0.25 * STEP), speed = Math.hypot(b.vx, b.vy);
      b.vx *= slow; b.vy *= slow; b.spin *= Math.exp(-1.6 * STEP);
      const most = b !== this.held?.box ? 1300 : this.around ? 620 : 2200;
      if (speed > most) { b.vx *= most / speed; b.vy *= most / speed; }
      b.spin = clamp(b.spin, -9, 9);
    }
    if (this.held && boxes.includes(this.held.box)) {
      // Fingers hold it upright, softly enough to let it swing.
      const { box: b } = this.held;
      b.spin -= (Math.atan2(Math.sin(b.angle), Math.cos(b.angle)) * 110 + b.spin * 18) * STEP;
    }
    const next = solve(boxes, this.fixed, pairs, boxes.includes(this.grab?.box as Box) ? this.grab : null);
    for (const b of boxes) {
      // What is almost still comes to rest, or a pile would creep.
      if (Math.hypot(b.vx, b.vy) < 7 && Math.abs(b.spin) < 0.12) { b.vx *= 0.9; b.vy *= 0.9; b.spin *= 0.9; }
      b.x += (b.vx + b.px) * STEP; b.y += (b.vy + b.py) * STEP; b.angle += (b.spin + b.pspin) * STEP;
      b.px = b.py = b.pspin = 0;
    }
    return next;
  }

  /** Moves everything on. Returns false when nothing moves any more. */
  step(dt: number) {
    if (!this.width) return false;
    let busy = this.held !== null;
    if (!this.sorted) busy = this.fit(this.still, dt) || busy;
    for (const item of [...this.items.values()]) {
      if (item.leaving) {
        busy = true; item.out += dt;
        const { pose, box: b } = item;
        if (item.leaving === "thrown") {
          b.vy += GRAVITY * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.angle += b.spin * dt;
          Object.assign(pose, { x: b.x, y: b.y, angle: b.angle, z: 3000, opacity: clamp((item.flight - item.out) / 0.3, 0, 1) });
          if (item.out < item.flight) continue;
        } else {
          // Closes like a tab: first flat, then away.
          const flat = ease(clamp(item.out / 0.17, 0, 1)), away = ease(clamp((item.out - 0.13) / 0.15, 0, 1));
          pose.sy = this.size(item, 1) * (1 - 0.94 * flat); pose.sx = this.size(item, 0) * (1 - away);
          if (item.out < 0.28 && !this.still) continue;
        }
        this.items.delete(item.id); this.onGone(item.id);
        if (this.sorted) this.arrange(this.still ? 0 : 0.4);
      } else if (item.trip) {
        busy = true;
        const { trip, pose } = item;
        if (trip.wait > 0) { trip.wait -= dt; continue; }
        trip.time += dt;
        const t = clamp(trip.time / trip.lasts, 0, 1), k = ease(t), { from, to } = trip;
        for (const key of ["x", "y", "angle", "sx", "sy"] as const) pose[key] = from[key] + (to[key] - from[key]) * k;
        pose.opacity = to.opacity ? Math.max(from.opacity, Math.min(1, trip.time / 0.12)) : from.opacity * clamp((1 - t) * 4, 0, 1);
        pose.z = t > 0.3 ? to.z : Math.max(from.z, to.z);
        if (t === 1) item.trip = null;
      }
    }
    if (this.sorted) {
      if (this.held && this.grab) {
        const { box: b } = this.held, near = 1 - Math.exp(-dt * 24), c = Math.cos(b.angle), s = Math.sin(b.angle);
        const x = this.hand.x - (c * this.grab.lx - s * this.grab.ly), y = this.hand.y - (s * this.grab.lx + c * this.grab.ly), was = { x: b.x, y: b.y };
        b.x += (x - b.x) * near; b.y += (y - b.y) * near;
        b.vx = (b.x - was.x) / dt; b.vy = (b.y - was.y) / dt; b.spin = 0;
        Object.assign(this.held.pose, { x: b.x, y: b.y, angle: b.angle, z: 3000 });
      }
    } else busy = this.simulate(dt) || busy;
    // The tray gives a little, and comes back without swinging.
    this.dipSpeed += (-this.dip * 260 - this.dipSpeed * 32) * dt;
    this.dip = Math.max(0, this.dip + this.dipSpeed * dt);
    return busy || this.dip > 0.02 || this.dipSpeed > 0.5;
  }

  private size(item: Item, axis: 0 | 1) {
    if (!this.sorted) return this.scale;
    return axis ? this.card().h / item.h : this.card().w / item.w;
  }

  private simulate(dt: number) {
    const all = this.list(), inside: Item[] = [];
    let waiting = false;
    for (const item of all.sort((a, b) => b.age - a.age)) {
      if (item.trip) continue;
      if (item.wait > 0) { item.wait -= dt; waiting = true; continue; }
      if (item.age === 0 && !item.landed) {
        // Starts in a free spot: where it was dropped, or a bit higher. Without one it waits a moment.
        const taken = (y: number) => inside.some(({ box: b }) => Math.hypot(b.x - item.box.x, b.y - y) < Math.hypot(b.w, b.h) + Math.hypot(item.box.w, item.box.h));
        while (item.box.y >= START && taken(item.box.y)) item.box.y -= 6;
        if (item.box.y < START) { item.box.y = START + 20; waiting = true; continue; }
      }
      item.age += dt; inside.push(item);
    }
    if (all.some((item) => item.trip)) return true; // everything is still on its way to its place
    const boxes = inside.map((item) => item.box);
    if (this.calmFor < 0.5) {
      this.left = Math.min(0.05, this.left + dt);
      for (; this.left >= STEP; this.left -= STEP) {
        for (const item of inside) {
          if (item.landed || item === this.held) continue;
          // Light files sway on their way down, heavy ones drop straight.
          const light = 1 - (item.weight - 1) / 2.2, { box: b } = item;
          b.vx += Math.cos(item.age * 9 + item.seed) * 900 * light * STEP;
          b.vy -= b.vy * 1.7 * light * STEP;
        }
        if (this.grab) this.aim(this.grab);
        const fast = inside.map((item) => item.box.vy);
        this.pairs = this.advance(boxes, this.pairs);
        inside.forEach((item, i) => {
          if (item.landed || fast[i] - item.box.vy < 120) return;
          item.landed = true;
          this.dipSpeed = Math.min(170, this.dipSpeed + fast[i] * item.weight * 0.055);
        });
      }
      const moving = boxes.some((b) => Math.hypot(b.vx, b.vy) > 2.5 || Math.abs(b.spin) > 0.05);
      this.calmFor = moving || waiting || this.held ? 0 : this.calmFor + dt;
      if (this.calmFor >= 0.5) for (const b of boxes) b.vx = b.vy = b.spin = 0;
    }
    for (const item of inside) {
      const { box: b } = item;
      Object.assign(item.pose, { x: b.x, y: b.y, angle: b.angle, sx: this.scale, sy: this.scale, z: item === this.held ? 3000 : item.seed, opacity: item.landed ? 1 : Math.min(1, item.age / 0.12) });
      // Fell over the edge by accident: put it back above the tray.
      if (item !== this.held && (b.y > this.height + 60 || b.x < -b.w - 12 || b.x > this.width + b.w + 12)) {
        Object.assign(b, { x: this.width / 2, y: -b.h * 2, vx: 0, vy: 0, spin: 0 }); item.landed = false; item.age = 0;
      }
    }
    return this.calmFor < 0.5 || waiting;
  }

  /** Where a file is now. */
  pose(id: string) { return this.items.get(id)?.pose; }
}
