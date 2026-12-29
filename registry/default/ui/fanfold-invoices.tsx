"use client";

import * as React from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

type InvoiceStatus = "paid" | "due" | "failed" | "refunded";
type Invoice = {
  /** Its number, such as "INV-0042". */
  id: string;
  /** A day, such as "2026-12-01". */
  date: string;
  amount: number;
  status?: InvoiceStatus;
  /** What is on it. With these, the invoice unfolds when someone presses it. */
  lines?: { label: string; amount: number }[];
  /** Where the file is. Without one, `onDownload` does the work. */
  url?: string;
};
/** The texts on the paper. Dates, amounts and numbers come formatted, and `count` is the plain number, for plurals. */
type FanfoldInvoicesLabels = {
  count: Label<{ invoices: string; count: number }>;
  paid: string;
  due: string;
  failed: string;
  refunded: string;
  /** On the paper before the first invoice. */
  empty: string;
  /** On the pile: how many are still folded. */
  more: Label<{ left: string; count: number }>;
  /** The last line of an open invoice. */
  total: string;
  /** For screen readers, on the button of an invoice, also while it is on its way and after. */
  download: Label<{ id: string; date: string }>;
  downloading: Label<{ id: string; date: string }>;
  downloaded: Label<{ id: string; date: string }>;
};
const LABELS: FanfoldInvoicesLabels = {
  count: ({ invoices, count }) => `${invoices} ${count === 1 ? "invoice" : "invoices"}`,
  empty: "Your first invoice will be here",
  paid: "Paid", due: "Due", failed: "Payment failed", refunded: "Refunded",
  more: "{left} more", total: "Total", download: "Download invoice {id}", downloading: "Downloading invoice {id}", downloaded: "Invoice {id} downloaded",
};

type FanfoldInvoicesContextValue = {
  invoices: Invoice[];
  onDownload?: (invoice: Invoice) => unknown;
  day: (date: string) => string;
  money: (amount: number) => string;
  number: (count: number) => string;
  words: FanfoldInvoicesLabels;
};
const FanfoldInvoicesContext = React.createContext<FanfoldInvoicesContextValue | null>(null);

function useFanfoldInvoices() {
  const context = React.useContext(FanfoldInvoicesContext);
  if (!context) throw new Error("FanfoldInvoices parts must be placed inside <FanfoldInvoices>.");
  return context;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const smooth = (t: number) => { const at = clamp(t, 0, 1); return at * at * (3 - 2 * at); };
const EASE = [0.3, 0, 0.1, 1] as [number, number, number, number];
const MONTH: Intl.DateTimeFormatOptions = { month: "long", year: "numeric" };

type FanfoldInvoicesProps = React.ComponentProps<"div"> & {
  /** The newest first. */
  invoices: Invoice[];
  /** Called when someone wants the file of an invoice. Return a promise and the button waits for it. */
  onDownload?: (invoice: Invoice) => unknown;
  locale?: string;
  /** Any `Intl.NumberFormat` options, such as `{ style: "currency", currency: "EUR" }`. */
  format?: Intl.NumberFormatOptions;
  /** Any `Intl.DateTimeFormat` options, such as `{ dateStyle: "medium" }`. */
  dateFormat?: Intl.DateTimeFormatOptions;
  labels?: Partial<FanfoldInvoicesLabels>;
};

/** Past invoices on one long strip of fanfold paper. Pull it up and the older ones unfold out of the pile. */
function FanfoldInvoicesRoot({ invoices, onDownload, locale = "en-US", format, dateFormat = MONTH, labels, className, children, ...props }: FanfoldInvoicesProps) {
  const context = React.useMemo<FanfoldInvoicesContextValue>(() => {
    // The day as it is written, wherever the reader is.
    const days = new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...dateFormat }), money = new Intl.NumberFormat(locale, { style: "currency", currency: "USD", ...format }), number = new Intl.NumberFormat(locale);
    return {
      invoices, onDownload, words: withLabels(LABELS, labels), money: (amount) => money.format(amount), number: (count) => number.format(count),
      day: (date) => { const at = new Date(date); return Number.isNaN(at.getTime()) ? date : days.format(at); },
    };
  }, [invoices, onDownload, locale, format, dateFormat, labels]);
  return (
    <FanfoldInvoicesContext.Provider value={context}>
      <div data-slot="fanfold-invoices" className={cn("w-full max-w-[380px] overflow-hidden rounded-3xl border bg-card text-card-foreground", className)} {...props}>{children}</div>
    </FanfoldInvoicesContext.Provider>
  );
}

