"use client";

import * as React from "react";
import { animate, motion, useMotionValue } from "motion/react";
import { useUploads, type Send } from "@/hooks/use-uploads";
import { cn } from "@/lib/utils";

/* What the two upload demos share: made-up files, and an upload that goes nowhere. */

// The cat and the coffee (by Rachel Michetti) are CC0, and the rocket is a public domain photo by SpaceX. All three come from scikit-image.
type Photo = "cat" | "coffee" | "rocket";
const blobs: Partial<Record<Photo, Blob>> = {};
let loading: Promise<unknown> | undefined;
/** Gets the photos. True once they are here, or can't be had. */
export function usePhotos() {
  const [here, setHere] = React.useState(false);
  React.useEffect(() => {
    let gone = false;
    loading ??= Promise.all((["cat", "coffee", "rocket"] as const).map(async (name) => {
      try { const answer = await fetch(`/demos/${name}.webp`); if (answer.ok) blobs[name] = await answer.blob(); } catch { /* then a file shows its ending */ }
    }));
    loading.then(() => { if (!gone) setHere(true); });
    return () => { gone = true; };
  }, []);
  return here;
}

export const MB = 1e6;
const kinds: Record<string, string> = { jpg: "image/webp", pdf: "application/pdf", mp4: "video/mp4", mp3: "audio/mpeg" };
const typeOf = (name: string) => kinds[name.split(".").pop()!] ?? "";
/** A file with really that many bytes, because a browser copies the ones that are dropped. */
export const heavy = (name: string, size: number, photo?: Photo) => {
  const start = (photo && blobs[photo]) ?? new Blob();
  return new File([start, new Uint8Array(Math.max(0, size - start.size))], name, { type: typeOf(name) });
};
/** One that only says so, for hundreds of them. */
export const light = (name: string, size: number, photo?: Photo) => {
  const blob = photo && blobs[photo], file = new File(blob ? [blob] : [], name, { type: typeOf(name) });
  Object.defineProperty(file, "size", { value: size });
  return file;
};
const order: Photo[] = ["rocket", "cat", "coffee", "cat", "rocket", "coffee", "coffee", "rocket", "cat"];
export const album = (count: number) => Array.from({ length: count }, (_, i) => light(`IMG_${4210 + i}.jpg`, (2 + ((i * 7) % 11) * 0.4) * MB, order[i % 9]));

/** Uploads for show. It takes about `seconds` for everything, and `cut` makes one of them fail. */
export function usePretendUploads({ seconds = 9, ...options }: { seconds?: number; auto?: boolean; together?: number } = {}) {
  const now = React.useRef({ cut: false, all: 0, busy: 1 });
  const [send] = React.useState((): Send => (file, { signal, onProgress, from }) => new Promise((done, fail) => {
    let sent = from;
    const step = () => {
      if (signal.aborted) return fail(new Error("Stopped"));
      if (now.current.cut && sent > file.size * 0.15) { now.current.cut = false; return fail(new Error("The connection was lost")); }
      const speed = Math.min(file.size / 1.4, Math.max(1.6 * MB, now.current.all / seconds / now.current.busy));
      sent = Math.min(file.size, sent + (speed * (0.4 + Math.random() * 1.2)) / 8);
      onProgress(file.size ? sent / file.size : 1);
      if (sent >= file.size) done("ok"); else setTimeout(step, 125);
    };
    setTimeout(step, 125);
  }));
  const uploads = useUploads({ send, ...options }), { files } = uploads;
  React.useEffect(() => { now.current.all = files.reduce((sum, one) => sum + one.size, 0); now.current.busy = Math.max(1, files.filter((one) => one.status === "uploading").length); });
  return { ...uploads, moving: files.some((one) => one.status === "uploading"), cut: () => { now.current.cut = true; } };
}

/* ---------- files you can pick up ---------- */

/** Holds files over the page, the way a browser does. Returns true when something there wants them. */
function hold(kind: "dragover" | "drop" | "dragend", on: Element, x: number, y: number, files: File[]) {
  try {
    const dataTransfer = new DataTransfer();
    for (const file of files) dataTransfer.items.add(file);
    return !on.dispatchEvent(new DragEvent(kind, { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer }));
  } catch { return false; } // not every browser allows it
}
/** Opens the pocket, then lets the files go. They start from the given place. */
export function dropIn(pocket: Element | null, files: File[], from?: DOMRect) {
  if (!pocket) return;
  const box = pocket.getBoundingClientRect(), start = from ?? new DOMRect(box.left + box.width / 2 - 60, box.top - 70, 120, 60);
  hold("dragover", pocket, box.left + box.width / 2, box.top + 60, files);
  setTimeout(() => hold("drop", pocket, start.x + start.width / 2, start.y + start.height / 2, files), 260);
}

