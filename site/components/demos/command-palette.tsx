"use client";

import * as React from "react";
import { CommandPalette } from "@/components/ui/command-palette";
import { FlowTabs } from "@/components/ui/flow-tabs";
import { cn } from "@/lib/utils";

/** What someone can pick: its name, other words that find it, and what the page says afterwards. */
type Result = { name: string; words: string[]; done: string; picture?: React.ReactNode; about?: string };
type Use = { hint: string; none: string; big?: boolean; groups: Record<string, Result[]> };

const pick = (name: string, words: string, done: string): Result => ({ name, words: words.split(" "), done });
const song = (name: string, artist: string, color: string): Result => ({ name, words: [artist], done: `Playing ${name}`, about: artist, picture: <Vinyl color={color} /> });
const emoji = (picture: string, name: string, words: string): Result => ({ name, words: words.split(" "), done: `You picked ${picture}`, picture });

const uses = {
  Shop: {
    hint: "Find a page or do something", none: "No page or action",
    groups: {
      Pages: [pick("Orders", "sales", "Opened orders"), pick("Products", "stock items", "Opened products"), pick("Reports", "numbers stats", "Opened reports"), pick("Settings", "preferences", "Opened settings")],
      Actions: [pick("New order", "add create", "Made order #1043"), pick("Refund the last order", "money undo", "Refunded $27"), pick("Invite someone", "team add", "Sent an invite"), pick("Export this month", "csv download", "Exported December")],
      Customers: [pick("Ada Kowalski", "person", "Opened Ada"), pick("José Martín", "person", "Opened José"), pick("Ren Sato", "person", "Opened Ren")],
    },
  },
  Music: {
    hint: "Find a song or an artist", none: "No song",
    groups: {
      Songs: [song("Night bus", "Ada and the Umbrellas", "bg-visitor"), song("Slow toast", "Marmalade Hour", "bg-[oklch(.75_.16_65)]"), song("The other sock", "Missing Pair", "bg-sale"), song("Elevator, going up", "Floor Nine", "bg-[oklch(.62_.2_300)]"), song("Two o'clock soup", "Marmalade Hour", "bg-[oklch(.65_.2_25)]"), song("Rain on tin", "Ada and the Umbrellas", "bg-[oklch(.7_.11_215)]")],
      Actions: [pick("Shuffle everything", "random play", "Shuffling 6 songs"), pick("Stop in 30 minutes", "sleep timer", "Stopping at bedtime")],
    },
  },
  Emoji: {
    hint: "Find an emoji", none: "No emoji", big: true,
    groups: {
      Faces: [emoji("😀", "Grinning", "happy smile"), emoji("😴", "Asleep", "tired sleep zzz"), emoji("🤔", "Thinking", "hmm wonder"), emoji("🥳", "Party", "birthday celebrate"), emoji("😱", "Shocked", "scared scream")],
      Animals: [emoji("🦊", "Fox", "orange"), emoji("🐙", "Octopus", "sea arms"), emoji("🐢", "Turtle", "slow green"), emoji("🦉", "Owl", "night bird"), emoji("🐝", "Bee", "honey insect")],
      Food: [emoji("🍜", "Noodles", "ramen soup"), emoji("🥐", "Croissant", "bread breakfast"), emoji("🍓", "Strawberry", "fruit red"), emoji("☕", "Coffee", "drink morning")],
      Things: [emoji("🚀", "Rocket", "launch ship space"), emoji("🎈", "Balloon", "party birthday"), emoji("💡", "Light bulb", "idea lamp"), emoji("🔑", "Key", "lock open")],
    },
  },
} satisfies Record<string, Use>;
type UseName = keyof typeof uses;
const names = Object.keys(uses) as UseName[];

/** A record that turns while you look at it. */
function Vinyl({ color }: { color: string }) {
  return (
    <span className="grid size-full animate-spin place-items-center rounded-full bg-[repeating-radial-gradient(circle,#171717_0_3%,#2b2b2b_4%_5%)] [animation-duration:6s] motion-reduce:animate-none">
      <span className={cn("grid size-[38%] place-items-center rounded-full", color)}><span className="size-[16%] -translate-x-[180%] rounded-full bg-white" /></span>
    </span>
  );
}

const cap = "h-20 min-w-20 rounded-[22px] text-[32px] text-foreground shadow-[0_6px_0_var(--border)] data-down:translate-y-1.5";

function CommandPaletteDemo() {
  const id = React.useId();
  const [name, setName] = React.useState<UseName>("Shop");
  const [done, setDone] = React.useState("");
  const { hint, none, big, groups }: Use = uses[name];
  const picks = Object.values(groups).flat(), pictures = picks.some((one) => one.picture);
  return (
    <div className="grid justify-items-center gap-5">
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${name}`} className="grid justify-items-center gap-3">
        {/* This site has its own palette on ⌘K, so this one opens when you press the keys here. */}
        <CommandPalette shortcut={null} labels={{ open: "Open the command palette", name: hint }}>
          <CommandPalette.Trigger className="h-auto gap-3 rounded-[28px] p-3">
            <CommandPalette.Key name="Mod" className={cap} />
            <CommandPalette.Key name="k" className={cap} />
          </CommandPalette.Trigger>
          <CommandPalette.Panel className={pictures ? "md:w-[min(680px,calc(100%-24px))]" : undefined}>
            <CommandPalette.Input placeholder={hint} />
            <div className={cn("flex min-h-0 flex-1", pictures && "md:pr-2")}>
              <CommandPalette.List>
                {Object.entries(groups).map(([label, picks]) => (
                  <CommandPalette.Group key={label} label={label}>
                    {picks.map((one) => (
                      <CommandPalette.Item key={one.name} value={one.name} keywords={one.words} onSelect={() => setDone(one.done)}>
                        {big && <span aria-hidden className="w-6 text-center text-xl leading-none">{one.picture}</span>}
                        <CommandPalette.Name />
                      </CommandPalette.Item>
                    ))}
                  </CommandPalette.Group>
                ))}
                <CommandPalette.Empty>{(query) => `${none} called “${query}”`}</CommandPalette.Empty>
              </CommandPalette.List>
              {pictures && (
                <CommandPalette.Preview>
                  {(value) => {
                    const one = picks.find((other) => other.name === value);
                    return (
                      <div className="grid justify-items-center gap-5 text-center">
                        <div aria-hidden className={cn("grid size-44 place-items-center", big && "text-[120px] leading-none")}>{one?.picture ?? <Vinyl color="bg-muted-foreground" />}</div>
                        <div><p className="text-xl font-semibold tracking-tight">{value}</p>{one?.about && <p className="text-muted-foreground">{one.about}</p>}</div>
                      </div>
                    );
                  }}
                </CommandPalette.Preview>
              )}
            </div>
            <CommandPalette.Footer />
          </CommandPalette.Panel>
        </CommandPalette>
        <p aria-live="polite" className="h-6 text-[15px] text-muted-foreground">{done}</p>
      </div>
      <FlowTabs value={name} onValueChange={(next) => { setName(next as UseName); setDone(""); }} className="flex justify-center">
        <FlowTabs.List aria-label="What to search" className="bg-card">
          {names.map((one) => <FlowTabs.Tab key={one} value={one} id={`${id}-${one}`} aria-controls={`${id}-panel`}>{one}</FlowTabs.Tab>)}
        </FlowTabs.List>
      </FlowTabs>
    </div>
  );
}

export default CommandPaletteDemo;
