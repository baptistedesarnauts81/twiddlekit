"use client";

import * as React from "react";
import { animate, motion, usePresence, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";
import { useCanvas } from "@/registry/default/hooks/use-canvas";
import { draw, greet, makeBoat, MOST, muster, step, stir, whoIsAt, type Boat, type Look, type Passenger, type Teammate } from "@/registry/default/lib/invite-boat";

/** What it writes by itself. Pass your own to `labels`, all or a few. */
type InviteBoatLabels = {
  /** Who someone is, in the tooltip and read out for the boat. */
  joined: string;
  invited: string;
  /** The button in the tooltip. */
  remove: string;
  /** On the field, and read out for it. */
  input: string;
  /** Sends the invites. */
  button: string;
  /** A number comes along twice: as it is written, and plain as `count`, for plurals. */
  people: Label<{ people: string; count: number }>;
  seats: Label<{ taken: string; total: string; count: number }>;
  /** Shown when nothing was typed, or something that is not an email. */
  empty: string;
  invalid: Label<{ text: string }>;
  /** Everyone who was typed is in the boat already. */
  aboard: Label<{ name: string }>;
  /** More emails than seats. */
  room: Label<{ left: string; count: number }>;
  /** No seats at all. */
  full: string;
  /** The invites could not be sent, and there is no message that says why. */
  failed: string;
  /** Read out after the last people, when there are very many. */
  more: Label<{ people: string; count: number }>;
};
const LABELS: InviteBoatLabels = {
  joined: "Joined", invited: "Invited", remove: "Remove", input: "Email addresses", button: "Invite",
  people: ({ people, count }) => `${people} ${count === 1 ? "person" : "people"}`, seats: "{taken} of {total} seats", more: "+{people}",
  empty: "Type an email first.", invalid: "“{text}” doesn’t look like an email.", aboard: "{name} is already in the boat.",
  room: ({ left, count }) => `There ${count === 1 ? "is" : "are"} only ${left} ${count === 1 ? "seat" : "seats"} left.`,
  full: "Every seat is taken.", failed: "That didn’t work. Try again.",
};

/** Who the tooltip is about: one person, or a group of `people`. */
type InviteBoatTip = { person?: Teammate; people: number };

type InviteBoatContextValue = {
  people: Teammate[]; seats: number | undefined; left: number; labels: InviteBoatLabels; /** Writes a number. */ say: (value: number) => string;
  text: string; setText: (text: string) => void; error: string | null; sending: boolean; submit: () => void;
  onRemove: ((person: Teammate) => void) | undefined;
  noteId: string; inputRef: React.RefObject<HTMLInputElement | null>;
  boatRef: React.RefObject<Boat>; bubbleRef: React.RefObject<HTMLDivElement | null>;
  tip: (InviteBoatTip & { pinned: boolean }) | null; setTip: (tip: Tip | null) => void;
};
/** Someone's email, or how many a group stands for. Pinned once it was clicked or reached with the keyboard. */
type Tip = { about: string | number; pinned: boolean };
const InviteBoatContext = React.createContext<InviteBoatContextValue | null>(null);

function useInviteBoat() {
  const context = React.useContext(InviteBoatContext);
  if (!context) throw new Error("InviteBoat parts must be placed inside <InviteBoat>.");
  return context;
}

type InviteBoatProps = React.ComponentProps<"div"> & {
  /** Everyone on the team, in the order they were invited. */
  people: Teammate[];
  /** How many fit. The boat is at its lowest when they are all taken. */
  seats?: number;
  /** Send the invites, then add these emails to `people`. Throw an `Error` to show its message instead. */
  onInvite: (emails: string[]) => void | Promise<void>;
  /** Adds a remove button to the tooltip. Take the person out of `people`. */
  onRemove?: (person: Teammate) => void;
  labels?: Partial<InviteBoatLabels>;
  /** Writes the numbers in the labels, such as "fr-FR". */
  locale?: string;
};

/**
 * Everyone you invite hops into a boat, which lies a little lower with each of them.
 * They sleep until they join. Its colours are two CSS variables: `--crew` for people and `--sea` for the water.
 * Inside an `AnimatePresence`, the boat sails off before the next step takes its place.
 */
function InviteBoatRoot({ people, seats, onInvite, onRemove, labels, locale = "en-US", className, ...props }: InviteBoatProps) {
  const [text, setText] = React.useState("");
  /** With `left`, it only counts for as long as that many seats are left. */
  const [mistake, setError] = React.useState<{ text: string; left?: number } | null>(null);
  const [sending, setSending] = React.useState(false);
  const [open, setTip] = React.useState<Tip | null>(null);
  const boatRef = React.useRef<Boat>(null as unknown as Boat);
  if (boatRef.current === null) boatRef.current = makeBoat();
  const bubbleRef = React.useRef<HTMLDivElement>(null), inputRef = React.useRef<HTMLInputElement>(null);
  const noteId = React.useId();
  const own = withLabels(LABELS, labels), say = (value: number) => value.toLocaleString(locale), left = seats === undefined ? Infinity : Math.max(0, seats - people.length);

  const submit = async () => {
    if (sending) return;
    const refuse = (text: string, left?: number) => { setError({ text, left }); inputRef.current?.focus({ preventScroll: true }); };
    if (!left) return; // the note already says so
    const { emails, wrong } = readEmails(text);
    if (wrong) return refuse(write(own.invalid, { text: wrong }));
    if (!emails.length) return refuse(own.empty);
    const fresh = emails.filter((email) => !people.some((one) => one.email.toLowerCase() === email.toLowerCase()));
    if (!fresh.length) {
      const known = people.find((one) => one.email.toLowerCase() === emails[0].toLowerCase())!;
      greet(boatRef.current, known.email);
      return refuse(write(own.aboard, { name: known.name ?? known.email }));
    }
    if (fresh.length > left) return refuse(write(own.room, { left: say(left), count: left }), left);
    setError(null); setSending(true);
    try {
      await onInvite(fresh);
      setText("");
    } catch (reason) {
      setError({ text: reason instanceof Error && reason.message ? reason.message : own.failed });
    }
    setSending(false);
  };

  const error = mistake && (mistake.left ?? left) === left ? mistake.text : null;

  const person = typeof open?.about === "string" ? people.find((one) => one.email === open.about) : undefined;
  if (typeof open?.about === "string" && !person) setTip(null); // they left, and the tooltip must not come back with them
  const tip = !open || (typeof open.about === "string" && !person) ? null : { person, people: person ? 1 : Number(open.about), pinned: open.pinned };
  const context: InviteBoatContextValue = {
    people, seats, left, labels: own, say, text, error, sending, submit, onRemove, noteId, inputRef, boatRef, bubbleRef, tip, setTip,
    setText: (next) => { setText(next); setError(null); },
  };
  return (
    <InviteBoatContext.Provider value={context}>
      <div
        data-slot="invite-boat" data-full={left === 0}
        className={cn("@container relative w-full max-w-[400px] rounded-3xl border bg-card text-card-foreground [--crew:var(--visitor)] [--sea:var(--visitor)]", className)}
        {...props}
      />
    </InviteBoatContext.Provider>
  );
}

/** A list from a spreadsheet on one line: columns next to each other, commas between the rows. Rows without an email, such as a heading, stay out. */
function readRows(text: string) {
  // In a row with an email in a column of its own, a comma in another column belongs to a name: `Diaz, Ana`.
  const line = (row: string) => { const cells = row.split("\t"); return cells.length > 1 && row.includes("@") ? cells.map((cell) => (cell.includes("@") ? cell : cell.replace(/[,;]/g, " "))) : cells; };
  const rows = text.split(/[\n\r]+/).map((row) => line(row).map((cell) => cell.trim()).join(" ").trim()).filter(Boolean);
  const mistyped = (row: string) => /^\S+\.\S+$/.test(row); // looks like an email that lost its @
  return (rows.some((row) => row.includes("@")) ? rows.filter((row) => row.includes("@") || mistyped(row)) : rows).join(", ");
}

/** Finds the emails in whatever was typed or pasted, such as `Ana <ana@site.com>, leo@site.com`. */
function readEmails(text: string) {
  const emails = new Map<string, string>(), email = /[^\s<>,;:"()]+@[^\s<>,;:"()@]+\.[^\s<>,;:"()@.]+/g;
  let wrong: string | undefined;
  // A name can have a comma too: `Diaz, Ana <ana@site.com>`.
  for (const part of text.replace(/"[^"]*"/g, " ").replace(/(^|[,;>\n])[^,;<>@\n]+,(?=[^,;<>@\n]+<)/g, "$1 ").split(/[,;\n]+/)) {
    const found = part.match(email) ?? [], rest = part.replace(email, "").trim();
    for (const one of found) emails.set(one.toLowerCase(), one);
    // Words next to an email are a name. Without one, or with a stray @, they are a mistake.
    wrong ??= found.length ? rest.match(/\S*@\S*/)?.[0] : rest || undefined;
  }
  return { emails: [...emails.values()], wrong };
}

/** The title and the number of seats, side by side. */
function InviteBoatHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="invite-boat-header" className={cn("flex items-baseline justify-between gap-4 px-6 pt-5 @max-[340px]:gap-2 @max-[340px]:px-5", className)} {...props} />;
}

function InviteBoatTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return <h2 data-slot="invite-boat-title" className={cn("min-w-0 text-[19px] font-semibold leading-7 tracking-tight @max-[340px]:text-[17px]", className)} {...props} />;
}