type Sample = { label: string; name: string; size: number; photo?: Photo };
export const samples: Sample[] = [
  { label: "Launch", name: "Launch photo.jpg", size: 6.1 * MB, photo: "rocket" },
  { label: "Ginger", name: "Ginger, asleep.jpg", size: 3.4 * MB, photo: "cat" },
  { label: "Lease", name: "Lease, signed.pdf", size: 1.2 * MB },
  { label: "Teaser", name: "Teaser, final cut.mp4", size: 14 * MB },
];

/** A file you can really pick up, with a mouse or a finger. A click sends it by itself. */
export function Tile({ label, name, size, photo, pocket }: Sample & { pocket: React.RefObject<HTMLDivElement | null> }) {
  const x = useMotionValue(0), y = useMotionValue(0), opacity = useMotionValue(1);
  const hand = React.useRef<{ x: number; y: number; scale: number; moved: boolean; file: File } | null>(null), dragged = React.useRef(false);
  const [held, setHeld] = React.useState(false);
  const back = () => { setHeld(false); for (const value of [x, y]) animate(value, 0, { type: "spring", visualDuration: 0.4, bounce: 0 }); };
  const taken = () => { setHeld(false); x.jump(0); y.jump(0); opacity.jump(0); animate(opacity, 1, { delay: 0.5, duration: 0.4 }); };
  /** What is under the hand, without the tile itself. */
  const under = (e: React.PointerEvent) => document.elementsFromPoint(e.clientX, e.clientY).find((one) => !e.currentTarget.contains(one)) ?? document.body;
  return (
    <button
      type="button" aria-label={`Put ${name} in the pocket`} className={cn("group relative grid cursor-grab touch-none gap-1.5 text-center text-[13px] leading-4 text-muted-foreground outline-none select-none active:cursor-grabbing", held && "z-50")}
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); dragged.current = false; hand.current = { x: e.clientX, y: e.clientY, scale: e.currentTarget.getBoundingClientRect().width / e.currentTarget.offsetWidth || 1, moved: false, file: heavy(name, size, photo) }; }}
      onPointerMove={(e) => {
        const from = hand.current;
        if (!from || (!from.moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 5)) return;
        if (!from.moved) { from.moved = true; setHeld(true); }
        x.set((e.clientX - from.x) / from.scale); y.set((e.clientY - from.y) / from.scale);
        hold("dragover", under(e), e.clientX, e.clientY, [from.file]);
      }}
      onPointerUp={(e) => {
        const from = hand.current; hand.current = null;
        if (!from?.moved) return;
        if (hold("drop", under(e), e.clientX, e.clientY, [from.file])) taken(); else back();
        dragged.current = true;
      }}
      onPointerCancel={() => { if (hand.current?.moved) { hold("dragend", document.body, 0, 0, []); back(); } hand.current = null; }}
      onClick={(e) => { if (dragged.current) { dragged.current = false; return; } dropIn(pocket.current, [heavy(name, size, photo)], e.currentTarget.firstElementChild!.getBoundingClientRect()); taken(); }}
    >
      <span className="relative block rounded-xl group-focus-visible:ring-[3px] group-focus-visible:ring-ring/60">
        <span aria-hidden className="absolute inset-0 rounded-xl border border-dashed border-foreground/20" />
        <motion.span className={cn("relative block rounded-xl transition-shadow duration-200", held && "shadow-xl")} style={{ x, y, opacity }}>
          <span className="grid h-[88px] w-full place-items-center overflow-hidden rounded-xl border bg-card text-[13px] font-semibold tracking-wide text-muted-foreground">
            {photo ? <img src={`/demos/${photo}.webp`} alt="" draggable={false} className="size-full object-cover" /> : name.split(".").pop()!.toUpperCase()}
          </span>
        </motion.span>
      </span>
      <span className="truncate">{label}</span>
    </button>
  );
}
