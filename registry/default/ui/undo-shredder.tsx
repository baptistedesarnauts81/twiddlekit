"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, type ClassNames } from "@/registry/default/lib/twiddlekit";

/* ---------- the paper ---------- */

const STRIP = 9; // width of a strip, in px
const LIP = 6; // a sheet waits this far above the slot
const CATCH = 90; // how far beside the slot a sheet is still caught
const FLOOR = 170; // px a strip falls before it is out of sight
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const between = (min: number, max: number) => min + Math.random() * (max - min);

function make(css: string, ...children: Node[]) {
  const element = document.createElement("div");
  element.style.cssText = css;
  element.append(...children);
  return element;
}

type Strip = {
  pieces: HTMLElement[]; box: HTMLElement; x: number;
  /** How it hangs by itself: an angle, and how much it curls towards its end. */
  lean: number; curl: number;
  /** How far it swings from there, and how fast. */
  swing: number; speed: number;
  wait: number; dx: number; dy: number; fall: number; drift: number; spin: number; turn: number;
  /** Which part of the undo time is left when it lets go, and whether it did. */
  until: number; loose: boolean;
};
type Mode = "held" | "arriving" | "cutting" | "hanging" | "falling" | "rising" | "leaving" | "gone";
type Machine = {
  /** The sheet in the slot right now. Others wait above it. */
  busy: Paper | null;
  home: (id: string) => HTMLElement | undefined;
  undoFor: () => number;
  changed: (paper: Paper) => void;
};

/**
 * A copy of a sheet, from the moment it leaves its place. Above the slot it is whole, below it is in strips.
 * Its position is that of the middle of its bottom edge, measured from the middle of the slot.
 */
class Paper {
  mode: Mode = "held";
  readonly width: number;
  readonly height: number;
  /** Where along the slot it goes in, from the middle. */
  at = 0;
  /** What the outside world already knows. */
  sent = false;
  undone = false;
  told = false;
  private x: number;
  private y: number;
  private tilt = 0;
  private pull = { x: 0, y: 0 };
  private caught = false;
  private cut = 0; // px that went through the blades, from the bottom
  private strips: Strip[] = [];
  private time = 0; // seconds in this mode
  private start = { x: 0, y: 0, tilt: 0 };
  private reach: number; // how far from the middle it still fits through the slot
  // The time left to undo, in ms, counted since the last pause.
  private left = 0;
  private since = 0;
  private paused = false;
  private timer?: ReturnType<typeof setTimeout>;
  private frame = 0;
  private last = 0;
  private root: HTMLElement;
  private above: HTMLElement;
  private below: HTMLElement;
  private whole: HTMLElement;
  private cuts: HTMLElement;

