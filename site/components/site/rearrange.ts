import { flushSync } from "react-dom";

export type Style = "reshape" | "light" | "glide" | "turn";

const EASE = "cubic-bezier(.3,0,.1,1)", OUT = "cubic-bezier(.2,.7,.2,1)", IN = "cubic-bezier(.5,0,.9,.5)";
let latest: ViewTransition | undefined;

type Spot = { el: HTMLElement; name: string; box: DOMRect };

/** Changes which tiles are on the wall, and moves from the old wall to the new one. `chip` is what was pressed. */
export function rearrange(wall: HTMLElement, chip: HTMLElement, change: () => void, style: Style) {
  if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return flushSync(change);
  const root = document.documentElement, from = chip.getBoundingClientRect();
  const x = from.left + from.width / 2, y = from.top + from.height / 2;
  let named = [...wall.children] as HTMLElement[]; // a change that was cut short may have left some names behind
  const nameOf = (el: HTMLElement, i: number, side: string) => (style === "reshape" ? `tile-${i}` : style === "glide" ? `tile-${el.dataset.demo}` : `${side}-${i}`);
  /** Gives everything on the screen its own layer. What is out of sight just changes. */
  const name = (side: string): Spot[] => {
    for (const el of named) el.style.removeProperty("view-transition-name");
    const tiles = [...wall.children] as HTMLElement[], below = document.querySelector<HTMLElement>("[data-below-wall]");
    const all = tiles.map((el, i) => ({ el, name: nameOf(el, i, side) }));
    if (below && style !== "light") all.push({ el: below, name: "below" });
    const spots = all.map((one) => ({ ...one, box: one.el.getBoundingClientRect() })).filter(({ box }) => box.bottom > 0 && box.top < innerHeight);
    for (const { el, name: id } of spots) el.style.setProperty("view-transition-name", id);
    named = spots.map(({ el }) => el);
    return spots;
  };
  const before = name("old");
  let after: Spot[] = [];

  const sheet = document.createElement("style");
  sheet.textContent = `
    ::view-transition{pointer-events:none}
    ::view-transition-old(root){display:none}
    ::view-transition-new(root){animation:none}
    ::view-transition-group(*){animation-duration:560ms;animation-timing-function:${EASE}}
    ::view-transition-old(*),::view-transition-new(*){animation-duration:260ms;width:100%;height:100%;object-fit:none;object-position:0 0}`;
  document.head.append(sheet);

  const running: Animation[] = [];
  const play = (pseudoElement: string, frames: Keyframe[] | PropertyIndexedKeyframes, options: KeyframeAnimationOptions) => {
    running.push(root.animate(frames, { fill: "both", pseudoElement, ...options }));
  };
  const transition = document.startViewTransition(() => { flushSync(change); after = name("new"); });
  latest = transition;
  transition.ready.then(() => {
    const has = (list: Spot[], s: Spot) => list.some((other) => other.name === s.name);
    const leaving = before.filter((s) => !has(after, s)), coming = after.filter((s) => !has(before, s)), staying = after.filter((s) => has(before, s) && s.name !== "below");
    const old = (s: Spot) => `::view-transition-old(${s.name})`, fresh = (s: Spot) => `::view-transition-new(${s.name})`;
    const own = (list: string[]) => { if (list.length) sheet.textContent += `${list.join()}{animation:none;mix-blend-mode:normal}`; };
    own([...leaving.map(old), ...coming.map(fresh)]);
    const far = ({ box }: Spot) => Math.hypot(box.left + box.width / 2 - x, box.top + box.height / 2 - y);

    if (style === "reshape") {
      // The boxes stay and take the size of the new ones, while what is in them changes.
      own([...staying.map(old), ...staying.map(fresh)]);
      for (const s of staying) sheet.textContent += `::view-transition-group(${s.name}){background:var(--muted);border-radius:28px;overflow:clip}`;
      staying.forEach((s, i) => {
        play(old(s), { opacity: [1, 0] }, { duration: 170, delay: i * 40, easing: "ease-out" });
        play(fresh(s), { opacity: [0, 1], translate: ["0 14px", "0 0"] }, { duration: 420, delay: 130 + i * 40, easing: OUT });
      });
      leaving.forEach((s) => play(old(s), { opacity: [1, 0], scale: [1, 0.96] }, { duration: 220, easing: IN }));
      coming.forEach((s, i) => play(fresh(s), { opacity: [0, 1], translate: ["0 28px", "0 0"] }, { duration: 460, delay: 160 + i * 50, easing: OUT }));
    } else if (style === "glide") {
      // Tiles that stay keep their name, so they glide to their new place.
      leaving.forEach((s) => play(old(s), { opacity: [1, 0], scale: [1, 0.96] }, { duration: 170, easing: IN }));
      coming.forEach((s, i) => play(fresh(s), { opacity: [0, 1], translate: ["0 32px", "0 0"], scale: [0.97, 1] }, { duration: 480, delay: 140 + i * 60, easing: OUT }));
    } else if (style === "turn") {
      // Each tile turns over, with the new one on its back. It starts at the chip and spreads.
      const turn = (from: number, to: number) => ({ transform: [`perspective(1600px) rotateY(${from}deg)`, `perspective(1600px) rotateY(${to}deg)`] });
      leaving.forEach((s) => play(old(s), turn(0, 90), { duration: 190, delay: far(s) * 0.3, easing: IN }));
      coming.forEach((s) => play(fresh(s), turn(-90, 0), { duration: 420, delay: 190 + far(s) * 0.3, easing: OUT }));
    } else {
      // A soft edge of light spreads from the chip, with the new wall behind it.
      try { CSS.registerProperty({ name: "--light", syntax: "<length>", inherits: true, initialValue: "0px" }); } catch { /* it is there already */ }
      const soft = 280, time = 780, reach = Math.hypot(Math.max(x, innerWidth - x), innerHeight - y) + soft;
      const mask = (s: Spot, inside: string, outside: string) => `{mask-image:radial-gradient(circle at ${x - s.box.left}px ${y - s.box.top}px,${inside} calc(var(--light) - ${soft}px),${outside} var(--light))}`;
      for (const s of leaving) sheet.textContent += old(s) + mask(s, "transparent", "#000");
      for (const s of coming) sheet.textContent += fresh(s) + mask(s, "#000", "transparent");
      for (const s of [...leaving.map(old), ...coming.map(fresh)]) play(s, { opacity: [1, 1] }, { duration: time }); // keeps the layers until the light has passed
      running.push(root.animate({ "--light": ["0px", `${reach}px`] } as PropertyIndexedKeyframes, { duration: time, easing: "cubic-bezier(.4,.1,.4,1)", fill: "both" }));
    }
  }, () => {});
  transition.finished.finally(() => {
    for (const one of running) one.cancel();
    sheet.remove();
    if (latest === transition) { latest = undefined; for (const el of named) el.style.removeProperty("view-transition-name"); }
  });
}
