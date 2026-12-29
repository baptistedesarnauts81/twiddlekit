"use client";

import { FileTray } from "@/components/ui/file-tray";

const files = [
  { id: "1", name: "contract.pdf", size: 240_000 },
  { id: "2", name: "launch-video.mp4", size: 640_000_000 },
  { id: "3", name: "logo.svg", size: 12_000 },
  { id: "4", name: "budget.xlsx", size: 88_000 },
  { id: "5", name: "photos.zip", size: 96_000_000 },
];

export default function FileTrayDemo() {
  return (
    <FileTray defaultFiles={files} onAdd={(added) => console.log("Upload these", added)}>
      <FileTray.Box>
        <FileTray.Hint>Drop your files here</FileTray.Hint>
      </FileTray.Box>
      <FileTray.Footer>
        <FileTray.Summary />
        <FileTray.Sort />
        <FileTray.Browse />
      </FileTray.Footer>
    </FileTray>
  );
}