/** How many seats are taken, or how many people there are when `seats` isn't set. */
function InviteBoatCount({ className, children, ...props }: React.ComponentProps<"p">) {
  const { people, seats, labels, say } = useInviteBoat();
  return (
    <p role="status" data-slot="invite-boat-count" className={cn("shrink-0 text-[15px] leading-7 text-muted-foreground tabular-nums @max-[340px]:text-sm", className)} {...props}>
      {children ?? (seats === undefined ? write(labels.people, { people: say(people.length), count: people.length }) : write(labels.seats, { taken: say(people.length), total: say(seats), count: seats }))}
    </p>
  );
}

function InviteBoatForm({ className, onSubmit, ...props }: React.ComponentProps<"form">) {
  const { submit, left } = useInviteBoat();
  return (
    <form
      noValidate data-slot="invite-boat-form"
      onSubmit={(e) => { e.preventDefault(); onSubmit?.(e); submit(); }}
      className={cn("mx-4 mt-3 flex h-14 items-center gap-2 rounded-2xl border bg-background/40 p-1.5 pl-4 @max-[340px]:gap-1 @max-[340px]:pl-3.5 transition-[box-shadow,opacity] has-[input:focus-visible]:ring-[3px] has-[input:focus-visible]:ring-ring/50", !left && "opacity-55", className)}
      {...props}
    />
  );
}

