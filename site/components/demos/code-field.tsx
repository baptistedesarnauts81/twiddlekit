"use client";

import * as React from "react";
import { Choice } from "@/components/site/controls";
import { CodeField } from "@/components/ui/code-field";
import type { DemoProps } from ".";

const uses = {
  login: { name: "Log in", label: "Enter the code we sent to your phone", code: "482913", behind: "Welcome back, Alex", letters: false },
  tv: { name: "Pair a TV", label: "Enter the code on your TV", code: "7305", behind: "Living room is connected", letters: false },
  voucher: { name: "Voucher", label: "Enter your voucher", code: "MOON", behind: "20% off your first year", letters: true },
};
type Use = keyof typeof uses;
const names = (Object.keys(uses) as Use[]).map((id) => [id, uses[id].name] as const);

function CodeFieldDemo({ controls }: DemoProps) {
  const [use, setUse] = React.useState<Use>("login"), [round, setRound] = React.useState(0), [open, setOpen] = React.useState(false);
  const { label, code, behind, letters } = uses[use];
  const shut = () => { setRound(round + 1); setOpen(false); };
  return (
    <div className="grid w-full max-w-[380px] justify-items-center gap-6">
      <div className="h-[276px] w-full rounded-3xl bg-card p-6">
        <CodeField
          key={`${use}${round}`} className="max-w-none" length={code.length} letters={letters} onOpen={() => setOpen(true)}
          onCheck={async (typed) => { await new Promise((done) => setTimeout(done, 900)); return typed === code; }}
        >
          <CodeField.Label>{label}</CodeField.Label>
          <CodeField.Lock><CodeField.Behind>{behind}</CodeField.Behind></CodeField.Lock>
          <CodeField.Note>The right one here is {code}.</CodeField.Note>
          {open
            ? <button type="button" onClick={shut} className="-mx-2 h-11 cursor-pointer rounded-lg px-2 text-[15px] font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60">Shut the doors again</button>
            : use === "login" && <CodeField.Resend onResend={() => {}} />}
        </CodeField>
      </div>
      {controls && <Choice label="What it is for" items={names} value={use} onChange={(next) => { setUse(next); shut(); }} className="w-full max-w-[300px]" />}
    </div>
  );
}

export default CodeFieldDemo;
