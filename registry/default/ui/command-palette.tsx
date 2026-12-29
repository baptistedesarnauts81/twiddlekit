"use client";

import * as React from "react";
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

/** The key press or click that picked a result. `event.preventDefault()` keeps the palette open. */
type CommandPaletteEvent = React.KeyboardEvent | React.MouseEvent;

/* ---------- finding ---------- */

type Entry = { id: string; group: string; value: string; /** In plain letters. */ keywords: string[]; el: HTMLElement; run: (event: CommandPaletteEvent) => void };
type Hit = Entry & { score: number; /** Which letters of the value were typed. */ letters: Set<number> };

const split = (text: string) => [...text.normalize("NFC")];
/** One plain lowercase letter for each letter, so é is found with e and the places still match. */
const plain = (text: string) => split(text).map((letter) => {
  const bare = split(letter.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase());
  return bare.length === 1 ? bare[0] : letter;
});
const indexOf = (text: string[], word: string[], from = 0) => {
  for (let at = from; at <= text.length - word.length; at++) if (word.every((letter, i) => text[at + i] === letter)) return at;
  return -1;
};

/** How well a name fits a word that was typed, from 0 to 1, and which letters fit. */
function fit(text: string[], word: string[]): [score: number, letters: number[]] {
  const starts = (i: number) => i === 0 || /[^\p{L}\p{N}]/u.test(text[i - 1]);
  const run = (from: number) => word.map((_, i) => from + i);
  const first = indexOf(text, word);
  if (first === 0) return [text.length === word.length ? 1 : 0.95, run(0)];
  for (let at = first; at > 0; at = indexOf(text, word, at + 1)) if (starts(at)) return [0.85, run(at)];
  if (first > 0) return [word.length > 1 ? 0.6 : 0.3, run(first)];
  // Loose letters: "ft" finds Flow tabs. Each one starts a word or follows the last one.
  const letters: number[] = [];
  for (const letter of word) {
    const from = letters.length ? letters[letters.length - 1] + 1 : 0;
    let at = text.indexOf(letter, from);
    while (at >= 0 && !starts(at) && !(letters.length && at === from)) at = text.indexOf(letter, at + 1);
    if (at < 0) return [0, []];
    letters.push(at);
  }
  return [0.4, letters];
}

/** Every word has to fit the name, or start a word in the keywords. One or two letters have to be a whole keyword. */
function match(entry: Entry, words: string[][]): Hit | null {
  const letters = new Set<number>(), name = plain(entry.value);
  let score = 1;
  for (const word of words) {
    const [best, where] = fit(name, word), text = word.join("");
    const other = entry.keywords.some((keyword) => keyword === text || (word.length > 2 && ` ${keyword}`.includes(` ${text}`))) ? 0.35 : 0;
    if (!best && !other) return null;
    where.forEach((at) => letters.add(at));
    score *= Math.max(best, other);
  }
  return { ...entry, score, letters };
}

/* ---------- the palette ---------- */

type CommandPaletteLabels = {
  /** The button that opens it, the window, the field and the results, for screen readers. */
  open: string;
  name: string;
  search: string;
  list: string;
  /** How many results there are, read out while someone searches: one, and any other number. */
  result: Label<{ count: number }>;
  results: Label<{ count: number }>;
  /** Shown when nothing fits. */
  empty: Label<{ query: string }>;
  /** What the keys at the bottom do. */
  move: string;
  select: string;
  close: string;
  /** What is on the Control and Escape keys. */
  ctrl: string;
  escape: string;
};
const LABELS: CommandPaletteLabels = {
  open: "Search", name: "Command palette", search: "Search", list: "Results", result: "{count} result", results: "{count} results",
  empty: "Nothing for “{query}”", move: "Move", select: "Select", close: "Close", ctrl: "Ctrl", escape: "esc",
};

type How = "type" | "key" | "pointer";
type PaletteContextValue = {
  id: string;
  open: boolean; setOpen: (open: boolean) => void;
  /** Stays true while it closes. */
  shown: boolean; hide: () => void;
  query: string; setQuery: (query: string) => void;
  hits: Hit[]; byId: Map<string, Hit>; groups: { name: string; hits: Hit[] }[];
  active: Hit | undefined; setActive: (id: string, how: How) => void;
  /** What changed the chosen result last. */
  how: How;
  add: (entry: Entry) => () => void;
  choose: (hit: Hit | undefined, event: CommandPaletteEvent) => void;
  /** The trigger that was pressed last. */
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  inputRef: React.RefObject<HTMLInputElement | null>;
  words: CommandPaletteLabels;
};
const PaletteContext = React.createContext<PaletteContextValue | null>(null);

function usePalette() {
  const context = React.useContext(PaletteContext);
  if (!context) throw new Error("CommandPalette parts must be placed inside <CommandPalette>.");
  return context;
}

/** Always the latest version of a function, without setting things up again when it changes. */
function useLatest<T extends (...args: never[]) => unknown>(fn: T) {
  const latest = React.useRef(fn);
  React.useLayoutEffect(() => { latest.current = fn; });
  return React.useCallback((...args: Parameters<T>) => latest.current(...args) as ReturnType<T>, []);
}

