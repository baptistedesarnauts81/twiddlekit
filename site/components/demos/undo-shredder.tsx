"use client";

import * as React from "react";
import { PushButton } from "@/components/site/controls";
import { UndoShredder } from "@/components/ui/undo-shredder";

const letters = [
  { id: "boss", to: "Dear boss,", text: "I quit.", paper: "oklch(0.87 0.075 250)" },
  { id: "ex", to: "Hey you,", text: "Still up?", paper: "oklch(0.87 0.08 15)" },
  { id: "all", to: "Reply all:", text: "Who ate my lunch?", paper: "oklch(0.91 0.1 95)" },
];

function UndoShredderDemo() {
  const [round, setRound] = React.useState(0);
  const [drafts, setDrafts] = React.useState(letters);
  return (
    <UndoShredder key={round} className="@container max-w-[360px]" onDelete={(id) => setDrafts((all) => all.filter((draft) => draft.id !== id))}>
      <div className="relative">
        <UndoShredder.List className="h-40 flex-row justify-center gap-2.5">
          {drafts.map(({ id, to, text, paper }) => (
            <UndoShredder.Sheet key={id} value={id} className="flex h-40 w-[calc((100cqw-20px)/3)] flex-col rounded-lg border-0 p-[3.3cqw] text-neutral-900" style={{ background: paper }}>
              <span className="text-[clamp(12px,3.9cqw,14px)] whitespace-nowrap">{to}</span>
              <span className="mt-1 flex-1 text-[clamp(15px,5.3cqw,19px)] leading-tight font-semibold tracking-tight">{text}</span>
              <UndoShredder.Button aria-label={`Delete “${text}”`} className="-mr-2 -mb-2 self-end text-neutral-900/70 hover:bg-black/5 hover:text-neutral-900" />
            </UndoShredder.Sheet>
          ))}
        </UndoShredder.List>
        {!drafts.length && <div className="absolute inset-0 grid place-content-center"><PushButton onClick={() => { setDrafts(letters); setRound(round + 1); }}>Write them again</PushButton></div>}
      </div>
      <UndoShredder.Slot className="mt-5" />
      <UndoShredder.Undo className="mx-auto mt-46" />
    </UndoShredder>
  );
}

export default UndoShredderDemo;
