"use client";

import * as React from "react";
import { useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { measure, Tray, type TrayEntry } from "@/registry/default/lib/file-tray";

type TrayFile = {
  id: string;
  name: string;
  /** In bytes. Bigger files weigh more. */
  size: number;
  /** A picture to show on the file. Images that people drop in get one by themselves. */
  url?: string;
  /** How much is uploaded, from 0 to 1. The file fills up with colour. Leave it out for full colour. */
  progress?: number;
  /** The real file, when someone dropped or picked it. */
  file?: File;
};

/* ---------- kinds ---------- */

/** Decks and colours. Add your own kinds or endings here. White text has to stay readable on the colour. */
const KINDS = {
  Images: { color: "oklch(0.56 0.21 262)", ends: "png jpg jpeg gif webp avif heic svg fig psd ai sketch" },
  Videos: { color: "oklch(0.54 0.2 300)", ends: "mp4 mov webm mkv avi" },
  Audio: { color: "oklch(0.57 0.21 5)", ends: "mp3 wav m4a flac ogg aac" },
  Docs: { color: "oklch(0.53 0.13 155)", ends: "pdf doc docx txt md pages rtf key ppt pptx epub" },
  Sheets: { color: "oklch(0.53 0.095 205)", ends: "xls xlsx csv tsv numbers" },
  Zips: { color: "oklch(0.57 0.13 55)", ends: "zip rar 7z gz tar dmg" },
  Code: { color: "oklch(0.42 0.03 262)", ends: "js jsx ts tsx css html json py rb go rs sh sql yml yaml" },
  Other: { color: "oklch(0.55 0.015 262)", ends: "" },
};
type Kind = keyof typeof KINDS;
const endOf = (name: string) => (name.includes(".") ? name.split(".").pop()!.toLowerCase() : "");
const kindOf = (name: string) => (Object.keys(KINDS) as Kind[]).find((kind) => KINDS[kind].ends.split(" ").includes(endOf(name)) && endOf(name)) ?? "Other";

const UNITS = ["B", "KB", "MB", "GB", "TB"];
function formatSize(bytes: number) {
  const step = Math.min(UNITS.length - 1, Math.floor(Math.log10(Math.max(1, bytes)) / 3)), value = bytes / 1000 ** step;
  return `${value >= 10 || !step ? Math.round(value) : value.toFixed(1)} ${UNITS[step]}`;
}

/* ---------- the parts ---------- */

type FileTrayContextValue = {
  files: TrayFile[];
  sorted: boolean;
  /** Too many files for a pile. */
  forced: boolean;
  setSorted: (sorted: boolean) => void;
  add: (files: File[], from?: { x: number; y: number }) => void;
  remove: (id: string) => void;
  /** Where files were let go, until they fall. */
  drops: Map<string, { x: number; y: number }>;
  browse: () => void;
};
const FileTrayContext = React.createContext<FileTrayContextValue | null>(null);

function useFileTray() {
  const context = React.useContext(FileTrayContext);
  if (!context) throw new Error("FileTray parts must be placed inside <FileTray>.");
  return context;
}

const PILE = 40; // more files than this never lie in a pile
const DECKS = 6; // side by side
/** The files of a big deck that are drawn: the first ones stay at the back, the newest come in front. */
const drawnOf = (files: TrayFile[]) => (files.length > 36 ? [...files.slice(0, 26), ...files.slice(-10)] : files);

type FileTrayProps = Omit<React.ComponentProps<"div">, "defaultValue"> & {
  /** The files. Set them together with `onFilesChange` to control them yourself. */
  files?: TrayFile[];
  defaultFiles?: TrayFile[];
  onFilesChange?: (files: TrayFile[]) => void;
  /** Someone dropped or picked files. Start your upload here. */
  onAdd?: (files: TrayFile[]) => void;
  onRemove?: (file: TrayFile) => void;
  /** From this many files on, they sort themselves by type. */
  sortFrom?: number;
  /** File types people can pick, as in `<input accept>`. Dropped files are checked too. */
  accept?: string;
  multiple?: boolean;
};

let made = 0;
const fits = (file: File, accept: string) => accept.split(",").map((one) => one.trim().toLowerCase()).some((one) =>
  one.startsWith(".") ? file.name.toLowerCase().endsWith(one) : one.endsWith("/*") ? file.type.startsWith(one.slice(0, -1)) : file.type === one);

/** A tray for uploads. Files land with the weight they have, and sort themselves into decks when there are many. */
function FileTrayRoot({
  files: controlled, defaultFiles, onFilesChange, onAdd, onRemove, sortFrom = 25, accept, multiple = true, className, children, ...props
}: FileTrayProps) {
  const [own, setOwn] = React.useState(defaultFiles ?? []);
  const [choice, setChoice] = React.useState<boolean | null>(null);
  const [input, setInput] = React.useState<HTMLInputElement | null>(null);
  const [drops] = React.useState(() => new Map<string, { x: number; y: number }>());
  const [urls] = React.useState(() => new Set<string>()); // pictures of dropped images
  const files = controlled ?? own;
  const forced = files.length > PILE;
  if (!files.length && choice !== null) setChoice(null);
  React.useEffect(() => () => { for (const url of urls) URL.revokeObjectURL(url); }, [urls]);

  const change = (next: TrayFile[]) => { setOwn(next); onFilesChange?.(next); };
  const context: FileTrayContextValue = {
    files, drops, forced, sorted: forced || (choice ?? files.length >= sortFrom), setSorted: setChoice,
    browse: () => input?.click(),
    add: (picked, from) => {
      const fresh = picked.filter((file) => !accept || fits(file, accept)).slice(0, multiple ? undefined : 1).map((file): TrayFile => {
        const id = `file-${Date.now()}-${made++}`;
        if (from) drops.set(id, from);
        const url = /^image\/(png|jpeg|gif|webp|avif|svg)/.test(file.type) ? URL.createObjectURL(file) : undefined;
        if (url) urls.add(url);
        return { id, name: file.name, size: file.size, url, file };
      });
      if (!fresh.length) return;
      onAdd?.(fresh);
      change(multiple ? [...files, ...fresh] : fresh);
    },
    remove: (id) => {
      const file = files.find((one) => one.id === id);
      if (!file) return;
      onRemove?.(file);
      change(files.filter((one) => one !== file));
    },
  };
  return (
    <FileTrayContext.Provider value={context}>
      <div data-slot="file-tray" data-sorted={context.sorted} className={cn("w-full max-w-[400px]", className)} {...props}>
        {children}
        <input
          ref={setInput} type="file" accept={accept} multiple={multiple} hidden
          onChange={(e) => { context.add([...(e.target.files ?? [])]); e.target.value = ""; }}
        />
      </div>
    </FileTrayContext.Provider>
  );
}

/** The tray itself. Drop files on it, pick one up to move it, and throw it out to remove it. Set its height with `className`. */
function FileTrayBox({ className, children, ...props }: React.ComponentProps<"div">) {
  const { files, sorted, add, remove, drops } = useFileTray();
  const calm = useReducedMotion() ?? false;
  const [tray] = React.useState(() => new Tray());
  const stage = React.useRef<HTMLDivElement>(null);
  const shell = React.useRef<HTMLDivElement>(null);
  const bubble = React.useRef<HTMLDivElement>(null);
  const tiles = React.useRef(new Map<string, HTMLElement>());
  const frame = React.useRef(0);
  const [over, setOver] = React.useState(false); // files from outside are above it
  const [width, setWidth] = React.useState(0);
  const [tip, setTip] = React.useState<string | null>(null);
  const tipNow = React.useRef<string | null>(null);
  const [going, setGoing] = React.useState(false); // letting go now removes the file
  const [current, setCurrent] = React.useState<string | null>(null); // the one the Tab key goes to
  const grip = React.useRef<{ id: string; x: number; y: number; moved: boolean } | null>(null);

  // Kinds, the largest first. What doesn't fit side by side goes together under "Other".
  const decks = React.useMemo(() => {
    const all = new Map<Kind, TrayFile[]>();
    for (const file of files) { const kind = kindOf(file.name); if (all.has(kind)) all.get(kind)!.push(file); else all.set(kind, [file]); }
    let list = [...all].map(([kind, own]) => ({ kind, files: own })).sort((a, b) => b.files.length - a.files.length);
    if (list.length > DECKS) {
      const keep = list.filter((deck) => deck.kind !== "Other").slice(0, DECKS - 1), rest = list.filter((deck) => !keep.includes(deck));
      list = [...keep, { kind: "Other" as Kind, files: rest.flatMap((deck) => deck.files) }].sort((a, b) => b.files.length - a.files.length);
    }
    return list;
  }, [files]);
  const drawn = React.useMemo(() => (files.length > PILE ? decks.flatMap((deck) => drawnOf(deck.files)) : files), [decks, files]);

  // Files that are gone stay a moment longer, to leave properly.
  const [last, setLast] = React.useState(drawn);
  const [leaving, setLeaving] = React.useState<TrayFile[]>([]);
  if (last !== drawn) {
    const still = new Set(files.map((file) => file.id));
    setLast(drawn);
    setLeaving((all) => [...all, ...last.filter((file) => !still.has(file.id))].filter((file) => !still.has(file.id)));
  }

  const wake = React.useCallback(() => {
    if (frame.current) return;
    let before = performance.now();
    const paint = () => {
      for (const [id, tile] of tiles.current) {
        const pose = tray.pose(id);
        if (!pose) { tile.style.opacity = "0"; continue; }
        const { w, h } = { w: tile.offsetWidth, h: tile.offsetHeight };
        tile.style.transform = `translate(${(pose.x - w / 2).toFixed(2)}px, ${(pose.y - h / 2).toFixed(2)}px) rotate(${pose.angle.toFixed(4)}rad) scale(${pose.sx.toFixed(4)}, ${pose.sy.toFixed(4)})`;
        tile.style.opacity = String(pose.opacity); tile.style.zIndex = String(Math.round(pose.z));
      }
      const down = `translateY(${tray.dip.toFixed(2)}px)`;
      stage.current!.style.transform = down; shell.current!.style.transform = down;
      const b = bubble.current, pose = tipNow.current && tray.pose(tipNow.current);
      if (b && pose) {
        const half = b.offsetWidth / 2, tall = 30;
        b.style.transform = `translate(${Math.max(half - tray.width * 0.08, Math.min(tray.width * 1.08 - half, pose.x)) - half}px, ${pose.y - tall - b.offsetHeight - 10}px)`;
      }
    };
    const loop = (now: number) => {
      const more = tray.step(Math.min(0.034, Math.max(0.001, (now - before) / 1000)));
      before = now;
      if (!stage.current) return;
      paint();
      frame.current = more ? requestAnimationFrame(loop) : 0;
    };
    frame.current = requestAnimationFrame(loop);
  }, [tray]);
  React.useEffect(() => () => { cancelAnimationFrame(frame.current); frame.current = 0; }, []);

  React.useLayoutEffect(() => {
    const look = () => { const el = stage.current!; tray.resize(el.clientWidth, el.clientHeight); setWidth(el.clientWidth); wake(); };
    look();
    const watch = new ResizeObserver(look);
    watch.observe(stage.current!);
    return () => watch.disconnect();
  }, [tray, wake]);

  const started = React.useRef(false);
  React.useLayoutEffect(() => {
    tray.setup(calm, (id) => setLeaving((all) => all.filter((file) => file.id !== id)));
    const kinds = new Map(decks.flatMap((deck) => deck.files.map((file) => [file.id, deck.kind])));
    const entries: TrayEntry[] = drawn.map((file) => ({ id: file.id, kind: kinds.get(file.id)!, size: file.size, from: drops.get(file.id) }));
    tray.set(entries, sorted, new Map(decks.map((deck) => [deck.kind as string, deck.files.length])), started.current ? "drop" : "rest");
    started.current = true;
    drops.clear();
    wake();
  }, [tray, wake, calm, decks, drawn, sorted, drops]);

  const show = (id: string | null) => { tipNow.current = id; setTip(id); wake(); };
  const point = (e: { clientX: number; clientY: number }) => { const box = stage.current!.getBoundingClientRect(); return { x: e.clientX - box.left, y: e.clientY - box.top }; };
  const tabTo = files.some((file) => file.id === current) ? current : drawn[0]?.id;
  const tipFile = files.find((file) => file.id === tip);

  const release = (e: React.PointerEvent) => {
    const held = grip.current;
    grip.current = null; setGoing(false);
    if (!held?.moved) return;
    if (e.pointerType !== "mouse") show(null);
    if (tray.release()) { show(null); remove(held.id); }
    wake();
  };
  return (
    <div
      data-slot="file-tray-box" data-over={over}
      className={cn("group/tray relative h-60 w-full text-foreground", className)}
      onDragEnter={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); add([...e.dataTransfer.files], point(e)); }}
      {...props}
    >
      <div ref={shell} aria-hidden className="absolute inset-0 rounded-b-[28px] border-[3px] border-t-0 border-current transition-colors group-data-[over=true]/tray:border-visitor" />
      {children}
      <div
        ref={stage} role="list" aria-label="Files" tabIndex={-1} className="absolute inset-x-1.5 top-0 bottom-1.5 outline-none"
        onKeyDown={(e) => {
          const at = drawn.findIndex((file) => file.id === tabTo), by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
          if (by) { e.preventDefault(); const next = drawn[(at + by + drawn.length) % drawn.length]; setCurrent(next.id); tiles.current.get(next.id)?.focus({ preventScroll: true }); }
          if ((e.key === "Delete" || e.key === "Backspace") && tabTo) {
            e.preventDefault();
            const next = drawn[at + 1] ?? drawn[at - 1];
            show(null); remove(tabTo);
            if (next) { setCurrent(next.id); tiles.current.get(next.id)?.focus({ preventScroll: true }); } else e.currentTarget.focus({ preventScroll: true });
          }
          if (e.key === "Escape") show(null);
        }}
      >
        {[...drawn, ...leaving].map((file) => (
          <div
            key={file.id} role="listitem" tabIndex={file.id === tabTo ? 0 : -1} data-slot="file-tray-file"
            aria-label={`${file.name}, ${formatSize(file.size)}. Press Delete to remove it.`}
            ref={(element) => { if (element) tiles.current.set(file.id, element); else tiles.current.delete(file.id); }}
            className="absolute top-0 left-0 cursor-grab touch-none select-none rounded-lg opacity-0 outline-none will-change-transform focus-visible:ring-[3px] focus-visible:ring-ring active:cursor-grabbing"
            style={{ width: measure(file.size).w, height: measure(file.size).h }}
            onPointerEnter={(e) => { if (e.pointerType === "mouse" && !grip.current) show(file.id); }}
            onPointerLeave={() => { if (!grip.current) show(null); }}
            onFocus={(e) => { setCurrent(file.id); if (e.target.matches(":focus-visible")) show(file.id); }}
            onBlur={() => { if (tipNow.current === file.id && !grip.current) show(null); }}
            onPointerDown={(e) => {
              if (e.pointerType === "mouse" && e.button) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              grip.current = { id: file.id, x: e.clientX, y: e.clientY, moved: false };
              show(file.id);
            }}
            onPointerMove={(e) => {
              const held = grip.current;
              if (!held || held.id !== file.id) return;
              const { x, y } = point(e);
              if (!held.moved) {
                if (Math.hypot(e.clientX - held.x, e.clientY - held.y) < 4) return;
                const start = point({ clientX: held.x, clientY: held.y });
                if (!tray.take(file.id, start.x, start.y)) { grip.current = null; return; }
                held.moved = true;
              }
              tray.drag(x, y); setGoing(tray.leaves()); wake();
            }}
            onPointerUp={release} onPointerCancel={release}
          >
            <FileFace file={file} />
          </div>
        ))}
      </div>
      {decks.map(({ kind, files: own }, i) => (
        <div
          key={kind} aria-hidden={!sorted} data-slot="file-tray-label"
          className={cn("pointer-events-none absolute bottom-3 grid -translate-x-1/2 justify-items-center text-[13px] leading-tight text-muted-foreground transition-[left,opacity] duration-500 motion-reduce:transition-none", !sorted && "opacity-0")}
          style={{ left: `calc(50% + ${(i - (decks.length - 1) / 2) * Math.min(96, width / decks.length)}px)` }}
        >
          <b className="text-[15px] font-medium text-foreground tabular-nums">{own.length.toLocaleString("en-US")}</b>{kind}
        </div>
      ))}
      <div ref={bubble} aria-hidden className={cn("pointer-events-none absolute top-0 left-1.5 z-20 opacity-0 transition-opacity duration-150", tipFile && "opacity-100")}>
        {tipFile && (
          <div data-slot="file-tray-tooltip" className="max-w-56 rounded-xl bg-foreground px-3 py-2 text-center text-sm leading-snug text-background">
            <b className="block truncate font-medium">{tipFile.name}</b><span className="opacity-70">{going ? "Let go to remove" : formatSize(tipFile.size)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

const FOLD = "polygon(0 0, calc(100% - 13px) 0, 100% 13px, 100% 100%, 0 100%)";

/** A sheet with a folded corner, in the colour of its kind, or the picture itself. */
function FileFace({ file }: { file: TrayFile }) {
  const { color } = KINDS[kindOf(file.name)], { progress = 1, url } = file;
  if (url) return (
    <span className="absolute inset-0 overflow-hidden rounded-lg bg-white p-[3px] outline-[1.5px] outline-background">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" draggable={false} className="size-full rounded-[5px] object-cover transition-opacity duration-300" style={{ opacity: 0.25 + 0.75 * progress }} />
    </span>
  );
  return (
    <span className="absolute -inset-[1.5px] rounded-[9.5px] bg-background p-[1.5px]" style={{ clipPath: FOLD }}>
      <span className="relative block size-full overflow-hidden rounded-lg" style={{ background: `color-mix(in oklab, ${color} 45%, var(--background))`, clipPath: FOLD }}>
        <span className="absolute inset-0 origin-bottom transition-transform duration-300 ease-out" style={{ background: color, transform: `scaleY(${progress})` }} />
        <span className="absolute top-0 right-0 size-[13px] rounded-bl-[4px] bg-white/45" />
        <span className="absolute bottom-1 left-1.5 text-xs font-semibold tracking-tight text-white">{endOf(file.name).slice(0, 4).toUpperCase() || "FILE"}</span>
      </span>
    </span>
  );
}

/** Shown in the tray while it is empty. */
function FileTrayHint({ className, ...props }: React.ComponentProps<"div">) {
  const { files } = useFileTray();
  return <div data-slot="file-tray-hint" aria-hidden={files.length > 0} className={cn("pointer-events-none absolute inset-0 grid place-content-center justify-items-center px-8 text-center text-[15px] text-muted-foreground transition-opacity duration-300", files.length > 0 && "opacity-0", className)} {...props} />;
}

/** A row for the summary and the buttons. */
function FileTrayFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="file-tray-footer" className={cn("mt-4 flex items-center gap-2", className)} {...props} />;
}

/** How many files there are and how big they are together, such as "12 files, 340 MB". */
function FileTraySummary({ className, ...props }: Omit<React.ComponentProps<"span">, "children">) {
  const { files } = useFileTray();
  const size = files.reduce((sum, file) => sum + file.size, 0);
  return (
    <span data-slot="file-tray-summary" role="status" className={cn("mr-auto text-[15px] text-muted-foreground tabular-nums", className)} {...props}>
      {files.length ? `${files.length.toLocaleString("en-US")} ${files.length === 1 ? "file" : "files"}, ${formatSize(size)}` : "Empty"}
    </span>
  );
}

const button = "h-11 cursor-pointer rounded-xl px-4 text-[15px] font-medium outline-none transition-opacity focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-0 whitespace-nowrap";

/** Sorts the files into decks, and tips them out again. It hides when there is nothing to choose. */
function FileTraySort({ labels = ["Sort", "Mix up"], className, onClick, ...props }: Omit<React.ComponentProps<"button">, "children"> & { /** Its text while the files lie in a pile, and while they are sorted. */ labels?: [string, string] }) {
  const { files, sorted, forced, setSorted } = useFileTray();
  return (
    <button
      type="button" data-slot="file-tray-sort" disabled={files.length < 2 || forced}
      onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) setSorted(!sorted); }}
      className={cn(button, "grid place-items-center border bg-card text-card-foreground", className)} {...props}
    >
      {/* Both texts are there, so the button keeps its width. */}
      {labels.map((label, i) => <span key={label} aria-hidden={sorted !== (i === 1)} className={cn("transition-opacity duration-300 [grid-area:1/1]", sorted !== (i === 1) && "opacity-0")}>{label}</span>)}
    </button>
  );
}

/** Opens the file picker. */
function FileTrayBrowse({ className, onClick, children = "Add files", ...props }: React.ComponentProps<"button">) {
  const { browse } = useFileTray();
  return <button type="button" data-slot="file-tray-browse" onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) browse(); }} className={cn(button, "bg-primary text-primary-foreground", className)} {...props}>{children}</button>;
}

const FileTray = Object.assign(FileTrayRoot, {
  Box: FileTrayBox, Hint: FileTrayHint, Footer: FileTrayFooter, Summary: FileTraySummary, Sort: FileTraySort, Browse: FileTrayBrowse,
});

export { FileTray, FileTrayBox, FileTrayHint, FileTrayFooter, FileTraySummary, FileTraySort, FileTrayBrowse, type TrayFile };