/** Hands an element to a ref of either kind. Returns how to take it back. */
function give<T>(ref: React.Ref<T> | undefined, el: T | null) {
  const undo = typeof ref === "function" ? ref(el) : undefined;
  if (ref && typeof ref === "object") ref.current = el;
  return typeof undo === "function" ? undo : () => { if (el !== null) give(ref, null); };
}
/** Keeps an element for ourselves, and also passes it on to the ref someone gave. */
function useBoth<T>(own: React.RefObject<T | null>, theirs: React.Ref<T> | undefined) {
  return React.useCallback((el: T | null) => {
    const undo = [give(own, el), give(theirs, el)];
    return () => undo.forEach((one) => one());
  }, [own, theirs]);
}

type CommandPaletteProps = {
  /** Set it together with `onOpenChange` to control it yourself. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The letter that opens and closes it together with ⌘, or Ctrl on Windows and Linux. Null for none. */
  shortcut?: string | null;
  labels?: Partial<CommandPaletteLabels>;
  children?: React.ReactNode;
};

/** Finds and does things from the keyboard. Its key stretches into a search field, the results roll out of it, and closing folds it back into the key. */
function CommandPaletteRoot({ open: openNow, onOpenChange, shortcut = "k", labels, children }: CommandPaletteProps) {
  const id = React.useId();
  const [own, setOwn] = React.useState(false);
  const [shown, setShown] = React.useState(false);
  const [query, setQueryNow] = React.useState("");
  const [picked, setPicked] = React.useState<{ id: string; how: How }>({ id: "", how: "type" });
  const [entries, setEntries] = React.useState<Entry[]>([]);
  const triggerRef = React.useRef<HTMLButtonElement>(null), inputRef = React.useRef<HTMLInputElement>(null);

  const open = openNow ?? own;
  if (open && !shown) { setShown(true); setQueryNow(""); setPicked({ id: "", how: "type" }); }

  const setOpen = useLatest((next: boolean) => { if (next === open) return; setOwn(next); onOpenChange?.(next); });
  const setQuery = React.useCallback((next: string) => { setQueryNow(next); setPicked({ id: "", how: "type" }); }, []);
  const setActive = React.useCallback((next: string, how: How) => setPicked({ id: next, how }), []);
  const hide = React.useCallback(() => setShown(false), []);
  const add = React.useCallback((entry: Entry) => {
    setEntries((all) => [...all, entry]);
    return () => setEntries((all) => all.filter((other) => other !== entry));
  }, []);

  const toggle = useLatest(() => setOpen(!open));
  React.useEffect(() => {
    if (!shortcut) return;
    const letter = shortcut.toLowerCase();
    const press = (e: KeyboardEvent) => {
      // Keyboards for other alphabets have the letter in the same place, under another name.
      const same = e.key?.toLowerCase() === letter || (e.key > "\x7f" && e.code === `Key${letter.toUpperCase()}`);
      if (e.defaultPrevented || !same || !(isMac() ? e.metaKey : e.ctrlKey) || e.altKey || e.shiftKey) return;
      e.preventDefault();
      if (!e.repeat) toggle();
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, [shortcut, toggle]);

  const found = React.useMemo(() => {
    const words = query.split(/\s+/).filter(Boolean).map(plain);
    const inOrder = [...entries].sort((a, b) => (a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1));
    const hits = inOrder.flatMap((entry) => match(entry, words) ?? []);
    const groups = new Map<string, Hit[]>();
    // While someone searches it is one list, with the best first. The groups come back when the field is empty.
    if (words.length) groups.set("", hits.sort((a, b) => b.score - a.score));
    else for (const hit of hits) groups.set(hit.group, [...(groups.get(hit.group) ?? []), hit]);
    const all = [...groups].map(([name, hits]) => ({ name, hits }));
    return { groups: all, hits: all.flatMap((group) => group.hits), byId: new Map(hits.map((hit) => [hit.id, hit])) };
  }, [entries, query]);
  const active = found.byId.get(picked.id) ?? found.hits[0];

  const choose = useLatest((hit: Hit | undefined, event: CommandPaletteEvent) => {
    if (!hit || !open) return;
    hit.run(event);
    if (!event.defaultPrevented) setOpen(false);
  });

  const context = React.useMemo<PaletteContextValue>(
    () => ({ id, open, setOpen, shown, hide, query, setQuery, ...found, active, setActive, how: picked.how, add, choose, triggerRef, inputRef, words: withLabels(LABELS, labels) }),
    [id, open, setOpen, shown, hide, query, setQuery, found, active, setActive, picked.how, add, choose, labels],
  );
  return <PaletteContext.Provider value={context}>{children}</PaletteContext.Provider>;
}

/* ---------- keys that go down with yours ---------- */

const isMac = () => /Mac|iP(hone|ad|od)/.test(navigator.platform);
const never = () => () => {};
/** Null until the browser says so, because the server can't know. */
const useMac = () => React.useSyncExternalStore(never, isMac, () => null);

const down = new Set<string>(), watchers = new Set<() => void>();
const tell = () => watchers.forEach((watcher) => watcher());
const nameOf = (e: KeyboardEvent) => (e.key === (isMac() ? "Meta" : "Control") ? "Mod" : e.key?.length === 1 ? e.key.toLowerCase() : e.key);
const push = (e: KeyboardEvent) => {
  const name = nameOf(e);
  down.add(name);
  tell();
  // While ⌘ is held, a Mac never says that another key was let go.
  if (e.metaKey && name !== "Mod") setTimeout(() => { down.delete(name); tell(); }, 160);
};
const lift = (e: KeyboardEvent) => { down.delete(nameOf(e)); tell(); };
const liftAll = () => { down.clear(); tell(); };
function watchKeys(watcher: () => void) {
  if (!watchers.size) { addEventListener("keydown", push, true); addEventListener("keyup", lift, true); addEventListener("blur", liftAll); }
  watchers.add(watcher);
  return () => {
    watchers.delete(watcher);
    if (!watchers.size) { removeEventListener("keydown", push, true); removeEventListener("keyup", lift, true); removeEventListener("blur", liftAll); }
  };
}
const useDown = (name: string) => React.useSyncExternalStore(watchKeys, () => down.has(name), () => false);

const glyphs: Record<string, string> = { Enter: "↵", ArrowUp: "↑", ArrowDown: "↓" };

type CommandPaletteKeyProps = Omit<React.ComponentProps<"kbd">, "name"> & { /** The name of the key, such as `k` or `Enter`. `Mod` is ⌘ on a Mac and Ctrl elsewhere. */ name: string };

/** A small key that goes down when you press the real one. */
function CommandPaletteKey({ name, className, children, ...props }: CommandPaletteKeyProps) {
  const mac = useMac(), words = React.useContext(PaletteContext)?.words ?? LABELS; // a key can also stand by itself
  const written = name === "Mod" ? (mac === null ? "" : mac ? "⌘" : words.ctrl) : name === "Escape" ? words.escape : glyphs[name] ?? name.toUpperCase();
  return (
    <kbd
      data-slot="command-palette-key" data-key={name} data-down={useDown(name) || undefined}
      className={cn(
        "inline-grid h-6 min-w-6 shrink-0 place-items-center rounded-[7px] border bg-card px-1 font-sans text-[13px] font-medium leading-none text-muted-foreground shadow-[0_2px_0_var(--border)] transition-[translate,box-shadow] duration-100 ease-out data-down:translate-y-0.5 data-down:shadow-[0_0_0_var(--border)] motion-reduce:transition-none",
        name === "Mod" && "min-w-[34px]", // wide enough for Ctrl, so nothing moves once the system is known
        className,
      )}
      {...props}
    >
      {children ?? written}
    </kbd>
  );
}

/** Opens the palette, which comes out of the last key in it. Shows ⌘ K unless you put something else in it. */
function CommandPaletteTrigger({ className, children, onClick, ...props }: React.ComponentProps<"button">) {
  const { id, triggerRef, setOpen, open, shown, words } = usePalette();
  return (
    <button
      type="button" aria-label={words.open} aria-haspopup="dialog" aria-expanded={open} aria-controls={shown ? id : undefined} data-slot="command-palette-trigger" data-palette={id} data-away={shown || undefined}
      className={cn(
        "inline-flex h-11 cursor-pointer items-center gap-1 rounded-full px-4 text-[15px] font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50",
        // The last key is out while it is a palette. It comes back down, then springs up.
        "data-away:[&_[data-key]:last-child]:translate-y-0.5 data-away:[&_[data-key]:last-child]:opacity-0", className,
      )}
      onClick={(e) => { onClick?.(e); if (e.defaultPrevented) return; triggerRef.current = e.currentTarget; setOpen(true); }}
      {...props}
    >
      {children ?? <><CommandPaletteKey name="Mod" /><CommandPaletteKey name="k" /></>}
    </button>
  );
}

/* ---------- the panel ---------- */

const EASE = [0.3, 0, 0.1, 1] as [number, number, number, number];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (n: number, low = 0, high = 1) => Math.max(low, Math.min(high, n));

type CommandPalettePanelProps = React.ComponentProps<"div"> & { classNames?: ClassNames<"backdrop" | "content"> };

/** The window. It holds the other parts, and they only exist while it is open. */
function CommandPalettePanel(props: CommandPalettePanelProps) {
  return usePalette().shown ? <Panel {...props} /> : null;
}

/** Keeps the page behind from scrolling, until the last panel is gone. */
let locks = 0, unlock = () => {};
function lockPage() {
  if (!locks++) {
    const page = document.documentElement, { overflow, scrollbarGutter } = page.style;
    if (innerWidth > page.clientWidth) page.style.scrollbarGutter = "stable"; // the page keeps its width without the scrollbar
    page.style.overflow = "hidden";
    unlock = () => { Object.assign(page.style, { overflow, scrollbarGutter }); };
  }
  return () => { if (!--locks) unlock(); };
}

function Panel({ className, classNames, children, ref, ...props }: CommandPalettePanelProps) {
  const { id, open, setOpen, hide, triggerRef, inputRef, words } = usePalette();
  const calm = useReducedMotion();
  const dialog = React.useRef<HTMLDialogElement>(null);
  const box = React.useRef<HTMLDivElement>(null);
  const inside = React.useRef<HTMLDivElement>(null);
  const cap = React.useRef<HTMLSpanElement>(null);
  const styles = React.useRef<string>(null); // the panel's own styles, while the ones for a move are in their place

  // A real modal dialog, so the browser keeps the focus in it and gives it back afterwards.
  React.useLayoutEffect(() => {
    const el = dialog.current!, free = lockPage();
    // A phone's keyboard covers the page without resizing it.
    const view = window.visualViewport, measure = () => el.style.setProperty("--view", `${view?.height ?? innerHeight}px`);
    measure();
    view?.addEventListener("resize", measure);
    el.showModal();
    inputRef.current?.focus();
    return () => {
      view?.removeEventListener("resize", measure);
      free();
      el.close();
    };
  }, [inputRef]);

  // It opens in two moves that overlap: the key gets wide, then the results roll out.
  const wide = useMotionValue(0), tall = useMotionValue(0);
  React.useLayoutEffect(() => {
    const el = box.current!, inner = inside.current!;
    const settle = () => { if (styles.current !== null) el.style.cssText = styles.current; inner.removeAttribute("style"); };
    settle();
    styles.current = el.style.cssText;
    const full = el.getBoundingClientRect(), round = parseFloat(getComputedStyle(el).borderTopLeftRadius);
    const size = { width: `${inner.offsetWidth}px`, height: `${inner.offsetHeight}px` }, bar = inputRef.current?.offsetHeight ?? 60;

    // It comes from the key on the page, or from a key of its own when that one is out of sight.
    const seen = (button: Element | null) => { const at = button?.getBoundingClientRect(); return !!at?.width && at.bottom > 0 && at.top < innerHeight; };
    const button = [triggerRef.current, ...document.querySelectorAll(`[data-palette="${id}"]`)].find(seen);
    const key = button && ([...button.querySelectorAll("[data-key]")].filter(seen).pop() ?? button), at = key?.getBoundingClientRect();
    const from = at ? { x: at.x, y: at.y, width: at.width, height: at.height, round: Math.min(at.height / 2, parseFloat(getComputedStyle(key!).borderTopLeftRadius) || 0) }
      : { x: full.x + full.width / 2 - 12, y: full.y + bar / 2 - 12, width: 24, height: 24, round: 7 };
    cap.current!.textContent = key?.hasAttribute("data-key") ? key.textContent : "";
    cap.current!.style.fontSize = key ? getComputedStyle(key).fontSize : "";

    const draw = () => {
      const a = wide.get(), b = tall.get(), height = mix(from.height, bar, a);
      cap.current!.style.opacity = String(calm ? 0 : 1 - clamp(a * 4));
      if (open && a === 1 && b === 1) { settle(); styles.current = null; return; }
      if (calm) { settle(); el.style.opacity = String(a); return; }
      Object.assign(el.style, {
        position: "fixed", left: "0", top: "0", margin: "0", maxWidth: "none", minHeight: "0",
        width: `${mix(from.width, full.width, a)}px`, height: `${mix(height, full.height, b)}px`, borderRadius: `${mix(from.round, Math.min(round, height / 2), clamp(a * 2))}px`,
        transform: `translate(${mix(from.x, full.x, a)}px, ${mix(from.y, full.y, a)}px)`, opacity: at ? "1" : String(clamp(a * 5)),
      });
      Object.assign(inner.style, { ...size, opacity: String(clamp(a * 4 - 1)) });
    };

    const off = [wide.on("change", draw), tall.on("change", draw)];
    const moves = calm ? [animate(wide, Number(open), { duration: 0.12 }), animate(tall, Number(open), { duration: 0.12 })]
      : open ? [animate(wide, 1, { duration: 0.28, ease: EASE }), animate(tall, 1, { duration: 0.34, delay: 0.08, ease: EASE })]
      : [animate(wide, 0, { duration: 0.24, delay: 0.12, ease: EASE }), animate(tall, 0, { duration: 0.22, ease: EASE })];
    draw();
    let current = true;
    if (!open) Promise.all(moves).then(() => { if (current) hide(); });
    return () => { current = false; moves.forEach((move) => move.stop()); off.forEach((stop) => stop()); };
  }, [id, open, calm, wide, tall, triggerRef, inputRef, hide]);

  return (
    <dialog
      ref={dialog} id={id} aria-label={words.name} data-slot="command-palette" data-state={open ? "open" : "closed"}
      className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-hidden bg-transparent p-0 text-foreground backdrop:bg-transparent data-[state=closed]:pointer-events-none print:hidden"
      // A file field in it says cancel too, and the news of an earlier close can come late.
      onCancel={(e) => { if (e.target !== e.currentTarget) return; e.preventDefault(); setOpen(false); }}
      onClose={(e) => { if (open && !e.currentTarget.open) setOpen(false); }}
      onKeyDown={(e) => {
        if (!e.currentTarget.contains(e.target as Node)) return;
        // The page behind doesn't get these keys, whatever listens there. Shortcuts still go through.
        if (!e.metaKey && !e.ctrlKey && !e.altKey) { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation(); }
        if (e.defaultPrevented || composing(e)) return;
        if (e.key === "Escape") { e.preventDefault(); setOpen(false); return; }
        // Typing always goes to the search field, wherever the last click was.
        const typing = (e.target as Element).closest("input, textarea, select, [contenteditable]");
        if (!typing && e.key.length === 1 && e.key !== " " && !e.metaKey && !e.ctrlKey && !e.altKey) inputRef.current?.focus();
      }}
      onMouseDown={(e) => { if (!(e.target as Element).closest("a, button, input, textarea, select, [tabindex]:not([data-slot=command-palette-list]), [contenteditable]")) e.preventDefault(); }}
    >
      <motion.div
        aria-hidden data-slot="command-palette-panel-backdrop" className={cn("absolute inset-0 bg-black/30 dark:bg-black/60", classNames?.backdrop)} onClick={() => setOpen(false)}
        initial={{ opacity: 0 }} animate={{ opacity: open ? 1 : 0 }} transition={{ duration: open ? 0.25 : 0.3 }}
      />
      <div
        ref={useBoth(box, ref)} data-slot="command-palette-panel"
        className={cn("relative mx-auto mt-3 h-[min(480px,calc(var(--view,100dvh)-24px))] w-[min(560px,calc(100%-24px))] overflow-hidden rounded-3xl border bg-card text-card-foreground shadow-2xl sm:mt-[max(12px,min(12vh,calc(50vh-240px)))]", className)}
        {...props}
      >
        <span ref={cap} aria-hidden className="absolute inset-0 grid place-items-center text-[13px] font-medium leading-none text-muted-foreground opacity-0" />
        <div ref={inside} data-slot="command-palette-panel-content" className={cn("relative flex h-full flex-col", classNames?.content)}>{children}</div>
      </div>
    </dialog>
  );
}

/** While someone picks a Japanese or Chinese word, the keys belong to that. Safari only says so with the number 229. */
const composing = (e: React.KeyboardEvent) => e.nativeEvent.isComposing || e.keyCode === 229;

/** Where people type. */
function CommandPaletteInput({ className, onKeyDown, ref, ...props }: Omit<React.ComponentProps<"input">, "value" | "onChange">) {
  const { id, query, setQuery, hits, active, setActive, choose, inputRef, words } = usePalette();
  return (
    <input
      ref={useBoth(inputRef, ref)} data-slot="command-palette-input" type="text" role="combobox" aria-expanded aria-controls={`${id}-list`} aria-activedescendant={active?.id} aria-autocomplete="list" aria-label={words.search}
      autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} enterKeyHint="go"
      value={query} onChange={(e) => setQuery(e.target.value)}
      className={cn("block h-15 w-full shrink-0 bg-transparent px-5 text-lg outline-none placeholder:text-muted-foreground", className)}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (e.defaultPrevented || composing(e)) return;
        const at = active ? hits.indexOf(active) : -1, last = hits.length - 1;
        if (e.key === "Enter") {
          // Held down, such as on the trigger, it chooses nothing.
          if (!e.repeat && active) choose(active, e);
          else if (!e.repeat) e.currentTarget.closest("dialog")?.querySelector<HTMLElement>("[data-slot=command-palette-empty] :is(a, button)")?.click();
          e.preventDefault();
          return;
        }
        const step = e.metaKey ? last : 1;
        const to = { ArrowDown: at === last ? 0 : at + step, ArrowUp: at === 0 ? last : at - step, PageDown: at + 6, PageUp: at - 6 }[e.key];
        if (to === undefined || last < 0) return;
        e.preventDefault();
        setActive(hits[clamp(to, 0, last)].id, "key");
      }}
      {...props}
    />
  );
}

