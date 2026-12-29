"use client";

import { SetupChecklist } from "@/components/ui/setup-checklist";

const steps = [
  { id: "account", title: "Create your account" },
  { id: "domain", title: "Connect your domain", note: "2 min" },
  { id: "product", title: "Add your first product", note: "3 min" },
  { id: "team", title: "Invite your team", note: "1 min" },
];

export default function SetupChecklistDemo() {
  return (
    <SetupChecklist steps={steps} defaultDone={["account"]}>
      <SetupChecklist.Header>
        <SetupChecklist.Title>Get ready to launch</SetupChecklist.Title>
        <SetupChecklist.Count />
      </SetupChecklist.Header>
      <SetupChecklist.Progress />
      <SetupChecklist.Card>
        <SetupChecklist.Step id="account">
          <p>Pick a name and a password.</p>
          <SetupChecklist.Complete>Create account</SetupChecklist.Complete>
        </SetupChecklist.Step>
        <SetupChecklist.Step id="domain">
          <p>Use a name you own, so people know where they are.</p>
          <SetupChecklist.Complete>Connect domain</SetupChecklist.Complete>
        </SetupChecklist.Step>
        <SetupChecklist.Step id="product">
          <p>A photo, a name and a price are enough to start.</p>
          <SetupChecklist.Complete>Add product</SetupChecklist.Complete>
        </SetupChecklist.Step>
        <SetupChecklist.Step id="team">
          <p>They get an email with a link to join.</p>
          <SetupChecklist.Complete>Send invites</SetupChecklist.Complete>
        </SetupChecklist.Step>
        <SetupChecklist.Done>Everything is ready. Time to launch.</SetupChecklist.Done>
      </SetupChecklist.Card>
      <SetupChecklist.Next />
    </SetupChecklist>
  );
}
