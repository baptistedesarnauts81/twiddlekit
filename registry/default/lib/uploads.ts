import { write, type Label } from "@/registry/default/lib/twiddlekit";

export type Upload = {
  id: string;
  name: string;
  /** In bytes. */
  size: number;
  /** A "ready" file waits for you, a "waiting" one for its turn. */
  status: "ready" | "waiting" | "uploading" | "paused" | "failed" | "done";
  /** How much is uploaded, from 0 to 1. */
  progress: number;
  /** A picture to show. Images that people add get one by themselves. */
  url?: string;
  /** Why it failed. */
  error?: string;
  /** The real file, when someone dropped or picked it. */
  file?: File;
};

export type Send = ((
  file: File,
  options: {
    /** Tells you to stop: the file was removed, or everything is paused. */
    signal: AbortSignal;
    /** Say how much has arrived, from 0 to 1. */
    onProgress: (progress: number) => void;
    /** The first byte that is still to be sent, after a pause. */
    from: number;
  },
) => Promise<unknown>) & {
  /** It can only send a file in one go, so a pause lets the ones on their way arrive, and holds back the rest. */
  whole?: boolean;
};

type SendToOptions = {
  /** The name of the form field that holds the file. */
  field?: string;
  /** Why it failed. People see this when they point at "Try again". */
  labels?: { lost?: string; refused?: Label<{ status: number }> };
};

/** Posts each file to your own address, in one go, in a form with one field. */
export function sendTo(url: string, { field = "file", labels }: SendToOptions = {}): Send {
  const send: Send = (file, { signal, onProgress }) =>
    new Promise((resolve, reject) => {
      if (signal.aborted) return reject(signal.reason);
      const request = new XMLHttpRequest(), form = new FormData(); // fetch can't tell how far an upload is
      form.append(field, file);
      request.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
      request.onload = () => (request.status >= 200 && request.status < 300 ? resolve(request.response) : reject(new Error(write(labels?.refused ?? "The server answered {status}", { status: request.status }))));
      request.onerror = () => reject(new Error(labels?.lost ?? "The connection was lost"));
      signal.addEventListener("abort", () => request.abort(), { once: true });
      request.open("POST", url);
      request.send(form);
    });
  return Object.assign(send, { whole: true });
}

const UNITS = ["kilobyte", "megabyte", "gigabyte", "terabyte"];
/** Such as "4.2 MB", or "4,2 Mo" when the locale is French. */
export function formatSize(bytes: number, locale = "en-US", format?: Intl.NumberFormatOptions) {
  if (bytes < 1000) return new Intl.NumberFormat(locale, { style: "unit", unit: "byte", unitDisplay: "long", ...format }).format(bytes);
  let step = Math.min(UNITS.length - 1, Math.max(0, Math.floor(Math.log10(Math.max(1, bytes)) / 3) - 1)), value = bytes / 1000 ** (step + 1);
  if (value >= 999.5 && step < UNITS.length - 1) { step++; value /= 1000; }
  return new Intl.NumberFormat(locale, { style: "unit", unit: UNITS[step], maximumFractionDigits: Math.max(value >= 10 ? 0 : 1, format?.minimumFractionDigits ?? 0), ...format }).format(value);
}

/** Writes numbers, shares from 0 to 1 and sizes in bytes the way people do in a language. `format` is for the sizes. */
export function writers(locale = "en-US", format?: Intl.NumberFormatOptions) {
  const number = new Intl.NumberFormat(locale), percent = new Intl.NumberFormat(locale, { style: "percent" });
  return { number: (value: number) => number.format(value), percent: (share: number) => percent.format(Math.floor(share * 100 + 1e-6) / 100), size: (bytes: number) => formatSize(bytes, locale, format) };
}
export type Writers = ReturnType<typeof writers>;

/** The letters after the last dot, such as PDF. Empty when there are none, or too many to be an ending. */
export function endingOf(name: string) {
  const at = name.lastIndexOf("."), ending = at > 0 ? name.slice(at + 1) : "";
  return ending.length <= 4 ? ending.toUpperCase() : "";
}

/** How much of all these files has arrived, from 0 to 1. Big files count for more. */
export function progressOf(files: Upload[]) {
  let all = 0, sent = 0;
  for (const { size, status, progress } of files) { const weight = Math.max(1, size); all += weight; sent += weight * (status === "done" ? 1 : Math.min(1, Math.max(0, progress))); }
  return all ? sent / all : 0;
}

const isPicture = (file?: File) => !!file && /^image\/(png|jpe?g|gif|webp|avif|svg\+xml|bmp)$/.test(file.type);
let count = 0;

/** Uploads files a few at a time. `useUploads` puts it in a component. */
export class UploadQueue {
  files: Upload[] = [];
  send?: Send;
  auto = true;
  together = 3;
  onUploaded?: (file: Upload, answer: unknown) => void;
  private paused = false;
  private live = false;
  private jobs = new Map<string, AbortController>();
  private listeners = new Set<() => void>();

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  read = () => this.files;