  constructor(readonly id: string, source: HTMLElement, layer: HTMLElement, private machine: Machine, private calm: boolean) {
    const copy = source.cloneNode(true) as HTMLElement;
    for (const element of [copy, ...copy.querySelectorAll<HTMLElement>("[id], [name]")]) { element.removeAttribute("id"); element.removeAttribute("name"); }
    copy.style.margin = "0"; copy.style.width = copy.style.height = "100%";
    this.width = source.offsetWidth; this.height = source.offsetHeight;
    const box = source.getBoundingClientRect(), slot = layer.getBoundingClientRect();
    this.x = box.left + box.width / 2 - slot.left; this.y = box.bottom - slot.top;
    this.start = { x: this.x, y: this.y, tilt: 0 }; // where the hand takes it from
    this.reach = Math.max(0, ((layer.parentElement?.offsetWidth ?? 0) - this.width) / 2);

    const { width, height } = this, all = `position:absolute;width:${width}px;height:${height}px;`;
    this.cuts = make(`position:absolute;inset:auto 0 0 0;height:0;background:repeating-linear-gradient(90deg,transparent 0 ${STRIP - 1}px,var(--background) ${STRIP - 1}px ${STRIP}px);opacity:.9`);
    this.whole = make(`${all}left:${-width / 2}px;top:0;overflow:hidden;border-radius:${getComputedStyle(source).borderRadius};will-change:transform`, copy.cloneNode(true), this.cuts);
    this.above = make("position:absolute;left:0;top:0;width:0;height:0", this.whole);
    this.below = make("position:absolute;left:0;top:0;width:0;height:0;clip-path:inset(0 -200vw -200vh -200vw)");
    this.root = make("position:absolute;left:0;top:0;pointer-events:none", this.below, this.above);
    this.root.inert = true;

    const count = Math.round(width / STRIP), wide = width / count, rows = clamp(Math.round(height / 34), 2, 6), tall = height / rows;
    for (let i = 0; i < count; i++) {
      const pieces = Array.from({ length: rows }, (_, k) => {
        const inside = make(`${all}left:${-i * wide}px;top:${-k * tall}px`, copy.cloneNode(true));
        return make(`position:absolute;left:0;top:0;width:${wide - 1}px;height:${tall + 1.4}px;overflow:hidden;visibility:hidden`, inside);
      });
      const curl = between(-0.34, 0.34);
      // The more it curls, the less light it catches.
      pieces.forEach((piece) => piece.append(make(`position:absolute;inset:0;background:#000;opacity:${(0.02 + Math.abs(curl) * 0.22).toFixed(3)}`)));
      const box = make(`position:absolute;left:${-width / 2 + i * wide}px;top:0`, ...pieces);
      this.below.append(box);
      this.strips.push({
        pieces, box, x: -width / 2 + (i + 0.5) * wide, lean: ((i + 0.5) / count - 0.5) * 0.12 + between(-0.03, 0.03), curl,
        swing: 0, speed: 0, wait: between(0, 0.42), dx: 0, dy: 0, fall: 0, drift: between(-34, 34), spin: 0, turn: between(-1.1, 1.1),
        until: (i / count) * 0.94, loose: false, // from right to left, like a bar that runs out
      });
    }
    layer.append(this.root);
    this.draw();
  }

  private go(mode: Mode) {
    if (this.mode === mode) return;
    this.mode = mode; this.time = 0; this.start = { x: this.x, y: this.y, tilt: this.tilt };
    if (mode === "hanging" || mode === "gone" || mode === "leaving") { if (this.machine.busy === this) this.machine.busy = null; }
    clearTimeout(this.timer); this.since = 0;
    if (mode === "hanging") { this.left = this.machine.undoFor(); this.count(); }
    if (mode === "gone") this.stop();
    this.machine.changed(this);
    this.wake();
  }

  /** Lets the time to undo run. The strips are the clock, but the end doesn't wait for a frame: tabs in the background have none. */
  private count() {
    if (this.paused || this.mode !== "hanging") return;
    this.since = performance.now();
    if (Number.isFinite(this.left)) this.timer = setTimeout(() => this.drop(), this.left);
  }
  /** The time stands still, and with it the strips. */
  pause(paused: boolean) {
    if (paused === this.paused) return;
    this.paused = paused;
    if (this.since) { this.left -= performance.now() - this.since; this.since = 0; clearTimeout(this.timer); }
    this.count(); this.wake();
  }
  /** From 1, all the time is left, to 0. */
  private share() {
    const all = this.machine.undoFor();
    return Number.isFinite(all) ? (this.left - (this.since ? performance.now() - this.since : 0)) / Math.max(1, all) : 1;
  }

  private near() { return Math.abs(this.x) < this.reach + CATCH; }
  /** Follows the pointer, which has moved this much since it took hold. */
  hold(x: number, y: number) { this.pull = { x, y }; this.wake(); }
  letGo() {
    if (this.mode !== "held") return;
    if (this.caught ? this.y > (this.sent ? this.height * 0.72 : Math.min(22, this.height * 0.35)) : this.y > -50 && this.y < 30 && this.near()) { if (!this.caught) this.at = clamp(this.x, -this.reach, this.reach); this.go("arriving"); }
    else this.go(this.caught ? "rising" : "leaving");
  }
  /** Takes hold of the strips, to pull the sheet back out of the slot. */
  grab() {
    if (this.mode !== "hanging" || this.calm || (this.machine.busy && this.machine.busy !== this)) return false;
    this.machine.busy = this; this.pull = { x: 0, y: 0 };
    this.go("held");
    return true;
  }
  shred() {
    this.at = clamp(this.x, -this.reach, this.reach);
    this.go("arriving");
    if (!this.calm) return;
    Object.assign(this, { x: this.at, y: this.height, cut: this.height, caught: true, tilt: 0 });
    this.go("hanging");
  }
  drop() { if (this.mode === "hanging") this.go(this.calm ? "gone" : "falling"); }
  undo() { if (this.mode === "hanging" || this.mode === "held") this.go(this.calm ? "gone" : "rising"); }
  /** The pointer went through the strips. */
  brush(from: number, to: number, y: number, speed: number) {
    if (this.mode !== "hanging" || this.calm) return;
    const most = 0.42 * this.pace(); // they never swing out further than about 25 degrees
    for (const strip of this.strips) {
      const at = this.x + strip.x + Math.sin(strip.lean + strip.swing) * y;
      if ((from - at) * (to - at) < 0) strip.speed = clamp(strip.speed + most * Math.tanh(speed / 700), -most, most);
    }
    this.wake();
  }
  stop() { clearTimeout(this.timer); cancelAnimationFrame(this.frame); this.frame = 0; this.root.remove(); }

