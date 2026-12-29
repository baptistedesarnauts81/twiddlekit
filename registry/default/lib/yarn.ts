/**
 * A ball of wool with a face. It rolls without slipping, and it has no arms: it does everything with the loose end of its own thread.
 * No React in here, only a canvas. To give the thread a new shape, add a kind to `shape` below.
 */
import type { Room, Scout } from "@/registry/default/lib/empty-state";

export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const between = (a: number, b: number) => a + Math.random() * (b - a);

/** A value that glides to where it is sent, and never goes past it. */
export type Soft = { at: number; to: number; speed: number };
export const soft = (at: number): Soft => ({ at, to: at, speed: 0 });
export function glide(s: Soft, dt: number, hurry: number) {
  const off = s.at - s.to, pull = (s.speed + hurry * off) * dt, left = Math.exp(-hurry * dt);
  s.at = s.to + (off + pull) * left;
  s.speed = (s.speed - hurry * pull) * left;
}

type Point = { x: number; y: number };
type Rgb = [number, number, number];
let one: CanvasRenderingContext2D | null = null;
const read = new Map<string, Rgb>();
/** Any CSS colour as red, green and blue. */
function rgb(color: string): Rgb {
  const known = read.get(color);
  if (known) return known;
  one ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!;
  one.fillStyle = "#000"; one.fillStyle = color; one.fillRect(0, 0, 1, 1);
  const [r, g, b] = one.getImageData(0, 0, 1, 1).data;
  read.set(color, [r, g, b]);
  return [r, g, b];
}
/** Lighter (up to 1) or darker (down to -1), and never grey. */
function shade([r, g, b]: Rgb, by: number, alpha = 1) {
  const to = by > 0 ? [225, 238, 255] : [8, 10, 60], t = Math.abs(by);
  return `rgba(${Math.round(r + (to[0] - r) * t)},${Math.round(g + (to[1] - g) * t)},${Math.round(b + (to[2] - b) * t)},${alpha})`;
}
/** The same numbers every time, so it looks the same on every page. */
function dice(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}
const INK = "#171717";

export const R = 26;
export const FAST = 66; // px a second
const WOOL = 3.3; // the radius of the ball, and how thick its thread is
const KNOTS = 30, LOOSE = 46; // points along the loose end, and how long that is
const LINE = 72; // places along the line that it draws
const GONE = 0.44; // seconds to unwind to nothing
type Strand = { points: number[]; tone: number; wide: number };
/** The thread is either loose, or it draws one shape. "?" and "!" have the ball as their dot. */
type Kind = "loose" | "glass" | "?" | "!" | "lift" | "hook" | "point";
export type Yarn = {
  turn: number; lean: Soft; way: 1 | -1;
  /** What the thread is doing, and on which side of the ball. It is wound in before it does something else. */
  kind: Kind; side: 1 | -1;
  /** How much of the shape is drawn, from 0 to 1, and how much thread lies loose, in px. */
  drawn: Soft; loose: Soft; wound: number;
  /** Loose thread first comes out in a line over the floor. Once it is laid down, it is a real thread with weight. */
  laid: boolean;
  /** The line that it draws. It follows the ball a little late, more so near its end. */
  line: Point[]; x: Float64Array; y: Float64Array; vx: Float64Array; vy: Float64Array;
  glass: Soft; off: number; from: Point;
};

