"use client";

import * as React from "react";
import { useInView, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { closest, type SitePage } from "@/registry/default/lib/addresses";
import { BALL, BODY, EYE, FOOT, between, ends, follow, newDog, pose, roll, type Ball, type Bubble, type Dog } from "@/registry/default/lib/fetch-dog";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

type FetchDogLabels = {
  /** Under the dog until it has brought something, while it is away, and when it comes back with nothing. */
  hint: string;
  away: string;
  none: string;
  /** Read out when it brings a page. */
  brought: Label<{ title: string }>;
  /** The button, and what it says after the first page. */
  fetch: string;
  again: string;
};
const LABELS: FetchDogLabels = {
  hint: "Throw the ball, and the dog fetches the closest page.", away: "Gone to look for it", none: "Nothing this time. Good dog, though.", brought: "It brought you {title}", fetch: "Fetch a page", again: "Not that one, fetch another",
};

type FetchDogContextValue = {
  status: "waiting" | "away" | "brought" | "none";
  page: SitePage | null;
  /** Which of the pages this is, from 1. */
  times: number;
  /** Looks for the next page. The dog calls this on its way out. */
  search: () => Promise<SitePage | null>;
  arrive: (page: SitePage | null, paper?: DOMRect) => void;
  leave: () => void;
  /** The same without the run: for people who asked for less motion, and where there is no yard to run in. */
  skip: () => void;
  /** Where the page was when the dog let go of it. */
  paperRef: React.RefObject<DOMRect | null>;
  /** Throws the ball for whoever presses the button. */
  throwRef: React.RefObject<(() => void) | null>;
  onGo?: (page: SitePage) => void;
  words: FetchDogLabels;
};
const FetchDogContext = React.createContext<FetchDogContextValue | null>(null);

function useFetchDog() {
  const context = React.useContext(FetchDogContext);
  if (!context) throw new Error("FetchDog parts must be placed inside <FetchDog>.");
  return context;
}

type FetchDogProps = React.ComponentProps<"div"> & {
  /** The address that doesn't exist. Leave it out on your 404 page: it is read from the browser. */
  address?: string;
  /** The pages of your site. The dog brings the closest one first, then the next. */
  pages?: SitePage[];
  /** Finds a page yourself, such as with your own search. The dog stays away for as long as it takes. `times` counts from 0. */
  onFetch?: (wanted: { address: string; times: number }) => SitePage | null | Promise<SitePage | null>;
  /** Opens a page, such as `(page) => router.push(page.href)`. Without it, the browser does. */
  onGo?: (page: SitePage) => void;
  labels?: Partial<FetchDogLabels>;
};

/** A balloon dog that fetches the page someone was looking for. Its back half waits while its front half goes to look. */
function FetchDogRoot({ address, pages = [], onFetch, onGo, labels, className, ...props }: FetchDogProps) {
  const [{ status, page, times }, set] = React.useState<Pick<FetchDogContextValue, "status" | "page" | "times">>({ status: "waiting", page: null, times: 0 });
  const paperRef = React.useRef<DOMRect | null>(null), throwRef = React.useRef<(() => void) | null>(null), skipping = React.useRef(false), words = withLabels(LABELS, labels);
  const search = async () => {
    const wanted = address ?? window.location.pathname;
    try {
      if (onFetch) return (await onFetch({ address: wanted, times })) ?? null;
      const near = closest(wanted, pages, pages.length), order = [...near, ...pages.filter((one) => !near.includes(one))];
      return order[times % order.length] ?? null;
    } catch { return null; }
  };
  const leave = () => set((now) => ({ ...now, status: "away" }));
  const arrive = (found: SitePage | null, paper?: DOMRect) => { paperRef.current = paper ?? null; set((now) => ({ status: found ? "brought" : "none", page: found, times: now.times + 1 })); };
  const skip = () => { if (skipping.current) return; skipping.current = true; leave(); void search().then((found) => { skipping.current = false; arrive(found); }); };
  const context: FetchDogContextValue = { status, page, times, search, leave, arrive, skip, paperRef, throwRef, onGo, words };
  return (
    <FetchDogContext.Provider value={context}>
      <div data-slot="fetch-dog" data-status={status} className={cn("@container w-full max-w-[480px] text-center text-foreground [--ball:oklch(0.86_0.19_118)] [--dog:var(--visitor)]", className)} {...props} />
      <span role="status" className="sr-only">{status === "brought" ? write(words.brought, { title: page!.title }) : status === "waiting" ? "" : words[status]}</span>
    </FetchDogContext.Provider>
  );
}

/* ---------- the yard ---------- */

const HIGH = 170, FLOOR = 148; // the yard is drawn at this height, and a little larger where there is room
const OUT = 62; // px past the edge where nothing of the dog can be seen any more
const useIsoLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;
const BALLOONS = ["tail", "hindFar", "foreFar", "body", "hind", "fore", "neck", "ear"] as const;

type World = {
  wide: number; dog: Dog; ball: Ball;
  /** 1 when it runs to the right, -1 to the left. `turn` is on its way there. */
  dir: 1 | -1; turn: number;
  act: "stand" | "turn" | "off" | "away" | "back" | "gather";
  /** What it found: undefined while it is still looking. */
  found: SitePage | null | undefined;
  /** It has the page in its mouth. */
  carries: boolean;
  held: { x: number; y: number } | null; rolling: boolean; gone: boolean;
  /** Seconds in this act, and until when it is happy, blinks or wags by itself. */
  time: number; happy: number; next: number; blink: number;
  /** Someone asked for another page before it was back in one piece. */
  asked: boolean;
};
const middle = (wide: number) => wide * 0.36, place = (wide: number) => wide * 0.74;

type FetchDogYardProps = Omit<React.ComponentProps<"div">, "children"> & {
  classNames?: ClassNames<"dog" | "ball" | "paper" | "ground">;
};

/** Where the dog waits for the ball. Throw it by hand, to either side. */
function FetchDogYard({ ref, className, classNames, style, ...props }: FetchDogYardProps) {
  const { search, arrive, leave, skip, throwRef } = useFetchDog(), calm = useReducedMotion(), id = React.useId();
  const yard = React.useRef<HTMLDivElement>(null), sheet = React.useRef<SVGSVGElement>(null), dogs = React.useRef<SVGGElement>(null), twin = React.useRef<SVGUseElement>(null), body = React.useRef<SVGGElement>(null), ball = React.useRef<SVGGElement>(null), seam = React.useRef<SVGGElement>(null), shadow = React.useRef<SVGEllipseElement>(null), paper = React.useRef<SVGGElement>(null);
  const world = React.useRef<World | null>(null), frame = React.useRef(0), idle = React.useRef(0), again = React.useRef(() => {}), hand = React.useRef<{ pointer: number; dx: number; dy: number; start: { x: number; y: number; t: number }; moved: boolean; trail: { x: number; y: number; t: number }[] } | null>(null);
  const [held, setHeld] = React.useState(false), inView = useInView(yard), latest = React.useRef({ search, arrive, leave, skip, calm: !!calm, inView });
  React.useImperativeHandle(ref, () => yard.current!, []);
  useIsoLayoutEffect(() => { latest.current = { search, arrive, leave, skip, calm: !!calm, inView }; });

  const draw = React.useCallback(() => {
    const w = world.current!, { dog } = w, ground = FLOOR - FOOT, p = pose(dog, ground), c = middle(w.wide), long = w.wide + OUT * 2;
    for (const name of BALLOONS) {
      const lines = body.current!.querySelector(`[data-balloon=${name}]`)!.children;
      if (name === "body") {
        for (const [i, path] of [...lines].entries()) { path.setAttribute("d", i === 2 ? p.body.shine : p.body.d); path.setAttribute("stroke-width", `${(p.body.width * [1, 0.84, 0.15][i]!).toFixed(2)}`); }
      } else {
        const b: Bubble = p.bubbles[name];
        for (const [i, line] of [...lines].entries()) { const at = ends(b, b.width * [0, 0.07, 0.24][i]!, i === 2 ? b.width * 0.16 : 0); for (const key in at) line.setAttribute(key, at[key as keyof typeof at]); line.setAttribute("stroke-width", `${(b.width * [1, 0.84, 0.15][i]!).toFixed(2)}`); }
      }
    }
    const part = (name: string) => body.current!.querySelector(`[data-part=${name}]`)!;
    part("head").setAttribute("transform", `translate(${p.head.x.toFixed(2)} ${p.head.y.toFixed(2)}) rotate(${(p.head.way * 57.2958).toFixed(2)})`);
    // It looks at the ball, or at the page it has just put down.
    const flat = w.turn < 0 ? 2 * c - w.ball.x : w.ball.x, lap = dog.front > c + long / 2 ? long : 0, to = w.gone ? { x: p.eye.x + 60, y: p.eye.y + (w.happy > 0 ? 60 : 0) } : { x: flat + lap, y: w.ball.y };
    const far = Math.hypot(to.x - p.eye.x, to.y - p.eye.y) || 1, open = 1 - 0.9 * dog.blink;
    part("eye").setAttribute("transform", `translate(${(EYE.x + ((to.x - p.eye.x) / far) * 1.1).toFixed(2)} ${(EYE.y + ((to.y - p.eye.y) / far) * 1.1).toFixed(2)}) scale(1 ${open.toFixed(2)})`);
    part("tongue").setAttribute("transform", `translate(25.4 6.6) rotate(${(dog.ears.at * 34).toFixed(1)}) scale(1 ${(w.carries ? 0 : between(dog.joy * 2 - 1, 0, 1)).toFixed(3)})`);
    paper.current!.setAttribute("transform", `translate(${p.mouth.x.toFixed(2)} ${p.mouth.y.toFixed(2)}) rotate(${(-dog.ears.at * 14 - dog.frontSpeed * 0.02).toFixed(1)})`);
    paper.current!.style.visibility = w.carries ? "" : "hidden";
    // Whoever is past the edge on one side is seen on the other side too.
    dogs.current!.setAttribute("transform", `translate(${(c * (1 - w.turn)).toFixed(2)} 0) scale(${w.turn.toFixed(3)} 1)`);
    twin.current!.setAttribute("x", `${-long}`); twin.current!.style.display = dog.front > c + long / 2 - 60 ? "" : "none";
    ball.current!.setAttribute("transform", `translate(${w.ball.x.toFixed(2)} ${w.ball.y.toFixed(2)})`); ball.current!.style.visibility = w.gone ? "hidden" : "";
    seam.current!.setAttribute("transform", `rotate(${((w.ball.turn * 180) / Math.PI).toFixed(1)})`);
    const up = between((FLOOR - BALL - w.ball.y) / 90, 0, 1);
    shadow.current!.setAttribute("cx", w.ball.x.toFixed(2)); shadow.current!.setAttribute("rx", `${(9 - up * 4).toFixed(2)}`); shadow.current!.style.opacity = w.gone ? "0" : `${0.16 * (1 - up)}`;
    yard.current!.dataset.ready = "";
  }, []);

  /** Off it goes, after a ball that leaves on this side. */
  const chase = React.useCallback((dir: 1 | -1) => {
    const w = world.current!;
    w.found = undefined; w.happy = 0; w.asked = false; w.time = 0; w.act = w.dir === dir ? "off" : "turn"; w.dir = dir;
    latest.current.leave();
    void latest.current.search().then((page) => { if (world.current === w) w.found = page; });
  }, []);

  /** One moment. True once there is nothing to see any more. */
  const step = React.useCallback((dt: number) => {
    const w = world.current!, { dog } = w, c = middle(w.wide), home = c + BODY / 2, last = w.dir > 0 ? w.wide + OUT : 2 * c + OUT, long = w.wide + OUT * 2;
    w.time += dt; w.happy = Math.max(0, w.happy - dt);
    w.turn += between(w.dir - w.turn, -dt * 9, dt * 9);
    /** Runs to a place and slows down in time to stop there. */
    const run = (speed: number, at: number, to: number, top: number, push: number, stop: number) => { const most = Math.min(top, Math.sqrt(2 * stop * Math.max(0, to - at))); return to - at < 0.4 ? 0 : Math.max(8, Math.min(speed + push * dt, most)); };
    if (w.act === "turn" && w.turn === w.dir) { w.act = "off"; w.time = 0; }
    if (w.act === "off" && w.time > 0.12) { dog.frontSpeed = Math.min(1080, dog.frontSpeed + 3400 * dt); if (dog.front >= last) { dog.front = last; dog.frontSpeed = 0; w.act = "away"; w.time = 0; } }
    if (w.act === "away" && w.found !== undefined && w.time > 0.15) { w.act = "back"; w.carries = w.found !== null; w.time = 0; }
    if (w.act === "back") {
      dog.frontSpeed = run(dog.frontSpeed, dog.front, home + long, 820, 5000, 2300);
      if (!dog.frontSpeed) {
        dog.front = home + long; w.act = "gather"; w.time = 0; w.happy = w.found ? 2.4 : 0;
        const from = paper.current!.getBoundingClientRect(), box = yard.current!.getBoundingClientRect(); // the one past the edge
        w.carries = false; latest.current.arrive(w.found!, w.found ? new DOMRect(from.x - (w.dir * long * box.width) / w.wide, from.y, from.width, from.height) : undefined);
      }
    }
    // As soon as its head is back, the rest of it goes the same way round.
    if ((w.act === "back" && w.time > 0.04) || w.act === "gather") {
      dog.rearSpeed = run(dog.rearSpeed, dog.rear, home - BODY + long, 1150, 4200, 2600);
      if (!dog.rearSpeed) dog.rear = home - BODY + long;
      if (!dog.rearSpeed && w.act === "gather" && w.time > 0.2) { dog.front = home; dog.rear = home - BODY; w.act = "stand"; w.time = 0; if (w.asked) throwRef.current?.(); }
    }
    // The ball comes home as well: round the other side, or from the edge where it came to rest.
    if ((w.act === "stand" || ((w.act === "back" || w.act === "gather") && dog.rear > last - 30)) && !w.held && (w.gone || (!w.rolling && (w.ball.x < 0 || w.ball.x > w.wide)))) {
      const from = !w.gone ? w.ball.x : w.dir > 0 ? -BALL * 2 : w.wide + BALL * 2, way = place(w.wide) - from;
      Object.assign(w.ball, { x: from, y: FLOOR - BALL, vy: 0, vx: Math.sign(way) * Math.sqrt(2 * 190 * Math.abs(way)) }); w.gone = false; w.rolling = true;
    }
    // It turns back to where the ball lies.
    if (w.act === "stand" && w.time > 0.4 && !w.gone && w.dir < 0 && w.ball.x > c && !w.held) w.dir = 1;
    if (w.held) { const { x, y } = w.held; w.ball.turn += (x - w.ball.x) / BALL; Object.assign(w.ball, { x, y, vx: 0, vy: 0 }); }
    else if (w.rolling) { w.rolling = roll(w.ball, FLOOR, dt); if (w.ball.x < -BALL * 2.5 || w.ball.x > w.wide + BALL * 2.5) { w.gone = true; w.rolling = false; } }
    if (w.next <= 0) { w.next = 3 + Math.random() * 4; w.blink = 0.16; if (w.act === "stand" && !w.happy) w.happy = 0.5; }
    w.blink = Math.max(0, w.blink - dt); dog.blink = Math.sin((w.blink / 0.16) * Math.PI);
    const near = w.act === "stand" ? between((w.ball.x - (w.dir > 0 ? home + 30 : 2 * c - home - 30)) * w.dir, 30, 200) : 100, down = w.act === "gather" ? 0.5 : w.carries ? -0.12 : w.act === "stand" && !w.gone ? between((w.ball.y - (FLOOR - 66)) / near, -0.5, 0.42) * 0.8 : 0;
    follow(dog, dt, { bow: w.held && w.act === "stand" ? 1 : 0, joy: w.held ? 1 : w.act === "away" ? 0.6 : between(w.happy * 2, 0, 1), nod: down });
    if (w.act === "away") dog.sag.speed += Math.sin(w.time * 11) * 260 * dt; // it is busy out there
    const quiet = w.act === "stand" && !w.held && !w.rolling && !w.happy && !w.blink && w.turn === w.dir;
    return quiet && dog.joy + dog.bow + Math.abs(dog.ears.speed) + Math.abs(dog.tail.speed) + Math.abs(dog.sag.speed) + Math.abs(dog.nod - down) < 0.03;
  }, [throwRef]);

  /** Runs until the dog stands still, then stops by itself. Now and then it blinks. */
  const wake = React.useCallback(() => {
    if (frame.current || !world.current) return;
    window.clearTimeout(idle.current);
    let last = performance.now();
    const tick = (now: number) => {
      const time = between((now - last) / 1000, 0, 0.034), parts = Math.max(1, Math.round(time / 0.0085));
      last = Math.max(last, now);
      let still = false;
      if (time > 0) for (let i = 0; i < parts; i++) still = step(time / parts);
      draw();
      frame.current = still ? 0 : requestAnimationFrame(tick);
      if (still && latest.current.inView) idle.current = window.setTimeout(() => { world.current!.next = 0; again.current(); }, world.current!.next * 1000);
    };
    frame.current = requestAnimationFrame(tick);
  }, [draw, step]);
  useIsoLayoutEffect(() => { again.current = wake; }, [wake]);

  useIsoLayoutEffect(() => {
    const measure = () => {
      if (!yard.current!.offsetWidth || !yard.current!.offsetHeight) return; // hidden, such as in a tab that is closed
      const wide = (yard.current!.offsetWidth / yard.current!.offsetHeight) * HIGH, w = world.current;
      sheet.current!.setAttribute("viewBox", `0 0 ${wide} ${HIGH}`);
      if (!w) {
        world.current = { wide, dog: newDog(middle(wide) + BODY / 2), ball: { x: place(wide), y: FLOOR - BALL, vx: 0, vy: 0, turn: 0.5 }, dir: 1, turn: 1, act: "stand", found: undefined, carries: false, held: null, rolling: false, gone: false, time: 0, happy: 0, next: 1.5, blink: 0, asked: false };
      } else if (w.wide !== wide) {
        const by = middle(wide) - middle(w.wide);
        w.dog.front += by; w.dog.rear += by; if (!w.held) { w.ball.x = place(wide) + (w.ball.x - place(w.wide)); if (w.act === "stand") w.ball.x = between(w.ball.x, BALL, wide - BALL); } w.wide = wide;
      }
      draw();
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(yard.current!);
    // A finger that holds the ball doesn't scroll the page.
    const el = yard.current!, still = (e: TouchEvent) => { if (hand.current && e.cancelable) e.preventDefault(); };
    el.addEventListener("touchmove", still, { passive: false });
    return () => { el.removeEventListener("touchmove", still); watch.disconnect(); cancelAnimationFrame(frame.current); frame.current = 0; window.clearTimeout(idle.current); world.current = null; };
  }, [draw]);
  React.useEffect(() => { if (inView && !calm) wake(); else window.clearTimeout(idle.current); }, [inView, calm, wake]);
  React.useEffect(() => {
    throwRef.current = () => {
      const w = world.current;
      if (!w || latest.current.calm) { latest.current.skip(); return; }
      if (w.held || w.act === "turn" || w.act === "off" || w.act === "away") return;
      if (w.act !== "stand") { w.asked = true; return; }
      if (w.gone || Math.abs(w.ball.x - place(w.wide)) > w.wide * 0.6) Object.assign(w.ball, { x: place(w.wide), y: FLOOR - BALL });
      Object.assign(w.ball, { vx: 620, vy: -470 }); w.gone = false; w.rolling = true;
      chase(1); wake();
    };
    return () => { throwRef.current = null; };
  }, [throwRef, chase, wake]);

  const at = (e: React.PointerEvent) => { const box = yard.current!.getBoundingClientRect(); return { x: ((e.clientX - box.left) * world.current!.wide) / box.width, y: ((e.clientY - box.top) * HIGH) / box.height }; };
  const hold = (e: React.PointerEvent) => {
    const h = hand.current!, w = world.current!, p = at(e);
    w.held = { x: between(p.x + h.dx, BALL, w.wide - BALL), y: between(p.y + h.dy, BALL, FLOOR - BALL) };
    h.moved ||= Math.hypot(p.x - h.start.x, p.y - h.start.y) > 5;
    h.trail.push({ ...p, t: e.timeStamp }); while (h.trail.length > 2 && e.timeStamp - h.trail[0]!.t > 90) h.trail.shift();
    if (calm) { Object.assign(w.ball, w.held); draw(); } else wake();
  };
  const release = (e: React.PointerEvent) => {
    const h = hand.current, w = world.current;
    if (!h || !w || h.pointer !== e.pointerId) return;
    const first = h.trail[0]!, end = at(e), time = Math.max(0.016, (e.timeStamp - first.t) / 1000), tapped = e.type === "pointerup" && !h.moved && e.timeStamp - h.start.t < 300;
    hand.current = null; w.held = null; setHeld(false); w.rolling = true;
    if (tapped && !calm) { throwRef.current?.(); return; }
    if (e.type === "pointerup") Object.assign(w.ball, { vx: between((end.x - first.x) / time, -1700, 1700), vy: between((end.y - first.y) / time, -1000, 1000) });
    // It only runs after a ball that leaves the yard.
    const try_ = { ...w.ball };
    let way: 1 | -1 | 0 = 0;
    for (let i = 0; i < 900 && !way && roll(try_, FLOOR, 1 / 120); i++) way = try_.x < 0 ? -1 : try_.x > w.wide ? 1 : 0;
    if (calm) { Object.assign(w.ball, { x: place(w.wide), y: FLOOR - BALL, vx: 0, vy: 0 }); w.rolling = false; draw(); if (tapped || way) throwRef.current?.(); return; }
    if (way) chase(way);
    wake();
  };
  const color = (name: string) => (name.endsWith("Far") ? "color-mix(in oklab, var(--dog), black 22%)" : "var(--dog)");
  const sheetOfPaper = (
    <g ref={paper} data-slot="fetch-dog-paper" className={classNames?.paper} style={{ visibility: "hidden" }}>
      <rect x="-15" y="-3" width="30" height="38" rx="3.5" className="fill-card stroke-[color-mix(in_oklab,var(--foreground)_22%,var(--card))]" strokeWidth="1" />
      <path d="M-9 6H4M-9 13H9M-9 19H9M-9 25H1" className="stroke-[color-mix(in_oklab,var(--foreground)_38%,var(--card))]" strokeWidth="2.2" />
    </g>
  );
  // Its head from the side, drawn around the end of the neck.
  const face = (
    <g data-part="head" strokeLinejoin="round">
      {["color-mix(in oklab, var(--dog), black 10%)", "var(--dog)"].map((fill, i) => <path key={i} d="M-12.4 -3.5C-12.4 -12.5 -5.9 -17.7 2.4 -17.7C10.1 -17.7 14.2 -13.5 17 -9.9C19.1 -7.3 21.7 -7.3 25.3 -6.6C30.7 -5.4 33.5 -1.9 32.8 2.6C31.9 8 27.1 10.4 21.7 10.6C13.7 11.1 7.6 11.8 0.9 10.4C-7.1 8.7 -12.4 4.7 -12.4 -3.5Z" style={{ fill }} transform={i ? "translate(.2 -.8) scale(.955 .93)" : undefined} />)}
      <path d="M4.7 -13.5C7.8 -13 9.4 -11.3 11.3 -9.2" stroke="white" strokeWidth="3" opacity="0.55" />
      <path data-part="tongue" d="M-3.4 0H3.4V5.6A3.4 3.4 0 0 1 -3.4 5.6Z" className="fill-[oklch(0.74_0.14_12)]" />
      <path d="M30.7 4C28.3 7.1 23.1 7.6 20.3 5.4" className="stroke-[color-mix(in_oklab,var(--dog),black_48%)]" strokeWidth="2" />
      <g transform="translate(30.7 -4.9)"><path d="M-4.7 -1.9C-4.7 -5 -2.1 -5.4 0.5 -5.2C3.5 -5 5.2 -3.1 5 -.5C4.7 2.4 1.9 4.2 -.5 4C-3.1 3.8 -4.7 1.2 -4.7 -1.9Z" className="fill-[color-mix(in_oklab,var(--dog),black_80%)] stroke-[color-mix(in_oklab,var(--dog),black_10%)]" strokeWidth="1" /><ellipse cx="0.8" cy="-2.7" rx="1.8" ry="0.9" className="fill-white" opacity="0.55" /></g>
      <g data-part="eye"><ellipse rx="3.6" ry="4.4" className="fill-[#111]" /><circle cx="1.2" cy="-1.7" r="1.3" className="fill-white" /></g>
    </g>
  );
  return (
    <div ref={yard} data-slot="fetch-dog-yard" aria-hidden className={cn("group/yard relative select-none overflow-clip [-webkit-touch-callout:none]", className)} style={{ height: `clamp(${HIGH}px, ${HIGH / 4}cqi, ${HIGH * 1.25}px)`, ...style }} {...props}>
      <svg ref={sheet} viewBox={`0 0 400 ${HIGH}`} preserveAspectRatio="none" className="absolute inset-0 size-full opacity-0 transition-opacity duration-200 group-data-ready/yard:opacity-100" fill="none" strokeLinecap="round">
        <line x1="0" x2="100%" y1={FLOOR + 0.75} y2={FLOOR + 0.75} data-slot="fetch-dog-ground" className={cn("stroke-[color-mix(in_oklab,var(--foreground)_18%,transparent)]", classNames?.ground)} strokeWidth="1.5" />
        <ellipse ref={shadow} cy={FLOOR + 1} ry="2.2" className="fill-black" />
        <g ref={dogs}>
          <g ref={body} id={`${id}dog`} data-slot="fetch-dog-dog" className={classNames?.dog}>
            {BALLOONS.map((name) => (
              <React.Fragment key={name}>
                {name === "ear" && <>{/* It holds the page between its lips. */}{sheetOfPaper}{face}</>}
                <g data-balloon={name}>
                {["color-mix(in oklab, " + color(name) + ", black 10%)", color(name), "white"].map((stroke, i) => name === "body" ? <path key={i} style={{ stroke }} opacity={i === 2 ? 0.55 : 1} transform={i === 1 ? "translate(0 -1.2)" : undefined} /> : <line key={i} style={{ stroke }} opacity={i === 2 ? (name.endsWith("Far") ? 0.25 : 0.55) : 1} />)}
                </g>
              </React.Fragment>
            ))}
          </g>
          <use ref={twin} href={`#${id}dog`} style={{ display: "none" }} />
        </g>
        <g
          ref={ball} data-slot="fetch-dog-ball" data-held={held || undefined} className={cn("touch-none cursor-grab data-held:cursor-grabbing", classNames?.ball)}
          onPointerDown={(e) => {
            const w = world.current;
            if (e.button || !w || w.act !== "stand" || w.gone || hand.current) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            const p = at(e);
            hand.current = { pointer: e.pointerId, dx: w.ball.x - p.x, dy: w.ball.y - p.y, start: { ...p, t: e.timeStamp }, moved: false, trail: [{ ...p, t: e.timeStamp }] };
            w.held = { x: w.ball.x, y: w.ball.y }; w.rolling = false; setHeld(true); if (!calm) wake();
          }}
          onPointerMove={(e) => { if (hand.current?.pointer === e.pointerId) hold(e); }} onPointerUp={release} onPointerCancel={release}
        >
          <circle r="24" className="fill-transparent" />
          <circle r={BALL} className="fill-(--ball)" />
          <g ref={seam}><path d="M-8 -7.5C-2.5 -4 -2.5 4 -8 7.5M8 -7.5C2.5 -4 2.5 4 8 7.5" className="stroke-white" strokeWidth="1.7" /></g>
        </g>
      </svg>
    </div>
  );
}

/* ---------- what it brings ---------- */

type FetchDogPageProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** What stands on the page. Without it, its title and address. */
  children?: (page: SitePage) => React.ReactNode;
  classNames?: ClassNames<"card" | "title" | "address" | "note">;
};

/** The page it brought, as a link. Before that, what to do. */
function FetchDogPage({ className, classNames, children, ...props }: FetchDogPageProps) {
  const { status, page, times, paperRef, onGo, words } = useFetchDog(), card = React.useRef<HTMLAnchorElement>(null);
  useIsoLayoutEffect(() => {
    const el = card.current, from = paperRef.current;
    if (!el || !from || !el.offsetWidth) return;
    paperRef.current = null;
    // The paper from its mouth falls down here and unfolds.
    const to = el.getBoundingClientRect(), x = from.left + from.width / 2 - to.left - to.width / 2, y = from.top + from.height / 2 - to.top - to.height / 2;
    const fall = `translate(${x}px, ${to.height * 0.1}px) scale(${from.width / to.width}, ${from.height / to.height})`;
    const moves = [
      el.animate([{ transform: `translate(${x}px, ${y + 8}px) scale(${from.width / to.width}, ${from.height / to.height})`, easing: "cubic-bezier(.4,.2,.8,.7)" }, { transform: fall, offset: 0.42, easing: "cubic-bezier(.3,0,.1,1)" }, { transform: "none" }], { duration: 620 }),
      ...[...el.children].map((child) => child.animate([{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], { duration: 760 })),
    ];
    return () => moves.forEach((move) => move.cancel());
  }, [times, paperRef]);
  return (
    <div data-slot="fetch-dog-page" data-status={status} className={cn("mt-4 grid min-h-[4.5rem] grid-cols-[minmax(0,1fr)] place-items-center", className)} {...props}>
      {status === "brought" && page ? (
        <a
          key={times} ref={card} href={page.href} data-slot="fetch-dog-card"
          className={cn("flex min-h-[4.5rem] w-full max-w-[340px] items-center gap-3 rounded-2xl bg-card px-5 py-2.5 text-start outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50", classNames?.card)}
          onClick={(e) => { if (!onGo || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); onGo(page); }}
        >
          {children ? children(page) : (
            <span className="min-w-0 flex-1">
              <span data-slot="fetch-dog-title" className={cn("block text-[17px] font-medium leading-6", classNames?.title)}>{page.title}</span>
              <span dir="ltr" data-slot="fetch-dog-address" className={cn("block truncate text-left font-mono text-[13px] leading-5 text-muted-foreground rtl:text-right", classNames?.address)}>{page.href}</span>
            </span>
          )}
          <svg aria-hidden viewBox="0 0 16 16" className="size-4 shrink-0 rtl:-scale-x-100" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8h10M9 4l4 4-4 4" /></svg>
        </a>
      ) : <p data-slot="fetch-dog-note" className={cn("text-balance text-[17px] leading-7 text-muted-foreground", classNames?.note)}>{status === "away" ? words.away : status === "none" ? words.none : words.hint}</p>}
    </div>
  );
}

/** Throws the ball, for whoever would rather press a button. Children replace its words. */
function FetchDogButton({ className, children, onClick, ...props }: React.ComponentProps<"button">) {
  const { status, times, throwRef, skip, words } = useFetchDog();
  return (
    <button
      type="button" data-slot="fetch-dog-button" aria-disabled={status === "away" || undefined}
      className={cn("mt-4 min-h-12 cursor-pointer rounded-xl bg-primary px-5 py-2 text-base font-medium text-primary-foreground outline-none transition-opacity duration-300 focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-disabled:cursor-default aria-disabled:opacity-40", className)}
      onClick={(e) => { onClick?.(e); if (!e.defaultPrevented && status !== "away") (throwRef.current ?? skip)(); }}
      {...props}
    >{children ?? (times > 0 ? words.again : words.fetch)}</button>
  );
}

const FetchDog = Object.assign(FetchDogRoot, { Yard: FetchDogYard, Page: FetchDogPage, Button: FetchDogButton });

export { FetchDog, FetchDogYard, FetchDogPage, FetchDogButton, type FetchDogLabels, type SitePage };
