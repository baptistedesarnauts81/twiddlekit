"use client";

import * as React from "react";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";
import { useBatch, useUploads } from "@/registry/default/hooks/use-uploads";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";
import { endingOf, progressOf, writers, type Upload, type Writers } from "@/registry/default/lib/uploads";

/* ---------- the cloth ---------- */

const ROW = 44; // what you see of a paper: its name
const ROOM = ROW * 3; // the papers never stand out further than this
const TOP = 12; // above the first paper
const HEM = 10; // the seam runs this far inside the edge
const STITCHES = 20; // along the top, so each one is 5%
const LONG = 0.6; // how much of a stitch lies on top of the cloth
const DRAWN = 24; // more papers than this are only edges
const EASE = [0.45, 0, 0.15, 1] as [number, number, number, number];
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
/** Where a point of the screen is in a box, also when the box is shown smaller or bigger. */
const within = (box: HTMLElement, x: number, y: number) => {
  const { left, top, width } = box.getBoundingClientRect(), scale = width / box.offsetWidth || 1;
  return { x: (x - left) / scale, y: (y - top) / scale };
};

type Cloth = {
  /** How far the front hangs down, in px. */
  level: MotionValue<number>;
  /** How far its edge gapes below that, in px, and where: 0 is left, 1 is right. */
  gape: MotionValue<number>;
  at: MotionValue<number>;
  /** How much of the edge is sewn, from the left. The rest is open. */
  sewn: MotionValue<number>;
};

/** Where the edge of the front is, from 0 (left) to 1 (right). It hangs between the last stitch and the right corner. */
function edge(v: number, level: number, gape: number, at: number, sewn: number) {
  if (v <= sewn || sewn > 0.995) return level;
  const open = 1 - sewn, u = (v - sewn) / open, low = clamp((at - sewn) / open, 0.22, 0.78);
  return level + gape * open ** 1.5 * (1 - (u < low ? 1 - u / low : (u - low) / (1 - low)) ** 2);
}
const line = (from: number, to: number, cloth: [number, number, number, number], down = 0) => {
  const steps = Math.max(1, Math.ceil((to - from) * 40));
  return Array.from({ length: steps + 1 }, (_, i) => { const v = from + ((to - from) * i) / steps; return `${i ? "L" : "M"}${(v * 100).toFixed(2)} ${(edge(v, ...cloth) + down).toFixed(2)}`; }).join("");
};
const stitches = (until: number, cloth: [number, number, number, number]) => {
  let path = "";
  for (let i = 0; i < STITCHES && i / STITCHES < until; i++) path += line(i / STITCHES, Math.min(until, (i + LONG) / STITCHES), cloth, HEM);
  return path;
};

/* ---------- the parts ---------- */

type Phase = "empty" | "ready" | "uploading" | "stopped" | "done";
type Drag = "none" | "far" | "near" | "wrong" | "full";
const NOTHING: { mode: Drag; count: number } = { mode: "none", count: 0 };
const NEAR = 70; // px beside the pocket where files still go in
type Refusal = { name: string; reason: "wrongType" | "tooBig" | "tooMany" | "folder" };
type Start = { x: number; y: number; delay: number };
type Fallen = { key: number; name: string; x: number; y: number };

type UploadPocketLabels = {
  /** The title. `count` is the number in `files`, for plurals. */
  empty: string;
  drop: Label<{ files: string; count: number }>;
  wrong: string;
  ready: Label<{ files: string; count: number; size: string }>;
  uploading: Label<{ files: string; count: number; percent: string }>;
  stopped: Label<{ failed: string; files: string; count: number }>;
  done: Label<{ files: string; count: number }>;
  /** Why a file was turned away, in the place of the description. */
  wrongType: Label<{ name: string }>;
  tooBig: Label<{ name: string; size: string }>;
  tooMany: Label<{ files: string; count: number }>;
  folder: Label<{ name: string }>;
  several: Label<{ files: string; count: number; reason: string }>;
  /** On a paper. `noEnding` is for a file whose name has none, such as ".pdf", and `remove` is for screen readers. */
  progress: Label<{ percent: string }>;
  failed: string;
  retry: string;
  noEnding: string;
  remove: Label<{ name: string }>;
  /** The buttons. */
  browse: string;
  more: string;
  peek: string;
  close: string;
};
const LABELS: UploadPocketLabels = {
  empty: "Drop your files here",
  drop: ({ count }) => (count === 1 ? "Let go to put it in" : "Let go to put them in"),
  wrong: "That type can't go in",
  ready: ({ files, count, size }) => (count === 1 ? `1 file, ${size}` : `${files} files, ${size}`),
  uploading: ({ files, count, percent }) => (count === 1 ? `Uploading 1 file, ${percent}` : `Uploading ${files} files, ${percent}`),
  stopped: ({ failed, files, count }) => (count === 1 ? "The upload failed" : `${failed} of ${files} failed`),
  done: ({ files, count }) => (count === 1 ? "1 file uploaded" : `${files} files uploaded`),
  wrongType: "{name} is not the right type",
  tooBig: "{name} is over {size}",
  tooMany: ({ files, count }) => (count === 1 ? "Only 1 file can go in" : `Only ${files} files can go in`),
  folder: "{name} is a folder",
  several: "{files} files didn't fit: {reason}",
  progress: "{percent}",
  failed: "Failed",
  retry: "Try again",
  noEnding: "FILE",
  remove: "Remove {name}",
  browse: "Choose files",
  more: "Add more",
  peek: "Show files",
  close: "Close",
};

