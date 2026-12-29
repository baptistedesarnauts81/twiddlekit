"use client";

import * as React from "react";
import { Choice, PushButton } from "@/components/site/controls";
import { UploadPocket } from "@/components/ui/upload-pocket";
import type { DemoProps } from ".";
import { album, dropIn, heavy, light, MB, samples, Tile, usePhotos, usePretendUploads } from "./uploads";

const Front = ({ children }: { children: string }) => (
  <UploadPocket.Front>
    <UploadPocket.Title />
    <UploadPocket.Description>{children}</UploadPocket.Description>
    <div className="mt-3 flex gap-1"><UploadPocket.Browse /><UploadPocket.Peek /></div>
  </UploadPocket.Front>
);
const Buttons = ({ children }: { children: React.ReactNode }) => <div className="flex flex-wrap justify-center gap-2">{children}</div>;
const push = "px-4 disabled:pointer-events-none disabled:opacity-45";

function Share({ controls }: DemoProps) {
  const up = usePretendUploads(), box = React.useRef<HTMLDivElement>(null);
  return (
    <>
      <div className="grid w-full max-w-[380px] grid-cols-4 gap-2.5">{samples.map((one) => <Tile key={one.name} {...one} pocket={box} />)}</div>
      <UploadPocket ref={box} className="border-transparent" files={up.files} onAdd={up.add} onRemove={up.remove} onRetry={up.retry} accept="image/*,video/*,application/pdf" maxSize={20 * MB}>
        <UploadPocket.Files />
        <Front>Photos, video or PDF</Front>
      </UploadPocket>
      {controls && (
        <Buttons>
          <PushButton className={push} onClick={() => up.add(album(40))}>Add 40</PushButton>
          <PushButton className={push} onClick={() => dropIn(box.current, [heavy("Whole wedding, uncut.mp4", 24 * MB)])}>Too big</PushButton>
          <PushButton className={push} disabled={!up.moving} onClick={up.cut}>Lose the connection</PushButton>
        </Buttons>
      )}
    </>
  );
}

function Apply() {
  const up = usePretendUploads({ auto: false, seconds: 6 }), are = (...these: string[]) => up.files.some((one) => these.includes(one.status));
  const busy = are("waiting", "uploading"), sent = up.files.length > 0 && !are("ready", "waiting", "uploading", "paused", "failed");
  return (
    <>
      <form className="grid w-full max-w-[380px] gap-3 rounded-3xl bg-card p-4" onSubmit={(e) => { e.preventDefault(); up.start(); }}>
        <div className="px-1"><p className="text-[17px] font-semibold tracking-tight">Illustrator, picture books</p><p className="text-sm text-muted-foreground">Part time, from anywhere</p></div>
        <UploadPocket name="work" files={up.files} onAdd={up.add} onRemove={up.remove} onRetry={up.retry} accept="image/*,application/pdf" maxFiles={6} maxSize={20 * MB} labels={{ empty: "Your best work", browse: "Add your work", more: "Add your work" }}>
          <UploadPocket.Files />
          <Front>Up to 6 pictures or PDFs</Front>
        </UploadPocket>
        <button disabled={!are("ready")} className="h-11 cursor-pointer rounded-xl bg-primary text-[15px] font-medium text-primary-foreground outline-none transition-opacity focus-visible:ring-[3px] focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-45">{sent ? "Application sent" : busy ? "Sending" : "Send application"}</button>
      </form>
      <Buttons><PushButton className={push} disabled={busy || sent || up.files.length > 3} onClick={() => up.add([light("Fox in the snow.jpg", 3.1 * MB, "cat"), light("Moon trip, page 4.jpg", 4.4 * MB, "rocket"), light("Résumé.pdf", 0.4 * MB)])}>Add 3 files</PushButton></Buttons>
    </>
  );
}

function Cover() {
  const up = usePretendUploads({ seconds: 5 });
  return (
    <>
      <UploadPocket className="border-transparent" files={up.files} onAdd={up.add} onRemove={up.remove} onRetry={up.retry} accept="image/*" maxFiles={1} maxSize={20 * MB} labels={{ empty: "One cover photo", browse: "Choose a photo", more: "Choose a photo" }}>
        <UploadPocket.Files />
        <Front>JPG or PNG, up to 20 MB</Front>
      </UploadPocket>
      <Buttons><PushButton className={push} disabled={up.files.length > 0} onClick={() => up.add([light("Morning coffee.jpg", 4.2 * MB, "coffee")])}>Add a photo</PushButton></Buttons>
    </>
  );
}

const uses = [["share", "Sharing"], ["form", "In a form"], ["photo", "One photo"]] as const;

function UploadPocketDemo({ controls }: DemoProps) {
  const [use, setUse] = React.useState<(typeof uses)[number][0]>("share");
  usePhotos();
  if (!controls) return <div className="grid w-full max-w-[380px] grid-cols-[minmax(0,1fr)] justify-items-center gap-5"><Share /></div>;
  return (
    <div className="grid w-full max-w-[380px] grid-cols-[minmax(0,1fr)] justify-items-center gap-5">
      <div key={use} className="grid min-h-[562px] w-full grid-cols-[minmax(0,1fr)] content-center justify-items-center gap-5">{use === "share" ? <Share controls /> : use === "form" ? <Apply /> : <Cover />}</div>
      <Choice label="Where it is used" items={uses} value={use} onChange={setUse} className="w-full max-w-[340px]" />
    </div>
  );
}

export default UploadPocketDemo;
