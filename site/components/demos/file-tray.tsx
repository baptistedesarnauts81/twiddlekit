"use client";

import * as React from "react";
import { Choice } from "@/components/site/controls";
import { FileTray, type TrayFile } from "@/components/ui/file-tray";
import type { DemoProps } from ".";

const names: [name: string, size: number][] = [
  ["contract.pdf", 24e4], ["launch-video.mp4", 64e7], ["logo.svg", 12e3], ["budget.xlsx", 88e3], ["photos.zip", 96e6],
  ["cover.png", 24e5], ["notes.md", 3e3], ["podcast.mp3", 48e6], ["team.jpg", 52e5], ["invoice.pdf", 9e4], ["app.tsx", 14e3], ["banner.webp", 7e5],
  ["screenshot.png", 11e5], ["brief.docx", 19e4], ["demo.mov", 21e7], ["icon.svg", 4e3], ["orders.csv", 34e4], ["poster.jpg", 83e5], ["terms.pdf", 15e4],
];
const some = (count: number, from = 0): TrayFile[] => Array.from({ length: count }, (_, i) => {
  const [name, size] = names[(from + i) % names.length], round = Math.floor((from + i) / names.length);
  return { id: `made-${from + i}`, name: round ? name.replace(".", `-${round + 1}.`) : name, size: Math.round(size * (1 + ((i * 7) % 5) / 9)) };
});

function FileTrayDemo({ controls }: DemoProps) {
  const [files, setFiles] = React.useState(() => some(5));
  const made = React.useRef(5);
  const show = (count: number) => {
    if (files.length >= count) return setFiles(files.slice(0, count));
    setFiles([...files, ...some(count - files.length, made.current)]);
    made.current += count - files.length;
  };
  return (
    // Files fall in from above the tray, and leave over its rim.
    <div className="flex w-full max-w-[400px] flex-col items-center gap-4 pt-20">
      <FileTray files={files} onFilesChange={setFiles}>
        <FileTray.Box><FileTray.Hint>Drop your files here</FileTray.Hint></FileTray.Box>
        <FileTray.Footer><FileTray.Summary /><FileTray.Sort /><FileTray.Browse /></FileTray.Footer>
      </FileTray>
      {controls && <Choice label="Files" items={[[5, "5"], [20, "20"], [100, "100"], [1000, "1,000"]]} value={files.length} onChange={show} className="w-full max-w-[300px]" />}
    </div>
  );
}

export default FileTrayDemo;
