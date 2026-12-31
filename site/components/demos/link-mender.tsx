"use client";

import * as React from "react";
import { Choice } from "@/components/site/controls";
import { LinkMender } from "@/components/ui/link-mender";
import type { DemoProps } from ".";
import { useWouldOpen } from "./missing";

const from = { href: "#ten-tools", title: "Ten tools for makers" };
const uses = {
  known: { address: "/blog/launch-week", from },
  unknown: { address: "/help/refunds", from: null },
  offline: { address: "/docs/api", from },
};
const names = [["known", "From a blog"], ["unknown", "Unknown"], ["offline", "Offline"]] as const;

function LinkMenderDemo({ controls }: DemoProps) {
  const [use, setUse] = React.useState<keyof typeof uses>("known"), [round, setRound] = React.useState(0), { tell, line } = useWouldOpen();
  // Both links lead to the page with the broken link. That one isn't here, so the button breaks the link once more instead.
  const stay = (e: React.MouseEvent) => {
    const link = (e.target as Element).closest("a");
    if (!link) return;
    e.preventDefault();
    tell(`This would open ${from.title}`);
    if (link.dataset.slot === "link-mender-button") setRound(round + 1);
  };
  return (
    <div className="grid w-full max-w-[440px] grid-cols-[minmax(0,1fr)] justify-items-center gap-3" onClickCapture={stay}>
      <LinkMender
        key={`${use} ${round}`} {...uses[use]}
        onMend={async () => {
          await new Promise((done) => setTimeout(done, 700));
          if (use === "offline") throw new Error("No connection. Try again.");
        }}
      >
        <LinkMender.Source className="max-[493px]:min-h-14" />{/* As high with every choice below. */}
        <LinkMender.Link />
        <LinkMender.Note />
        <LinkMender.Button />
      </LinkMender>
      {line}
      {controls && <Choice label="Where the broken link was" items={names} value={use} onChange={(next) => { setUse(next); setRound(round + 1); }} className="w-full max-w-[340px]" />}
    </div>
  );
}

export default LinkMenderDemo;
