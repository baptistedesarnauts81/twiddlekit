"use client";

import * as React from "react";
import { Choice, PushButton } from "@/components/site/controls";
import { CableCar } from "@/components/ui/cable-car";
import type { DemoProps } from ".";
import { album, light, MB, usePhotos, usePretendUploads } from "./uploads";

const film = () => [light("Harbour, full film.mp4", 4800 * MB), light("Harbour, subtitles.srt", 0.1 * MB), light("Harbour, poster.jpg", 38 * MB, "coffee"), light("Harbour, trailer.mp4", 420 * MB)];
const loads = { photos: { make: () => album(7), seconds: 9 }, film: { make: film, seconds: 20 }, all: { make: () => album(900), seconds: 150 } };
const names = [["photos", "7 photos"], ["film", "A film"], ["all", "900 photos"]] as const;

function Ride({ load, go }: { load: keyof typeof loads; go: boolean }) {
  const { make, seconds } = loads[load], up = usePretendUploads({ seconds, together: load === "all" ? 6 : 3 }), { add, clear } = up;
  const begun = React.useRef(false);
  React.useEffect(() => { if (go && !begun.current) { begun.current = true; add(make()); } }, [go, add, make]);
  return (
    <>
      {/* As high as it gets, so nothing below it moves. */}
      <div className="h-[404px] w-full">
        <CableCar className="border-transparent" files={up.files} onPause={up.pause} onResume={up.resume} onRetry={up.retry} onRemove={up.remove}>
          <CableCar.Line>
            <CableCar.Title />
            <CableCar.Time />
            <CableCar.Pause />
          </CableCar.Line>
          <CableCar.List />
        </CableCar>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <PushButton className="px-4 disabled:pointer-events-none disabled:opacity-45" disabled={!up.moving} onClick={up.cut}>Lose the connection</PushButton>
        <PushButton className="px-4" onClick={() => { clear(); add(make()); }}>Start again</PushButton>
      </div>
    </>
  );
}

function CableCarDemo({ controls }: DemoProps) {
  const [load, setLoad] = React.useState<keyof typeof loads>("photos"), [seen, setSeen] = React.useState(false);
  const box = React.useRef<HTMLDivElement>(null);
  const photos = usePhotos();
  // It sets off once someone can see it.
  React.useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setSeen(true); watch.disconnect(); } }, { threshold: 0.5 });
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={box} className="grid w-full max-w-[380px] grid-cols-[minmax(0,1fr)] justify-items-center gap-4">
      <Ride key={load} load={load} go={seen && photos} />
      {controls && <Choice label="What is uploaded" items={names} value={load} onChange={setLoad} className="mt-1 w-full max-w-[340px]" />}
    </div>
  );
}

export default CableCarDemo;