/** A row for the title and the count. */
function FanfoldInvoicesHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="fanfold-invoices-header" className={cn("flex items-baseline justify-between gap-3 px-6 pt-5 pb-4", className)} {...props} />;
}
function FanfoldInvoicesTitle({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="fanfold-invoices-title" className={cn("truncate text-lg font-semibold tracking-tight", className)} {...props} />;
}
/** How many there are. Children replace the text. */
function FanfoldInvoicesCount({ className, children, ...props }: React.ComponentProps<"p">) {
  const { invoices, words, number } = useFanfoldInvoices();
  return <p data-slot="fanfold-invoices-count" className={cn("shrink-0 text-[15px] text-muted-foreground tabular-nums", className)} {...props}>{children ?? write(words.count, { invoices: number(invoices.length), count: invoices.length })}</p>;
}

/* ---------- the paper ---------- */

const PANEL = 60; // px from one fold to the next
const LINE = 28; // px for a line of an open invoice
const FLAT = 150; // px above the bottom where the paper starts to fold, less in a low window
const REACH = 3 * PANEL; // over how much paper it gets from flat to folded
const STEEP = 84; // degrees each panel leans in the pile

/** The two panels an invoice unfolds: its lines and the total, shared between them. */
const linesOf = (invoice: Invoice) => (invoice.lines?.length ? invoice.lines.length + 1 : 0);
const detailOf = (invoice: Invoice) => { const lines = linesOf(invoice); return lines ? Math.ceil(lines / 2) * LINE + 6 : 0; };

/** Where a panel is: from the top of the window, how deep, how far it leans, and which way. */
type Place = { key: string; y: number; z: number; lean: number; back: boolean; tall: number };
/** How high the window is: as high as the paper, up to the rows it may show. So a few invoices have room to open. */
const roomFor = (long: number, most: number) => Math.min(most, Math.max(PANEL, long));
const flatIn = (room: number) => room - Math.min(FLAT, room * 0.46);
/**
 * Lays the strip down for a scroll position. In the window it is flat, and further down every other panel leans the other way,
 * steeper and steeper, until they lie on each other as a pile. Folds always meet, like on real paper.
 */
function layOut(invoices: Invoice[], open: Map<string, number>, scroll: number, most: number, calm: boolean) {
  const more = [...open].reduce((sum, [id, part]) => { const one = invoices.find((invoice) => invoice.id === id); return sum + (one ? 2 * detailOf(one) * unfolded(part) : 0); }, 0);
  const long = invoices.length * PANEL + more, room = roomFor(long, most), over = Math.max(0, long - room - scroll), full = calm ? 0 : smooth(over / REACH), edge = room - full * (room - flatIn(room));
  const opened = invoices.flatMap((invoice, i) => (open.has(invoice.id) ? [{ i, tall: detailOf(invoice), part: open.get(invoice.id)! }] : []));
  // Skips the ones above the window.
  let i = 0, at = 0;
  const lengthOf = (row: number) => PANEL + opened.reduce((sum, one) => sum + (one.i === row ? 2 * one.tall * unfolded(one.part) : 0), 0);
  if (opened.length) while (i < invoices.length && at + lengthOf(i) <= scroll) at += lengthOf(i++);
  else { i = clamp(Math.floor(scroll / PANEL), 0, invoices.length); at = i * PANEL; }
  // The last one above it stays, out of sight, so that the Tab key can go back to it.
  if (i > 0) at -= lengthOf(--i);
  const first = i, places: Place[] = [];
  let y = at - scroll, z = 0, folded = 0;
  const lay = (key: string, tall: number, back: boolean, part: number) => {
    const own = (1 - part) * 90, middle = at + (tall * Math.cos(rad(own))) / 2 - scroll, zone = full * STEEP * smooth((middle - edge) / REACH);
    const lean = (Math.acos(Math.cos(rad(own)) * Math.cos(rad(zone))) * 180) / Math.PI;
    places.push({ key, y, z, lean, back, tall });
    y += tall * Math.cos(rad(lean)); z += (back ? -1 : 1) * tall * Math.sin(rad(lean));
    at += tall * Math.cos(rad(own));
    return zone;
  };
  for (; i < invoices.length && y < room + 24; i++) {
    const invoice = invoices[i], back = i % 2 === 0, part = open.get(invoice.id);
    if (lay(invoice.id, PANEL, back, 1) > 45 || y > room + 8) folded++;
    if (part !== undefined) { lay(`${invoice.id}/0`, detailOf(invoice), !back, part); lay(`${invoice.id}/1`, detailOf(invoice), back, part); }
  }
  return { places, first, last: i, long, room, more: calm ? Math.max(0, Math.round((long - room - scroll) / PANEL)) : folded + invoices.length - i };
}
const rad = (degrees: number) => (degrees * Math.PI) / 180;
/** How much of a detail panel counts as paper, from edge-on to flat. */
const unfolded = (part: number) => Math.cos(rad((1 - part) * 90));
const styleOf = ({ y, z, lean, back, tall }: Place): React.CSSProperties => ({ height: tall, transform: `translate3d(0,${y.toFixed(2)}px,${z.toFixed(2)}px) rotateX(${(back ? -lean : lean).toFixed(2)}deg)`, ["--lean" as string]: Math.sin(rad(lean)).toFixed(3), visibility: lean > 89.5 ? "hidden" : "visible" });

type FanfoldInvoicesPaperProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** How many invoices it shows at once. The rest stays folded. */
  rows?: number;
  /** `sheet` is the paper of each panel, `line` a row of an open invoice, `more` the count on the pile. */
  classNames?: ClassNames<"empty" | "sheet" | "row" | "date" | "detail" | "amount" | "download" | "line" | "more">;
};

