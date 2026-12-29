/**
 * The people in the visitor jar: how they move, how they look, how they group up and how
 * they leave. No React in here, only a canvas, so you can change a character or add an exit
 * without touching the component.
 */
export type Visitor = {
  id: string | number;
  bought?: boolean;
  /** Shown in their tooltip, such as "Lisbon, on /pricing". */
  label?: string;
};
export type Exit = "balloon" | "ufo" | "portal" | "close";
/** Theme colours, plus the font for the numbers on groups. */
export type Look = { visitor: string; sale: string; line: string; paper: string; font: string; /** What to write on a group of each size, if not our own. */ sizes?: string[] };

type Wear = "none" | "tuft" | "antenna" | "ears" | "glasses" | "headphones" | "cheeks" | "freckles";
export type Person = {
  id: Visitor["id"]; key: number; who: Visitor;
  level: number; into: Person | null; // stands for 10 ** level people; who they are joining
  x: number; y: number; vx: number; vy: number; spin: number; r: number; size: number;
  wait: number; grown: number; // arriving
  bought: boolean; green: number; joy: number; // buying
  // Leaving: seconds since it began, how far it has shrunk away, its squeeze, its edge,
  // where the balloon or saucer is, and whether the crowd can still touch them.
  exit: Exit | "join" | "away"; out: number; fly: number; sx: number; sy: number; edge: number; ax: number; ay: number; free: boolean; done: boolean;
  tilt: number; squash: number; squashV: number; squashAt: number; // drawing
  lookX: number; lookY: number; blink: number;
  tone: number; eye: "pair" | "one"; eyeSize: number; lid: number; mouth: boolean; wear: Wear;
};
export type Hand = { x: number; y: number; near: boolean; touch: boolean; held: Person | null; tapped: Person | null; dx: number; dy: number };
export type Jar = { left: number; right: number; floor: number; rim: number; corner: number };
type Contact = { a: Person; b: Person | null; nx: number; ny: number; key: number; bounce: number; jn: number; jt: number };
const INK = "#171717"; // pupils and mouths, the same in light and dark mode
/** Room above the rim, in pixels, for people coming and going. */
export const HEAD = 92;
export const STEP = 1 / 240;
const PASSES = 10, GRAVITY = 1000, GRIP = 0.35, BOUNCE = 0.18;
const SLOP = 0.3; // overlap left in place so touching people stay in contact
export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const ease = (t: number) => t * t * (3 - 2 * t);

/* ---------- physics: rigid discs, solved with impulses ---------- */

const mass = (p: Person) => 1 / (p.r * p.r);
const solid = (p: Person) => p.grown >= 1 && !p.free;

function findContacts(people: Person[], jar: Jar, before: Map<number, [number, number]>): Contact[] {
  const list: Contact[] = [];
  const touch = (a: Person, b: Person | null, nx: number, ny: number, key: number) => {
    const speed = b ? (b.vx - a.vx) * nx + (b.vy - a.vy) * ny : -(a.vx * nx + a.vy * ny);
    const old = before.get(key);
    // Only real knocks bounce. Slow contacts come to rest.
    list.push({ a, b, nx, ny, key, bounce: speed < -90 ? -speed * BOUNCE : 0, jn: old?.[0] ?? 0, jt: old?.[1] ?? 0 });
    if (speed < -140) for (const p of b ? [a, b] : [a]) {
      p.squashAt = Math.atan2(ny, nx); p.squashV = Math.max(p.squashV, Math.min(2.4, -speed / 260));
    }
  };
  for (let i = 0; i < people.length; i++) {
    const a = people[i];
    for (let j = i + 1; j < people.length; j++) {
      const b = people[j], dx = b.x - a.x, dy = b.y - a.y, reach = a.r + b.r;
      const sq = dx * dx + dy * dy;
      if (sq < reach * reach && sq > 0) { const d = Math.sqrt(sq); touch(a, b, dx / d, dy / d, a.key * 8192 + b.key); }
    }
    for (const [n, w] of walls(a, jar).entries()) if (w[2] > 0) touch(a, null, w[0], w[1], -(a.key * 4 + n + 1));
  }
  return list;
}
/** Each entry is a direction towards the glass and how far the person is into it. */
function walls(p: Person, jar: Jar): [number, number, number][] {
  const { left, right, floor, corner } = jar;
  const cx = clamp(p.x, left + corner, right - corner), cy = floor - corner;
  if (p.y > cy && cx !== p.x) {
    const dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy) || 1;
    return [[dx / d, dy / d, d + p.r - corner]];
  }
  return [[-1, 0, left + p.r - p.x], [1, 0, p.x + p.r - right], [0, 1, p.y + p.r - floor]];
}

