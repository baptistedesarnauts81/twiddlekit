"use client";

import * as React from "react";
import { WelcomeGuide } from "@/components/ui/welcome-guide";

export default function WelcomeGuideDemo() {
  const [sent, setSent] = React.useState(false);
  return (
    <WelcomeGuide mood={sent ? "happy" : "calm"}>
      <WelcomeGuide.Character />
      <form
        className="grid gap-3 rounded-3xl border bg-card p-6"
        onSubmit={(e) => { e.preventDefault(); setSent(true); }}
      >
        <input name="email" type="email" aria-label="Email" placeholder="Email" required className="h-12 w-full rounded-xl border px-4" />
        <input name="password" type="password" aria-label="Password" placeholder="Password" required className="h-12 w-full rounded-xl border px-4" />
        <button className="h-12 rounded-xl bg-primary font-medium text-primary-foreground">Create account</button>
      </form>
    </WelcomeGuide>
  );
}