/** The strip. Scroll it or pull it by hand. Press an invoice to unfold what is on it. */
function FanfoldInvoicesPaper({ ref, rows = 5.5, className, classNames, style, ...props }: FanfoldInvoicesPaperProps) {
  const { invoices, words, day, money, number } = useFanfoldInvoices();
  const calm = useReducedMotion() ?? false;
  const frame = React.useRef<HTMLDivElement>(null), scroller = React.useRef<HTMLDivElement>(null), strip = React.useRef<HTMLOListElement>(null), spacer = React.useRef<HTMLDivElement>(null);
  React.useImperativeHandle(ref, () => frame.current!, []);
  const seen = useInView(frame);
  const most = Math.max(1, rows) * PANEL;

  const [opened, setOpened] = React.useState<string | null>(null);
  /** The invoices that are open, or on their way: how far, from 0 to 1. */
  const [parts] = React.useState(() => new Map<string, number>());
  const [start] = React.useState(() => layOut(invoices, new Map(), 0, most, false));
  const [shown, setShown] = React.useState({ first: start.first, last: start.last, more: start.more, open: [] as string[] });
  const goal = React.useRef<number | null>(null), wake = React.useRef(() => {}), put = React.useRef(() => {});

  React.useEffect(() => {
    if (!seen) return;
    const box = scroller.current!;
    let running = 0, last = 0;
    const draw = () => {
      const laid = layOut(invoices, parts, box.scrollTop, most, calm), known = new Map(laid.places.map((place) => [place.key, place]));
      if (spacer.current) spacer.current.style.height = `${Math.max(laid.room, laid.long)}px`;
      for (const panel of strip.current?.querySelectorAll<HTMLElement>("[data-panel]") ?? []) {
        const place = known.get(panel.dataset.panel!);
        if (!place) { panel.style.visibility = "hidden"; continue; }
        const { height, transform, visibility } = styleOf(place);
        Object.assign(panel.style, { height: `${height}px`, transform, visibility });
        panel.style.setProperty("--lean", Math.sin(rad(place.lean)).toFixed(3));
        panel.dataset.back = String(place.back);
      }
      frame.current?.style.setProperty("--room", `${laid.room}px`);
      frame.current?.style.setProperty("--above", clamp(box.scrollTop / 24, 0, 1).toFixed(2));
      const open = [...parts.keys()];
      setShown((was) => (was.first === laid.first && was.last === laid.last && was.more === laid.more && was.open.join() === open.join() ? was : { first: laid.first, last: laid.last, more: laid.more, open }));
    };
    const loop = (time: number) => {
      const dt = clamp((time - last) / 1000, 0, 0.034); // the first frame can start before it was asked for
      last = time;
      let busy = false;
      for (const [id, part] of parts) {
        const to = id === opened ? 1 : 0, next = calm ? to : part + Math.sign(to - part) * Math.min(Math.abs(to - part), dt / 0.5);
        if (next === part && next === to) { if (!to) parts.delete(id); continue; }
        parts.set(id, next); busy = true;
      }
      if (goal.current !== null) {
        const gap = goal.current - box.scrollTop, by = calm ? gap : gap * (1 - Math.exp(-9 * dt));
        if (Math.abs(gap) < 1) goal.current = null;
        else { const was = box.scrollTop; box.scrollTop = was + (Math.abs(by) < 1 ? Math.sign(gap) : by); if (box.scrollTop === was && !busy) goal.current = null; busy = true; }
      }
      draw();
      running = busy ? requestAnimationFrame(loop) : 0;
    };
    wake.current = () => { if (!running) { last = performance.now(); running = requestAnimationFrame(loop); } };
    put.current = draw;
    draw(); wake.current();
    const moved = () => { if (!running) draw(); }, stop = () => { goal.current = null; };
    box.addEventListener("scroll", moved, { passive: true });
    box.addEventListener("wheel", stop, { passive: true });
    box.addEventListener("touchstart", stop, { passive: true });
    return () => { cancelAnimationFrame(running); wake.current = put.current = () => {}; box.removeEventListener("scroll", moved); box.removeEventListener("wheel", stop); box.removeEventListener("touchstart", stop); };
  }, [seen, calm, invoices, most, opened, parts]);
  React.useLayoutEffect(() => { put.current(); }, [shown]); // a new panel is in its place from the first frame

  /** Brings an invoice, with what is on it, up to where the paper is flat once `open` is the one that is open. */
  const bring = (index: number, extra = 0, open = opened) => {
    const at = invoices.findIndex((one) => one.id === open), more = at < 0 ? 0 : 2 * detailOf(invoices[at]);
    const top = index * PANEL + (at >= 0 && at < index ? more : 0), flat = flatIn(roomFor(invoices.length * PANEL + more, most)), box = scroller.current!;
    if (top + PANEL + extra - box.scrollTop > flat) goal.current = Math.min(top, top + PANEL + extra - flat);
    else if (top < box.scrollTop) goal.current = top;
    wake.current();
  };
  const press = (invoice: Invoice, index: number) => {
    // One that leans too far to read comes up first.
    const extra = detailOf(invoice) * 2, folded = layOut(invoices, parts, scroller.current!.scrollTop, most, calm).places.some((place) => place.key === invoice.id && place.lean > 30);
    if (extra && !folded) { const next = opened === invoice.id ? null : invoice.id; if (next) parts.set(next, parts.get(next) ?? 0); setOpened(next); bring(index, next ? extra : 0, next); }
    else bring(index);
  };

  // A finger scrolls by itself. A mouse takes hold of the paper.
  const pull = React.useRef<{ y: number; from: number; zoom: number; going: boolean; last: number; time: number; speed: number } | null>(null);
  const dragged = React.useRef(false);
  const drop = (e: React.PointerEvent) => {
    const held = pull.current, box = scroller.current!;
    pull.current = null;
    if (!held?.going) return;
    // Held still before letting go, it stays where it is.
    const run = Math.abs(held.speed) > 40 && e.timeStamp - held.time < 80 ? held.speed * 0.22 : 0;
    if (run && !calm) { goal.current = clamp(box.scrollTop - run, 0, box.scrollHeight - box.clientHeight); wake.current(); }
  };

  return (
    <div ref={frame} data-slot="fanfold-invoices-paper" className={cn("@container relative overflow-hidden bg-muted/70 [--bar:color-mix(in_oklab,var(--visitor)_5%,var(--card))] [--hole:color-mix(in_oklab,var(--foreground)_14%,var(--card))] [--paper:var(--card)]", className)} style={{ height: "var(--room)", ["--room" as string]: `${roomFor(invoices.length * PANEL, most)}px`, ...style }} {...props}>
      <div
        ref={scroller} className="absolute inset-0 overflow-y-auto overscroll-y-auto outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onPointerDown={(e) => {
          dragged.current = false;
          if (e.pointerType !== "mouse" || e.button) return;
          const box = e.currentTarget;
          goal.current = null;
          pull.current = { y: e.clientY, from: box.scrollTop, zoom: box.getBoundingClientRect().height / box.offsetHeight || 1, going: false, last: e.clientY, time: e.timeStamp, speed: 0 };
        }}
        onPointerMove={(e) => {
          const held = pull.current;
          if (!held) return;
          if (!e.buttons) { drop(e); return; }
          const by = (e.clientY - held.y) / held.zoom;
          if (!held.going) { if (Math.abs(by) < 4) return; held.going = dragged.current = true; e.currentTarget.setPointerCapture(e.pointerId); }
          held.speed = held.speed * 0.6 + ((e.clientY - held.last) / held.zoom / Math.max(0.004, (e.timeStamp - held.time) / 1000)) * 0.4;
          held.last = e.clientY; held.time = e.timeStamp;
          e.currentTarget.scrollTop = held.from - by;
        }}
        onPointerUp={drop} onPointerCancel={() => { pull.current = null; dragged.current = false; }}
        onClickCapture={(e) => { if (dragged.current && e.detail) { e.preventDefault(); e.stopPropagation(); } dragged.current = false; }}
      >
        {!invoices.length && <p data-slot="fanfold-invoices-empty" className={cn("absolute inset-0 grid place-items-center px-6 text-center text-[15px] text-muted-foreground", classNames?.empty)}>{words.empty}</p>}
        <div ref={spacer} style={{ height: Math.max(start.room, start.long) }}>
          <ol ref={strip} className="sticky top-0 mx-1.5 h-(--room) overflow-clip select-none perspective-[1100px] @xs:mx-3">
            {invoices.slice(Math.max(0, shown.first - 1), shown.last + 1).map((invoice, n) => {
              const i = Math.max(0, shown.first - 1) + n, laid = start.places.find((place) => place.key === invoice.id), lines = linesOf(invoice), open = opened === invoice.id;
              return (
                <li key={invoice.id} aria-setsize={invoices.length} aria-posinset={i + 1} className="contents">
                  <Panel id={invoice.id} place={laid} bar={i % 2 === 1} className={classNames?.sheet}>
                    <button
                      type="button" data-slot="fanfold-invoices-row" aria-expanded={lines ? open : undefined}
                      className={cn("flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 pl-[18px] text-left @xs:gap-3 @xs:pl-5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset", classNames?.row)}
                      onClick={() => press(invoice, i)} onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) bring(i); }}
                    >
                      <span className="min-w-0 flex-1">
                        <span data-slot="fanfold-invoices-date" className={cn("block truncate text-[15px] leading-5 font-medium @max-[17rem]:text-sm", classNames?.date)}>{day(invoice.date)}</span>
                        <span data-slot="fanfold-invoices-detail" data-status={invoice.status} className={cn("flex text-[13px] leading-5 whitespace-pre text-muted-foreground", classNames?.detail)}>
                          <span className="truncate">{invoice.id}</span>
                          {invoice.status && <span className={cn("shrink-0", invoice.status === "failed" && "text-[color-mix(in_oklab,var(--destructive)_85%,var(--foreground))]", invoice.status === "due" && "text-foreground")}>{` · ${words[invoice.status]}`}</span>}
                        </span>
                      </span>
                      <span data-slot="fanfold-invoices-amount" className={cn("shrink-0 text-[15px] font-medium tabular-nums @max-[17rem]:text-sm", classNames?.amount)}>{money(invoice.amount)}</span>
                    </button>
                    <Download invoice={invoice} className={classNames?.download} onFocus={() => bring(i)} />
                  </Panel>
                  {lines > 0 && (open || shown.open.includes(invoice.id)) && [0, 1].map((half) => {
                    const each = Math.ceil(lines / 2), all = [...invoice.lines!, { label: words.total, amount: invoice.amount }];
                    const from = half * each, part = all.slice(from, from + each);
                    return (
                      <Panel key={half} id={`${invoice.id}/${half}`} bar={i % 2 === 1} className={classNames?.sheet}>
                        <span className="flex h-full min-w-0 flex-1 flex-col justify-center pr-7 pl-5">
                          {part.map((line, k) => (
                            <span key={k} data-slot="fanfold-invoices-line" data-total={from + k === lines - 1 || undefined} style={{ height: LINE }} className={cn("flex items-center gap-3 text-sm text-muted-foreground data-total:font-medium data-total:text-foreground", classNames?.line)}>
                              <span className="min-w-0 flex-1 truncate">{line.label}</span><span className="tabular-nums">{money(line.amount)}</span>
                            </span>
                          ))}
                        </span>
                      </Panel>
                    );
                  })}
                </li>
              );
            })}
          </ol>
        </div>
      </div>
      <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-3 bg-linear-to-b from-black/15 to-transparent opacity-(--above,0)" />
      <AnimatePresence initial={false}>
        {shown.more > 0 && (
          <motion.button
            type="button" data-slot="fanfold-invoices-more" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: calm ? 0 : 0.25, ease: EASE }}
            className={cn("absolute bottom-2.5 left-1/2 h-7 -translate-x-1/2 cursor-pointer rounded-full bg-foreground px-3 text-xs font-medium whitespace-nowrap text-background tabular-nums outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60", classNames?.more)}
            onClick={() => { goal.current = scroller.current!.scrollTop + 3 * PANEL; wake.current(); }}
          >
            {write(words.more, { left: number(shown.more), count: shown.more })}
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}