/** Takes one email, or a whole list pasted from anywhere. */
function InviteBoatInput({ className, onChange, onPaste, ref, ...props }: Omit<React.ComponentProps<"input">, "value">) {
  const { text, setText, inputRef, error, noteId, sending, left, labels } = useInviteBoat();
  const both = React.useCallback((el: HTMLInputElement | null) => {
    inputRef.current = el;
    if (typeof ref === "function") return ref(el);
    if (ref) ref.current = el;
  }, [inputRef, ref]);
  return (
    <input
      ref={both} type="text" inputMode="email" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
      aria-label={labels.input} placeholder={labels.input} aria-invalid={error !== null} aria-describedby={noteId} readOnly={sending || !left}
      data-slot="invite-boat-input" value={text}
      onChange={(e) => { setText(e.target.value); onChange?.(e); }}
      onPaste={(e) => {
        onPaste?.(e);
        // A column from a spreadsheet: one line can't hold it, so put commas between.
        const pasted = e.clipboardData.getData("text").trim(), el = e.currentTarget;
        if (!/[\n\t]/.test(pasted) || el.readOnly) return;
        e.preventDefault();
        el.setRangeText(readRows(pasted), el.selectionStart ?? 0, el.selectionEnd ?? 0, "end");
        setText(el.value);
      }}
      className={cn("h-full min-w-0 flex-1 bg-transparent text-base text-ellipsis outline-none placeholder:text-muted-foreground", className)}
      {...props}
    />
  );
}