export function simulate(all: Person[], jar: Jar, hand: Hand, memory: { hits: Map<number, [number, number]> }) {
  const people = all.filter(solid);
  for (const p of people) {
    if (p === hand.held) {
      // The hand pulls with limited strength, so shoving someone into the crowd can't launch it.
      const wx = (hand.x + hand.dx - p.x) * 14, wy = (hand.y + hand.dy - p.y) * 14, k = Math.min(1, 700 / (Math.hypot(wx, wy) || 1));
      p.vx += (wx * k - p.vx) * 0.12; p.vy += (wy * k - p.vy) * 0.12;
    } else p.vy += GRAVITY * STEP;
    p.vx *= 0.9992; p.vy *= 0.9992; p.spin *= 0.992;
  }
  const contacts = findContacts(people, jar, memory.hits);
  const push = (c: Contact, n: number, t: number) => {
    const { a, b, nx, ny } = c, ia = mass(a);
    a.vx -= (nx * n - ny * t) * ia; a.vy -= (ny * n + nx * t) * ia; a.spin -= (2 * t * ia) / a.r;
    if (b) { const ib = mass(b); b.vx += (nx * n - ny * t) * ib; b.vy += (ny * n + nx * t) * ib; b.spin -= (2 * t * ib) / b.r; }
  };
  for (const c of contacts) push(c, c.jn, c.jt); // start from the last answer: piles stay still
  for (let pass = 0; pass < PASSES; pass++)
    for (const c of contacts) {
      const { a, b, nx, ny } = c, share = 1 / (mass(a) + (b ? mass(b) : 0));
      let rx = (b ? b.vx : 0) - a.vx, ry = (b ? b.vy : 0) - a.vy;
      const slide = ry * nx - rx * ny - a.spin * a.r - (b ? b.spin * b.r : 0);
      const jt = clamp(c.jt - (slide * share) / 3, -GRIP * c.jn, GRIP * c.jn);
      push(c, 0, jt - c.jt); c.jt = jt;
      rx = (b ? b.vx : 0) - a.vx; ry = (b ? b.vy : 0) - a.vy;
      const jn = Math.max(0, c.jn - (rx * nx + ry * ny - c.bounce) * share);
      push(c, jn - c.jn, 0); c.jn = jn;
    }
  memory.hits = new Map(contacts.map((c) => [c.key, [c.jn, c.jt]]));

  for (const p of people) {
    const v = Math.hypot(p.vx, p.vy);
    if (v < 5 && p !== hand.held) { p.vx *= 0.9; p.vy *= 0.9; p.spin *= 0.9; }
    p.x += p.vx * STEP; p.y += p.vy * STEP;
  }
  // Overlaps are eased apart by moving people, never by adding speed. That is what stops explosions.
  for (let pass = 0; pass < 4; pass++) {
    for (const { a, b } of contacts) {
      if (!b) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, deep = a.r + b.r - d - SLOP;
      if (deep <= 0) continue;
      const fix = Math.min(1, deep * 0.3) / d, ia = mass(a), ib = mass(b), t = ia + ib;
      a.x -= dx * fix * (ia / t); a.y -= dy * fix * (ia / t); b.x += dx * fix * (ib / t); b.y += dy * fix * (ib / t);
    }
    for (const p of people) for (const [nx, ny, deep] of walls(p, jar)) if (deep > SLOP) { p.x -= nx * (deep - SLOP); p.y -= ny * (deep - SLOP); }
  }
  for (const p of people) if (p.y < p.r) { p.y = p.r; p.vy = Math.max(0, p.vy); }
}

/* ---------- people ---------- */

