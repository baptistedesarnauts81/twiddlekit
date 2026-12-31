"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { closest, steps, wrong, type SitePage } from "@/registry/default/lib/addresses";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";
import { RollingNumber } from "@/registry/default/ui/rolling-number";

type AddressFixLabels = {
  /** Beside the number, for an address that doesn't exist and for one that does. */
  missing: string;
  found: string;
  /** The address, for screen readers. */
  field: string;
  /** Above the pages that come close, and above the ones to start from when none does. */
  list: string;
  start: string;
  /** Read out while someone types. */
  exists: Label<{ title: string }>;
  close: Label<{ count: number }>;
};
const LABELS: AddressFixLabels = {
  missing: "Not found", found: "Found", field: "Address", list: "Did you mean", start: "Nothing close to that. Start here",
  exists: "{title} exists. Press Enter to open it.", close: ({ count }) => (count === 1 ? "1 page comes close" : `${count} pages come close`),
};

const SMOOTH = { duration: 0.38, ease: [0.3, 0, 0.1, 1] as [number, number, number, number] };
const ROLL = 520; // ms for the letters to be in place
const useIsoLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;
/** What the address bar would show after the site's name. */
const pathOf = (href: string) => { const path = href.replace(/^[a-z][a-z\d+.-]*:\/\/[^/]*/i, "").split(/[?#]/)[0]!; try { return decodeURI(path) || "/"; } catch { return path || "/"; } };
/** A server only knows two addresses as one when they really are. */
const plain = (href: string) => pathOf(href).replace(/(.)\/$/, "$1");

type AddressFixContextValue = {
  /** What is in the field. Null until the browser has told which address it is. */
  typed: string | null;
  /** The address people came with. */
  given: string | null;
  type: (address: string | null) => void;
  /** The page whose address is tried on, before anyone goes there. */
  tried: SitePage | null;
  attempt: (page: SitePage | null) => void;
  /** The page at the typed address, if there is one. */
  exact: SitePage | undefined;
  matches: SitePage[];
  near: boolean;
  count: number;
  go: (page: SitePage, event?: React.MouseEvent) => void;
  field: React.RefObject<HTMLTextAreaElement | null>;
  listRef: React.RefObject<HTMLUListElement | null>;
  id: string;
  words: AddressFixLabels;
};
const AddressFixContext = React.createContext<AddressFixContextValue | null>(null);

function useAddressFix() {
  const context = React.useContext(AddressFixContext);
  if (!context) throw new Error("AddressFix parts must be placed inside <AddressFix>.");
  return context;
}

type AddressFixProps = React.ComponentProps<"div"> & {
  /** The address that doesn't exist. Leave it out on your 404 page: it is read from the browser. */
  address?: string;
  /** The pages of your site. */
  pages: SitePage[];
  /** The `href`s to show when nothing comes close. Without it, the first ones in `pages`. */
  start?: string[];
  /** How many pages to suggest. */
  count?: number;
  /** Opens a page, such as `(page) => router.push(page.href)`. Without it, the browser does. */
  onGo?: (page: SitePage) => void;
  labels?: Partial<AddressFixLabels>;
};

const listen = () => () => {};
/** Spellcheck for an address that doesn't exist. Point at a page and the letters roll into place, until 404 reads 200. */
function AddressFixRoot({ address, pages, start, count = 3, onGo, labels, className, children, ...props }: AddressFixProps) {
  const here = React.useSyncExternalStore(listen, () => pathOf(window.location.pathname), () => null), given = address === undefined ? here : pathOf(address);
  const [own, setOwn] = React.useState<string | null>(null), [from, setFrom] = React.useState(given), [tried, setTried] = React.useState<SitePage | null>(null);
  if (from !== given) { setFrom(given); setOwn(null); setTried(null); }
  const calm = useReducedMotion(), field = React.useRef<HTMLTextAreaElement>(null), listRef = React.useRef<HTMLUListElement>(null), since = React.useRef(0), timer = React.useRef(0), id = React.useId();
  const typed = own ?? given, words = withLabels(LABELS, labels), asked = React.useDeferredValue(typed);
  const exact = React.useMemo(() => (typed === null ? undefined : pages.find((page) => plain(page.href) === plain(typed))), [typed, pages]);
  const { matches, near } = React.useMemo(() => {
    const some = asked === null ? [] : closest(asked, pages, count);
    if (some.length || asked === null) return { matches: some, near: true };
    const first = start?.flatMap((href) => pages.find((page) => page.href === href) ?? []) ?? pages;
    return { matches: first.slice(0, count), near: false };
  }, [asked, pages, count, start]);

  const attempt = React.useCallback((page: SitePage | null) => { if (timer.current) return; since.current = performance.now(); setTried(page); }, []);
  const go = React.useCallback((page: SitePage, event?: React.MouseEvent) => {
    if (event && (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return; // a new tab is up to the browser
    event?.preventDefault();
    if (timer.current) return;
    const ready = calm || page.href === exact?.href || (page.href === tried?.href && performance.now() - since.current > ROLL);
    setTried(page);
    // Whoever tapped sees what was wrong first, for half a second.
    timer.current = window.setTimeout(() => { timer.current = 0; if (onGo) onGo(page); else window.location.assign(page.href); }, ready ? 0 : ROLL);
  }, [calm, exact, tried, onGo]);
  React.useEffect(() => {
    // Back from there with the browser's button, the page is as it was left.
    const back = (e: PageTransitionEvent) => { if (e.persisted) setTried(null); };
    window.addEventListener("pageshow", back);
    return () => { window.removeEventListener("pageshow", back); window.clearTimeout(timer.current); timer.current = 0; };
  }, []);

  const context: AddressFixContextValue = { typed, given, type: (next) => { setOwn(next); setTried(null); }, tried, attempt, exact, matches, near, count, go, field, listRef, id, words };
  return (
    <AddressFixContext.Provider value={context}>
      <div data-slot="address-fix" data-found={!!(tried ?? exact)} className={cn("@container w-full max-w-[440px] text-foreground [--right:var(--sale)] [--wrong:var(--destructive)]", className)} {...props}>
        {children}
        <span role="status" className="sr-only">{own === null ? "" : exact ? write(words.exists, { title: exact.title }) : near ? write(words.close, { count: matches.length }) : words.start}</span>
      </div>
    </AddressFixContext.Provider>
  );
}

type AddressFixStatusProps = React.ComponentProps<"p"> & {
  classNames?: ClassNames<"number" | "word">;
};

/** The answer for the address in the field: 404, or 200 once there is a page. Children go under it. */
function AddressFixStatus({ className, classNames, children, ...props }: AddressFixStatusProps) {
  const { tried, exact, words } = useAddressFix(), found = !!(tried ?? exact);
  return (
    <p data-slot="address-fix-status" data-found={found} className={cn("group/status flex flex-wrap items-baseline gap-x-4 font-semibold", className)} {...props}>
      <RollingNumber value={found ? 200 : 404} format={{ useGrouping: false }} data-slot="address-fix-number" className={cn("text-[clamp(5rem,30cqi,8rem)] leading-none tracking-[-.02em] transition-[color] duration-400 group-data-[found=true]/status:text-(--right)", classNames?.number)} />
      {children ?? (
        <span data-slot="address-fix-word" className={cn("grid overflow-clip text-xl leading-7 tracking-tight text-muted-foreground", classNames?.word)}>
          <span aria-hidden={found} className="col-start-1 row-start-1 transition-[translate,opacity] duration-400 ease-[cubic-bezier(.3,0,.1,1)] group-data-[found=true]/status:translate-y-full group-data-[found=true]/status:opacity-0 motion-reduce:transition-none">{words.missing}</span>
          <span aria-hidden={!found} className="col-start-1 row-start-1 transition-[translate,opacity] duration-400 ease-[cubic-bezier(.3,0,.1,1)] group-data-[found=false]/status:-translate-y-full group-data-[found=false]/status:opacity-0 motion-reduce:transition-none">{words.found}</span>
        </span>
      )}
    </p>
  );
}

/* ---------- the address ---------- */

/** A place in the address. It keeps its `id` while letters come and go around it. */
type Cell = { id: number; char: string };
type Line = { text: string; cells: Cell[]; next: number };
const lineOf = (text: string): Line => { const cells = [...text].map((char, id) => ({ id, char })); return { text, cells, next: cells.length }; };
const ENDLESS = 200; // letters: nobody mends a longer address one by one, so the field shows it by itself
/** The same places with other letters, by the shortest way. */
function turn(line: Line, text: string): Line {
  const to = [...text];
  if (Math.max(line.cells.length, to.length) > ENDLESS) return lineOf(text);
  let next = line.next;
  const cells = steps(line.cells.map((cell) => cell.char), to).flatMap((step) => (step.to === undefined ? [] : [{ id: step.from === undefined ? next++ : line.cells[step.from]!.id, char: to[step.to]! }]));
  return { text, cells, next };
}
/** Most letters are as wide as a 0. Chinese, Japanese and Korean ones, and emoji, are twice as wide. */
const wide = (char: string) => (/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|\p{Extended_Pictographic}/u.test(char) ? "2ch" : "1ch");
const drop = { off: { y: "-105%" }, on: { y: 0 }, out: { y: "105%" } }; // the right letter pushes the wrong one out from above

type AddressFixFieldProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** For what is inside: `letter` is each place in the address, `mark` the line under it. */
  classNames?: ClassNames<"input" | "letter" | "mark">;
};

/** The address, with a wavy line under what is wrong with it. It can be changed. */
function AddressFixField({ className, classNames, style, onPointerDown, ...props }: AddressFixFieldProps) {
  const { typed, given, type, tried, attempt, exact, matches, near, go, field, listRef, id, words } = useAddressFix(), calm = useReducedMotion();
  const text = tried ? pathOf(tried.href) : typed ?? "", [line, setLine] = React.useState(() => ({ ...lineOf(text), moves: false, first: text.length }));
  // Someone who types sees their own letters at once. Only a page that is tried on rolls in, and out again.
  const rolls = !calm && (tried !== null || line.moves);
  let now = line;
  if (line.text !== text) { now = { ...turn(line, text), moves: tried !== null, first: rolls ? line.first : Infinity }; setLine(now); }
  const { cells } = now, endless = cells.length > ENDLESS, letters = cells.map((cell) => cell.char), best = near ? matches[0] : undefined;
  let marks: boolean[] = [];
  if (typed !== null && !endless) {
    if (tried) marks = wrong(letters, [...typed]); // where it was wrong
    else if (exact) marks = [];
    else if (best) marks = wrong(letters, [...pathOf(best.href)]);
    else marks = letters.map((char) => char !== "/");
  }
  // A long address gets smaller letters, so that it stays on one line for as long as they can be read.
  const type_ = "font-mono text-[length:clamp(1rem,(100cqi-2rem)/var(--letters)/.605,min(6cqi,1.5rem))] leading-[1.75] tracking-normal [font-variant-ligatures:none]";
  return (
    <div
      data-slot="address-fix-field" data-fixed={tried !== null || !!exact}
      className={cn("relative mt-4 grid cursor-text rounded-2xl bg-card px-4 py-2.5 ring-ring/50 transition-shadow has-focus-visible:ring-[3px]", type_, className)}
      style={{ "--letters": Math.max(1, given?.length ?? 0), ...style } as React.CSSProperties}
      onPointerDown={(e) => { onPointerDown?.(e); if (e.target !== field.current && !e.defaultPrevented) { e.preventDefault(); field.current?.focus(); } }}
      {...props}
    >
      {/* The box is always as high as its longest address, so nothing below it moves. All that is in it is a whole number of letters wide, so every line breaks at the same letter. */}
      {[typed ?? "", ...matches.map((page) => pathOf(page.href))].map((one, i) => <span key={i} aria-hidden className="invisible col-start-1 row-start-1 min-h-[1.75em] w-[calc(round(down,100%,1ch)+.4ch)] min-w-0 whitespace-pre-wrap break-all [line-break:anywhere]">{one.slice(0, ENDLESS)}</span>)}
      <span aria-hidden dir="ltr" className="pointer-events-none relative col-start-1 row-start-1 w-[calc(round(down,100%,1ch)+.4ch)] min-w-0 text-left">
        <AnimatePresence initial={false}>
          {!endless && cells.map(({ id: place, char }, i) => {
            const moving = rolls ? { ...SMOOTH, delay: Math.min(i, 30) * 0.006 } : { duration: 0 };
            return (
              <motion.span key={place} data-slot="address-fix-letter" className={cn("relative inline-block h-[1.75em] align-top", classNames?.letter)} style={{ width: wide(char) }} initial={{ width: 0 }} animate={{ width: wide(char) }} exit={{ width: 0 }} transition={moving}>
                <span className="absolute inset-0 overflow-clip [mask-image:linear-gradient(transparent,#000_16%,#000_84%,transparent)]">
                  <AnimatePresence initial={place >= now.first} propagate>
                    <motion.span key={char} className="absolute inset-0 flex justify-center whitespace-pre" variants={drop} initial="off" animate="on" exit="out" transition={moving}>{char}</motion.span>
                  </AnimatePresence>
                </span>
                <svg viewBox="0 0 10 6" preserveAspectRatio="none" className="absolute inset-x-0 bottom-[.02em] h-[.24em] w-full overflow-visible" fill="none">
                  {/* One wave for each letter, from crest to crest. It is pulled straight once the word is right. */}
                  <path
                    data-slot="address-fix-mark" d="M-.4 .6H0C2 .6 3 5.4 5 5.4S8 .6 10 .6h.4" vectorEffect="non-scaling-stroke" strokeWidth="1.75"
                    className={cn("origin-center transition-[scale,stroke,opacity] duration-400 ease-[cubic-bezier(.3,0,.1,1)] [transform-box:fill-box] motion-reduce:transition-none", marks[i] ? "opacity-100" : "opacity-0", tried ? "scale-y-[.004] stroke-(--right)" : "scale-y-100 stroke-(--wrong)", classNames?.mark)}
                  />
                </svg>
              </motion.span>
            );
          })}
        </AnimatePresence>
      </span>
      <textarea
        ref={field} rows={1} value={typed ?? ""} readOnly={typed === null} dir="ltr" aria-label={words.field} aria-controls={`${id}list`} spellCheck={false} autoComplete="off" autoCorrect="off" autoCapitalize="none" inputMode="url" enterKeyHint="go"
        data-slot="address-fix-input" className={cn("absolute inset-y-0 left-4 w-[calc(round(down,100%-2rem,1ch)+.4ch)] resize-none overflow-hidden whitespace-pre-wrap break-all [line-break:anywhere] bg-transparent py-2.5 text-left caret-foreground outline-none selection:bg-visitor/25", endless ? "overflow-y-auto [scrollbar-width:none]" : "text-transparent selection:text-transparent", tried && "caret-transparent", classNames?.input)}
        onChange={(e) => type(e.target.value.replace(/\s*[\r\n]+\s*/g, ""))}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter") { e.preventDefault(); const page = tried ?? exact ?? best; if (page) go(page); }
          else if (e.key === "Escape") { attempt(null); type(null); }
          else if (e.key === "ArrowDown") { const first = listRef.current?.querySelector<HTMLElement>("a"); if (first) { e.preventDefault(); first.focus(); } }
        }}
      />
    </div>
  );
}

/* ---------- the pages ---------- */

type AddressFixMatchesProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** What stands in each row. Without it, the title and the address of the page. */
  children?: (page: SitePage) => React.ReactNode;
  classNames?: ClassNames<"heading" | "list" | "page" | "title" | "address">;
};

/** The pages that come closest, or the ones to start from. */
function AddressFixMatches({ className, classNames, children, ...props }: AddressFixMatchesProps) {
  const { matches, near, count, tried, attempt, exact, go, field, listRef, id, words } = useAddressFix(), calm = useReducedMotion();
  const release = React.useRef(0), glide = calm ? { duration: 0 } : { duration: 0.3, ease: SMOOTH.ease }, first = tried ?? exact ?? (near ? matches[0] : undefined); // what Enter opens
  useIsoLayoutEffect(() => () => window.clearTimeout(release.current), []);
  const walk = (e: React.KeyboardEvent<HTMLUListElement>) => {
    const links = [...e.currentTarget.querySelectorAll<HTMLElement>("a")], at = links.indexOf(document.activeElement as HTMLElement), way = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (way === undefined || at < 0) return;
    e.preventDefault();
    if (at + way < 0) field.current?.focus(); else links[at + way]?.focus();
  };
  return (
    <div data-slot="address-fix-matches" className={cn("mt-5", className)} {...props}>
      <p id={`${id}heading`} data-slot="address-fix-heading" className={cn("px-4 text-[15px] leading-6 text-muted-foreground", !matches.length && "invisible", classNames?.heading)}>{near ? words.list : words.start}</p>
      <ul ref={listRef} id={`${id}list`} aria-labelledby={`${id}heading`} data-slot="address-fix-list" className={cn("relative mt-1", classNames?.list)} style={{ minHeight: `${Math.min(count, 12) * 3.5}rem` }} onKeyDown={walk}>
        <AnimatePresence initial={false} mode="popLayout">
          {matches.map((page) => (
            <motion.li key={page.href} layout={calm ? false : "position"} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={glide}>
              <a
                href={page.href} data-slot="address-fix-page" data-tried={tried?.href === page.href}
                className={cn("group/page flex min-h-14 items-center gap-3 rounded-2xl px-4 py-1.5 outline-none transition-colors duration-200 [-webkit-tap-highlight-color:transparent] focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[tried=true]:bg-foreground/6", classNames?.page)}
                onPointerEnter={() => { window.clearTimeout(release.current); attempt(page); }}
                // A finger leaves the row a moment before its click arrives.
                onPointerLeave={(e) => { if (e.pointerType === "mouse") attempt(null); else release.current = window.setTimeout(() => attempt(null), 80); }}
                onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) attempt(page); }} onBlur={() => attempt(null)}
                onClick={(e) => { window.clearTimeout(release.current); go(page, e); }}
              >
                {children ? children(page) : (
                  <span className="min-w-0 flex-1">
                    <span data-slot="address-fix-title" className={cn("block text-[17px] font-medium leading-6", classNames?.title)}>{page.title}</span>
                    <span dir="ltr" data-slot="address-fix-address" className={cn("block truncate text-left font-mono text-[13px] leading-5 text-muted-foreground rtl:text-right", classNames?.address)}>{pathOf(page.href)}</span>
                  </span>
                )}
                {first?.href === page.href && <kbd aria-hidden className="grid size-7 shrink-0 place-items-center rounded-lg bg-card text-muted-foreground shadow-[0_1px_0_1px_var(--border)] max-sm:hidden"><svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M13 3.5v4a2 2 0 0 1-2 2H3.5M6.5 6.5l-3 3 3 3" /></svg></kbd>}
              </a>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}

const AddressFix = Object.assign(AddressFixRoot, { Status: AddressFixStatus, Field: AddressFixField, Matches: AddressFixMatches });

export { AddressFix, AddressFixStatus, AddressFixField, AddressFixMatches, type AddressFixLabels, type SitePage };