/** The submit button. A light passes over it while the invites are being sent. */
function InviteBoatButton({ className, children, ...props }: React.ComponentProps<"button">) {
  const { sending, left, labels } = useInviteBoat();
  const calm = useReducedMotion();
  return (
    <button
      type="submit" aria-disabled={sending || !left} data-slot="invite-boat-button"
      className={cn("relative h-full shrink-0 cursor-pointer overflow-hidden rounded-xl bg-primary px-5 @max-[340px]:px-3.5 text-[15px] font-medium text-primary-foreground outline-none transition-opacity hover:opacity-90 focus-visible:ring-[3px] focus-visible:ring-ring/50", sending && calm && "opacity-60", className)}
      {...props}
    >
      {children ?? labels.button}
      {sending && !calm && (
        <motion.span
          aria-hidden className="absolute inset-y-0 left-0 w-full bg-linear-to-r from-transparent via-primary-foreground/45 to-transparent"
          initial={{ x: "-100%" }} animate={{ x: "100%" }} transition={{ duration: 0.9, ease: "easeInOut", repeat: Infinity }}
        />
      )}
    </button>
  );
}

/** The line under the form. Shows its children, then an error, or `full` once every seat is taken, in the same place. */
function InviteBoatNote({ full, className, classNames, children, ...props }: React.ComponentProps<"div"> & { full?: React.ReactNode; classNames?: ClassNames<"error"> }) {
  const { error, left, noteId, labels } = useInviteBoat();
  const key = !left ? "full" : error ? "error" : "idle";
  const [first] = React.useState(key); // what is there from the start doesn't fade in
  return (
    <div role="status" data-slot="invite-boat-note" className={cn("relative z-10 mx-6 mt-2 @max-[340px]:mx-5 min-h-6 text-[15px] leading-6 text-muted-foreground", className)} {...props}>
      <motion.div id={noteId} key={key} data-slot={`invite-boat-${key}`} initial={key === first ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }} className={cn("wrap-anywhere", key === "error" && cn("text-[color-mix(in_oklab,var(--destructive)_85%,var(--foreground))]", classNames?.error))}>
        {key === "full" ? (full ?? labels.full) : key === "error" ? error : children}
      </motion.div>
    </div>
  );
}