/** One panel of the strip, with holes on both sides, a perforated edge, and the light that falls on it as it leans. */
function Panel({ id, place, bar, className, children }: { id: string; place?: Place; bar: boolean; className?: string; children: React.ReactNode }) {
  const [first] = React.useState<React.CSSProperties>(() => (place ? styleOf(place) : { visibility: "hidden" }));
  return (
    <div data-panel={id} data-back={place?.back ?? true} className="group/panel absolute inset-x-0 top-0 origin-top" style={first}>
      <div
        data-slot="fanfold-invoices-sheet" data-bar={bar || undefined}
        className={cn(
          "flex size-full items-center border-t border-dashed border-foreground/15 bg-(--paper) bg-[radial-gradient(circle_at_center,var(--hole)_2.4px,transparent_3px),radial-gradient(circle_at_center,var(--hole)_2.4px,transparent_3px)] bg-size-[20px_15px] bg-position-[left_top,right_top] bg-repeat-y data-bar:bg-(--bar)", className,
        )}
      >
        {/* Nobody can read a panel in the pile, so its words fade as it gets there. */}
        <div className="flex size-full min-w-0 items-center opacity-[calc((1-var(--lean,0))*4)]">{children}</div>
      </div>
      <i aria-hidden className="pointer-events-none absolute inset-0 bg-black opacity-[calc(var(--lean,0)*.06)] group-data-[back=true]/panel:opacity-[calc(var(--lean,0)*.2)]" />
    </div>
  );
}