type UploadPocketContextValue = {
  files: Upload[];
  /** The files that stand in the pocket. The others are inside. */
  standing: Upload[];
  inside: number;
  /** How much of the files that are on their way has arrived, from 0 to 1. */
  sent: number;
  phase: Phase;
  drag: Drag;
  dragged: number;
  refused: string | null;
  peeking: boolean;
  full: boolean;
  maxFiles: number;
  disabled: boolean;
  labels: UploadPocketLabels;
  print: Writers;
  cloth: Cloth;
  /** Where files were let go, until they are in. */
  starts: WeakMap<File, Start>;
  isTucked: (id: string) => boolean;
  remove: (id: string) => void;
  retry?: (id: string) => void;
  browse: () => void;
  peek: (peeking: boolean) => void;
};
const UploadPocketContext = React.createContext<UploadPocketContextValue | null>(null);

function useUploadPocket() {
  const context = React.useContext(UploadPocketContext);
  if (!context) throw new Error("UploadPocket parts must be placed inside <UploadPocket>.");
  return context;
}

type UploadPocketProps = React.ComponentProps<"div"> & {
  /** The files, from `useUploads` or your own list. Without it, the pocket keeps them itself. */
  files?: Upload[];
  /** Someone dropped, picked or pasted files that may go in. */
  onAdd?: (files: File[]) => void;
  onRemove?: (id: string) => void;
  /** Someone wants to try a failed file again. Without it, there is no button for it. */
  onRetry?: (id: string) => void;
  /** What may go in, as in a file input: "image/*,application/pdf". */
  accept?: string;
  /** The biggest file that may go in, in bytes. */
  maxSize?: number;
  maxFiles?: number;
  /** Sends the files along with the form around it, under this name. When the form is reset, a pocket that keeps the files itself is emptied. */
  name?: string;
  disabled?: boolean;
  /** Change or translate the texts, all of them or only a few. */
  labels?: Partial<UploadPocketLabels>;
  /** How sizes are written. `locale` also picks the unit, such as "Mo" in French. */
  locale?: string;
  format?: Intl.NumberFormatOptions;
  /** `refused` is a file that may not go in, on its way to the floor. */
  classNames?: ClassNames<"refused">;
};

const fits = (accept: string | undefined, type: string, name: string) =>
  !accept || accept.split(",").some((one) => {
    const token = one.trim().toLowerCase();
    return /^\*(\/\*)?$/.test(token) || (token.startsWith(".") ? name.toLowerCase().endsWith(token) : token.endsWith("/*") ? type.startsWith(token.slice(0, -1)) : token === type);
  });

