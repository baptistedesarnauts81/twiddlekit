"use client";

import * as React from "react";
import { SetupChecklist } from "@/components/ui/setup-checklist";

const steps: { id: string; title: string; note: string; text: string; action: string }[] = [
  { id: "account", title: "Create your account", note: "1 min", text: "Pick a name and a password.", action: "Create account" },
  { id: "domain", title: "Connect your domain", note: "2 min", text: "Use a name you already own, so people know where they are.", action: "Connect domain" },
  { id: "product", title: "Add your first product", note: "3 min", text: "A photo, a name and a price are enough to start.", action: "Add product" },
  { id: "payments", title: "Turn on payments", note: "4 min", text: "Link a bank account to get paid every week.", action: "Link account" },
  { id: "team", title: "Invite your team", note: "1 min", text: "They get an email with a link to join.", action: "Send invites" },
];

function SetupChecklistDemo() {
  const [done, setDone] = React.useState(["account"]);
  return (
    // As high as the list with every step in it, so the page stays still while it gets shorter.
    <div className="grid min-h-[430px] w-full max-w-[380px] content-start">
      <SetupChecklist steps={steps} done={done} onDoneChange={setDone} className="border-transparent">
        <SetupChecklist.Header><SetupChecklist.Title>Get ready to launch</SetupChecklist.Title><SetupChecklist.Count /></SetupChecklist.Header>
        <SetupChecklist.Progress />
        <SetupChecklist.Card>
          {steps.map(({ id, text, action }) => (
            <SetupChecklist.Step key={id} id={id}>
              <p>{text}</p>
              <SetupChecklist.Complete>{action}</SetupChecklist.Complete>
            </SetupChecklist.Step>
          ))}
          <SetupChecklist.Done>
            <p className="mb-1 text-[17px] font-semibold text-card-foreground">Your shop is ready</p>
            <p>Everything is filed away. Time to launch.</p>
            <button type="button" onClick={() => setDone([])} className="mt-4 h-11 cursor-pointer rounded-xl bg-primary px-5 font-medium text-primary-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60">Start over</button>
          </SetupChecklist.Done>
        </SetupChecklist.Card>
        <SetupChecklist.Next />
      </SetupChecklist>
    </div>
  );
}

export default SetupChecklistDemo;