/** The boat on the water. Put the tooltip inside. Give it a height with `className`. */
function InviteBoatWater({ className, children, ...props }: React.ComponentProps<"div">) {
  const { people, seats, boatRef, bubbleRef, tip, setTip, labels, say } = useInviteBoat();
  const canvas = React.useRef<HTMLCanvasElement>(null), list = React.useRef<HTMLUListElement>(null);
  const look = React.useRef<Look | null>(null), finish = React.useRef<(() => void) | null>(null);
  const calm = !!useReducedMotion();
  const pinned = !!tip?.pinned;

  React.useEffect(() => { muster(boatRef.current, people, seats, calm); }, [boatRef, people, seats, calm]);

  useCanvas(canvas, ({ g, width, height, dt, repaint }) => {
    const b = boatRef.current;
    if (!b.counts) return;
    if (repaint || !look.current) {
      // Canvas can't use CSS variables, so the canvas wears them as its own colours, to be read here.
      const css = getComputedStyle(canvas.current!), corner = parseFloat(getComputedStyle(canvas.current!.parentElement!).borderBottomLeftRadius) || 0;
      look.current = { line: css.color, paper: css.fill, crew: css.stroke, pale: css.caretColor, water: css.textDecorationColor, font: css.fontFamily, corner: Math.max(0, corner - 1) };
    }
    let gone = false;
    for (let i = 0; i < 2; i++) gone = step(b, width, height, dt / 2);
    draw(g, b, width, height, look.current);
    canvas.current!.style.opacity = `${calm ? 1 : Math.min(1, b.time / 0.3)}`;
    if (gone) finish.current?.();

    const el = bubbleRef.current, p = b.picked;
    if (el) el.style.opacity = p ? "1" : "0";
    if (el && p) {
      const wide = el.offsetWidth / 2 + 8;
      el.style.transform = `translate(${Math.min(width - wide, Math.max(wide, p.face.x)).toFixed(1)}px, ${(p.face.y - p.face.r - 9).toFixed(1)}px) translate(-50%, -100%)`;
    }
  });

  // It sails off before the page changes, if the page waits for it.
  const [here, remove] = usePresence(), leave = React.useRef(remove);
  React.useEffect(() => { leave.current = remove; }); // a new one with every render around it, which must not start the exit again
  React.useEffect(() => {
    const boat = boatRef.current, page = canvas.current?.closest<HTMLElement>("[data-slot=invite-boat]"), done = () => leave.current?.();
    if (here) {
      // It was on its way out, and is needed again after all.
      if (boat.gone !== null) { boat.gone = null; finish.current = null; if (page) page.style.opacity = ""; }
      return;
    }
    if (calm) { done(); return; }
    finish.current = done; boat.gone = 0;
    const run = animate(1, 0, { duration: 0.24, delay: 0.72, onUpdate: (on) => { if (page) page.style.opacity = `${on}`; }, onComplete: done });
    return () => run.stop();
  }, [here, calm, boatRef]);

  const pick = React.useCallback((p: Passenger | null, pinned = false, about?: string) => {
    boatRef.current.picked = p;
    setTip(p ? { about: about ?? p.who?.email ?? 10 ** p.level, pinned } : null);
  }, [boatRef, setTip]);

  // A click anywhere else, or Esc, puts the tooltip away. It is the first to hear it, so a dialog around it stays open.
  React.useEffect(() => {
    if (!pinned) return;
    const down = (e: PointerEvent) => { if (!canvas.current?.parentElement?.contains(e.target as Node)) pick(null); };
    const key = (e: KeyboardEvent) => { if (e.key !== "Escape") return; e.preventDefault(); e.stopPropagation(); pick(null); };
    document.addEventListener("pointerdown", down); document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", down); document.removeEventListener("keydown", key, true); };
  }, [pinned, pick]);

  const at = (e: React.MouseEvent) => { const el = canvas.current!, box = el.getBoundingClientRect(); return { x: ((e.clientX - box.left) * el.offsetWidth) / box.width, y: ((e.clientY - box.top) * el.offsetHeight) / box.height }; };
  const listed = people.slice(-MOST);
  const move = (e: React.KeyboardEvent) => {
    const all = [...list.current!.querySelectorAll("button")], from = all.indexOf(e.target as HTMLButtonElement);
    const to = e.key === "ArrowRight" || e.key === "ArrowDown" ? from + 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? from - 1 : e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : -1;
    if (from < 0 || !all[to]) return;
    e.preventDefault(); all[to].focus({ preventScroll: true });
  };
  const current = tip?.person && listed.some((one) => one.email === tip.person!.email) ? tip.person.email : listed[0]?.email;
  return (
    <div
      data-slot="invite-boat-water" className={cn("relative h-[208px] select-none rounded-b-[inherit]", className)}
      {...props}
      onPointerMove={(e) => {
        props.onPointerMove?.(e);
        const b = boatRef.current, p = at(e);
        stir(b, canvas.current!.clientWidth, canvas.current!.clientHeight, p);
        if (e.pointerType !== "mouse") return;
        b.eyes = p;
        const over = e.target === canvas.current ? whoIsAt(b, p.x, p.y) : null;
        canvas.current!.style.cursor = over ? "pointer" : "";
        if (!pinned && over !== b.picked) pick(over);
      }}
      onPointerLeave={(e) => {
        props.onPointerLeave?.(e);
        const b = boatRef.current;
        stir(b, 1, 1, null); b.eyes = null;
        if (!pinned && b.picked) pick(null);
      }}
      onBlur={(e) => { props.onBlur?.(e); if (pinned && !e.currentTarget.contains(e.relatedTarget)) pick(null); }}
    >
      <canvas
        ref={canvas} aria-hidden style={{ opacity: 0 }}
        onClick={(e) => { const p = at(e), touch = (e.nativeEvent as PointerEvent).pointerType !== "mouse"; pick(whoIsAt(boatRef.current, p.x, p.y, touch ? 12 : 5), true); }}
        className="absolute inset-0 size-full touch-pan-y rounded-[1px] fill-card stroke-(--crew) text-foreground caret-[color-mix(in_oklab,var(--crew)_50%,var(--card))] decoration-(--sea)"
      />
      <ul ref={list} onKeyDown={move} className="absolute left-1/2 top-1/2 size-px overflow-hidden opacity-0">
        {listed.map((one) => (
          <li key={one.email}>
            <button
              type="button" tabIndex={one.email === current ? 0 : -1}
              onFocus={() => { const { crew } = boatRef.current; const p = crew.find((c) => c.who?.email === one.email && c.stage !== "ashore" && c.stage !== "away") ?? crew.find((c) => !c.who); if (p) { pick(p, true, one.email); boatRef.current.focused = p; } }}
              onBlur={() => { boatRef.current.focused = null; }}
            >
              {one.name ?? one.email}, {one.joined ? labels.joined : labels.invited}
            </button>
          </li>
        ))}
        {people.length > listed.length && <li>{write(labels.more, { people: say(people.length - listed.length), count: people.length - listed.length })}</li>}
      </ul>
      {children}
    </div>
  );
}

