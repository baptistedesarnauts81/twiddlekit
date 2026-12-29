"use client";

import * as React from "react";
import { Choice } from "@/components/site/controls";
import { SourceThreads, type Source } from "@/components/ui/source-threads";
import type { DemoProps } from ".";

const { Claim } = SourceThreads;

/** Three made-up answers, each with its own sources. */
const answers: Record<string, { ask: string; sources: Source[]; says: React.ReactNode }> = {
  shop: {
    ask: "Can I still return the lamp?",
    sources: [
      { id: "holiday", title: "Returns over the holidays", site: "Help center", quote: "Anything ordered in December can come back until January 31." },
      { id: "order", title: "Order 5512", site: "Your email", quote: "Arc lamp, brass. Ordered on December 12." },
      { id: "label", title: "Sending something back", site: "Help center", quote: "Use the label in the box and we pay. With another carrier, you do." },
    ],
    says: <>Yes. <Claim source={["holiday", "order"]}>You ordered it in December, so you have until January 31</Claim>. <Claim source="label">Shipping is free if you use the label from the box</Claim>. I can book a pickup if you like.</>,
  },
  stats: {
    ask: "Why did signups fall this week?",
    sources: [
      { id: "stats", title: "Signups, last 14 days", site: "Analytics", quote: "This week: 184 signups. The week before: 224." },
      { id: "log", title: "Release 2.4", site: "Changelog", quote: "Signup form: added a required phone number." },
      { id: "inbox", title: "“Why do you need my number?”", site: "Inbox", quote: "I wanted to try it, but I won’t give my phone number for that." },
    ],
    says: <><Claim source="stats">Signups fell 18% after Tuesday’s release.</Claim> <Claim source="log">The new form asks for a phone number</Claim>, and <Claim source={["stats", "inbox"]}>most people who left did so on that field</Claim>.</>,
  },
  trip: {
    ask: "Do we need to book the tram?",
    sources: [
      { id: "fares", title: "Tickets and passes", site: "City transport", quote: "Buy a day pass at any station. There are no seat reservations." },
      { id: "times", title: "Line 28, winter timetable", site: "City transport", quote: "First tram at 5:40. Every 10 minutes until 21:30." },
      { id: "tips", title: "One day with small children", site: "Travel notes", quote: "Go before nine. After that you may wait an hour in line." },
    ],
    says: <>No. <Claim source="fares">You can’t book it, and a day pass covers it</Claim>. <Claim source="times">It runs every 10 minutes</Claim>, but <Claim source="tips">the line gets long after nine</Claim>, so go early.</>,
  },
};
const names = [["shop", "Shop"], ["stats", "Analytics"], ["trip", "Trip"]] as const;

function SourceThreadsDemo({ controls }: DemoProps) {
  const [show, setShow] = React.useState<(typeof names)[number][0]>("shop"), { ask, sources, says } = answers[show];
  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-4">
      {/* The same height for every answer. */}
      <div className="h-[350px] w-full max-w-[400px] rounded-3xl bg-card p-5 max-[411px]:h-[404px] max-[350px]:h-[434px] max-[330px]:h-[464px]">
        <p className="mb-4 ml-auto w-fit max-w-[85%] rounded-[18px] rounded-br-md bg-muted px-4 py-2.5 text-base leading-6">{ask}</p>
        <SourceThreads key={show} sources={sources} className="text-[17px] leading-[30px]">
          <p>{says}</p>
          <SourceThreads.List />
          <SourceThreads.Tag />
        </SourceThreads>
      </div>
      {controls && <Choice label="What was asked" items={names} value={show} onChange={setShow} className="w-full max-w-[320px]" />}
    </div>
  );
}

export default SourceThreadsDemo;