/** The windings: a few bundles of threads side by side, each bundle wound another way over the last one. */
const strands: Strand[] = (() => {
  const roll = dice(11), all: Strand[] = [];
  for (let band = 0; band < 11; band++) {
    const z = roll() * 2 - 1, a = roll() * Math.PI * 2, f = Math.sqrt(1 - z * z), n = [f * Math.cos(a), f * Math.sin(a), z];
    const u = Math.abs(n[2]) < 0.9 ? [n[1], -n[0], 0] : [0, n[2], -n[1]], l = Math.hypot(...u); u.forEach((v, i) => (u[i] = v / l));
    const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const count = band < 3 ? 9 : 5 + Math.floor(roll() * 2), middle = band < 3 ? 0 : (roll() - 0.5) * 0.7;
    for (let k = 0; k < count; k++) {
      const d = middle + (k - (count - 1) / 2) * ((WOOL * 0.98) / R) * (1 + roll() * 0.06), round = Math.sqrt(Math.max(0, 1 - d * d));
      if (Math.abs(d) > 0.97) continue;
      const points: number[] = [];
      for (let i = 0; i <= 44; i++) { const t = (i / 44) * Math.PI * 2, c = Math.cos(t) * round, w = Math.sin(t) * round; points.push(u[0] * c + v[0] * w + n[0] * d, u[1] * c + v[1] * w + n[1] * d, u[2] * c + v[2] * w + n[2] * d); }
      all.push({ points, tone: (roll() - 0.5) * 0.16 + band * 0.012 - 0.06, wide: WOOL * (0.94 + roll() * 0.12) });
    }
  }
  return all;
})();
/** Loose fibres that stick out all around. */
const fluff = (() => { const roll = dice(5); return Array.from({ length: 120 }, () => ({ a: roll() * Math.PI * 2, long: 0.6 + roll() ** 2 * 3.4, bend: (roll() - 0.5) * 2.4 })); })();

export function makeYarn(x: number, floor: number): Yarn {
  const own: Yarn = { turn: 0, lean: soft(0), way: -1, kind: "loose", side: -1, drawn: soft(0), loose: soft(LOOSE), wound: LOOSE, laid: true, line: [], x: new Float64Array(KNOTS), y: new Float64Array(KNOTS), vx: new Float64Array(KNOTS), vy: new Float64Array(KNOTS), glass: soft(0), off: 0, from: { x: 0, y: 0 } };
  for (let i = 0; i < KNOTS; i++) { own.x[i] = x - R * 0.7 - i * 1.4; own.y[i] = floor - 6; }
  return own;
}

/** A smooth line through a few places, cut into pieces of the same length. */
function through(places: Point[], count: number) {
  const fine: Point[] = [];
  for (let i = 0; i < places.length - 1; i++) {
    const a = places[Math.max(0, i - 1)], b = places[i], c = places[i + 1], d = places[Math.min(places.length - 1, i + 2)];
    for (let k = 0; k < 12; k++) {
      const t = k / 12, t2 = t * t, t3 = t2 * t;
      const at = (p: number, q: number, r: number, o: number) => 0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - o) * t2 + (3 * q - p - 3 * r + o) * t3);
      fine.push({ x: at(a.x, b.x, c.x, d.x), y: at(a.y, b.y, c.y, d.y) });
    }
  }
  fine.push(places[places.length - 1]);
  const far = [0];
  for (let i = 1; i < fine.length; i++) far.push(far[i - 1] + Math.hypot(fine[i].x - fine[i - 1].x, fine[i].y - fine[i - 1].y));
  const long = far[far.length - 1], points: Point[] = [];
  for (let i = 0, j = 1; i < count; i++) {
    const want = (long * i) / (count - 1);
    while (j < far.length - 1 && far[j] < want) j++;
    const t = clamp((want - far[j - 1]) / Math.max(1e-6, far[j] - far[j - 1]), 0, 1);
    points.push({ x: mix(fine[j - 1].x, fine[j].x, t), y: mix(fine[j - 1].y, fine[j].y, t) });
  }
  return { points, long };
}
const ring = (x: number, y: number, r: number, from: number, to: number, n = 9) => Array.from({ length: n }, (_, i) => { const a = mix(from, to, i / (n - 1)); return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r }; });