/* ---------- the results ---------- */

/** A spring that never overshoots, worked out exactly so it is smooth at any frame rate. */
function glide(at: number, speed: number, to: number, pull: number, dt: number): [at: number, speed: number] {
  const off = at - to, push = speed + pull * off, left = Math.exp(-pull * dt);
  return [to + (off + push * dt) * left, (speed - pull * push * dt) * left];
}
const near = (a: number, b: number, by = 0.05) => Math.abs(a - b) < by;

type Row = { at: number; speed: number; to: number; height: number; seen: number; fade: number; on: boolean };
const EDGE = 40; // px kept in view above and below the chosen row

/** The results. Rows glide to their new place while you type, and the chosen one sits on a key. */
function CommandPaletteList({ className, classNames, children, ref, onWheel, onTouchMove, ...props }: React.ComponentProps<"div"> & { classNames?: ClassNames<"highlight"> }) {
  const { id, query, groups, hits, active, how, words } = usePalette();
  const calm = useReducedMotion();
  const view = React.useRef<HTMLDivElement>(null);
  const track = React.useRef<HTMLDivElement>(null);
  const mark = React.useRef<HTMLDivElement>(null);
  const rows = React.useRef(new Map<HTMLElement, Row>());
  const moving = React.useRef({ frame: 0, last: 0, fresh: true, query: "", active: "", mark: { at: 0, speed: 0, height: 0, grow: 0, seen: 0, fade: 0 }, scroll: { at: 0, speed: 0, to: null as number | null } });

  /** One step of everything that moves. Returns whether something still does. */
  const step = useLatest((dt: number) => {
    const { mark: m, scroll } = moving.current, el = view.current!, chosen = active && rows.current.get(active.el);
    const go = (at: number, speed: number, to: number, pull: number) => (calm ? [to, 0] : glide(at, speed, to, pull, dt)) as [number, number];
    let busy = false;
    if (scroll.to !== null) {
      [scroll.at, scroll.speed] = go(scroll.at, scroll.speed, scroll.to, 22);
      el.scrollTop = scroll.at;
      if (near(scroll.at, scroll.to, 0.5)) scroll.to = null; else busy = true;
    }
    for (const [row, r] of rows.current) {
      if (r.seen === (r.on ? 1 : 0) && r.at === r.to) continue; // already there
      if (r.seen < 0.01 && r.on) { r.at = r.to; r.speed = 0; } // new here, so it doesn't travel
      [r.at, r.speed] = go(r.at, r.speed, r.to, 24);
      [r.seen, r.fade] = go(r.seen, r.fade, r.on ? 1 : 0, r.on ? 18 : 34);
      if (near(r.at, r.to) && near(r.seen, r.on ? 1 : 0, 0.005)) Object.assign(r, { at: r.to, speed: 0, seen: r.on ? 1 : 0, fade: 0 }); else busy = true;
      Object.assign(row.style, { transform: `translateY(${r.at.toFixed(2)}px)`, opacity: r.seen.toFixed(3), visibility: r.seen < 0.01 ? "hidden" : "visible" });
    }
    if (chosen && m.seen < 0.01) Object.assign(m, { at: chosen.to, height: chosen.height });
    [m.at, m.speed] = go(m.at, m.speed, chosen?.to ?? m.at, 34);
    [m.height, m.grow] = go(m.height, m.grow, chosen?.height ?? m.height, 34);
    [m.seen, m.fade] = go(m.seen, m.fade, chosen ? 1 : 0, 30);
    if ((chosen && !near(m.at, chosen.to)) || !near(m.seen, chosen ? 1 : 0, 0.005)) busy = true;
    Object.assign(mark.current!.style, { transform: `translateY(${m.at.toFixed(2)}px)`, height: `${m.height.toFixed(2)}px`, opacity: m.seen.toFixed(3) });
    return busy;
  });

  const wake = React.useCallback(() => {
    const now = moving.current;
    if (now.frame) return;
    now.last = performance.now();
    const tick = (time: number) => {
      const dt = clamp((time - now.last) / 1000, 0.001, 0.034);
      now.last = time;
      now.frame = step(dt) ? requestAnimationFrame(tick) : 0;
    };
    now.frame = requestAnimationFrame(tick);
  }, [step]);
  React.useEffect(() => { const now = moving.current; return () => { cancelAnimationFrame(now.frame); now.frame = 0; }; }, []);

  // Works out where every row belongs. The frames above take them there.
  React.useLayoutEffect(() => {
    const el = view.current!, now = moving.current, all = rows.current, found = new Set(track.current!.querySelectorAll<HTMLElement>("[data-row]"));
    for (const row of all.keys()) if (!found.has(row)) all.delete(row);
    const heads = new Map<string | undefined, HTMLElement>();
    for (const row of found) {
      const r = all.get(row) ?? { at: 0, speed: 0, to: 0, height: 0, seen: 0, fade: 0, on: false };
      all.set(row, Object.assign(r, { on: false, height: row.offsetHeight }));
      if (row.dataset.head) heads.set(row.dataset.head, row);
    }
    let y = 8;
    const put = (row?: HTMLElement) => { const r = row && all.get(row); if (r) { Object.assign(r, { on: true, to: y }); y += r.height; } };
    for (const group of groups) {
      if (y > 8) y += 8;
      put(heads.get(group.name));
      group.hits.forEach((hit) => put(hit.el));
    }
    const was = el.scrollTop, chosen = active && all.get(active.el);
    track.current!.style.height = `${y + 8}px`;
    const typed = now.query !== query, stepped = now.active !== active?.id;
    Object.assign(now, { query, active: active?.id });
    if (typed) {
      // Back to the top. The rows keep their place on the screen and glide from there.
      now.scroll.to = null;
      el.scrollTop = 0;
      for (const r of all.values()) r.at -= was;
      now.mark.at -= was;
    } else if (chosen && stepped && how === "key") {
      const top = active === hits[0] ? 0 : chosen.to - EDGE, bottom = chosen.to + chosen.height + EDGE - el.clientHeight, to = was > top ? top : was < bottom ? bottom : null;
      if (to !== null) Object.assign(now.scroll, now.scroll.to === null && { at: was, speed: 0 }, { to: clamp(to, 0, Math.max(0, y + 8 - el.clientHeight)) });
    }
    if (now.fresh && hits.length) {
      // On screen right away: only the panel moves when it opens.
      now.fresh = false;
      for (const [row, r] of all) { Object.assign(r, { at: r.to, seen: r.on ? 1 : 0 }); Object.assign(row.style, { transform: `translateY(${r.at}px)`, opacity: r.seen, visibility: r.on ? "visible" : "hidden" }); }
      if (chosen) Object.assign(now.mark, { at: chosen.to, height: chosen.height, seen: 1 });
      step(0.001);
    }
    wake();
  }, [groups, hits, active, how, query, step, wake]);

  return (
    <div
      ref={useBoth(view, ref)} data-slot="command-palette-list" tabIndex={-1}
      className={cn("relative min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-2 outline-none [mask-image:linear-gradient(transparent,#000_8px,#000_calc(100%-20px),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", className)}
      onWheel={(e) => { moving.current.scroll.to = null; onWheel?.(e); }} onTouchMove={(e) => { moving.current.scroll.to = null; onTouchMove?.(e); }}
      {...props}
    >
      <div ref={track} id={`${id}-list`} role="listbox" aria-label={words.list} className="relative">
        <div ref={mark} aria-hidden className="absolute inset-x-0 top-0 opacity-0"><Cap className={classNames?.highlight} /></div>
        {children}
      </div>
      <span role="status" className="sr-only">{query && write(hits.length === 1 ? words.result : words.results, { count: hits.length })}</span>
    </div>
  );
}