/** Says who is under the pointer. A click keeps it open, to remove them. Pass a function as its child to write your own. */
function InviteBoatTooltip({ className, classNames, children, ...props }: Omit<React.ComponentProps<"div">, "children"> & {
  children?: (tip: InviteBoatTip) => React.ReactNode;
  classNames?: ClassNames<"name" | "status" | "remove">;
}) {
  const { tip, bubbleRef, labels, say, onRemove, inputRef } = useInviteBoat();
  const person = tip?.person;
  return (
    <div ref={bubbleRef} data-slot="invite-boat-tooltip" className={cn("absolute left-0 top-0 z-20 w-max max-w-[calc(100%-16px)] opacity-0 transition-opacity duration-150", !tip?.pinned && "pointer-events-none")}>
      {tip && (
        <div className={cn("flex items-center gap-3 rounded-xl bg-foreground py-2 pl-3 pr-3 text-sm leading-snug text-background", className)} {...props}>
          <div className="min-w-0">
            {children ? children(tip) : (
              <>
                <b data-slot="invite-boat-name" className={cn("block truncate font-medium", classNames?.name)}>{person ? (person.name ?? person.email) : write(labels.people, { people: say(tip.people), count: tip.people })}</b>
                {person && <span data-slot="invite-boat-status" className={cn("block opacity-70", classNames?.status)}>{person.joined ? labels.joined : labels.invited}</span>}
              </>
            )}
          </div>
          {person && !person.owner && tip.pinned && onRemove && (
            <button
              type="button" data-slot="invite-boat-remove"
              onClick={(e) => { onRemove(person); if (e.detail === 0) inputRef.current?.focus({ preventScroll: true }); }}
              className={cn("-my-0.5 -mr-1.5 min-h-9 shrink-0 cursor-pointer rounded-lg bg-background/15 px-3 font-medium outline-none transition-colors hover:bg-background/25 focus-visible:ring-2 focus-visible:ring-background", classNames?.remove)}
            >
              {labels.remove}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const InviteBoat = Object.assign(InviteBoatRoot, {
  Header: InviteBoatHeader, Title: InviteBoatTitle, Count: InviteBoatCount, Form: InviteBoatForm, Input: InviteBoatInput,
  Button: InviteBoatButton, Note: InviteBoatNote, Water: InviteBoatWater, Tooltip: InviteBoatTooltip,
});

export { InviteBoat, InviteBoatHeader, InviteBoatTitle, InviteBoatCount, InviteBoatForm, InviteBoatInput, InviteBoatButton, InviteBoatNote, InviteBoatWater, InviteBoatTooltip };
export type { Teammate, InviteBoatLabels, InviteBoatTip };
