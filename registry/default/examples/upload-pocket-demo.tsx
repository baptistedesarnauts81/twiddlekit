"use client";

import { UploadPocket } from "@/components/ui/upload-pocket";
import { sendTo, useUploads } from "@/hooks/use-uploads";

export default function UploadPocketDemo() {
  const uploads = useUploads({ send: sendTo("/api/upload") }); // your own address
  return (
    <UploadPocket files={uploads.files} onAdd={uploads.add} onRemove={uploads.remove} onRetry={uploads.retry} accept="image/*,application/pdf" maxSize={20e6}>
      <UploadPocket.Files />
      <UploadPocket.Front>
        <UploadPocket.Title />
        <UploadPocket.Description>Images or PDF, up to 20 MB</UploadPocket.Description>
        <div className="mt-3 flex gap-1">
          <UploadPocket.Browse />
          <UploadPocket.Peek />
        </div>
      </UploadPocket.Front>
    </UploadPocket>
  );
}