  private wake() {
    if (this.frame || this.mode === "gone") return;
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = clamp((now - this.last) / 1000, 0.001, 0.034);
      this.last = now;
      const more = this.step(dt);
      if (this.mode === "gone") return;
      this.draw();
      this.frame = more ? requestAnimationFrame(loop) : 0;
    };
    this.frame = requestAnimationFrame(loop);
  }

  /** Moves everything on. Returns false when nothing moves any more. */
  private step(dt: number) {
    const { height, machine } = this;
    this.time += dt;
    let more = true;
    if (this.mode === "held") {
      const free = !machine.busy || machine.busy === this;
      let x = this.start.x + this.pull.x, y = this.start.y + this.pull.y;
      if (this.sent && this.caught) y = Math.min(y, height - 0.5); // pulled back up, it can't go further down than it was
      if (this.caught) { if (y < -LIP * 2 && !this.scattered()) { this.caught = false; if (machine.busy === this) machine.busy = null; } }
      else if (free && this.y > -LIP && this.y < 40 && this.near()) { this.caught = true; machine.busy = this; this.at = clamp(this.x, -this.reach, this.reach); }
      if (this.caught) { x = this.at; if (this.scattered()) y = Math.max(y, LIP); } // not whole yet
      else if (Math.abs(x) < this.reach + CATCH) y = Math.min(y, -LIP / 2 + (free ? 9 : 0)); // the slot is in the way
      const near = 1 - Math.exp(-dt * 26);
      this.tilt += (clamp((x - this.x) * 0.22, -7, 7) * (this.caught ? 0 : 1) - this.tilt) * near;
      this.x += (x - this.x) * near; this.y += (y - this.y) * near;
      if (this.caught && this.y >= height) this.go("cutting");
      more = Math.abs(x - this.x) + Math.abs(y - this.y) > 0.05 || Math.abs(this.tilt) > 0.02;
    } else if (this.mode === "arriving") {
      // From wherever it is to just above the slot. A sheet that is already in goes on.
      const t = this.start.y > 0 ? 1 : clamp(this.time / 0.55, 0, 1), k = ease(t);
      this.x = this.start.x + (this.at - this.start.x) * k; this.tilt = this.start.tilt * (1 - k);
      if (this.start.y <= 0) this.y = this.start.y + (-LIP - this.start.y) * k;
      if (t === 1 && (!machine.busy || machine.busy === this)) { machine.busy = this; this.caught = true; this.go("cutting"); }
    } else if (this.mode === "cutting") {
      const speed = height / clamp(height / 190, 0.95, 1.7);
      this.x = this.at + (this.x - this.at) * Math.exp(-dt * 20); this.tilt *= Math.exp(-dt * 20);
      this.y = Math.min(height, this.y + speed * dt * Math.min(1, 0.25 + this.time * 4));
      if (this.y >= height) this.go("hanging");
    } else if (this.mode === "rising") {
      if (this.scattered(12)) this.time = 0; // first the strips that fell come back
      const t = clamp(this.time / clamp(this.start.y / 210, 0.35, 0.95), 0, 1);
      this.y = this.start.y + (-LIP - this.start.y) * ease(t);
      this.x = this.at + (this.x - this.at) * Math.exp(-dt * 20);
      if (t === 1) this.go("leaving");
    } else if (this.mode === "leaving") {
      this.caught = false;
      const place = machine.home(this.id), t = clamp(this.time / 0.6, 0, 1), k = ease(t);
      const box = place?.getBoundingClientRect(), slot = this.root.getBoundingClientRect();
      const to = box ? { x: box.left + box.width / 2 - slot.left, y: box.bottom - slot.top } : this.start;
      this.x = this.start.x + (to.x - this.start.x) * k; this.y = this.start.y + (to.y - this.start.y) * k; this.tilt = this.start.tilt * (1 - k);
      this.cuts.style.opacity = String(0.9 * (1 - t)); // the cuts close
      if (!box) this.whole.style.opacity = String(1 - t);
      if (t === 1) this.go("gone");
    }
    if (this.caught) this.cut = Math.max(this.cut, clamp(this.y, 0, height));
    return this.swing(dt) || (more && this.mode !== "hanging");
  }

  /** True while strips that fell are still on their way back. */
  private scattered(far = 1) { return this.strips.some((strip) => strip.dy > far); }

  /** Long strips swing slower than short ones. */
  private pace() { return Math.sqrt(2600 / clamp(this.y, 40, this.height)); }

  private swing(dt: number) {
    if (this.y <= 0) return false;
    const pace = this.pace();
    const cutting = this.mode === "cutting" || (this.mode === "held" && this.caught);
    const back = this.mode === "rising" || (this.mode === "held" && this.sent) || cutting;
    const share = this.mode === "hanging" ? this.share() : 1;
    let moving = false, left = 0;
    for (const strip of this.strips) {
      if (cutting) strip.speed += between(-1, 1) * 11 * dt; // the blades make them shiver
      strip.speed += (-pace * pace * strip.swing - 0.36 * pace * strip.speed) * dt;
      strip.swing = clamp(strip.swing + strip.speed * dt, -0.7, 0.7);
      if (Math.abs(strip.swing) > 0.002 || Math.abs(strip.speed) > 0.01) moving = true;
      if (back) {
        // The film runs backwards: up from the floor, slower and slower.
        const stay = strip.dy < 0.3 ? 0 : Math.exp(-dt * 9);
        strip.dy *= stay; strip.dx *= stay; strip.spin *= stay; strip.fall = 0; strip.loose = false;
      } else if (this.mode === "falling") {
        if (!strip.loose && (strip.wait -= dt) <= 0) strip.loose = true;
        if (strip.dy < FLOOR) left++;
      } else if (this.mode === "hanging" && share < strip.until) strip.loose = true;
      if (strip.loose && this.calm) strip.dy = FLOOR;
      if (strip.loose && strip.dy < FLOOR) {
        // Paper is light: it soon falls no faster.
        strip.fall += (900 - 3 * strip.fall) * dt;
        strip.dy += strip.fall * dt; strip.dx += strip.drift * dt; strip.spin += strip.turn * dt;
        moving = true;
      }
      strip.box.style.opacity = String(1 - clamp((strip.dy - 40) / (FLOOR - 40), 0, 1));
    }
    if (this.mode === "falling" && !left) this.go("gone");
    return moving || this.mode === "falling" || (this.mode === "hanging" && this.since > 0) || (back && this.scattered());
  }

  private draw() {
    const { height, y } = this;
    this.whole.style.transform = `translate(${this.x}px, ${y - height}px) rotate(${this.tilt}deg)`;
    this.above.style.clipPath = this.caught ? "inset(-200vh -200vw 0 -200vw)" : "none";
    this.whole.style.boxShadow = this.caught ? "none" : "0 10px 28px rgb(0 0 0 / .14)";
    this.whole.style.visibility = this.caught && y >= height ? "hidden" : "visible";
    this.cuts.style.height = `${this.cut}px`;
    // Going back up they line up again.
    const loose = this.mode === "rising" ? clamp(y / this.start.y, 0, 1) : 1;
    for (const strip of this.strips) {
      const rows = strip.pieces.length, tall = height / rows;
      let px = this.x, py = 0, before = 0, first = true;
      const spin = strip.spin, cos = Math.cos(spin), sin = Math.sin(spin), middle = height / 2;
      strip.pieces.forEach((piece, k) => {
        const s = y - height + (k + 0.5) * tall; // how far below the slot the middle of this piece is
        if (!this.caught || s < -tall / 2) { piece.style.visibility = "hidden"; return; }
        const angle = (strip.lean + strip.swing + strip.curl * (s / height)) * clamp((s + tall / 2) / 44, 0, 1) * loose;
        if (first) { py = s; px += Math.sin(angle) * Math.max(0, s) * 0.5; first = false; }
        else { px += (Math.sin(before) + Math.sin(angle)) * tall * 0.5; py += (Math.cos(before) + Math.cos(angle)) * tall * 0.5; }
        before = angle;
        const x = px * cos - (py - middle) * sin + strip.dx, down = px * sin + (py - middle) * cos + middle + strip.dy;
        piece.style.visibility = "visible";
        piece.style.transform = `translate(${x.toFixed(2)}px, ${(down - tall / 2).toFixed(2)}px) rotate(${(spin - angle).toFixed(4)}rad)`;
      });
    }
  }
}

