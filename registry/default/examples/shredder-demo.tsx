"use client";

import * as React from "react";
import { Shredder } from "@/components/ui/shredder";

const start = [
  { id: "logo", name: "Logo, first idea", size: "2.1 MB", color: "var(--visitor)" },
  { id: "plan", name: "Plan B", size: "84 KB", color: "var(--sale)" },
  { id: "photo", name: "Blurry photo", size: "5.6 MB", color: "oklch(0.72 0.16 65)" },
];

export default function ShredderDemo() {
  const [files, setFiles] = React.useState(start);
  return (
    <Shredder className="max-w-[360px]" onDelete={(id) => setFiles((all) => all.filter((file) => file.id !== id))}>
      <Shredder.List className="min-h-[208px]">
        {files.map((file) => (
          <Shredder.Sheet key={file.id} value={file.id} className="flex h-16 items-center gap-3 pr-2 pl-3">
            <span className="size-10 rounded-xl" style={{ background: file.color }} />
            <span className="min-w-0 flex-1 text-[15px] font-medium">{file.name}</span>
            <span className="text-sm text-muted-foreground">{file.size}</span>
            <Shredder.Button />
          </Shredder.Sheet>
        ))}
      </Shredder.List>
      <Shredder.Slot className="mt-5" />
      <Shredder.Undo className="mx-auto mt-24" />
    </Shredder>
  );
}
