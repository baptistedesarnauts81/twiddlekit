"use client";

import * as React from "react";
import { PushButton } from "@/components/site/controls";
import { Shredder } from "@/components/ui/shredder";

const start = [
  { id: "logo", name: "Logo, first idea", size: "2.1 MB", color: "var(--visitor)" },
  { id: "plan", name: "Plan B", size: "84 KB", color: "var(--sale)" },
  { id: "photo", name: "Blurry photo", size: "5.6 MB", color: "oklch(0.72 0.16 65)" },
];

function ShredderDemo() {
  const [round, setRound] = React.useState(0);
  const [files, setFiles] = React.useState(start);
  return (
    <Shredder key={round} className="max-w-[360px]" onDelete={(id) => setFiles((all) => all.filter((file) => file.id !== id))}>
      <div className="relative">
        <Shredder.List className="min-h-[208px]">
          {files.map(({ id, name, size, color }) => (
            <Shredder.Sheet key={id} value={id} className="flex h-16 items-center gap-3 border-transparent pl-3 pr-2">
              <span className="size-10 rounded-xl" style={{ background: color }} />
              <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{name}</span>
              <span className="text-sm text-muted-foreground">{size}</span>
              <Shredder.Button />
            </Shredder.Sheet>
          ))}
        </Shredder.List>
        {!files.length && <div className="absolute inset-0 grid place-content-center"><PushButton onClick={() => { setFiles(start); setRound(round + 1); }}>Bring them back</PushButton></div>}
      </div>
      <Shredder.Slot className="mt-5" />
      <Shredder.Undo className="mx-auto mt-24" />
    </Shredder>
  );
}

export default ShredderDemo;
