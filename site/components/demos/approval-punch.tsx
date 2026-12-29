"use client";

import * as React from "react";
import { Choice, PushButton } from "@/components/site/controls";
import { ApprovalPunch, type ApprovalAnswer } from "@/components/ui/approval-punch";
import type { DemoProps } from ".";

/** What a made-up agent asks for. Each choice has its name, and what the slip leaves behind. */
const wants = {
  website: { says: "I found it. I can fix this now.", title: "Put Monday’s signup form back", detail: "Changes one file. Visitors see it within a minute.", choices: [["This time", "Allowed this time"], ["Every time", "Allowed from now on"]] },
  email: { says: "The launch email is ready.", title: "Send it to 2,140 people", detail: "From hello@example.com. It can’t be taken back.", choices: [["Now", "On its way to 2,140 people"], ["Tomorrow", "Goes out tomorrow at 9:00"]] },
  payment: { says: "The name you like is free.", title: "Buy example.com for $12 a year", detail: "Paid with the card that ends in 4242.", choices: [["This one", "Allowed once, up to $12"], ["Any under $20", "Allowed for any name under $20"]] },
};
type Want = keyof typeof wants;
const names = [["website", "Website"], ["email", "Email"], ["payment", "Payment"]] as const;

function ApprovalPunchDemo({ controls }: DemoProps) {
  const [want, setWant] = React.useState<Want>("website"), [answer, setAnswer] = React.useState<ApprovalAnswer>(null);
  const { says, title, detail, choices } = wants[want];
  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-4">
      {/* As high as it gets, so nothing below it moves. */}
      <div className="h-[308px] w-full max-w-[400px] rounded-3xl bg-card p-5 max-[429px]:h-[376px] max-[339px]:h-[400px]">
        <p className="mb-3 text-[17px] leading-7">{says}</p>
        <ApprovalPunch key={want} answer={answer} onAnswer={setAnswer}>
          <ApprovalPunch.Slip>
            <ApprovalPunch.Title>{title}</ApprovalPunch.Title>
            <ApprovalPunch.Detail>{detail}</ApprovalPunch.Detail>
            <ApprovalPunch.Choices>
              {choices.map(([name, result]) => <ApprovalPunch.Choice key={name} value={name} result={result}>{name}</ApprovalPunch.Choice>)}
            </ApprovalPunch.Choices>
          </ApprovalPunch.Slip>
          <ApprovalPunch.Result />
        </ApprovalPunch>
      </div>
      <PushButton disabled={answer === null} onClick={() => setAnswer(null)} className="disabled:cursor-default disabled:opacity-40">Ask again</PushButton>
      {controls && <Choice label="What it asks for" items={names} value={want} onChange={(next) => { setWant(next); setAnswer(null); }} className="w-full max-w-[320px]" />}
    </div>
  );
}

export default ApprovalPunchDemo;