/* ---------- the parts ---------- */

type UndoShredderLabels = {
  undo: string;
  /** The button with the bin, for screen readers. */
  delete: string;
  /** Read out by screen readers when a sheet went in, and when it came back. */
  deleted: string;
  undone: string;
};
const LABELS: UndoShredderLabels = { undo: "Undo", delete: "Delete", deleted: "Deleted. You can still undo.", undone: "Undone." };

type UndoShredderContextValue = {
  /** "away": its place is kept. "gone": its place has closed. */
  places: Record<string, "away" | "gone">;
  /** The sheet whose strips still hang from the slot, and where along it. */
  hanging: { id: string; at: number; width: number; height: number } | null;
  active: boolean;
  sheets: React.RefObject<Map<string, HTMLElement>>;
  layer: React.RefObject<HTMLDivElement | null>;
  undoButton: React.RefObject<HTMLButtonElement | null>;
  take: (id: string) => Paper | null;
  shred: (id: string, keyboard: boolean) => void;
  undo: (keyboard: boolean) => void;
  /** The strips that hang there now, to play with or to pull back up. */
  strips: () => Paper | null;
  setBusy: (busy: boolean) => void;
  words: UndoShredderLabels;
};
const UndoShredderContext = React.createContext<UndoShredderContextValue | null>(null);