/** A file uploader whose dashed outline is a real seam. It opens when a file comes near, and is sewn shut while the files upload. */
function UploadPocketRoot({ files: given, onAdd, onRemove, onRetry, accept, maxSize = Infinity, maxFiles = Infinity, name, disabled = false, labels: changed, locale, format, ref, className, classNames, children, onDrop, onPaste, ...props }: UploadPocketProps) {
  const calm = useReducedMotion() ?? false;
  const own = useUploads();
  const all = given ?? own.files;
  const labels = React.useMemo(() => withLabels(LABELS, changed), [changed]);
  const print = writers(locale, format), total = { files: print.number(all.length), count: all.length };
  const root = React.useRef<HTMLDivElement>(null);
  React.useImperativeHandle(ref, () => root.current!, []);
  const picker = React.useRef<HTMLInputElement>(null);
  const field = React.useRef<HTMLInputElement>(null);
  const [starts] = React.useState(() => new WeakMap<File, Start>());
  const [tucked, setTucked] = React.useState(() => new Set(all.filter((one) => one.status === "done").map((one) => one.id)));
  const [held, setDrag] = React.useState<{ mode: Drag; count: number }>(NOTHING), drag = disabled ? NOTHING : held;
  const [refused, setRefused] = React.useState<string | null>(null);
  const [fallen, setFallen] = React.useState<Fallen[]>([]);
  const [wantsPeek, setPeeking] = React.useState(false);

  const inside = all.filter((one) => one.status === "done" && tucked.has(one.id)).length;
  const peeking = wantsPeek && inside > 0;
  const standing = peeking ? all : all.filter((one) => one.status !== "done" || !tucked.has(one.id));
  const busy = all.some((one) => one.status === "waiting" || one.status === "uploading" || one.status === "paused");
  const phase: Phase = !all.length ? "empty" : busy ? "uploading" : all.some((one) => one.status === "failed") ? "stopped" : standing.some((one) => one.status === "ready") ? "ready" : "done";
  const full = all.length >= maxFiles;

  /* Where the cloth has to go. */
  const dropping = drag.mode === "near";
  const batch = useBatch(all), sent = progressOf(batch);
  const goal = {
    level: standing.length ? TOP + Math.min(ROOM, standing.length * ROW) : 0,
    gape: dropping ? (standing.length ? 24 : 62) : drag.mode === "far" ? 18 : standing.length ? 13 : 0,
    sewn: dropping || drag.mode === "far" || peeking || phase === "ready" ? 0 : standing.length ? Math.min(0.98, sent) : 1,
  };
  const level = useSpring(goal.level, { visualDuration: 0.5, bounce: 0 });
  const gape = useSpring(goal.gape, { visualDuration: 0.4, bounce: 0 });
  const at = useSpring(0.5, { visualDuration: 0.3, bounce: 0 });
  const sewn = useSpring(goal.sewn, { visualDuration: 0.45, bounce: 0 });
  React.useEffect(() => {
    for (const [value, to] of [[level, goal.level], [gape, goal.gape], [sewn, goal.sewn]] as const) if (calm) value.jump(to); else value.set(to);
  }, [calm, level, gape, sewn, goal.level, goal.gape, goal.sewn]);

  /* A file has arrived. Leave a moment to see that, then let it slip into the pocket. */
  const [leaving] = React.useState(() => new Map<string, ReturnType<typeof setTimeout>>());
  React.useEffect(() => {
    for (const { id, status } of all) if (status === "done" && !leaving.has(id)) leaving.set(id, setTimeout(() => setTucked((was) => (was.has(id) ? was : new Set(was).add(id))), 550));
  }, [all, leaving]);
  React.useEffect(() => () => { for (const timer of leaving.values()) clearTimeout(timer); leaving.clear(); }, [leaving]);

  const take = (list: File[], { folders = [], from, picked }: { folders?: string[]; from?: { x: number; y: number }; picked?: boolean } = {}) => {
    const no: Refusal[] = folders.map((folder) => ({ name: folder, reason: "folder" })), yes: File[] = [];
    for (const file of list) {
      // A browser doesn't know every type. Then the one who picked it does.
      if (!(picked && !file.type) && !fits(accept, file.type, file.name)) no.push({ name: file.name, reason: "wrongType" });
      else if (file.size > maxSize) no.push({ name: file.name, reason: "tooBig" });
      else if (all.length + yes.length >= maxFiles) no.push({ name: file.name, reason: "tooMany" });
      else yes.push(file);
    }
    const spot = from && root.current ? within(root.current, from.x, from.y) : null, wait = Math.min(0.09, 0.6 / yes.length);
    const reason = no.length && write(labels[no[0].reason], { name: no[0].name, size: no[0].reason === "tooBig" ? print.size(maxSize) : "", files: print.number(maxFiles), count: maxFiles });
    setRefused(!reason ? null : no.length > 1 && no[0].reason !== "tooMany" ? write(labels.several, { files: print.number(no.length), count: no.length, reason }) : reason);
    if (spot) setFallen(no.slice(0, 5).map((one, i) => ({ key: performance.now() + i, name: one.name, x: spot.x, y: spot.y })));
    if (!yes.length) return;
    yes.forEach((file, i) => starts.set(file, { x: spot ? spot.x - root.current!.offsetWidth / 2 : 0, y: spot ? spot.y : -150, delay: i * wait }));
    setPeeking(false);
    if (!given) own.add(yes);
    onAdd?.(yes);
  };
  React.useEffect(() => {
    if (!refused) return;
    const timer = setTimeout(() => setRefused(null), 7000);
    return () => clearTimeout(timer);
  }, [refused]);

  const catchDrop = (data: DataTransfer, x: number, y: number) => {
    const entries = Array.from(data.items, (item) => (item.kind === "file" ? item.webkitGetAsEntry?.() : null)), folders = entries.flatMap((entry) => (entry?.isDirectory ? [entry.name] : []));
    take(Array.from(data.files).filter((file) => !folders.includes(file.name)), { folders, from: { x, y } });
  };
  const newest = React.useRef(catchDrop), timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  React.useEffect(() => { newest.current = catchDrop; });

  /* Files that are dragged anywhere over the page. The pocket opens as they come closer, and catches what is let go beside it. */
  React.useEffect(() => {
    if (disabled) return;
    const end = () => { clearTimeout(timer.current); timer.current = undefined; setDrag((was) => (was.mode === "none" ? was : NOTHING)); };
    /** How far the hand is from the pocket. Never close when it is over another one. */
    const distance = (e: DragEvent) => {
      const box = root.current!.getBoundingClientRect(), other = (e.target as Partial<Element> | null)?.closest?.("[data-slot=upload-pocket]");
      return other && other !== root.current ? Infinity : Math.hypot(Math.max(box.left - e.clientX, 0, e.clientX - box.right), Math.max(box.top - e.clientY, 0, e.clientY - box.bottom));
    };
    const over = (e: DragEvent) => {
      if (!root.current || !e.dataTransfer?.types.includes("Files")) return;
      const items = Array.from(e.dataTransfer.items).filter((item) => item.kind === "file"), count = Math.max(1, items.length);
      // The names are a secret until the file is let go, so an ending such as ".pdf" can't be checked yet.
      const wrong = !!accept && !/(^|,)\s*\./.test(accept) && items.length > 0 && items.every((item) => item.type && !fits(accept, item.type, ""));
      const mode: Drag = distance(e) >= NEAR ? "far" : full ? "full" : wrong ? "wrong" : "near";
      at.set(clamp(within(root.current, e.clientX, e.clientY).x / root.current.offsetWidth, 0, 1));
      setDrag((was) => (was.mode === mode && was.count === count ? was : { mode, count }));
      if (mode !== "far") {
        setRefused(null);
        e.preventDefault(); e.dataTransfer.dropEffect = mode === "near" ? "copy" : "none"; // or the browser would open the file
      }
      clearTimeout(timer.current);
      timer.current = setTimeout(end, 600); // browsers don't always say that a file has left the window
    };
    const leave = (e: DragEvent) => { if (!e.relatedTarget && timer.current) { clearTimeout(timer.current); timer.current = setTimeout(end, 150); } };
    const drop = (e: DragEvent) => {
      end();
      if (e.defaultPrevented || !root.current || !e.dataTransfer?.types.includes("Files") || distance(e) >= NEAR) return;
      e.preventDefault();
      newest.current(e.dataTransfer, e.clientX, e.clientY);
    };
    window.addEventListener("dragover", over); window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop); window.addEventListener("dragend", end);
    return () => {
      window.removeEventListener("dragover", over); window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop); window.removeEventListener("dragend", end);
    };
  }, [accept, disabled, full, at]);

  // The form around it gets the files from this field. A reset empties the field, so then either the files go too, or they are put back.
  const { clear } = own, keeps = !given;
  React.useEffect(() => {
    const input = field.current;
    if (!input) return;
    const fill = () => { const real = new DataTransfer(); for (const { file } of all) if (file) real.items.add(file); input.files = real.files; };
    let later: ReturnType<typeof setTimeout> | undefined;
    const reset = (e: Event) => { later = setTimeout(() => { if (e.defaultPrevented) return; if (keeps) clear(); else fill(); }); };
    fill();
    const { form } = input;
    form?.addEventListener("reset", reset);
    return () => { clearTimeout(later); form?.removeEventListener("reset", reset); };
  }, [all, name, keeps, clear]);

  const cloth = React.useMemo(() => ({ level, gape, at, sewn }), [level, gape, at, sewn]);
  const context: UploadPocketContextValue = {
    files: all, standing, inside, sent, phase, drag: drag.mode, dragged: drag.count, refused, peeking, full, maxFiles, disabled, labels, print, cloth, starts, retry: onRetry,
    isTucked: (id) => all.some((one) => one.id === id),
    remove: (id) => { setRefused(null); if (!given) own.remove(id); onRemove?.(id); },
    browse: () => { if (!disabled && !full) picker.current?.click(); },
    peek: setPeeking,
  };
  return (
    <UploadPocketContext.Provider value={context}>
      <div
        ref={root} role="group" data-slot="upload-pocket" data-phase={phase} data-drag={drag.mode}
        onDrop={(e) => {
          onDrop?.(e);
          if (disabled || e.defaultPrevented || !e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          catchDrop(e.dataTransfer, e.clientX, e.clientY);
        }}
        onPaste={(e) => { onPaste?.(e); if (!disabled && !e.defaultPrevented && e.clipboardData.files.length) { e.preventDefault(); take(Array.from(e.clipboardData.files)); } }}
        className={cn(
          "relative isolate h-[316px] w-full max-w-[380px] rounded-3xl border bg-(--lining) text-card-foreground select-none data-[drag=near]:border-(--thread)/40",
          "[--cloth:var(--card)] [--lining:color-mix(in_oklab,var(--card),var(--foreground)_10%)] [--paper:color-mix(in_oklab,var(--card),var(--foreground)_2%)] [--seam:color-mix(in_oklab,var(--card),var(--foreground)_28%)] [--thread:var(--visitor)]", disabled && "opacity-60", className,
        )}
        {...props}
      >
        <input
          ref={picker} type="file" hidden multiple={maxFiles > 1} accept={accept} tabIndex={-1} aria-hidden
          onChange={(e) => { take(Array.from(e.target.files ?? []), { picked: true }); e.target.value = ""; }}
        />
        {name && <input ref={field} type="file" hidden multiple name={name} disabled={disabled} tabIndex={-1} aria-hidden />}
        {phase === "uploading" && <span role="progressbar" aria-label={write(labels.uploading, { files: print.number(batch.length), count: batch.length, percent: print.percent(sent) })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(sent * 100)} className="sr-only" />}
        <span role="status" className="sr-only">{phase === "ready" ? write(labels.ready, { ...total, size: print.size(all.reduce((sum, one) => sum + one.size, 0)) }) : phase === "stopped" ? write(labels.stopped, { ...total, failed: print.number(all.filter((one) => one.status === "failed").length) }) : phase === "done" && standing.length === 0 ? write(labels.done, total) : ""}</span>
        {children}
        {/* What may not go in drops to the floor. */}
        {fallen.map(({ key, name: label, x, y }, i) => (
          <motion.span
            key={key} aria-hidden data-slot="upload-pocket-refused" initial={{ x: x - 80, y: y - 20, rotate: 0, opacity: 0 }} transition={{ duration: 0.8, delay: i * 0.07, times: [0, 0.2, 1], ease: ["easeOut", "easeIn"] }}
            animate={{ y: calm ? y - 20 : [y - 20, y - 20, y + 190], rotate: calm ? 0 : [0, 0, i % 2 ? -13 : 13], opacity: [0, 1, 0] }}
            className={cn("pointer-events-none absolute top-0 left-0 z-50 w-40 truncate rounded-lg border bg-(--paper) px-3 py-2 text-center text-[13px] font-medium shadow-md", classNames?.refused)}
          >
            {label}
          </motion.span>
        ))}
      </div>
    </UploadPocketContext.Provider>
  );
}