/** The key under the chosen row. It goes down with Enter. */
function Cap({ className }: { className?: string }) {
  return <div data-slot="command-palette-list-highlight" data-down={useDown("Enter") || undefined} className={cn("absolute inset-x-0 bottom-[3px] top-px rounded-xl border bg-foreground/[.05] shadow-[0_2px_0_var(--border)] transition-[translate,box-shadow] duration-75 data-down:translate-y-0.5 data-down:shadow-[0_0_0_var(--border)] motion-reduce:transition-none", className)} />;
}

const GroupContext = React.createContext("");

/** Results that belong together, under a heading, which gets the `className`. While someone searches, the heading moves beside each result. */
function CommandPaletteGroup({ label, className, children, ...props }: React.ComponentProps<"div"> & { label: string }) {
  const id = React.useId();
  return (
    <div role="group" aria-labelledby={id} data-slot="command-palette-group" {...props}>
      <div id={id} data-row data-head={label} className={cn("absolute inset-x-0 top-0 h-8 truncate px-3.5 text-[13px] leading-8 text-muted-foreground opacity-0", className)}>{label}</div>
      <GroupContext.Provider value={label}>{children}</GroupContext.Provider>
    </div>
  );
}

type CommandPaletteItemProps = Omit<React.ComponentProps<"div">, "onSelect"> & {
  /** Its name, which is also what people search for. */
  value: string;
  /** Other words that should find it. */
  keywords?: string[];
  /** Called with the key press or click. Call `event.preventDefault()` to keep the palette open. */
  onSelect?: (event: CommandPaletteEvent) => void;
  /** `group` is the heading beside it, while someone searches. */
  classNames?: ClassNames<"group">;
};