/** The button, or the last one there was: it still has to come down from it, and let go of it. */
const ledge = (s: Scout, room: Room) => room.button ?? s.last;
const rise = (s: Scout, room: Room) => { const button = ledge(s, room); return button ? Math.max(0, room.floor - button.top - R + 17) : 0; }; // so its eyes come out above the button
export const middle = (s: Scout, room: Room) => room.floor - R - s.up.at * rise(s, room) + s.gone.at * (R * 2 + 26);
/** Two pokes, from 0 to 1 and back. */
const nudge = (s: Scout) => (s.poke ? Math.sin((1 - s.poke) * Math.PI * 2) ** 2 : 0);

/** What the thread should be doing now. */
function wish(s: Scout, room: Room): [Kind, 1 | -1] {
  const { button } = room, { side } = s;
  switch (s.pose) {
    case "shade": return ["glass", side];
    case "shrug": return ["?", 1];
    case "cheer": return ["!", 1];
    case "peel": return ["lift", side];
    case "hold": case "down": return button ? ["hook", side] : ["loose", side];
    case "point": return button ? ["point", (button.left + button.right) / 2 > s.x ? 1 : -1] : ["loose", side];
    default: return ["loose", side];
  }
}
/** The line that it draws, from the ball to the tip. */
function shape(s: Scout, own: Yarn, room: Room, y: number): Point[] {
  const button = ledge(s, room), x = s.x, { side } = own, top = y - R;
  switch (own.kind) {
    case "glass": {
      // A monocle, with its cord.
      const eye = { x: x + s.lookX.at * 7 + side * 7.6, y: y - 6 + s.lookY.at * 4 }, r = 11.6, from = side > 0 ? 0.6 : Math.PI - 0.6;
      const start = { x: eye.x + Math.cos(from) * r, y: eye.y + Math.sin(from) * r }, root = { x: x + side * R * 0.74, y: y + R * 0.62 };
      const under = { x: start.x - side * Math.sin(0.6) * 7, y: start.y + Math.cos(0.6) * 7 };
      return [root, { x: mix(root.x, under.x, 0.55), y: Math.max(mix(root.y, under.y, 0.5), root.y - 3) + 0.5 }, under, ...ring(eye.x, eye.y, r, from, from - side * Math.PI * 2.04, 17)];
    }
    // Nothing here? The ball is the dot of its question mark.
    case "?": return [{ x, y: top + 3 }, { x, y: top - 4 }, { x: x + 0.4, y: top - 11 }, { x: x + 3.4, y: top - 17.5 }, ...ring(x, top - 31, 11.5, 0.62, -Math.PI - 0.45, 11)];
    // Found it! And of its exclamation mark: the thread goes up, and comes down again right next to itself.
    case "!": {
      const sway = Math.sin(s.time * 4.2) * 1.8, k = clamp((top - 5) / 44, 0.45, 1), at = (h: number, off: number) => ({ x: x + off + sway * (h / 44) ** 2, y: top - h * k }), half = WOOL / 2 + 0.05;
      return [{ x, y: top + 3 }, at(5, 0), at(11, -half * 0.8), at(17, -half), at(24, -half), at(32, -half), at(40, -half), at(43, -half * 0.75), at(44, 0), at(43, half * 0.75), at(40, half), at(32, half), at(24, half), at(17, half), at(12.5, half)];
    }
    case "lift": { const end = side < 0 ? 5 : room.width - 5, up = room.floor - 1 - s.peel.at * 19, root = { x: x + side * R * 0.86, y: y + R * 0.1 }; return [root, { x: mix(root.x, end, 0.45), y: Math.min(root.y, up) - 7 }, { x: end - side * 5, y: up - 7 }, { x: end + side * 1.5, y: up - 1 }, { x: end - side * 2, y: up + 2.5 }]; }
    case "hook": {
      const { left, right, top } = button!, over = clamp(x + side * (R + 6), left + 12, right - 12), down = s.pose === "down";
      return [{ x: x + side * R * 0.7, y: y + R * 0.2 }, { x: over - side * 6, y: Math.min(y + R * 0.25, top - 1.5) }, { x: over, y: top - 3.5 }, { x: over + side * 4.5, y: top + 2 }, { x: over + side * 5, y: top + (down ? 10 + 4 * nudge(s) : 8) }];
    }
    case "loose": { const low = room.floor - WOOL / 2, from = x + own.way * R * 0.8, at = (h: number, up: number) => ({ x: from + own.way * h, y: low - up }); return [{ x: from, y: y + R * 0.6 }, at(3.5, 3.5), at(9, 0.3), at(17, 0), at(26, 0), at(33.5, 0.5), at(38.5, 3.4), at(40.6, 8.5), at(40.4, 13.5)]; }
    default: {
      const edge = side > 0 ? button!.left : button!.right, at = mix(y - 2, (button!.top + button!.bottom) / 2, 0.5), tip = edge - side * (6 - 4.5 * nudge(s));
      return [{ x: x + side * R * 0.8, y: y + 1 }, { x: x + side * (R + 3), y: at - 7 }, { x: mix(x + side * R, tip, 0.62), y: at - 6 }, { x: tip, y: at }];
    }
  }
}
/** Where the loose end comes out of the ball. */
const rootOf = (s: Scout, own: Yarn, y: number) => ({ x: s.x + own.way * R * 0.8, y: y + R * 0.6 });