let made = 0;
/** An id for someone the data does not name: a group, or one of a crowd too big to list. */
export const nextId = (kind: "group" | "more") => `${kind}-${made}`;
export function makePerson(v: Visitor, width: number, wait: number, level = 0): Person {
  const key = made++ % 8192;
  let h = 2166136261;
  for (const c of `person${v.id}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const pick = (n: number) => { h = Math.imul(h ^ (h >>> 13), 1540483477); h ^= h >>> 15; return ((h >>> 0) % 1000) / 1000 * n; };
  const wears: Wear[] = ["none", "cheeks", "freckles", "tuft", "tuft", "antenna", "ears", "ears", "glasses", "headphones"];
  const eye = pick(1) < 0.2 ? "one" : "pair";
  const x = width * (0.14 + 0.72 * ((key * 0.618034) % 1));
  return {
    id: v.id, key, who: v, level, into: null, x, y: 34, vx: 0, vy: 0, spin: 0, r: 1, size: 1.48 ** level * (level ? 0.96 + pick(0.08) : 0.88 + pick(0.24)), wait, grown: 0,
    bought: !!v.bought, green: v.bought ? 1 : 0, joy: 0,
    exit: "balloon", out: 0, fly: 0, sx: 1, sy: 1, edge: 0, ax: x, ay: 0, free: false, done: false,
    tilt: 0, squash: 0, squashV: 0, squashAt: 0, lookX: 0, lookY: 0, blink: 1 + pick(4),
    tone: pick(1), eye, eyeSize: 0.22 + pick(0.05), lid: pick(1) < 0.25 ? 0.3 : 0, mouth: pick(1) < 0.75, wear: wears[Math.floor(pick(wears.length))],
  };
}

/** Moves the canvas onto a person, so they can be drawn as a circle of radius 1. */
function pose(g: CanvasRenderingContext2D, p: Person) {
  const scale = p.r * ease(clamp(p.grown, 0, 1)) * (1 - p.fly);
  g.save();
  g.translate(p.x, p.y);
  g.rotate(p.squashAt); g.scale(1 - p.squash, 1 + p.squash); g.rotate(p.tilt - p.squashAt);
  g.scale(scale * p.sx, scale * p.sy);
  g.lineCap = g.lineJoin = "round";
  return scale > 0.2;
}
const shade = (p: Person) => (p.tone > 0.66 ? "rgba(255,255,255,.12)" : p.tone < 0.33 ? "rgba(0,0,0,.1)" : "transparent");

/** Whatever sticks out of the circle. Drawn first, so it never covers a neighbour's face. */
export function drawTop(g: CanvasRenderingContext2D, p: Person, look: Look) {
  if (pose(g, p)) {
    if (p.wear === "ears") for (const s of [-1, 1]) {
      const ear = (r: number) => { g.beginPath(); g.arc(s * 0.6, -0.74, r, 0, 7); g.fill(); };
      if (p.edge) { g.fillStyle = look.paper; ear(0.33 + 0.09 * p.edge); }
      g.fillStyle = p.green > 0.9 ? look.sale : look.visitor; ear(0.33);
      g.fillStyle = shade(p); ear(0.33);
    }
    g.strokeStyle = g.fillStyle = look.line; g.lineWidth = 0.1;
    if (p.wear === "tuft") for (const x of [-0.24, 0, 0.24]) {
      g.beginPath(); g.moveTo(x * 0.5, -0.9); g.quadraticCurveTo(x * 0.6, -1.15, x * 1.5, -1.3 + Math.abs(x) * 0.3); g.stroke();
    }
    if (p.wear === "antenna") {
      g.lineWidth = 0.08;
      g.beginPath(); g.moveTo(0, -0.9); g.lineTo(0, -1.24); g.stroke();
      g.beginPath(); g.arc(0, -1.32, 0.12, 0, 7); g.fill();
    }
  }
  g.restore();
}

export function drawPerson(g: CanvasRenderingContext2D, p: Person, held: boolean, look: Look) {
  if (!pose(g, p)) { g.restore(); return; }
  const falling = !p.out && p.vy > 260, joy = p.joy > 0;

  if (p.edge) { // an edge keeps them readable in front of the crowd
    g.fillStyle = look.paper; g.beginPath(); g.arc(0, 0, 0.98 + 0.09 * p.edge, 0, 7); g.fill();
  }
  g.beginPath(); g.arc(0, 0, 0.98, 0, 7); g.clip();
  g.fillStyle = look.visitor; g.fillRect(-1, -1, 2, 2);
  if (p.green > 0) { const top = 1 - 2 * (p.level ? p.green : ease(p.green)); g.fillStyle = look.sale; g.fillRect(-1, top, 2, 2); }
  g.fillStyle = shade(p); g.fillRect(-1, -1, 2, 2);

  if (p.wear === "headphones") {
    g.strokeStyle = g.fillStyle = look.line; g.lineWidth = 0.17;
    g.beginPath(); g.arc(0, 0, 0.92, Math.PI, 0); g.stroke();
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 0.92, 0.05, 0.2, 0.32, 0, 0, 7); g.fill(); }
  }
  if (p.wear === "cheeks" || joy) {
    g.fillStyle = "rgba(255,255,255,.28)";
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 0.56, 0.24, 0.15, 0.1, 0, 0, 7); g.fill(); }
  }

  if (p.wear === "freckles") {
    g.fillStyle = "rgba(255,255,255,.5)";
    for (const [x, y] of [[-0.6, 0.2], [-0.48, 0.3], [-0.66, 0.34], [0.6, 0.2], [0.48, 0.3], [0.66, 0.34]]) { g.beginPath(); g.arc(x, y, 0.035, 0, 7); g.fill(); }
  }

  const surprised = (held || falling || (p.out > 0 && p.exit !== "balloon")) && !joy;
  const size = (p.eye === "one" ? p.eyeSize * 1.5 : p.eyeSize) * (surprised ? 1.12 : 1);
  const y = p.level ? -0.2 : -0.08;
  const shut = p.blink < 0 ? Math.sin(clamp(-p.blink / 0.16, 0, 1) * Math.PI) : 0;
  const lid = surprised || p.out ? shut : Math.max(p.lid, shut);
  for (const s of p.eye === "one" ? [0] : [-1, 1]) {
    const x = s * (p.eyeSize + 0.045);
    if (joy || lid > 0.9) {
      g.strokeStyle = "#fff"; g.lineWidth = 0.09; g.beginPath();
      if (joy) g.arc(x, y + size * 0.4, size * 0.75, Math.PI * 1.1, Math.PI * 1.9); else g.arc(x, y, size * 0.75, 0.3, Math.PI - 0.3);
      g.stroke();
    } else {
      g.save();
      g.beginPath(); g.rect(x - 1, y - size + 2 * size * lid, 2, 2); g.clip();
      g.fillStyle = "#fff"; g.beginPath(); g.arc(x, y, size, 0, 7); g.fill();
      g.fillStyle = INK; g.beginPath(); g.arc(x + p.lookX * size * 0.42, y + p.lookY * size * 0.42, size * (surprised ? 0.4 : 0.54), 0, 7); g.fill();
      g.restore();
    }
    if (p.wear === "glasses") { g.strokeStyle = INK; g.lineWidth = 0.08; g.beginPath(); g.arc(x, y, size + 0.05, 0, 7); g.stroke(); }
  }
  const my = y + size + 0.14;
  if (p.level) {
    g.scale(0.01, 0.01); // canvas can't set type smaller than a pixel, so draw it large and scale down
    g.font = `700 ${p.level === 2 ? 46 : 52}px ${look.font}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff";
    g.fillText((look.sizes ?? SIZES)[p.level], 0, 48, 170);
  } else if (joy) { g.fillStyle = "#fff"; g.beginPath(); g.arc(0, my, 0.2, 0, Math.PI); g.fill(); }
  else if (surprised) { g.fillStyle = INK; g.beginPath(); g.ellipse(0, my + 0.1, 0.09, 0.12, 0, 0, 7); g.fill(); }
  else if (p.mouth || p.bought || p.out) { g.strokeStyle = "#fff"; g.lineWidth = 0.08; g.beginPath(); g.arc(0, my - 0.06, 0.17, 0.35, Math.PI - 0.35); g.stroke(); }
  g.restore();
}