const NameContext = React.createContext<{ value: string; letters?: Set<number> }>({ value: "" });

/** One result. Shows its name unless you put something else in it. */
function CommandPaletteItem({ value, keywords, onSelect, className, classNames, children, onClick, onPointerMove, ref, id: ownId, ...props }: CommandPaletteItemProps) {
  const { byId, active, setActive, add, choose, query } = usePalette();
  const madeId = React.useId(), id = ownId ?? madeId, group = React.useContext(GroupContext), el = React.useRef<HTMLDivElement>(null);
  const run = useLatest((event: CommandPaletteEvent) => onSelect?.(event));
  const words = keywords?.join("\n") ?? "", hit = byId.get(id), letters = hit?.letters.size ? hit.letters : undefined;
  const name = React.useMemo(() => ({ value, letters }), [value, letters]);
  React.useLayoutEffect(() => add({ id, group, value, keywords: words.split("\n").filter(Boolean).map((word) => plain(word).join("")), el: el.current!, run }), [add, id, group, value, words, run]);
  return (
    <div
      ref={useBoth(el, ref)} id={id} role="option" aria-selected={active?.id === id} aria-hidden={!hit || undefined} data-row data-slot="command-palette-item"
      className={cn("absolute inset-x-0 top-0 flex h-11 cursor-pointer select-none items-center gap-3 px-3.5 text-[15px] opacity-0", !hit && "pointer-events-none", className)}
      onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) choose(hit, e); }}
      onPointerMove={(e) => {
        onPointerMove?.(e);
        if (hit && e.pointerType === "mouse" && (e.movementX || e.movementY) && active?.id !== id) setActive(id, "pointer");
      }}
      {...props}
    >
      <NameContext.Provider value={name}>{children ?? <CommandPaletteName />}</NameContext.Provider>
      {group && <span aria-hidden data-slot="command-palette-item-group" className={cn("min-w-0 flex-1 truncate text-right text-[13px] text-muted-foreground transition-opacity duration-200", classNames?.group, !query && "opacity-0")}>{group}</span>}
    </div>
  );
}