/** Thread that comes out has to come off the ball, so the ball turns with it. */
function spin(own: Yarn, out: number) { own.turn += (own.side * (out - own.wound)) / R; own.wound = out; }
/** Someone pulls the thread: the ball spins on the spot and gets smaller until there is nothing left of it. */
const left = (own: Yarn) => Math.sqrt(Math.max(0, 1 - (own.off / GONE) ** 1.6));

export function stepYarn(s: Scout, own: Yarn, room: Room, dt: number) {
  if (s.doing === "leave") {
    // First whatever the thread was doing is wound in, and then somebody pulls it.
    const { button } = room, wound = own.kind === "loose" && own.laid ? own.loose : own.drawn;
    if (!own.off) own.from = { x: middle(s, room), y: s.up.at > 0.35 && button ? button.top : room.floor };
    if (own.off || wound.at < 0.02) {
      if (!own.off) own.way = button && Math.abs(s.x - (button.left + button.right) / 2) > 4 ? (s.x < (button.left + button.right) / 2 ? -1 : 1) : own.side;
      own.off += dt; own.turn += (own.way * dt * 9 * Math.min(1, own.off * 6)) / Math.max(0.25, left(own));
      return;
    }
  } else own.off = 0;
  const y = middle(s, room);
  // Rolling without slipping: one full turn for each 163 px.
  own.turn += (s.pace * dt) / R;
  // The face is the heavy side: it hangs at the bottom and swings when the ball speeds up or slows down.
  own.lean.to = clamp(s.pace / FAST, -1.6, 1.6) * 0.16; glide(own.lean, dt, 6);

  // One thing at a time: the thread is wound in before it comes out again for something else.
  // Also when the ball turns around: it rolls over its own thread, and picks it up.
  const leaving = s.doing === "leave", [kind, side] = wish(s, room), behind = -Math.sign(s.pace), same = !leaving && kind === own.kind && (kind === "loose" ? Math.abs(s.pace) < 8 || own.way === behind : side === own.side), { drawn, loose, line } = own, quick = leaving ? 42 : s.doing === "hide" ? 24 : 17;
  if (own.kind === "loose" && own.laid) { loose.to = same ? Math.max(loose.at, LOOSE) : -LOOSE * 0.12; glide(loose, dt, same ? 10 : quick); } else { drawn.to = same ? 1.02 : -0.12; glide(drawn, dt, same ? 11 : quick); }
  if (!same && !leaving && (own.kind === "loose" && own.laid ? loose.at < 0.5 : drawn.at < 0.01)) {
    own.kind = kind; own.side = side; own.laid = false; line.length = 0;
    Object.assign(drawn, soft(0));
    if (kind === "loose") {
      // It comes out on the side with nothing in the way.
      const { button } = room, need = R + 44;
      if (behind) own.way = behind as 1 | -1;
      else if (s.x < need) own.way = 1; else if (s.x > room.width - need) own.way = -1;
      else if (button) own.way = s.x < (button.left + button.right) / 2 ? -1 : 1;
    }
  }
  own.glass.to = own.kind === "glass" && same && drawn.at > 0.86 ? 1 : 0; glide(own.glass, dt, 10);

  if (own.kind !== "loose" || !own.laid) {
    const { points, long } = through(shape(s, own, room, y), LINE), on = clamp(drawn.at, 0, 1);
    points.forEach((to, i) => {
      if (!line[i] || on < 0.02) { line[i] = to; return; }
      const near = 1 - Math.exp(-dt * mix(120, own.kind === "glass" ? 60 : 26, i / LINE));
      line[i].x = mix(line[i].x, to.x, near); line[i].y = mix(line[i].y, to.y, near);
    });
    for (let i = 0; i < KNOTS; i++) { const at = (on * (LINE - 1) * i) / (KNOTS - 1), k = Math.min(LINE - 2, Math.floor(at)); const px = mix(line[k].x, line[k + 1].x, at - k), py = mix(line[k].y, line[k + 1].y, at - k); own.vx[i] = (px - own.x[i]) / dt; own.vy[i] = (py - own.y[i]) / dt; own.x[i] = px; own.y[i] = py; }
    spin(own, long * on);
    if (own.kind === "loose" && on === 1) { own.laid = true; let all = 0; for (let i = 1; i < KNOTS; i++) all += Math.hypot(own.x[i] - own.x[i - 1], own.y[i] - own.y[i - 1]); Object.assign(loose, soft(all)); own.wound = all; own.vx.fill(s.pace); own.vy.fill(0); }
    return;
  }
  spin(own, Math.max(0, loose.at));

  // The loose end: thirty points with weight, held together by the thread between them.
  const { x: px, y: py, vx, vy } = own, n = 3, h = dt / n, piece = Math.max(0.01, loose.at) / (KNOTS - 1), root = rootOf(s, own, y);
  for (let k = 0; k < n; k++) {
    const oldX = Float64Array.from(px), oldY = Float64Array.from(py);
    for (let i = 0; i < KNOTS; i++) {
      const air = Math.exp((s.pace ? -3.2 : -10.2) * h);
      vx[i] *= air; vy[i] = (vy[i] + 900 * h) * air;
      px[i] += vx[i] * h; py[i] += vy[i] * h;
    }
    const low = room.floor - WOOL / 2 + s.gone.at * 200;
    for (let pass = 0; pass < 14; pass++) {
      px[0] = root.x; py[0] = root.y;
      for (let i = 1; i < KNOTS; i++) {
        const dx = px[i] - px[i - 1], dy = py[i] - py[i - 1], d = Math.hypot(dx, dy) || 1e-6, off = (d - piece) / d, a = i === 1 ? 0 : 0.5, b = 1 - a;
        px[i - 1] += dx * off * a; py[i - 1] += dy * off * a; px[i] -= dx * off * b; py[i] -= dy * off * b;
      }
      // Wool doesn't fold sharply.
      for (let i = 2; i < KNOTS; i++) {
        const dx = px[i] - px[i - 2], dy = py[i] - py[i - 2], d = Math.hypot(dx, dy) || 1e-6, least = piece * 1.86;
        if (d < least) { const off = ((d - least) / d) * 0.25; px[i - 2] += dx * off; py[i - 2] += dy * off; px[i] -= dx * off; py[i] -= dy * off; }
      }
      // It was wound up for a long time, so its end still curls.
      for (let i = KNOTS - 11; i < KNOTS; i++) {
        const a = own.way * 0.3 * ((i - KNOTS + 12) / 11), c = Math.cos(a), n = Math.sin(a), dx = px[i - 1] - px[i - 2], dy = py[i - 1] - py[i - 2], k = 0.16;
        const ox = (px[i - 1] + dx * c + dy * n - px[i]) * k, oy = (py[i - 1] - dx * n + dy * c - py[i]) * k;
        px[i] += ox; py[i] += oy; px[i - 1] -= ox; py[i - 1] -= oy;
      }
      for (let i = 1; i < KNOTS; i++) { if (py[i] > low) py[i] = low; px[i] = clamp(px[i], 3, room.width - 3); }
    }
    for (let i = 0; i < KNOTS; i++) {
      vx[i] = (px[i] - oldX[i]) / h; vy[i] = (py[i] - oldY[i]) / h;
      if (py[i] >= low - 0.01) vx[i] *= Math.exp(-26 * h); // it drags over the floor
      if (!s.pace && Math.hypot(vx[i], vy[i]) < 9) vx[i] = vy[i] = 0;
    }
  }
}