/* ---------- crowds: how many characters of each size ---------- */

export const SIZES = ["1", "10", "100", "1k", "10k", "100k", "1M", "10M"];
export const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);

/** counts[2] is how many characters stand for 100 people, and so on. They always add up to `n`. */
export function countCrowd(n: number, max: number, before: number[] | null): number[] {
  const last = before ? before.reduce((a, c, i) => a + c * 10 ** i, 0) : 0;
  const jump = !before || Math.abs(n - last) > Math.max(12, last * 0.02);
  const counts = jump ? [n] : [...before];
  if (!jump) counts[0] += n - last; // small changes only touch single people, so the crowd stays calm
  const at = (i: number) => counts[i] ?? 0;
  while (at(0) < 4 && counts.length > 1) { // too few single people left: open up a group
    const i = counts.findIndex((c, k) => k > 0 && c > 0);
    if (i < 0) break;
    counts[i]--; counts[i - 1] += 10;
  }
  for (const keep of [10, 0]) // join up from the smallest, first keeping ten of every size, then fewer if it is still too many
    for (let i = keep ? 0 : 1; sum(counts) > max && i < SIZES.length - 1;) {
      if (at(i) < keep + 10) { i++; continue; }
      counts[i] -= 10; counts[i + 1] = at(i + 1) + 1;
    }
  while (counts.length > 1 && !counts[counts.length - 1]) counts.pop();
  while (counts.length > 1 && sum(counts) + 9 <= max * 0.7) { // room again: open up the smallest group
    const i = counts.findIndex((c, k) => k > 0 && c > 0);
    counts[i]--; counts[i - 1] += 10;
    while (counts.length > 1 && !counts[counts.length - 1]) counts.pop();
  }
  return counts;
}

