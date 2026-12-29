import { flushSync } from "react-dom";

const OUT = "cubic-bezier(.2,.7,.2,1)";
let latest: ViewTransition | undefined;

/**
 * Changes which tiles are on the wall. The boxes stay and take the size of the new tiles, while what is in them changes.
 * Where the browser can't do that, or someone asked for less motion, the wall just changes.
 */
export function rearrange(wall: HTMLElement, change: () => void) {
  if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return flushSync(change);
  let named = [...wall.children] as HTMLElement[]; // a change that was cut short may have left some names behind
  /** Names the box in each place, and what comes below the wall. What is out of sight just changes. */
  const name = () => {
    for (const el of named) el.style.removeProperty("view-transition-name");
    const spots = ([...wall.children] as HTMLElement[]).map((el, i) => ({ el, name: `tile-${i}` }));
    const below = document.querySelector<HTMLElement>("[data-below-wall]");
    if (below) spots.push({ el: below, name: "below-wall" });
    const seen = spots.filter(({ el }) => { const box = el.getBoundingClientRect(); return box.bottom > 0 && box.top < innerHeight; });
    for (const spot of seen) spot.el.style.setProperty("view-transition-name", spot.name);
    named = seen.map(({ el }) => el);
    return seen.map((spot) => spot.name);
  };
  const before = name();
  let after: string[] = [];

  const sheet = document.createElement("style");
  sheet.textContent = `
    ::view-transition{pointer-events:none}
    ::view-transition-old(root){display:none}
    ::view-transition-new(root){animation:none}
    ::view-transition-group(*){animation-duration:560ms;animation-timing-function:cubic-bezier(.3,0,.1,1)}
    ::view-transition-old(*),::view-transition-new(*){animation-duration:260ms;width:100%;height:100%;object-fit:none;object-position:0 0}`;
  document.head.append(sheet);

  const running: Animation[] = [];
  const play = (pseudoElement: string, frames: PropertyIndexedKeyframes, options: KeyframeAnimationOptions) => {
    sheet.textContent += `${pseudoElement}{animation:none;mix-blend-mode:normal}`;
    running.push(document.documentElement.animate(frames, { fill: "both", pseudoElement, ...options }));
  };
  const transition = document.startViewTransition(() => { flushSync(change); after = name(); });
  latest = transition;
  transition.ready.then(() => {
    const old = (tile: string) => `::view-transition-old(${tile})`, fresh = (tile: string) => `::view-transition-new(${tile})`;
    const tiles = after.filter((tile) => tile !== "below-wall");
    tiles.filter((tile) => before.includes(tile)).forEach((tile, i) => {
      sheet.textContent += `::view-transition-group(${tile}){background:var(--muted);border-radius:28px;overflow:clip}`;
      play(old(tile), { opacity: [1, 0] }, { duration: 170, delay: i * 40, easing: "ease-out" });
      play(fresh(tile), { opacity: [0, 1], translate: ["0 14px", "0 0"] }, { duration: 420, delay: 130 + i * 40, easing: OUT });
    });
    // Places that are gone, or that weren't there.
    before.filter((tile) => !after.includes(tile)).forEach((tile) => play(old(tile), { opacity: [1, 0], scale: [1, 0.96] }, { duration: 220, easing: "cubic-bezier(.5,0,.9,.5)" }));
    after.filter((tile) => !before.includes(tile)).forEach((tile, i) => play(fresh(tile), { opacity: [0, 1], translate: ["0 28px", "0 0"] }, { duration: 460, delay: 160 + i * 50, easing: OUT }));
  }, () => {});
  transition.finished.finally(() => {
    for (const one of running) one.cancel();
    sheet.remove();
    if (latest === transition) { latest = undefined; for (const el of named) el.style.removeProperty("view-transition-name"); }
  });
}