function thread(g: CanvasRenderingContext2D, x: ArrayLike<number>, y: ArrayLike<number>, base: Rgb, from = 0, over = 0) {
  const line = () => { g.beginPath(); g.moveTo(x[from], y[from]); for (let i = from + 1; i < x.length - 1; i++) g.quadraticCurveTo(x[i], y[i], (x[i] + x[i + 1]) / 2, (y[i] + y[i + 1]) / 2); g.lineTo(x[x.length - 1], y[x.length - 1]); };
  g.lineCap = "round"; g.lineJoin = "round";
  line(); g.lineWidth = WOOL + 0.5 + over * 0.7; g.strokeStyle = shade(base, -0.24 - over * 0.3); g.stroke();
  line(); g.lineWidth = WOOL - 0.5; g.strokeStyle = shade(base, 0.06 + over * 0.16); g.stroke();
  twist(g, x, y, shade(base, 0.42, 0.75), from);
  // The end comes undone.
  const n = x.length - 1, a = Math.atan2(y[n] - y[n - 2], x[n] - x[n - 2]);
  g.beginPath();
  for (const turn of [-0.55, -0.1, 0.45]) { g.moveTo(x[n], y[n]); g.quadraticCurveTo(x[n] + Math.cos(a + turn * 0.4) * 2.4, y[n] + Math.sin(a + turn * 0.4) * 2.4, x[n] + Math.cos(a + turn) * 4.4, y[n] + Math.sin(a + turn) * 4.4); }
  g.lineWidth = 0.8; g.strokeStyle = shade(base, 0.12); g.stroke();
}
/** Two plies turned around each other: short slanted marks all along the thread. */
function twist(g: CanvasRenderingContext2D, x: ArrayLike<number>, y: ArrayLike<number>, color: string, from = 0) {
  g.beginPath();
  let left = 1;
  for (let i = from + 1; i < x.length; i++) {
    const dx = x[i] - x[i - 1], dy = y[i] - y[i - 1], d = Math.hypot(dx, dy);
    if (!d) continue;
    for (; left < d; left += 2.5) { const cx = x[i - 1] + (dx * left) / d, cy = y[i - 1] + (dy * left) / d, ux = dx / d, uy = dy / d; g.moveTo(cx - ux * 0.95 + uy * 0.95, cy - uy * 0.95 - ux * 0.95); g.lineTo(cx + ux * 0.95 - uy * 0.95, cy + uy * 0.95 + ux * 0.95); }
    left -= d;
  }
  g.lineWidth = 0.75; g.lineCap = "round"; g.strokeStyle = color; g.stroke();
}