/** The text in pieces that were typed and pieces that weren't. */
function runs(text: string, letters: Set<number>) {
  const all: [text: string, typed: boolean][] = [];
  split(text).forEach((letter, i) => {
    const last = all[all.length - 1], typed = letters.has(i);
    if (last?.[1] === typed) last[0] += letter; else all.push([letter, typed]);
  });
  return all;
}

/** The name of a result, where the letters you typed stand out. For results that also have an icon or a picture. */
function CommandPaletteName({ className, classNames, ...props }: Omit<React.ComponentProps<"span">, "children"> & { classNames?: ClassNames<"typed"> }) {
  const { value, letters } = React.useContext(NameContext);
  return (
    <span data-slot="command-palette-name" className={cn("truncate", letters && "text-muted-foreground", className)} {...props}>
      {letters ? runs(value, letters).map(([text, typed], i) => <span key={i} data-slot={typed ? "command-palette-name-typed" : undefined} className={typed ? cn("text-foreground", classNames?.typed) : undefined}>{text}</span>) : value}
    </span>
  );
}

type CommandPaletteEmptyProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** Can be a function that gets what was typed. */
  children?: React.ReactNode | ((query: string) => React.ReactNode);
};

/** Shown when nothing fits. Enter presses the first link or button in it. */
function CommandPaletteEmpty({ className, children, ...props }: CommandPaletteEmptyProps) {
  const { hits, query, words } = usePalette();
  const calm = useReducedMotion();
  if (hits.length || !query.trim()) return null;
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: calm ? 0 : 0.2, delay: calm ? 0 : 0.06 }}>
      <div data-slot="command-palette-empty" className={cn("px-3.5 py-3 text-[15px] text-muted-foreground [overflow-wrap:anywhere]", className)} {...props}>
        {typeof children === "function" ? children(query.trim()) : children ?? write(words.empty, { query: query.trim() })}
      </div>
    </motion.div>
  );
}