/* ---------- the papers ---------- */

const SPRING = { type: "spring", visualDuration: 0.45, bounce: 0 } as const;
const sheet = "absolute inset-x-[18px] top-0 h-[150px]";
const paper = "size-full overflow-hidden rounded-xl border bg-(--paper) shadow-[0_-3px_5px_-3px_rgb(0_0_0/.1)]";

type UploadPocketFilesProps = Omit<React.ComponentProps<"ul">, "children"> & {
  /** In the place of the cross on the button that takes a file out. */
  removeIcon?: React.ReactNode;
  /** `progress` is the colour that fills a paper, `thumbnail` the small picture in front of the name, `picture` the big one, and `status` the size, the percentage or "Failed". */
  classNames?: ClassNames<"paper" | "progress" | "thumbnail" | "picture" | "name" | "status" | "retry" | "remove">;
};

/** The files, standing in the pocket like papers. Many of them stand closer together: slide along them to look through. */
function UploadPocketFiles({ ref, className, onPointerMove, onPointerDown, onPointerLeave, onKeyDown, onBlur, removeIcon, classNames, ...props }: UploadPocketFilesProps) {
  const { standing, isTucked } = useUploadPocket();
  const list = React.useRef<HTMLUListElement>(null);
  React.useImperativeHandle(ref, () => list.current!, []);
  const [picked, setPicked] = React.useState<string | null>(null); // the one you point at
  // The first file is in front, so the last one stands at the back, on top.
  const papers = [...standing].reverse(), count = papers.length, many = count > DRAWN;
  const next = count - 1 - standing.findIndex((one) => one.status !== "done"), found = papers.findIndex((one) => one.id === picked);
  const chosen = found >= 0 ? found : Math.min(next, count - 1);
  const strip = count > 3 ? (ROOM - ROW) / (Math.min(count, DRAWN) - 1) : ROW;
  const slot = many ? Math.round((chosen / (count - 1)) * (DRAWN - 1)) : chosen;
  const place = (i: number) => TOP + i * strip + (i > slot ? ROW - strip : 0);

  const point = (e: React.PointerEvent<HTMLElement>) => {
    if (count <= 3) return;
    const { y } = within(e.currentTarget, e.clientX, e.clientY);
    if (y < TOP + ROOM) setPicked(papers[Math.round(clamp((y - TOP) / ROOM, 0, 1) * (count - 1))].id);
  };
  const focus = (id?: string) => {
    if (id) setPicked(id);
    const find = () => (id ? list.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"] button:last-of-type`) : list.current?.parentElement?.querySelector<HTMLElement>("[data-slot=upload-pocket-browse]"));
    requestAnimationFrame(() => find()?.focus({ preventScroll: true }));
  };
  const go = (step: number) => focus(papers[clamp(chosen + step, 0, count - 1)].id);
  return (
    <ul
      ref={list} data-slot="upload-pocket-files"
      onPointerMove={(e) => { onPointerMove?.(e); if (e.pointerType === "mouse") point(e); }} onPointerDown={(e) => { onPointerDown?.(e); point(e); }}
      onPointerLeave={(e) => { onPointerLeave?.(e); if (e.pointerType === "mouse") setPicked(null); }}
      onKeyDown={(e) => { onKeyDown?.(e); const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0; if (step) { e.preventDefault(); go(step); } }}
      onBlur={(e) => { onBlur?.(e); if (!e.currentTarget.contains(e.relatedTarget)) setPicked(null); }}
      className={cn("@container absolute inset-0 [clip-path:inset(-100vh_-100vw_0_-100vw_round_0_0_1.4rem_1.4rem)]", !count && "pointer-events-none", className)} {...props}
    >
      {many && Array.from({ length: DRAWN }, (_, i) => i !== slot && (
        <motion.li key={`edge-${i}`} aria-hidden initial={false} animate={{ y: place(i) }} transition={SPRING} className={sheet} style={{ zIndex: i }}><div className={cn(paper, classNames?.paper)} /></motion.li>
      ))}
      <AnimatePresence initial={false} custom={isTucked}>
        {papers.map((file, i) => (!many || i === chosen) && (
          <Paper key={many ? "chosen" : file.id} file={file} y={place(many ? slot : i)} z={many ? slot : i} strip={i === chosen ? ROW : strip} chosen={i === chosen} onKeyRemove={() => focus((papers[i - 1] ?? papers[i + 1])?.id)} removeIcon={removeIcon} classNames={classNames} />
        ))}
      </AnimatePresence>
    </ul>
  );
}

type PaperProps = Pick<UploadPocketFilesProps, "removeIcon" | "classNames"> & {
  file: Upload; y: number; z: number; strip: number; chosen: boolean;
  /** It was taken away with the keyboard, so the focus needs a new place. */
  onKeyRemove: () => void;
};

function Paper({ y, z, ...front }: PaperProps) {
  const { file } = front;
  const { starts, peeking } = useUploadPocket();
  const calm = useReducedMotion();
  const [start] = React.useState(() => (file.file && !calm ? starts.get(file.file) : undefined));
  // Only from where it stood at first: a paper that moves up a place later must not fly in again.
  const [flight] = React.useState(() => start && { from: start.y - 20 - y, over: Math.min(-118, start.y - 20) - y });
  const [over, setOver] = React.useState(!!start && start.y > 0); // still in front of the cloth

  React.useEffect(() => { if (file.file) starts.delete(file.file); }, [file.file, starts]);
  React.useEffect(() => {
    if (!over || !start) return;
    const timer = setTimeout(() => setOver(false), (start.delay + 0.45) * 1000);
    return () => clearTimeout(timer);
  }, [over, start]);

  const duration = calm ? 0 : 0.5;
  return (
    <motion.li
      data-id={file.id} data-status={file.status} className={sheet} style={{ zIndex: over ? 60 : z }}
      initial={start || calm ? { y } : { y: y + 130 }} animate={{ y }} transition={calm ? { duration: 0 } : SPRING} exit="out"
      variants={{ out: (isTucked: (id: string) => boolean) => (isTucked(file.id) ? { y: y + (peeking ? 0 : 60), transition: { duration, ease: EASE } } : { y: y - 60, rotate: 4, opacity: 0, transition: { duration: calm ? 0 : 0.35, ease: EASE } }) }}
    >
      {/* Up over the edge first, then down behind the cloth. */}
      <motion.div
        className="size-full" style={{ originY: 0 }}
        initial={start && flight ? { x: start.x, y: flight.from, scale: 0.5, rotate: clamp(start.x * 0.04, -7, 7), opacity: 0 } : false}
        animate={{ x: 0, y: flight ? [flight.from, flight.over, 0] : 0, scale: 1, rotate: 0, opacity: 1 }}
        transition={start && { delay: start.delay, duration: 0.6, ease: EASE, opacity: { delay: start.delay, duration: 0.15 }, y: { delay: start.delay, duration: start.y > 0 ? 1 : 0.75, times: [0, start.y > 0 ? 0.45 : 0.01, 1], ease: EASE } }}
      >
        <PaperFront {...front} />
      </motion.div>
    </motion.li>
  );
}

function PaperFront({ file, strip, chosen, onKeyRemove, removeIcon, classNames }: Omit<PaperProps, "y" | "z">) {
  const { remove, retry, labels, print, disabled } = useUploadPocket();
  const { id, status } = file, ending = endingOf(file.name) || labels.noEnding;
  const failed = status === "failed", moving = status === "uploading" || status === "paused";
  const shown = strip >= 21; // less than that and the name would be cut
  return (
    <div data-slot="upload-pocket-paper" className={cn(paper, classNames?.paper)}>
      {/* How much of this one has arrived. */}
      <span aria-hidden data-slot="upload-pocket-progress" className={cn("absolute inset-y-0 left-0 w-full origin-left bg-(--thread)/10 transition-[scale,opacity] duration-300 ease-out", !moving && "opacity-0", classNames?.progress)} style={{ scale: `${file.progress} 1` }} />
      <motion.div
        initial={false} animate={{ y: Math.max(-11, (strip - ROW) / 2), opacity: shown ? 1 : 0 }} transition={{ duration: 0.2 }}
        className="relative flex h-11 items-center gap-2.5 pr-1 pl-2.5 text-sm"
      >
        <span aria-hidden data-slot="upload-pocket-thumbnail" className={cn("relative grid h-6.5 w-8 shrink-0 place-items-center overflow-hidden rounded-md bg-muted text-[9px] font-semibold tracking-wide text-muted-foreground transition-[scale] duration-200", strip < 32 && "scale-[.66]", classNames?.thumbnail)}>
          <Picture url={file.url} ending={ending} />
        </span>
        <span data-slot="upload-pocket-name" className={cn("min-w-0 flex-1 truncate font-medium", classNames?.name)}>{file.name}</span>
        {failed && retry && chosen
          ? <button type="button" data-slot="upload-pocket-retry" title={file.error} onClick={() => retry(id)} className={cn("h-8 shrink-0 cursor-pointer rounded-lg px-2 font-medium text-destructive outline-none hover:bg-destructive/10 focus-visible:ring-[3px] focus-visible:ring-ring/50", classNames?.retry)}>{labels.retry}</button>
          : <span data-slot="upload-pocket-status" className={cn("shrink-0 tabular-nums text-muted-foreground", failed ? "text-destructive" : !moving && status !== "done" && "@max-[17.5rem]:hidden", classNames?.status)}>{failed ? labels.failed : moving ? write(labels.progress, { percent: print.percent(file.progress) }) : status === "done" ? <Tick /> : print.size(file.size)}</span>}
        <button
          type="button" data-slot="upload-pocket-remove" aria-label={write(labels.remove, { name: file.name })} disabled={disabled} tabIndex={chosen ? 0 : -1} onClick={(e) => { remove(id); if (e.detail === 0) onKeyRemove(); }}
          className={cn("grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:size-11", classNames?.remove)}
        >
          {removeIcon ?? <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" /></svg>}
        </button>
      </motion.div>
      {/* You only see this part while the paper is on its way in. */}
      <div aria-hidden data-slot="upload-pocket-picture" className={cn("relative mx-2.5 grid h-[94px] place-items-center overflow-hidden rounded-lg bg-muted text-2xl font-semibold tracking-tight text-muted-foreground/50", classNames?.picture)}>
        <Picture url={file.url} ending={ending} />
      </div>
    </div>
  );
}

/** The picture itself, or the ending of the name when there is none, or when it is broken. */
function Picture({ url, ending }: { url?: string; ending: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <>{ending}{url && <img key={url} src={url} alt="" draggable={false} onError={(e) => { e.currentTarget.hidden = true; }} className="absolute inset-0 size-full bg-muted object-cover" />}</>;
}

/** Sewn, like everything else here. */
function Tick({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={cn("size-5 text-(--thread)", className)} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
      {["M4 10.8l3.2 3.5", "M9.3 13.4l2.4-3.3", "M13.7 7.3l2.3-3.2"].map((d, i) => (
        <motion.path key={d} d={d} initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ delay: 0.1 + i * 0.1, duration: 0.14, ease: "linear", opacity: { delay: 0.1 + i * 0.1, duration: 0.01 } }} />
      ))}
    </svg>
  );
}

/* ---------- the front ---------- */

type UploadPocketFrontProps = React.ComponentProps<"div"> & {
  /** `content` is the box around the texts, `seam` the one along the opening (its colour is a stroke), and `sides` the seam that never opens (its colour is a text colour). */
  classNames?: ClassNames<"content" | "seam" | "sides" | "needle">;
};

/** The front of the pocket, with its seam. Click it to choose files. */
function UploadPocketFront({ className, classNames, children, onClick, ...props }: UploadPocketFrontProps) {
  const { cloth: { level, gape, at, sewn }, phase, browse, disabled, full, inside } = useUploadPocket();
  const now = () => [level.get(), gape.get(), at.get(), sewn.get()] as [number, number, number, number];
  const all = [level, gape, at, sewn];
  const rim = useTransform(all, () => `M-50 ${level.get()}${line(0, 1, now()).replace("M", "L")}H150`);
  const front = useTransform(rim, (path) => `${path}V2000H-50Z`);
  const lifted = useTransform(() => clamp((level.get() + gape.get()) / 8, 0, 1)); // flat on the back there is no edge to see
  const seam = useTransform(all, () => stitches(sewn.get(), now()));
  const sides = useTransform(level, (y) => `inset(${y < 1 ? 0 : y + HEM + 7}px 0 0 0)`);
  const middle = useTransform(level, (y) => y / 2 + (y > 0 ? Math.min(HEM, y) / 2 : 0));
  const mine = inside > 0 || (phase !== "empty" && phase !== "ready"); // sewn by an upload, so in colour
  return (
    <div
      data-slot="upload-pocket-front"
      onClick={(e) => { onClick?.(e); if (!e.defaultPrevented && !(e.target as Element).closest("button, a, input")) browse(); }}
      className={cn("pointer-events-none absolute inset-0 z-10 rounded-[inherit]", className)} {...props}
    >
      <div aria-hidden className="absolute inset-0 overflow-hidden rounded-[inherit]">
        <svg viewBox="0 0 100 2000" preserveAspectRatio="none" className="absolute top-0 left-6 h-[2000px] w-[calc(100%-48px)] overflow-visible" fill="none">
          <motion.path d={front} className={cn("fill-(--cloth)", !disabled && !full && "pointer-events-auto cursor-pointer")} style={{ filter: "drop-shadow(0 -2px 5px rgb(0 0 0 / .10))" }} />
          <motion.path d={rim} vectorEffect="non-scaling-stroke" className="stroke-foreground/12" strokeWidth="1" style={{ opacity: lifted }} />
          <motion.path data-slot="upload-pocket-seam" d={seam} vectorEffect="non-scaling-stroke" strokeWidth="2" strokeLinecap="round" className={cn("transition-[stroke] duration-500", mine ? "stroke-(--thread)" : "stroke-(--seam)", classNames?.seam)} />
        </svg>
        <motion.div data-slot="upload-pocket-sides" className={cn("absolute inset-0 text-(--seam)", classNames?.sides)} style={{ clipPath: sides }}><Sides /></motion.div>
        {phase === "uploading" && <Needle cloth={{ level, gape, at, sewn }} className={classNames?.needle} />}
      </div>
      <motion.div data-slot="upload-pocket-content" className={cn("absolute inset-0 grid grid-cols-[minmax(0,1fr)] content-center justify-items-center gap-1 px-6 text-center", classNames?.content)} style={{ y: middle }}>{children}</motion.div>
    </div>
  );
}

/** The seam that never opens: both sides and the bottom. It needs no measuring, so it is right from the first moment. */
function Sides() {
  const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" } as const;
  const side = <line x1="1" x2="1" y1="0" y2="100%" pathLength={14 * 10} strokeDasharray="6 4" strokeDashoffset="-2" {...stroke} />;
  const corner = <path d="M1 1A14 14 0 0 1 15 15" pathLength={14} strokeDasharray="5 4" strokeDashoffset="-0" {...stroke} />;
  return (
    <>
      <svg className="absolute top-6 left-[9px] h-[calc(100%-48px)] w-0.5 overflow-visible">{side}</svg>
      <svg className="absolute top-6 right-[9px] h-[calc(100%-48px)] w-0.5 overflow-visible">{side}</svg>
      <svg className="absolute right-6 bottom-[9px] left-6 h-0.5 w-[calc(100%-48px)] overflow-visible"><line y1="1" y2="1" x1="0" x2="100%" pathLength={STITCHES * 10} strokeDasharray="6 4" strokeDashoffset="-2" {...stroke} /></svg>
      {["top-[9px] right-[9px]", "right-[9px] bottom-[9px] rotate-90", "bottom-[9px] left-[9px] rotate-180", "top-[9px] left-[9px] -rotate-90"].map((place) => <svg key={place} className={cn("absolute size-4", place)}>{corner}</svg>)}
    </>
  );
}

const LENGTH = 48; // of the needle
const POINT = 24; // this much of it is always on top

/** It goes in and out of the cloth, and leaves the thread behind. */
function Needle({ cloth: { level, gape, at, sewn }, className }: { cloth: Cloth; className?: string }) {
  const box = React.useRef<HTMLDivElement>(null);
  const width = useMotionValue(300);
  React.useLayoutEffect(() => {
    const watch = new ResizeObserver(([entry]) => width.set(entry.contentRect.width));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, [width]);
  const all = [level, gape, at, sewn, width];
  const height = (x: number) => edge(clamp(x / width.get(), 0, 1), level.get(), gape.get(), at.get(), sewn.get()) + HEM;
  const x = useTransform(all, () => sewn.get() * width.get());
  const y = useTransform(all, () => height(x.get()));
  const rotate = useTransform(all, () => (Math.atan2(height(x.get() + LENGTH * 0.8) - height(x.get()), LENGTH * 0.8) * 180) / Math.PI);
  // Where the thread would be under the cloth, so is the needle.
  const mask = useTransform([x, width], ([x, width]: number[]) => {
    const step = width / STITCHES, shift = -(x % step);
    return `linear-gradient(90deg, transparent ${LENGTH - POINT - 5}px, #000 ${LENGTH - POINT}px), repeating-linear-gradient(90deg, #000 ${shift}px ${shift + step * LONG + 1}px, transparent ${shift + step * LONG + 1}px ${shift + step}px)`;
  });
  return (
    <div ref={box} className="absolute inset-x-6 top-0">
      <motion.div className="absolute top-0 left-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }} style={{ x, y, rotate, originX: 0, originY: 0 }}>
        <motion.svg width={LENGTH} height="8" viewBox={`0 0 ${LENGTH} 8`} className="absolute -top-1 left-0" style={{ maskImage: mask }}>
          <path data-slot="upload-pocket-needle" d={`M1.2 2.8H${LENGTH - 20}L${LENGTH} 4 ${LENGTH - 20} 5.2H1.2a1.2 1.2 0 0 1 0-2.4z`} className={cn("fill-[color-mix(in_oklab,var(--cloth),var(--foreground)_60%)]", className)} />
          <path d="M2.6 4h4" className="stroke-(--cloth)" strokeWidth=".9" strokeLinecap="round" />
          <path d="M0 4h4" className="stroke-(--thread)" strokeWidth="1.2" strokeLinecap="round" />
        </motion.svg>
      </motion.div>
    </div>
  );
}

/* ---------- the texts ---------- */

/** Shows a new text in the place of the old one. */
function Swap({ id, children }: { id: string; children: React.ReactNode }) {
  const calm = useReducedMotion();
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span key={id} className="block" initial={{ opacity: 0, y: calm ? 0 : 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: calm ? 0 : -6, transition: { duration: 0.1 } }} transition={{ duration: 0.25, delay: 0.08, ease: "easeOut" }}>{children}</motion.span>
    </AnimatePresence>
  );
}

/** What to do. Once there are files, it says how many, and how far they are. Change the texts with `labels`: children replace all of them. */
function UploadPocketTitle({ className, children, ...props }: React.ComponentProps<"p">) {
  const { files: all, sent, phase, drag, dragged, maxFiles, labels, print } = useUploadPocket(), held = drag !== "none" && drag !== "far";
  const failed = all.filter((one) => one.status === "failed").length, count = all.length, files = print.number(count);
  const text = drag === "wrong" ? labels.wrong : drag === "full" ? write(labels.tooMany, { files: print.number(maxFiles), count: maxFiles }) : drag === "near" ? write(labels.drop, { files: print.number(dragged), count: dragged }) : {
    empty: () => labels.empty,
    ready: () => write(labels.ready, { files, count, size: print.size(all.reduce((sum, one) => sum + one.size, 0)) }),
    uploading: () => { const left = all.filter((one) => one.status !== "done").length; return write(labels.uploading, { files: print.number(left), count: left, percent: print.percent(sent) }); },
    stopped: () => write(labels.stopped, { failed: print.number(failed), files, count }),
    done: () => write(labels.done, { files, count }),
  }[phase]();
  return (
    <p data-slot="upload-pocket-title" className={cn("relative w-full text-[17px] leading-6 font-semibold tracking-tight tabular-nums", className)} {...props}>
      {children ?? <Swap id={held ? drag : phase}>
        <span className="inline-flex items-center justify-center gap-1.5">{phase === "done" && !held && <Tick />}{text}</span>
      </Swap>}
    </p>
  );
}

/** What may go in. It also says why a file was refused. */
function UploadPocketDescription({ className, children, ...props }: React.ComponentProps<"p">) {
  const { refused } = useUploadPocket();
  return (
    <p data-slot="upload-pocket-description" role="status" className={cn("relative w-full text-sm leading-5 text-muted-foreground", refused && "text-destructive", className)} {...props}>
      <Swap id={refused ?? "hint"}><span className="line-clamp-2 text-balance break-words">{refused ?? children}</span></Swap>
    </p>
  );
}

const button = "pointer-events-auto flex h-10 cursor-pointer items-center justify-center rounded-xl px-4 text-sm font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-45 pointer-coarse:h-11";

/** Opens the file picker. */
function UploadPocketBrowse({ className, children, onClick, ...props }: React.ComponentProps<"button">) {
  const { browse, disabled, full, phase, labels } = useUploadPocket();
  return (
    <button
      type="button" data-slot="upload-pocket-browse" disabled={disabled || full} onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) browse(); }}
      className={cn(button, "bg-primary text-primary-foreground hover:bg-primary/85", className)} {...props}
    >
      {children ?? (phase === "empty" ? labels.browse : labels.more)}
    </button>
  );
}