const X = new Float64Array(45), Y = new Float64Array(45);
function wool(g: CanvasRenderingContext2D, turn: number, yaw: number, pitch: number, base: Rgb) {
  const c = Math.cos(turn), n = Math.sin(turn), cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  g.beginPath(); g.arc(0, 0, R - 0.6, 0, 7); g.fillStyle = shade(base, -0.42); g.fill();
  g.lineCap = "butt"; g.lineJoin = "round";
  for (const { points, tone, wide } of strands) {
    // Only the part of the thread on this side of the ball, as one or two pieces.
    let m = 0, total = 0;
    const flush = () => {
      if (m > 1) {
        const line = () => { g.beginPath(); g.moveTo(X[0], Y[0]); for (let i = 1; i < m; i++) g.lineTo(X[i], Y[i]); };
        line(); g.lineWidth = wide + 0.7; g.strokeStyle = shade(base, -0.36); g.stroke();
        line(); g.lineWidth = wide - 0.6; g.strokeStyle = shade(base, tone + 0.02); g.stroke();
        twist(g, X.subarray(0, m), Y.subarray(0, m), shade(base, 0.34 + tone, 0.6));
      }
      m = 0;
    };
    for (let i = 0; i < points.length && total < 45; i += 3, total++) {
      const a = points[i] * c - points[i + 1] * n, b = points[i] * n + points[i + 1] * c, z = points[i + 2];
      const x1 = a * cy + z * sy, z1 = z * cy - a * sy, y1 = b * cp - z1 * sp, z2 = b * sp + z1 * cp;
      if (z2 < -0.06) { flush(); continue; }
      X[m] = x1 * (R - 1.4); Y[m] = y1 * (R - 1.4); m++;
    }
    flush();
  }
  // Round: light from the top left, and its own shadow at the bottom.
  g.save(); g.beginPath(); g.arc(0, 0, R + 0.6, 0, 7); g.clip();
  const light = g.createRadialGradient(-R * 0.35, -R * 0.45, R * 0.1, -R * 0.1, -R * 0.15, R * 1.25);
  light.addColorStop(0, "rgba(255,255,255,.2)"); light.addColorStop(0.42, "rgba(255,255,255,0)"); light.addColorStop(0.7, shade(base, -1, 0.1)); light.addColorStop(1, shade(base, -1, 0.5));
  g.fillStyle = light; g.fillRect(-R - 1, -R - 1, R * 2 + 2, R * 2 + 2); g.restore();
  g.beginPath();
  for (const f of fluff) { const a = f.a + turn, x = Math.cos(a) * (R - 1), y = Math.sin(a) * (R - 1), e = a + f.bend; g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * f.long * 0.7, y + Math.sin(a) * f.long * 0.7, x + Math.cos(e) * f.long * 1.3, y + Math.sin(e) * f.long * 1.3); }
  g.lineWidth = 0.45; g.strokeStyle = shade(base, 0.05, 0.7); g.stroke();
}