/* ---------- beside and below the list ---------- */

type CommandPalettePreviewProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** Gets the value of the chosen result. */
  children: (value: string) => React.ReactNode;
  classNames?: ClassNames<"content">;
};

/** Shows more about the chosen result, once you stop on it. What is too tall is made smaller to fit. */
function CommandPalettePreview({ className, classNames, children, ref, ...props }: CommandPalettePreviewProps) {
  const { active } = usePalette();
  const calm = useReducedMotion();
  const box = React.useRef<HTMLDivElement>(null);
  const [value, setValue] = React.useState<string>();
  const [room, setRoom] = React.useState(false); // nothing is loaded where the preview is hidden, such as on a phone
  const next = active?.value, first = value === undefined;
  React.useEffect(() => {
    const timer = setTimeout(() => setValue(next), first ? 340 : 150); // the first one waits until the panel is open
    return () => clearTimeout(timer);
  }, [next, first]);
  React.useEffect(() => {
    const watch = new ResizeObserver(() => setRoom(!!box.current?.offsetWidth));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={useBoth(box, ref)} data-slot="command-palette-preview" className={cn("relative hidden min-w-0 flex-1 overflow-hidden rounded-2xl bg-muted md:block", className)} {...props}>
      <AnimatePresence initial={false}>
        {room && value !== undefined && (
          <motion.div
            key={value} data-slot="command-palette-preview-content" className={cn("absolute inset-0 p-5", classNames?.content)} initial={{ opacity: 0, y: calm ? 0 : 10 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.32, ease: EASE, delay: 0.05 } }} exit={{ opacity: 0, transition: { duration: 0.12 } }}
          >
            <Fit>{children(value)}</Fit>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Fit({ children }: { children: React.ReactNode }) {
  const outer = React.useRef<HTMLDivElement>(null), inner = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const watch = new ResizeObserver(() => {
      const scale = Math.min(1, outer.current!.clientHeight / Math.max(1, inner.current!.offsetHeight));
      inner.current!.style.transform = scale < 1 ? `scale(${scale})` : "";
    });
    watch.observe(outer.current!);
    watch.observe(inner.current!);
    return () => watch.disconnect();
  }, []);
  return <div ref={outer} className="grid size-full grid-rows-[100%] place-items-center"><div ref={inner} className="grid w-full place-items-center">{children}</div></div>;
}

type CommandPaletteFooterProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** Can be a function that gets the value of the chosen result. */
  children?: React.ReactNode | ((value: string | undefined) => React.ReactNode);
  /** One key, or two, with what they do. */
  classNames?: ClassNames<"hint">;
};

/** The line at the bottom that shows which keys work. */
function CommandPaletteFooter({ className, classNames, children, ...props }: CommandPaletteFooterProps) {
  const { active, words } = usePalette();
  const hint = (keys: string[], text: string, more?: string) => (
    <span data-slot="command-palette-footer-hint" className={cn("flex items-center gap-1", more, classNames?.hint)}>
      {keys.map((name) => <CommandPaletteKey key={name} name={name} />)}<span className="ml-1.5">{text}</span>
    </span>
  );
  return (
    <div data-slot="command-palette-footer" className={cn("hidden h-12 shrink-0 items-center gap-5 px-5 text-[13px] text-muted-foreground sm:flex", className)} {...props}>
      {typeof children === "function" ? children(active?.value) : children ?? <>
        {hint(["ArrowUp", "ArrowDown"], words.move)}{hint(["Enter"], words.select)}{hint(["Escape"], words.close, "ml-auto")}
      </>}
    </div>
  );
}

const CommandPalette = Object.assign(CommandPaletteRoot, {
  Trigger: CommandPaletteTrigger, Key: CommandPaletteKey, Panel: CommandPalettePanel, Input: CommandPaletteInput, List: CommandPaletteList, Group: CommandPaletteGroup,
  Item: CommandPaletteItem, Name: CommandPaletteName, Empty: CommandPaletteEmpty, Preview: CommandPalettePreview, Footer: CommandPaletteFooter,
});

export {
  CommandPalette, CommandPaletteTrigger, CommandPaletteKey, CommandPalettePanel, CommandPaletteInput, CommandPaletteList, CommandPaletteGroup,
  CommandPaletteItem, CommandPaletteName, CommandPaletteEmpty, CommandPalettePreview, CommandPaletteFooter,
  type CommandPaletteEvent, type CommandPaletteLabels,
};