  /** The page shows it. Goes on where `sleep` stopped. */
  wake() {
    this.live = true;
    if (this.files.some((one) => one.file && !one.url && isPicture(one.file))) this.set(this.files.map((one) => (one.url || !isPicture(one.file) ? one : { ...one, url: URL.createObjectURL(one.file!) })));
    this.next();
  }
  /** The page is gone, or hidden. */
  sleep() {
    this.live = false;
    this.stop("waiting");
    for (const { url } of this.files) if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
    this.set(this.files.map((one) => (one.url?.startsWith("blob:") ? { ...one, url: undefined } : one)));
  }

  add = (files: Iterable<File>) => {
    const fresh = Array.from(files, (file): Upload => ({
      id: `upload-${++count}`, name: file.name, size: file.size, progress: 0, file,
      status: this.send && this.auto ? "waiting" : "ready", url: isPicture(file) ? URL.createObjectURL(file) : undefined,
    }));
    this.set([...this.files, ...fresh]);
    this.next();
  };
  remove = (id: string) => {
    const gone = this.files.find((one) => one.id === id);
    if (!gone) return;
    this.drop([gone]);
  };
  /** Takes away the ones that are done, or all of them. */
  clear = (which: "done" | "all" = "all") => this.drop(this.files.filter((one) => which === "all" || one.status === "done"));
  /** Tries a failed file again. Without an id, all of them. */
  retry = (id?: string) => {
    this.set(this.files.map((one) => (one.status === "failed" && (!id || one.id === id) ? { ...one, status: "waiting", progress: 0, error: undefined } : one)));
    this.next();
  };
  /** Stops the ones on their way, or only holds back the rest when `send` can't go on from the middle of a file. */
  pause = () => { this.paused = true; if (!this.send?.whole) this.stop("paused"); this.next(); };
  resume = () => {
    this.paused = false;
    this.set(this.files.map((one) => (one.status === "paused" ? { ...one, status: "waiting" } : one)));
    this.next();
  };
  /** Sends the files that are "ready", for a form that uploads when you press its button. */
  start = () => {
    this.set(this.files.map((one) => (one.status === "ready" ? { ...one, status: "waiting" } : one)));
    this.next();
  };

  private set(files: Upload[]) { this.files = files; for (const listener of this.listeners) listener(); }
  private change(id: string, to: Partial<Upload>) { this.set(this.files.map((one) => (one.id === id ? { ...one, ...to } : one))); }
  /** All in one go, so that none of them starts because another one left. */
  private drop(gone: Upload[]) {
    const ids = new Set(gone.map((one) => one.id));
    for (const id of ids) { this.jobs.get(id)?.abort(); this.jobs.delete(id); }
    setTimeout(() => { for (const { url } of gone) if (url?.startsWith("blob:")) URL.revokeObjectURL(url); }, 1000); // it may still be on its way out
    this.set(this.files.filter((one) => !ids.has(one.id)));
    if (!this.files.some((one) => one.status === "paused" || one.status === "waiting")) this.paused = false; // nothing is left to go on with
    this.next();
  }
  private stop(status: Upload["status"]) {
    const ids = new Set(this.jobs.keys());
    for (const job of this.jobs.values()) job.abort();
    this.jobs.clear();
    if (ids.size) this.set(this.files.map((one) => (ids.has(one.id) ? { ...one, status, progress: this.send?.whole ? 0 : one.progress } : one)));
  }

  /** Starts the next ones, if there is room. The ones that already began go first. */
  next() {
    const { send } = this;
    if (this.paused) {
      // One of them always says so, or nobody could see that it is paused, and go on.
      const first = this.files.some((one) => one.status === "paused") ? undefined : this.files.find((one) => one.status === "waiting");
      if (first) this.change(first.id, { status: "paused" });
      return;
    }
    if (!send || !this.live) return;
    const waiting = this.files.filter((one) => one.status === "waiting" && one.file).sort((a, b) => Number(b.progress > 0) - Number(a.progress > 0));
    for (const { id, file, size, progress } of waiting.slice(0, Math.max(0, this.together - this.jobs.size))) {
      const job = new AbortController(), { signal } = job, mine = () => this.jobs.get(id) === job;
      this.jobs.set(id, job);
      this.change(id, { status: "uploading" });
      const end = (to: Partial<Upload>) => { if (!mine()) return false; this.jobs.delete(id); this.change(id, to); return true; };
      Promise.resolve()
        .then(() => signal.aborted || send(file!, { signal, from: Math.floor(size * progress), onProgress: (now) => { if (mine()) this.change(id, { progress: Math.min(1, Math.max(0, now)) }); } }))
        .then(
          (answer) => { if (end({ status: "done", progress: 1 })) this.onUploaded?.(this.files.find((one) => one.id === id)!, answer); },
          (reason) => { end({ status: "failed", error: reason instanceof Error && reason.message ? reason.message : undefined }); },
        )
        .finally(() => this.next()); // also when your onUploaded stumbles
    }
  }
}