export function drawYarn(g: CanvasRenderingContext2D, s: Scout, own: Yarn, room: Room, color: string, front: boolean) {
  const base = rgb(color), y = middle(s, room), { button } = room;
  if (own.off > 0) {
    if (front) return;
    const size = left(own), r = R * size, low = own.from.y - WOOL / 2 - 0.2, still = clamp(own.off / 0.16, 0, 1), far = 14 + 2600 * own.off ** 1.6, near = own.off > GONE ? 2800 * (own.off - GONE) : 0, n = 40, tx: number[] = [], ty: number[] = [];
    for (let i = 0; i <= n; i++) { const d = near + ((far - near) * i) / n; tx.push(s.x + own.way * d); ty.push(low - Math.abs(Math.sin(d * 0.05 - own.off * 30)) * 2.4 * Math.max(0, 1 - own.off * 2) * Math.min(1, d / 30)); }
    if (far > near) thread(g, tx, ty, base);
    if (size > 0.05) { g.save(); g.translate(s.x, mix(own.from.x, own.from.y - r, still * still * (3 - 2 * still))); g.scale(size, size); wool(g, own.turn, 0, 0, base); face(g, s, own, base); g.restore(); }
    return;
  }
  if (front) {
    // The part of the thread that hangs over the edge of the button.
    if (!button || own.kind !== "hook") return;
    let from = -1;
    for (let i = 4; i < KNOTS; i++) if (own.y[i] < button.top + 0.5) from = i;
    if (from > 0 && from < KNOTS - 1) thread(g, own.x, own.y, base, from);
    return;
  }
  const out = own.kind === "loose" && own.laid ? own.loose.at > 1.5 : own.drawn.at > 0.015, behind = own.kind === "loose" || own.kind === "?" || own.kind === "!" || own.kind === "hook";
  if (out && behind) thread(g, own.x, own.y, base);
  g.save(); g.translate(s.x, y);
  const flat = 0.07 * s.low.at + 0.05 * s.sit.at;
  g.translate(0, R * flat); g.scale(1 + flat, 1 - flat);
  wool(g, own.turn, s.lookX.at * 0.35, -s.lookY.at * 0.25, base);
  face(g, s, own, base);
  g.restore();
  if (out && !behind) thread(g, own.x, own.y, base, 0, own.kind === "glass" ? 1 : 0);
}