/** The arrow falls through its line. Once the file is there, it is a tick for a while. */
function Download({ invoice, className, onFocus }: { invoice: Invoice; className?: string; onFocus: () => void }) {
  const { onDownload, words, day } = useFanfoldInvoices();
  const calm = useReducedMotion();
  const [state, setState] = React.useState<"" | "waiting" | "done">("");
  const alive = React.useRef(true);
  React.useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  React.useEffect(() => {
    if (state !== "done") return;
    const timer = setTimeout(() => setState(""), 2400);
    return () => clearTimeout(timer);
  }, [state]);
  if (!invoice.url && !onDownload) return <span className="w-5 shrink-0" />;
  const label = write(state === "waiting" ? words.downloading : state === "done" ? words.downloaded : words.download, { id: invoice.id, date: day(invoice.date) });
  const go = async () => {
    if (state === "waiting") return;
    setState("waiting");
    try { await Promise.all([onDownload?.(invoice), new Promise((done) => setTimeout(done, calm ? 0 : 520))]); if (alive.current) setState("done"); }
    catch { if (alive.current) setState(""); }
  };
  const shared = {
    "data-slot": "fanfold-invoices-download", "data-state": state || "idle", "aria-label": label, onClick: go,
    onFocus: (e: React.FocusEvent<HTMLElement>) => { if (e.currentTarget.matches(":focus-visible")) onFocus(); },
    className: cn("mr-2 grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl text-muted-foreground outline-none transition-colors @xs:mr-4 @xs:ml-1 hover:bg-foreground/6 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=done]:text-(--sale)", className),
  };
  const icon = (
    <svg viewBox="0 0 20 20" aria-hidden className="size-5 overflow-hidden fill-none stroke-current" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 16.5h12" />
      <svg x="0" y="0" width="20" height="14.6" viewBox="0 0 20 14.6">
        <AnimatePresence initial={false} mode="popLayout">
          {state === "done"
            ? <motion.path key="tick" d="M5.5 8.6 8.8 11.8 14.6 5.4" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} exit={{ opacity: 0 }} transition={{ duration: calm ? 0 : 0.3, ease: EASE }} />
            : <motion.path key="arrow" d="M10 2.8v9.4M6.4 8.8l3.6 3.6 3.6-3.6" initial={{ y: calm ? 0 : -15 }} animate={state === "waiting" && !calm ? { y: [0, 15, -15, 0] } : { y: 0 }} exit={{ y: calm ? 0 : 15 }} transition={state === "waiting" ? { duration: 0.9, times: [0, 0.45, 0.451, 1], ease: EASE, repeat: Infinity } : { duration: calm ? 0 : 0.35, ease: EASE }} />}
        </AnimatePresence>
      </svg>
    </svg>
  );
  return invoice.url ? <a href={invoice.url} download draggable={false} {...shared}>{icon}</a> : <button type="button" {...shared}>{icon}</button>;
}

const FanfoldInvoices = Object.assign(FanfoldInvoicesRoot, { Header: FanfoldInvoicesHeader, Title: FanfoldInvoicesTitle, Count: FanfoldInvoicesCount, Paper: FanfoldInvoicesPaper });

export { FanfoldInvoices, FanfoldInvoicesHeader, FanfoldInvoicesTitle, FanfoldInvoicesCount, FanfoldInvoicesPaper, type FanfoldInvoicesLabels, type Invoice, type InvoiceStatus };