function useUndoShredder() {
  const context = React.useContext(UndoShredderContext);
  if (!context) throw new Error("UndoShredder parts must be placed inside <UndoShredder>.");
  return context;
}

type UndoShredderProps = React.ComponentProps<"div"> & {
  /** Milliseconds until the last strip falls. They let go one by one, and until then you can still undo. */
  undoFor?: number;
  /** A sheet went in. It is hidden, but can still come back. */
  onShred?: (value: string) => void;
  onUndo?: (value: string) => void;
  /** The strips have fallen, so there is no way back. Delete it for real here. */
  onDelete?: (value: string) => void;
  labels?: Partial<UndoShredderLabels>;
};

/**
 * Deletes things, with an undo you can see. The strips let go one by one until the time is up.
 * Before that, pull them back up or press `Undo`, and even the ones that fell come back.
 */
function UndoShredderRoot({ undoFor = 6000, onShred, onUndo, onDelete, labels, className, children, ...props }: UndoShredderProps) {
  const calm = useReducedMotion() ?? false;
  const [places, setPlaces] = React.useState<UndoShredderContextValue["places"]>({});
  const [hanging, setHanging] = React.useState<UndoShredderContextValue["hanging"]>(null);
  const [active, setActive] = React.useState(false);
  const [said, setSaid] = React.useState<"deleted" | "undone">();
  const words = withLabels(LABELS, labels);
  const sheets = React.useRef(new Map<string, HTMLElement>());
  const layer = React.useRef<HTMLDivElement>(null);
  const undoButton = React.useRef<HTMLButtonElement>(null);
  const papers = React.useRef(new Map<string, Paper>());
  const keyboard = React.useRef(false);
  const busy = React.useRef(false); // someone is playing with the strips, or about to undo
  const tell = React.useRef({ undoFor, onShred, onUndo, onDelete });
  React.useEffect(() => { tell.current = { undoFor, onShred, onUndo, onDelete }; });

  const place = (id: string, to?: "away" | "gone") => setPlaces((all) => {
    const { [id]: now, ...rest } = all;
    return to === now ? all : to ? { ...rest, [id]: to } : rest;
  });

  const [machine] = React.useState<Machine>(() => ({
    busy: null,
    home: (id) => sheets.current.get(id),
    undoFor: () => tell.current.undoFor,
    changed: (paper) => {
      const { id, mode } = paper, all = [...papers.current.values()];
      setActive(all.some((one) => ["held", "arriving", "cutting", "rising"].includes(one.mode)));
      if (mode === "arriving" || (mode === "cutting" && !paper.sent)) {
        if (!paper.sent) { paper.sent = true; place(id, "gone"); tell.current.onShred?.(id); }
      }
      if (mode === "cutting" || mode === "hanging") for (const other of all) if (other !== paper) other.drop(); // the new strips push out the old ones
      if (mode === "hanging") {
        busy.current = false; paper.pause(false);
        setHanging({ id, at: paper.at, width: paper.width, height: paper.height }); setSaid("deleted");
        if (keyboard.current) requestAnimationFrame(() => undoButton.current?.focus({ preventScroll: true }));
      } else if (mode !== "held") setHanging((now) => (now?.id === id ? null : now));
      if (mode === "rising" || mode === "leaving") {
        if (paper.sent && !paper.undone) { paper.undone = true; setSaid("undone"); tell.current.onUndo?.(id); }
        place(id, "away");
      }
      if (mode === "gone") {
        papers.current.delete(id);
        if (paper.undone || !paper.sent) {
          place(id);
          if (keyboard.current && paper.undone) requestAnimationFrame(() => sheets.current.get(id)?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true }));
        }
      }
      if ((mode === "falling" || mode === "gone") && paper.sent && !paper.undone && !paper.told) { paper.told = true; tell.current.onDelete?.(id); }
    },
  }));

  // Leaving the page while strips still hang: they are not coming back.
  React.useEffect(() => {
    const all = papers.current;
    return () => { for (const paper of all.values()) { paper.stop(); if (paper.sent && !paper.undone && !paper.told) tell.current.onDelete?.(paper.id); } all.clear(); };
  }, []);

  const take = (id: string) => {
    const source = sheets.current.get(id);
    if (!source || !layer.current || papers.current.has(id)) return null;
    const paper = new Paper(id, source, layer.current, machine, calm);
    papers.current.set(id, paper);
    place(id, "away"); setActive(true);
    return paper;
  };
  const strips = () => (hanging && papers.current.get(hanging.id)) || null;
  const setBusy = (now: boolean) => { busy.current = now; strips()?.pause(now); };
  const context: UndoShredderContextValue = {
    places, hanging, active, sheets, layer, undoButton, take, strips, setBusy, words,
    shred: (id, byKeyboard) => { keyboard.current = byKeyboard; take(id)?.shred(); },
    undo: (byKeyboard) => {
      const paper = strips();
      if (!paper || (paper.mode !== "hanging" && paper.mode !== "held")) return;
      keyboard.current = byKeyboard; paper.undone = true; setBusy(false); setSaid("undone");
      tell.current.onUndo?.(paper.id);
      paper.undo();
    },
  };
  return (
    <UndoShredderContext.Provider value={context}>
      <div data-slot="undo-shredder" className={cn("relative w-full", className)} {...props}>
        {children}
        <span role="status" className="sr-only">{said && words[said]}</span>
      </div>
    </UndoShredderContext.Provider>
  );
}