function face(g: CanvasRenderingContext2D, s: Scout, own: Yarn, base: Rgb) {
  g.save(); g.rotate(own.lean.at + (s.tilt.at * Math.PI) / 180);
  const fx = s.lookX.at * 6.5, fy = s.lookY.at * 4 - 5;
  const shut = s.blink < 0 ? Math.sin(clamp(-s.blink / 0.16, 0, 1) * Math.PI) : 0, lid = Math.max(shut, s.lid.at);
  for (const side of [-s.side, s.side]) {
    // Behind the looking glass, an eye is bigger.
    const big = side === s.side ? 1 + 0.42 * own.glass.at : 1;
    g.save(); g.translate(fx + side * 7.6, fy); g.scale(big, big); g.translate(-fx - side * 7.6, -fy);
    const x = fx + side * 7.6 * (1 - 0.1 * Math.abs(s.lookX.at)), wide = 6.4 * (1 - 0.12 * Math.max(0, side * s.lookX.at));
    // A hollow between the threads, with the eye in it.
    g.beginPath(); g.ellipse(x, fy + 0.6, wide + 1.5, 7.9, 0, 0, 7); g.fillStyle = shade(base, -0.62, 0.55); g.fill();
    g.save(); g.beginPath(); g.ellipse(x, fy, wide, 6.6, 0, 0, 7); g.clip();
    g.fillStyle = "#fff"; g.fillRect(x - 9, fy - 9, 18, 18);
    const px = x + s.lookX.at * 2.3, py = fy + s.lookY.at * 2.5;
    g.beginPath(); g.arc(px, py, 3.7, 0, 7); g.fillStyle = INK; g.fill();
    g.beginPath(); g.arc(px - 1.2, py - 1.4, 1.1, 0, 7); g.fillStyle = "#fff"; g.fill();
    // Its eyelids are threads too.
    if (lid > 0.02) {
      const edge = fy - 7 + 14 * lid;
      for (let k = 5; k >= 0; k--) { const ly = edge - k * (WOOL - 0.3) - WOOL / 2, bow = 1.5; g.beginPath(); g.moveTo(x - 9, ly - bow); g.quadraticCurveTo(x, ly + bow, x + 9, ly - bow); g.lineWidth = WOOL + 0.5; g.strokeStyle = shade(base, -0.36); g.stroke(); g.lineWidth = WOOL - 0.7; g.strokeStyle = shade(base, 0.04); g.stroke(); }
    }
    g.restore(); g.restore();
  }
  // The mouth is one stitch.
  const my = fy + 11.5, bend = s.smile.at * 3.6, w = 4.2;
  g.lineCap = "round";
  g.beginPath(); g.moveTo(fx - w, my); g.quadraticCurveTo(fx, my + bend * 1.4, fx + w, my); g.lineWidth = 3.4; g.strokeStyle = shade(base, -0.62, 0.45); g.stroke(); g.lineWidth = 1.9; g.strokeStyle = "#fff"; g.stroke();
  g.restore();
}