/** Opens a pocket that is sewn shut, to look at the files or take one out. It is only there when there is something inside. */
function UploadPocketPeek({ className, children, onClick, ...props }: React.ComponentProps<"button">) {
  const { inside, peeking, peek, labels } = useUploadPocket();
  const calm = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {inside > 0 && (
        <motion.span className="-m-1 block overflow-hidden p-1" initial={{ width: 0, opacity: 0 }} animate={{ width: "auto", opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={{ duration: calm ? 0 : 0.4, ease: EASE }}>
          <button
            type="button" data-slot="upload-pocket-peek" aria-expanded={peeking} onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) peek(!peeking); }}
            className={cn(button, "whitespace-nowrap text-muted-foreground hover:bg-muted hover:text-foreground", className)} {...props}
          >
            {children ?? (peeking ? labels.close : labels.peek)}
          </button>
        </motion.span>
      )}
    </AnimatePresence>
  );
}

const UploadPocket = Object.assign(UploadPocketRoot, { Files: UploadPocketFiles, Front: UploadPocketFront, Title: UploadPocketTitle, Description: UploadPocketDescription, Browse: UploadPocketBrowse, Peek: UploadPocketPeek });

export { UploadPocket, UploadPocketFiles, UploadPocketFront, UploadPocketTitle, UploadPocketDescription, UploadPocketBrowse, UploadPocketPeek, type UploadPocketLabels };
