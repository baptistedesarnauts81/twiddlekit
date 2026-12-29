"use client";

import { CableCar } from "@/components/ui/cable-car";
import { sendTo, useUploads } from "@/hooks/use-uploads";

export default function CableCarDemo() {
  const uploads = useUploads({ send: sendTo("/api/upload") }); // your own address
  return (
    <div className="flex w-full max-w-[380px] flex-col gap-3">
      <CableCar files={uploads.files} onPause={uploads.pause} onResume={uploads.resume} onRetry={uploads.retry} onRemove={uploads.remove}>
        <CableCar.Line>
          <CableCar.Title />
          <CableCar.Time />
          <CableCar.Pause />
        </CableCar.Line>
        <CableCar.List />
      </CableCar>
      <input type="file" multiple aria-label="Files to upload" className="w-full text-sm" onChange={(e) => uploads.add(e.target.files ?? [])} />
    </div>
  );
}