/** A column for the sheets, which closes up when one leaves. Any other flex column works too, and so does a flex row. */
function UndoShredderList({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="undo-shredder-list" className={cn("flex flex-col gap-2", className)} {...props} />;
}

const SheetContext = React.createContext<string | null>(null);

type UndoShredderSheetProps = React.ComponentProps<"div"> & {
  /** Its id. You get it back in `onShred`, `onUndo` and `onDelete`. */
  value: string;
  /** `frame` is the place it leaves, which closes. */
  classNames?: ClassNames<"frame">;
};

/** Something that can be shredded. Drag it into the slot, or put a `Button` in it. On a touch screen, hold it first. */
function UndoShredderSheet({ ref, value, className, classNames, children, ...props }: UndoShredderSheetProps) {
  const { places, sheets, take } = useUndoShredder();
  React.useImperativeHandle(ref, () => sheets.current.get(value) as HTMLDivElement, [sheets, value]);
  const calm = useReducedMotion();
  const state = places[value];
  const frame = React.useRef<HTMLDivElement>(null);
  const [parent, setParent] = React.useState({ gap: 0, row: false });
  const grip = React.useRef<{ x: number; y: number; paper: Paper | null; timer?: ReturnType<typeof setTimeout> } | null>(null);
  const gone = state === "gone";

  // Its place closes together with the space around it.
  React.useLayoutEffect(() => {
    if (!gone || !frame.current?.parentElement) return;
    const style = getComputedStyle(frame.current.parentElement), row = style.flexDirection.startsWith("row");
    setParent({ row, gap: parseFloat(row ? style.columnGap : style.rowGap) || 0 });
  }, [gone]);
  // While a sheet is held the page must not scroll. React can't listen in a way that allows this.
  React.useEffect(() => {
    const element = frame.current!;
    const still = (e: TouchEvent) => { if (grip.current?.paper) e.preventDefault(); };
    element.addEventListener("touchmove", still, { passive: false });
    return () => element.removeEventListener("touchmove", still);
  }, []);

  const lift = (e: { pointerId: number }) => {
    const held = grip.current;
    if (!held) return;
    held.paper = take(value);
    if (held.paper) frame.current?.setPointerCapture(e.pointerId); else grip.current = null;
  };
  const release = () => {
    clearTimeout(grip.current?.timer);
    grip.current?.paper?.letGo();
    grip.current = null;
  };
  return (
    <SheetContext.Provider value={value}>
      <motion.div
        ref={frame} data-slot="undo-shredder-sheet-frame" initial={false} transition={{ duration: calm ? 0 : 0.5, ease: [0.45, 0, 0.15, 1] }}
        animate={parent.row ? { width: gone ? 0 : "auto", marginRight: gone ? -parent.gap : 0 } : { height: gone ? 0 : "auto", marginBottom: gone ? -parent.gap : 0 }}
        inert={!!state} className={cn("touch-manipulation select-none", parent.row && "shrink-0", state ? "invisible" : "cursor-grab", classNames?.frame)} style={{ WebkitTouchCallout: "none" }}
        onPointerDown={(e) => {
          if ((e.pointerType === "mouse" && e.button) || (e.target as Element).closest("button, a, input, textarea, select")) return;
          grip.current = { x: e.clientX, y: e.clientY, paper: null };
          if (e.pointerType !== "mouse") { const { pointerId } = e; grip.current.timer = setTimeout(() => lift({ pointerId }), 220); }
        }}
        onPointerMove={(e) => {
          const held = grip.current;
          if (!held) return;
          const x = e.clientX - held.x, y = e.clientY - held.y;
          if (!held.paper) {
            if (Math.hypot(x, y) < (e.pointerType === "mouse" ? 4 : 8)) return;
            if (e.pointerType !== "mouse") { release(); return; } // scrolling
            lift(e);
          }
          held.paper?.hold(x, y);
        }}
        onPointerUp={release} onPointerCancel={release}
        onContextMenu={(e) => { if (grip.current?.paper) e.preventDefault(); }}
      >
        <div
          ref={(element) => { if (element) sheets.current.set(value, element); else sheets.current.delete(value); }}
          data-slot="undo-shredder-sheet" className={cn("rounded-2xl border bg-card text-card-foreground", className)} {...props}
        >
          {children}
        </div>
      </motion.div>
    </SheetContext.Provider>
  );
}

/** Shreds the sheet it is on. The children take the place of the bin. */
function UndoShredderButton({ className, children, onClick, ...props }: React.ComponentProps<"button">) {
  const { shred, words } = useUndoShredder();
  const value = React.useContext(SheetContext);
  return (
    <button
      type="button" data-slot="undo-shredder-button" aria-label={children ? undefined : words.delete}
      onClick={(e) => { onClick?.(e); if (!e.defaultPrevented && value !== null) shred(value, e.detail === 0); }}
      className={cn("grid h-11 min-w-11 shrink-0 cursor-pointer place-items-center rounded-xl text-[15px] text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50", className)}
      {...props}
    >
      {children ?? (
        <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M3.5 5.5h13M8 5.5V3.8h4v1.7M5.2 5.5l.7 10.7h8.2l.7-10.7M8.4 8.8v4.4M11.6 8.8v4.4" />
        </svg>
      )}
    </button>
  );
}

/** The slot. It opens a little when a sheet comes near. Leave room below it for the strips, which you can pull back up. */
function UndoShredderSlot({ className, classNames, ...props }: Omit<React.ComponentProps<"div">, "children"> & { classNames?: ClassNames<"bar"> }) {
  const { layer, active, hanging, strips, setBusy } = useUndoShredder();
  const calm = useReducedMotion();
  const last = React.useRef<{ x: number; time: number } | null>(null);
  const pull = React.useRef<{ y: number; paper: Paper | null } | null>(null);
  const release = () => { pull.current?.paper?.letGo(); pull.current = null; };
  return (
    <div aria-hidden data-slot="undo-shredder-slot" className={cn("relative z-10 h-4 w-full text-foreground", className)} {...props}>
      <div ref={layer} className="absolute top-1/2 left-1/2 size-0" />
      <motion.span
        data-slot="undo-shredder-slot-bar" className={cn("absolute inset-x-0 top-1/2 rounded-full bg-current", classNames?.bar)} initial={false}
        animate={{ height: active ? 14 : 8, y: active ? -7 : -4 }} transition={{ duration: calm ? 0 : 0.35, ease: [0.3, 0, 0.1, 1] }}
      />
      {hanging && (
        <span
          className={cn("absolute top-1/2 touch-none", !calm && "cursor-grab active:cursor-grabbing")}
          style={{ height: hanging.height + 10, width: hanging.width, left: `calc(50% + ${hanging.at - hanging.width / 2}px)` }}
          onPointerEnter={() => setBusy(true)} onPointerLeave={() => { last.current = null; if (!pull.current?.paper) setBusy(false); }}
          onPointerDown={(e) => {
            if (e.pointerType === "mouse" && e.button) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            pull.current = { y: e.clientY, paper: null };
          }}
          onPointerMove={(e) => {
            const held = pull.current, paper = strips();
            if (held && !held.paper && held.y - e.clientY > 5 && paper?.grab()) { held.paper = paper; held.y -= 5; }
            if (held?.paper) { held.paper.hold(0, e.clientY - held.y); return; }
            const box = e.currentTarget.getBoundingClientRect(), x = e.clientX - box.left - box.width / 2 + hanging.at, was = last.current;
            last.current = { x, time: e.timeStamp };
            if (was) paper?.brush(was.x, x, e.clientY - box.top, ((x - was.x) / Math.max(4, e.timeStamp - was.time)) * 1000);
          }}
          onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
        />
      )}
    </div>
  );
}

/** Pulls the strips back together. It shows while they hang, and always keeps its space. */
function UndoShredderUndo({ ref, className, children, onClick, onPointerEnter, onPointerLeave, ...props }: React.ComponentProps<"button">) {
  const { hanging, undo, undoButton, setBusy, words } = useUndoShredder();
  React.useImperativeHandle(ref, () => undoButton.current!, [undoButton]);
  return (
    <button
      ref={undoButton} type="button" data-slot="undo-shredder-undo" disabled={!hanging}
      onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) undo(e.detail === 0); }}
      onPointerEnter={(e) => { onPointerEnter?.(e); setBusy(true); }} onPointerLeave={(e) => { onPointerLeave?.(e); setBusy(false); }}
      className={cn("relative z-10 flex h-11 cursor-pointer items-center justify-center rounded-xl bg-primary px-5 text-[15px] font-medium text-primary-foreground outline-none transition-opacity duration-300 focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-0", className)}
      {...props}
    >
      {children === undefined ? words.undo : children}
    </button>
  );
}

const UndoShredder = Object.assign(UndoShredderRoot, { List: UndoShredderList, Sheet: UndoShredderSheet, Button: UndoShredderButton, Slot: UndoShredderSlot, Undo: UndoShredderUndo });

export { UndoShredder, UndoShredderList, UndoShredderSheet, UndoShredderButton, UndoShredderSlot, UndoShredderUndo, type UndoShredderLabels };
