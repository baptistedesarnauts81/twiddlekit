"use client";

import * as React from "react";
import { animate, motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";

/** How the guide gives you privacy: eyes closed (though it tries to sneak a look), hands over its eyes, or turned around. */
type Shy = "shut" | "hands" | "turn";
type Mood = "calm" | "happy" | "worried";

type WelcomeGuideContextValue = {
  shy: Shy;
  mood: Mood;
  /** "hidden" in a password field, "shown" when that password is made readable. */
  secret: "hidden" | "shown" | null;
  /** Where to look, in pixels on the screen. Null is straight ahead. */
  look: React.RefObject<(() => { x: number; y: number } | null)>;
};
const WelcomeGuideContext = React.createContext<WelcomeGuideContextValue | null>(null);

type WelcomeGuideProps = React.ComponentProps<"div"> & {
  shy?: Shy;
  /** Set it to "happy" when the form is sent. A field that isn't valid worries the guide by itself for a moment. */
  mood?: Mood;
};

/** Watches the fields placed inside it, for the `Character` to react to. */
function WelcomeGuideRoot({ ref, shy = "shut", mood = "calm", className, ...props }: WelcomeGuideProps) {
  const root = React.useRef<HTMLDivElement>(null);
  React.useImperativeHandle(ref, () => root.current!, []);
  const look = React.useRef<() => { x: number; y: number } | null>(() => null);
  const [secret, setSecret] = React.useState<"hidden" | "shown" | null>(null);
  const [worried, setWorried] = React.useState(false);

  React.useEffect(() => {
    const area = root.current!;
    const secrets = new WeakSet<Element>();
    let field: HTMLElement | null = null, mouse: { x: number; y: number } | null = null, timer = 0;
    look.current = () => (field ? caretOf(field) : mouse);

    const read = () => {
      const hidden = field instanceof HTMLInputElement && field.type === "password";
      if (hidden) secrets.add(field!);
      setSecret(hidden ? "hidden" : field && secrets.has(field) ? "shown" : null);
    };
    // "Show password" changes the field's type.
    const types = new MutationObserver(read);
    const enter = (e: FocusEvent) => {
      const to = e.target as HTMLElement;
      // Pressing the button next to a password must not make the guide look up at once.
      if (!to.matches("input, textarea, select, [contenteditable]")) { if (!field || !secrets.has(field)) { field = to; read(); } return; }
      field = to;
      types.disconnect(); types.observe(field, { attributes: true, attributeFilter: ["type"] });
      read();
    };
    const leave = (e: FocusEvent) => { if (!area.contains(e.relatedTarget as Node | null)) { field = null; read(); } };
    const wrong = () => { setWorried(true); clearTimeout(timer); timer = window.setTimeout(() => setWorried(false), 1700); };
    const relax = () => { clearTimeout(timer); setWorried(false); };
    const move = (e: PointerEvent) => { mouse = e.pointerType === "mouse" ? { x: e.clientX, y: e.clientY } : null; };
    area.addEventListener("focusin", enter); area.addEventListener("focusout", leave);
    area.addEventListener("invalid", wrong, true); window.addEventListener("pointermove", move);
    area.addEventListener("input", relax);
    return () => {
      types.disconnect(); clearTimeout(timer);
      area.removeEventListener("focusin", enter); area.removeEventListener("focusout", leave);
      area.removeEventListener("invalid", wrong, true); window.removeEventListener("pointermove", move);
      area.removeEventListener("input", relax);
    };
  }, []);

  const context = React.useMemo(() => ({ shy, secret, look, mood: mood === "calm" && worried ? "worried" as const : mood }), [shy, secret, mood, worried]);
  return (
    <WelcomeGuideContext.Provider value={context}>
      <div ref={root} data-slot="welcome-guide" className={cn("w-full max-w-[380px]", className)} {...props} />
    </WelcomeGuideContext.Provider>
  );
}

let ruler: CanvasRenderingContext2D | null = null;
/** Where the text cursor is, or the middle of anything that has none. */
function caretOf(field: HTMLElement) {
  const box = field.getBoundingClientRect(), y = box.top + box.height / 2;
  const types = ["text", "email", "search", "tel", "url", "password", "number"];
  if (!(field instanceof HTMLInputElement) || !types.includes(field.type)) return { x: box.left + box.width / 2, y };
  const style = getComputedStyle(field);
  ruler ??= document.createElement("canvas").getContext("2d");
  if (ruler) ruler.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  // Email fields don't tell where the cursor is; the end is the best guess.
  const before = field.value.slice(0, field.selectionEnd ?? field.value.length);
  const x = box.left + parseFloat(style.paddingLeft) + (ruler?.measureText(before).width ?? 0) - field.scrollLeft;
  return { x: Math.min(box.right, Math.max(box.left, x)), y };
}

/* ---------- the character ---------- */

const INK = "#171717";
const SPRING = { stiffness: 130, damping: 23 }; // settles without overshoot
const EDGE = 92; // the character leans on this line, which is the bottom of its box
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** A spring that jumps when motion is reduced. */
function useGlide(goal: number, calm: boolean | null, options = SPRING) {
  const value = useSpring(goal, options);
  React.useEffect(() => { if (calm) value.jump(goal); else value.set(goal); }, [goal, calm, value]);
  return value;
}

/** An eyelid: 0 is open, 1 is closed. Closes quickly, and takes `opening` seconds to open. */
function useLid(goal: number, opening: number, calm: boolean | null) {
  const lid = useMotionValue(goal);
  React.useEffect(() => {
    if (calm) { lid.jump(goal); return; }
    const closing = goal > lid.get();
    const run = animate(lid, goal, { duration: closing ? 0.2 : opening, ease: closing ? "easeOut" : "easeInOut" });
    return () => run.stop();
  }, [goal, opening, calm, lid]);
  return lid;
}

/** True now and then while `on`, for a look that was not allowed. Typing catches it in the act. */
function useSneak(on: boolean) {
  const [sneaky, setSneaky] = React.useState(false);
  React.useEffect(() => {
    if (!on) return;
    let timer = 0, since = 0;
    const stop = () => { since = 0; clearTimeout(timer); setSneaky(false); timer = window.setTimeout(start, 2400 + Math.random() * 2400); };
    const start = () => { since = performance.now(); setSneaky(true); timer = window.setTimeout(stop, 2000); };
    // Not at once, or someone who types without a pause would never see it.
    const caught = () => { if (since && performance.now() - since > 750) stop(); };
    timer = window.setTimeout(start, 1100);
    document.addEventListener("input", caught);
    return () => { clearTimeout(timer); document.removeEventListener("input", caught); setSneaky(false); };
  }, [on]);
  return on && sneaky;
}

/**
 * Leans on whatever comes right below it, such as the card with your form. Set its size with `className`, such as `w-48`,
 * and its colour with `[--guide:var(--primary)]`.
 */
function WelcomeGuideCharacter({ className, ...props }: Omit<React.ComponentProps<"div">, "children">) {
  const context = React.useContext(WelcomeGuideContext);
  if (!context) throw new Error("WelcomeGuide parts must be placed inside <WelcomeGuide>.");
  const { shy, mood, secret, look } = context;
  const id = React.useId();
  const calm = useReducedMotion();
  const svg = React.useRef<SVGSVGElement>(null);

  const happy = mood === "happy", hiding = secret !== null && !happy, peek = secret === "shown" && !happy;
  const joy = useGlide(happy ? 1 : 0, calm, { stiffness: 90, damping: 19 });
  const worry = useGlide(mood === "worried" && !hiding ? 1 : 0, calm);
  const left = useGlide(hiding && shy === "hands" ? 1 : 0, calm);
  const right = useGlide(hiding && shy === "hands" ? (peek ? 0.62 : 1) : 0, calm);
  const turn = useGlide(hiding && shy === "turn" ? (peek ? 0.36 : 1) : 0, calm, { stiffness: 80, damping: 18 });
  const sneaky = useSneak(hiding && shy === "shut" && !peek && !calm);
  const sneak = useGlide(sneaky ? 1 : 0, calm);
  const shutLeft = useLid(hiding && shy === "shut" ? 1 : 0, 0.4, calm);
  const shutRight = useLid(hiding && shy === "shut" ? (peek ? 0.3 : sneaky ? 0.5 : 1) : 0, sneaky ? 0.8 : 0.4, calm);
  const lookX = useSpring(0, SPRING), lookY = useSpring(0, SPRING);
  const shake = useMotionValue(0), wave = useMotionValue(0), blink = useMotionValue(0);

  // Follow the text cursor, or the mouse when no field is in use.
  React.useEffect(() => {
    const face = svg.current!; // kept, because the ref is empty a moment before this stops
    let frame = 0;
    const watch = () => {
      frame = requestAnimationFrame(watch);
      const box = face.getBoundingClientRect(), at = look.current();
      const x = at && !happy ? Math.tanh((at.x - box.left - box.width / 2) / 150) : 0;
      const y = at && !happy ? Math.tanh((at.y - box.top - box.height * 0.7) / 130) : 0;
      if (calm) { lookX.jump(x); lookY.jump(y); } else { lookX.set(x); lookY.set(y); }
    };
    watch();
    return () => cancelAnimationFrame(frame);
  }, [look, calm, happy, lookX, lookY]);

  React.useEffect(() => {
    if (calm) return;
    let timer = 0;
    const next = () => { timer = window.setTimeout(() => { animate(blink, [0, 1, 0], { duration: 0.22 }); next(); }, 2200 + Math.random() * 3800); };
    next();
    return () => clearTimeout(timer);
  }, [calm, blink]);
  React.useEffect(() => {
    if (calm || mood === "calm") return;
    const run = mood === "worried" ? animate(shake, [0, -1, 1, -0.6, 0], { duration: 1.1, ease: "easeInOut" }) : animate(wave, [0, 1, -1, 1, -1, 0], { duration: 2.6, ease: "easeInOut", delay: 0.25 });
    return () => { run.stop(); shake.set(0); wave.set(0); };
  }, [mood, calm, shake, wave]);

  const headX = useTransform([lookX, shake], ([x, s]: number[]) => x * 5 + s * 3);
  const headY = useTransform([lookY, joy], ([y, j]: number[]) => y * 2.5 - j * 9);
  const tilt = useTransform([lookX, turn, sneak], ([x, t, s]: number[]) => x * 4 * (1 - t) + s * 3.5);
  const earsX = useTransform([lookX, shake], ([x, s]: number[]) => -x * 3 - s * 2);
  const faceX = useTransform([lookX, shake, turn], ([x, s, t]: number[]) => (x * 9 + s * 6) * (1 - t) - t * 84);
  const faceY = useTransform([lookY, joy], ([y, j]: number[]) => y * 6 * (1 - j));
  const pupilX = useTransform(lookX, (x) => x * 4.6), pupilY = useTransform(lookY, (y) => y * 4.6);
  // One corner of the mouth goes up when it is up to something.
  const smile = useTransform([joy, worry, sneak], ([j, w, s]: number[]) => `M${-9 + s * 3} ${s}Q${s * 3} ${mix(9, -5, w) + j * 3 - s * 2} 9 ${-s * 3}`);
  const laugh = useTransform(joy, [0.3, 1], [0, 1]);
  const ears = useTransform(turn, [0, 1], [1, 1.08]);
  const hands = { left, right, joy, wave, lookX, lookY };
  return (
    <div data-slot="welcome-guide-character" className={cn("pointer-events-none relative z-10 mx-auto w-44 [--guide:var(--visitor)]", className)} {...props}>
      <svg ref={svg} viewBox={`0 0 160 ${EDGE}`} className="block w-full overflow-visible" aria-hidden>
        <defs>
          <clipPath id={`${id}edge`}><rect x="-40" y="-60" width="240" height={EDGE + 60} /></clipPath>
          <clipPath id={`${id}head`}><circle cx="80" cy="78" r="50" /></clipPath>
        </defs>
        <g clipPath={`url(#${id}edge)`}>
          <motion.g style={{ x: headX, y: headY, rotate: tilt, transformBox: "view-box", transformOrigin: "50% 100%" }}>
            <motion.g style={{ x: earsX, scaleX: ears, transformBox: "view-box", transformOrigin: "50% 50%", fill: "color-mix(in oklab, var(--guide) 90%, black)" }}>
              <circle cx="46" cy="40" r="15" /><circle cx="114" cy="40" r="15" />
            </motion.g>
            <circle cx="80" cy="78" r="50" style={{ fill: "var(--guide)" }} />
            <g clipPath={`url(#${id}head)`}>
              <motion.g style={{ x: faceX, y: faceY }}>
                <motion.g fill="#fff" style={{ opacity: useTransform(joy, (j) => 0.28 * j) }}><ellipse cx="50" cy="72" rx="7" ry="4.6" /><ellipse cx="110" cy="72" rx="7" ry="4.6" /></motion.g>
                <Eye x={66.5} shut={shutLeft} blink={blink} joy={joy} pupilX={pupilX} pupilY={pupilY} />
                <Eye x={93.5} shut={shutRight} blink={blink} joy={joy} pupilX={pupilX} pupilY={pupilY} />
                <g transform="translate(80 76)">
                  <motion.path d={smile} fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
                  <motion.path d="M-9 0H9A9 9 0 0 1-9 0Z" fill="#fff" style={{ opacity: laugh }} />
                </g>
              </motion.g>
            </g>
          </motion.g>
          <Arm side={-1} {...hands} /><Arm side={1} {...hands} />
        </g>
        <Hand side={-1} {...hands} /><Hand side={1} {...hands} />
      </svg>
    </div>
  );
}

type EyeProps = { x: number } & Record<"shut" | "blink" | "joy" | "pupilX" | "pupilY", MotionValue<number>>;
function Eye({ x, shut, blink, joy, pupilX, pupilY }: EyeProps) {
  const lid = useTransform([shut, blink, joy], ([s, b, j]: number[]) => Math.max(s, b, Math.min(1, j * 1.6)));
  const id = React.useId();
  // The lid comes down from the top, a little curved.
  const open = useTransform(lid, (l) => `M-13 ${-13 + 25 * l}Q0 ${-13 + 27 * l} 13 ${-13 + 25 * l}V13H-13Z`);
  const line = useTransform(lid, [0.8, 1], [0, 1]);
  const curve = useTransform(joy, (j) => `M-8 ${4 - j}Q0 ${mix(12, -11, j)} 8 ${4 - j}`);
  return (
    <g transform={`translate(${x} 58)`}>
      <clipPath id={id}><motion.path d={open} /></clipPath>
      <g clipPath={`url(#${id})`}>
        <circle r="11.5" fill="#fff" />
        <motion.circle r="6.2" fill={INK} style={{ x: pupilX, y: pupilY }} />
      </g>
      <motion.path d={curve} fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" style={{ opacity: line }} />
    </g>
  );
}

type HandProps = { side: -1 | 1 } & Record<"left" | "right" | "joy" | "wave" | "lookX" | "lookY", MotionValue<number>>;
/** Hands rest on the edge, go up to the eyes to cover them, and up in the air for joy. */
function useHand({ side, left, right, joy, wave, lookX, lookY }: HandProps) {
  const x = useTransform([side < 0 ? left : right, joy, wave, lookX], ([c, j, w, l]: number[]) => mix(mix(80 + side * 47, 80 + side * 13.5 + l * 13, c), 80 + side * 66 + w * 4, j));
  const y = useTransform([side < 0 ? left : right, joy, wave, lookY], ([c, j, w, l]: number[]) => mix(mix(EDGE, 59 + l * 7, c), 36 + Math.abs(w) * 2, j));
  return { x, y };
}
function Hand(props: HandProps) {
  const { x, y } = useHand(props);
  const { side, left, right, joy } = props;
  const rx = useTransform([side < 0 ? left : right, joy], ([c, j]: number[]) => mix(mix(12, 15.5, c), 11, j));
  const ry = useTransform([side < 0 ? left : right, joy], ([c, j]: number[]) => mix(mix(8, 14, c), 11, j));
  const fingers = useTransform([side < 0 ? left : right, joy], ([c, j]: number[]) => Math.max(0, c * 2 - 1) * (1 - j));
  return (
    <>
      <motion.ellipse cx={x} cy={y} rx={rx} ry={ry} style={{ fill: "color-mix(in oklab, var(--guide) 80%, white)" }} />
      <motion.g style={{ x, y, opacity: fingers, stroke: "var(--guide)" }} strokeWidth="2.4" strokeLinecap="round"><path d="M-4.6 -9v6M4.6 -9v6" /></motion.g>
    </>
  );
}
function Arm(props: HandProps) {
  const { x, y } = useHand(props);
  const d = useTransform([x, y], ([hx, hy]: number[]) => {
    const up = Math.min(1, (EDGE - hy) / 30); // the elbow only shows once the hand has left the edge
    return `M${80 + props.side * (47 + 6 * up)} ${EDGE + 14}Q${80 + props.side * (47 + 13 * up)} ${mix(EDGE, hy, 0.75)} ${hx} ${hy}`;
  });
  return <motion.path d={d} fill="none" strokeWidth="12" strokeLinecap="round" style={{ stroke: "color-mix(in oklab, var(--guide) 88%, black)" }} />;
}

const WelcomeGuide = Object.assign(WelcomeGuideRoot, { Character: WelcomeGuideCharacter });

export { WelcomeGuide, WelcomeGuideCharacter };
