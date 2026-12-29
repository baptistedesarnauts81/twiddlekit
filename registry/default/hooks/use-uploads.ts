"use client";

import * as React from "react";

import { sendTo, UploadQueue, type Send, type Upload } from "@/registry/default/lib/uploads";

type UseUploadsOptions = {
  /** Uploads one file. Use `sendTo("/api/upload")`, or write your own. Without it, files are only collected. */
  send?: Send;
  /** Uploads as soon as a file is added. Turn it off for a form, and call `start` when it is sent. */
  auto?: boolean;
  /** How many upload at the same time. */
  together?: number;
  /** A file has arrived. The answer is what `send` gave back, such as the file's new address. */
  onUploaded?: (file: Upload, answer: unknown) => void;
};
const none: Upload[] = [];

/** Keeps a list of files and uploads them, a few at a time. Give the list to `UploadPocket`, to `CableCar`, or to both. */
export function useUploads({ send, auto = true, together = 3, onUploaded }: UseUploadsOptions = {}) {
  const [queue] = React.useState(() => new UploadQueue());
  const files = React.useSyncExternalStore(queue.subscribe, queue.read, () => none);
  React.useEffect(() => { Object.assign(queue, { send, auto, together, onUploaded }); });
  React.useEffect(() => { queue.wake(); return () => queue.sleep(); }, [queue]);
  const { add, remove, clear, retry, pause, resume, start } = queue;
  // Files that can't go on from the middle can't be stopped there either. With nothing to hold back, there is no pause.
  const canPause = !send?.whole || files.some((one) => one.status === "waiting");
  return { files, add, remove, clear, retry, pause: canPause ? pause : undefined, resume, start };
}

/** The files that are on their way together. The ones that had arrived before the first of them set off don't count. */
export function useBatch(files: Upload[]) {
  const busy = files.some((one) => one.status !== "done");
  const [before, setBefore] = React.useState(() => new Set(busy ? files.flatMap((one) => (one.status === "done" ? [one.id] : [])) : []));
  const [wasBusy, setWasBusy] = React.useState(busy);
  if (busy !== wasBusy) {
    setWasBusy(busy);
    if (busy) setBefore(new Set(files.flatMap((one) => (one.status === "done" ? [one.id] : []))));
  }
  return files.filter((one) => !before.has(one.id));
}

export { sendTo, type Send, type Upload };
