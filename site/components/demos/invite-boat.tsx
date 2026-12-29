"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Choice, PushButton } from "@/components/site/controls";
import { InviteBoat, type Teammate } from "@/components/ui/invite-boat";
import type { DemoProps } from ".";

const names = ["You", "Alex", "Sam", "Kim", "Robin", "Charlie", "Lou", "Noor", "Max", "Jo", "Andrea", "Sacha"];
/** A made-up team. Those who haven't joined yet are known by their email only. */
const team = (count: number): Teammate[] => Array.from({ length: count }, (_, i) => {
  const name = names[i % 12], round = Math.floor(i / 12), joined = i < 2 || (i > 2 && (i * 7) % 10 < 6);
  return { email: `${name.toLowerCase()}${round ? round + 1 : ""}@example.com`, name: joined ? (round ? `${name} ${round + 1}` : name) : undefined, joined, owner: i === 0 };
});
const sizes = { "3": 8, "12": 20, "30": 50, "200": 500 };
type Size = keyof typeof sizes;
const choices = [["3", "3 people"], ["12", "12"], ["30", "30"], ["200", "200"]] as const;

function InviteBoatDemo({ controls }: DemoProps) {
  const [size, setSize] = React.useState<Size>("3"), [seats, setSeats] = React.useState(sizes[size]), [people, setPeople] = React.useState(() => team(3)), [gone, setGone] = React.useState(false);
  const accept = () => setPeople((all) => { const next = all.findIndex((one) => !one.joined); return all.map((one, i) => (i === next ? { ...one, joined: true } : one)); });
  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-5">
      <div className="grid min-h-(--room) w-full max-w-[400px] content-start [--room:359px] max-[360px]:[--room:383px]">
        <AnimatePresence mode="wait" initial={false}>
          {gone ? (
            <motion.div key="next" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} className="grid h-(--room) content-center justify-items-center gap-1 rounded-3xl bg-card px-5 text-center">
              <p className="text-[19px] font-semibold tracking-tight">Your team is on its way</p>
              <p className="text-[15px] text-muted-foreground">On to the next step.</p>
              <PushButton className="mt-4 bg-muted" onClick={() => setGone(false)}>Back to the invites</PushButton>
            </motion.div>
          ) : (
            <InviteBoat
              key="boat" people={people} seats={seats} className="border-transparent"
              onInvite={async (emails) => { await new Promise((done) => setTimeout(done, 500)); setPeople((all) => [...all, ...emails.map((email) => ({ email }))]); }}
              onRemove={(person) => setPeople((all) => all.filter((one) => one.email !== person.email))}
            >
              <InviteBoat.Header><InviteBoat.Title>Invite your team</InviteBoat.Title><InviteBoat.Count /></InviteBoat.Header>
              <InviteBoat.Form><InviteBoat.Input /><InviteBoat.Button /></InviteBoat.Form>
              {/* Room for a second line on a small phone, so nothing moves when it is needed. */}
              <InviteBoat.Note className="max-[360px]:min-h-12" full={<>Every seat is taken. <button type="button" className="cursor-pointer rounded font-medium text-foreground underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60" onClick={() => setSeats((n) => n + 4)}>Add 4 seats</button></>}>Any made-up email works.</InviteBoat.Note>
              <InviteBoat.Water><InviteBoat.Tooltip /></InviteBoat.Water>
            </InviteBoat>
          )}
        </AnimatePresence>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <PushButton disabled={gone || people.every((one) => one.joined)} onClick={accept} className="disabled:cursor-default disabled:opacity-40">Someone accepts</PushButton>
        <PushButton disabled={gone} onClick={() => setGone(true)} className="disabled:cursor-default disabled:opacity-40">Continue</PushButton>
      </div>
      {controls && <Choice label="How many people" items={choices} value={size} onChange={(next) => { setSize(next); setSeats(sizes[next]); setPeople(team(Number(next))); setGone(false); }} className="w-full max-w-[320px]" />}
    </div>
  );
}

export default InviteBoatDemo;