/* ---------- ways to leave: each moves the person, says when it is over, and draws its prop ---------- */

/** 0 before `from`, 1 after `to`, eased in between. */
const phase = (t: number, from: number, to: number) => ease(clamp((t - from) / (to - from), 0, 1));
type Way = {
  step: (p: Person, d: number, jar: Jar) => void;
  under?: (g: CanvasRenderingContext2D, p: Person, look: Look) => void;
  over?: (g: CanvasRenderingContext2D, p: Person, look: Look) => void;
};

export const WAYS: Record<Person["exit"], Way> = {
  // Ten people run together into a bigger one.
  join: {
    step(p) {
      const t = phase(p.out, 0, 0.4), to = p.into!;
      p.free = true; p.fly = phase(p.out, 0.12, 0.42);
      p.x = p.ax + (to.x - p.ax) * t; p.y = p.ay + (to.y - p.ay) * t;
      p.done = p.out > 0.42;
    },
  },
  // Plain and quick, for when lots of people go at once.
  away: { step(p) { p.free = true; p.fly = phase(p.out, 0, 0.3); p.done = p.out > 0.3; } },
  // A balloon fills, lifts them over the rim, and they drift off into the distance.
  balloon: {
    step(p, d, jar) {
      const k = Math.min(1, d * 7), t = p.out - 0.55;
      p.ax += (p.x + Math.sin(p.out * 2.2 + p.key) * 7 - p.ax) * k;
      p.ay += (p.y - (p.r + 30) * (1 - p.fly) - p.ay) * k;
      if (t < 0) return;
      p.free = true; p.edge = Math.min(1, t * 4);
      const rise = 200 * ease(Math.min(1, t / 0.7)) * (1 - p.fly) * d;
      p.y -= rise; p.ay -= rise;
      p.x += Math.cos(p.out * 2.2 + p.key) * 9 * d;
      if (p.y < jar.rim + 34) p.fly = Math.min(1, p.fly + d / 0.9);
      p.done = p.fly >= 1;
    },
    over(g, p, look) {
      const s = phase(p.out, 0, 0.5) * (1 - p.fly);
      if (s <= 0) return;
      const top = p.y - p.r * (1 - p.fly) * 0.95, r = 15 * s;
      g.strokeStyle = look.line; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(p.x, top); g.quadraticCurveTo(p.x, (top + p.ay) / 2, p.ax, p.ay + r * 1.15); g.stroke();
      g.save(); g.translate(p.ax, p.ay); g.rotate((p.ax - p.x) * 0.02);
      g.fillStyle = "#fff";
      g.beginPath(); g.ellipse(0, 0, r, r * 1.15, 0, 0, 7); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(0, r * 1.05); g.lineTo(-3 * s, r * 1.15 + 4 * s); g.lineTo(3 * s, r * 1.15 + 4 * s); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = "#d4d4d8"; g.lineWidth = 2; g.lineCap = "round";
      g.beginPath(); g.arc(0, 0, r * 0.62, 3.5, 4.5); g.stroke();
      g.restore();
    },
  },
  // A saucer arrives over the jar, beams them up and flies off.
  ufo: {
    step(p, d, jar) {
      const roof = jar.rim - 17;
      if (p.out < 0.9) { p.ax = p.x; p.ay = p.y; return; } // ax, ay: where the beam found them
      p.free = true; p.edge = Math.min(1, p.edge + d * 5);
      const trip = 0.7 + (p.ay - roof) / 420, go = phase(p.out, 0.9, 0.9 + trip);
      p.y = p.ay + (roof - p.ay) * go;
      p.x = p.ax + Math.sin(go * Math.PI * 2) * 3;
      p.spin = Math.sin(p.out * 5) * 0.5;
      p.fly = phase(go, 0.6, 1);
      p.done = p.out > 0.9 + trip + 0.9;
    },
    under(g, p, look) {
      if (p.fly >= 1) return;
      const open = phase(p.out, 0.55, 0.85), roof = HEAD - 17, foot = p.y + p.r * (1 - p.fly);
      const wide = (p.r * 1.25 * (1 - p.fly) + 6) * open;
      if (open <= 0) return;
      g.fillStyle = look.line; g.globalAlpha = 0.1;
      g.beginPath(); g.moveTo(p.ax - 9 * open, roof); g.lineTo(p.ax + 9 * open, roof); g.lineTo(p.ax + wide, foot);
      g.ellipse(p.ax, foot, wide, wide * 0.22, 0, 0, Math.PI); g.closePath(); g.fill(); g.globalAlpha = 1;
    },
    over(g, p, look) {
      const trip = 0.7 + (p.ay - HEAD + 17) / 420, end = 0.9 + trip;
      const come = phase(p.out, 0, 0.6), go = phase(p.out, end + 0.15, end + 0.85), s = come * (1 - go);
      if (s <= 0.02) return;
      const side = p.key % 2 ? 1 : -1;
      g.save();
      g.translate(p.ax + side * (46 * (1 - come) - 60 * go), HEAD - 21 - 26 * (1 - come) - 40 * go + Math.sin(p.out * 4) * 1.5);
      g.rotate(side * (0.25 * (1 - come) - 0.3 * go)); g.scale(s, s);
      g.fillStyle = look.paper; g.strokeStyle = look.line; g.lineWidth = 2.5; g.beginPath(); g.arc(0, -3, 13, Math.PI, 0); g.fill(); g.stroke();
      g.fillStyle = look.line; g.beginPath(); g.ellipse(0, 0, 32, 8.5, 0, 0, 7); g.fill();
      g.fillStyle = look.paper;
      for (const x of [-18, 0, 18]) { g.beginPath(); g.arc(x, x ? 0.5 : 2, 2, 0, 7); g.fill(); }
      g.restore();
    },
  },
  // A hole opens behind them and they sink in.
  portal: {
    step(p, d) {
      p.edge = 0;
      p.fly = phase(p.out, 0.45, 1.05);
      if (p.fly > 0) p.tilt += 7 * d;
      if (p.out > 1.0) p.free = true;
      p.done = p.out > 1.4;
    },
    under(g, p) {
      const s = p.r * 1.16 * phase(p.out, 0, 0.35) * (1 - phase(p.out, 1.05, 1.35));
      if (s <= 0) return;
      ["#fff", INK, "#2b2b30", "#45454c"].forEach((c, i) => {
        g.fillStyle = c; g.beginPath(); g.arc(p.x, p.y, Math.max(0, i ? s * (1.02 - i * 0.02 - (i - 1) * 0.27) : s + 2.5 * Math.min(1, s / 9)), 0, 7); g.fill();
      });
    },
  },
  // They close the tab: a cross pops up, gets pressed, and they switch off like an old screen.
  close: {
    step(p) {
      p.spin = 0; p.edge = phase(p.out, 0, 0.2);
      const flat = phase(p.out, 0.75, 0.95), gone = phase(p.out, 0.95, 1.15);
      p.sy = 1 - 0.93 * flat; p.sx = (1 + 0.12 * flat) * (1 - gone);
      if (p.out > 0.95) p.free = true;
      p.done = p.out > 1.16;
    },
    over(g, p, look) {
      const press = phase(p.out, 0.55, 0.65) * (1 - phase(p.out, 0.65, 0.75));
      const s = p.r * 0.36 * phase(p.out, 0, 0.25) * (1 - 0.22 * press) * (1 - phase(p.out, 0.75, 0.88));
      if (s <= 0) return;
      const x = p.x + p.r * 0.72, y = p.y - p.r * 0.72, c = s * 0.38;
      g.fillStyle = look.paper; g.beginPath(); g.arc(x, y, s + 2, 0, 7); g.fill();
      g.fillStyle = look.line; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
      g.strokeStyle = look.paper; g.lineWidth = Math.max(1, s * 0.22); g.lineCap = "round";
      g.beginPath(); g.moveTo(x - c, y - c); g.lineTo(x + c, y + c); g.moveTo(x + c, y - c); g.lineTo(x - c, y + c); g.stroke();
    },
  },
};
