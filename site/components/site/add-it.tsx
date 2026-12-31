"use client";

import * as React from "react";
import { motion } from "motion/react";
import type { Item } from "@/content/library";
import { addCommand, agents, promptFor } from "@/content/site";
import { cn } from "@/lib/utils";
import { Managers, remember, SkillCommand, useManager } from "./code";
import { Choice, Copy } from "./controls";
import { Fold } from "./fold";
import { Link } from "./link";
import { Reader } from "./reader";
import { countCopy } from "./visits";

const useWay = remember<"you" | "agent">("you");

/** The prompt's own lines. On a phone, an address in them breaks after a slash. */
function Lines({ children }: { children: string[] }) {
  return (
    <div className="grid grid-cols-1 gap-1 px-3 text-[15px]">
      {children.map((line) => <p key={line} className="break-words">{line.split(/(?<=[^:/]\/)/).map((part, i) => <React.Fragment key={i}>{i > 0 && <wbr />}{part}</React.Fragment>)}</p>)}
    </div>
  );
}

/** Links that open an app with the prompt filled in. Phones don't have these apps. */
function OpenIn({ text, onOpen }: { text: string; onOpen: () => void }) {
  return (
    <p className="flex items-center gap-1 text-sm text-muted-foreground max-sm:hidden pointer-coarse:hidden">
      <span className="pl-3 pr-1">Open in</span>
      {agents.map(([name, note, link]) => (
        <a key={name} href={link + encodeURIComponent(text)} title={note} onClick={onOpen}
          className="inline-flex h-11 items-center rounded-full px-3 font-medium text-foreground outline-none transition-colors hover:bg-card focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/60">{name}</a>
      ))}
    </p>
  );
}

/** How to add a component: the command, or a prompt that grows around that same command. */
export function AddIt({ item }: { item: Item }) {
  const [way, setWay] = useWay(), [manager] = useManager(), agent = way === "agent";
  // Set when an app should have opened, and while the character takes the prompt.
  const [opened, setOpened] = React.useState(false), [taken, setTaken] = React.useState(false);
  // The note under the block fades in when it changes, but not when the page opens.
  const [changed, setChanged] = React.useState(false);
  const choose = (value: typeof way) => {
    if (value === way) return;
    setWay(value); setOpened(false); setTaken(false); setChanged(true);
  };
  const command = addCommand(manager, item.name), prompt = promptFor(manager, item);
  const note = !agent ? "guide" : opened ? "opened" : "paste";
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 className="text-2xl font-semibold tracking-tight">Add it to your project</h2>
        <Choice label="Who adds it" items={[["you", "Yourself"], ["agent", "With your agent"]] as const} value={way} onChange={choose} className="bg-muted" />
      </div>
      <div>
        <Fold on={agent}><Reader taken={taken} onBack={() => setTaken(false)} /></Fold>
        <div className="relative rounded-2xl bg-muted p-2">
          <Managers />
          <Fold on={agent}><div className="pb-1 pt-3"><Lines>{prompt.before}</Lines></div></Fold>
          <div className={cn("pl-3 transition-[padding] duration-350 motion-reduce:transition-none", agent ? "pr-3" : "pr-20")}>
            <code tabIndex={0} className="quiet-scroll block overflow-x-auto whitespace-nowrap py-3 font-mono text-sm">{command}</code>
          </div>
          <Fold on={agent}>
            <div className="pb-3 pt-1"><Lines>{prompt.after}</Lines></div>
            <div className="flex h-11 items-center"><OpenIn text={prompt.text} onOpen={() => { setOpened(true); setChanged(true); countCopy(item.name, "prompt"); }} /></div>
          </Fold>
          <Copy text={agent ? prompt.text : command} onCopied={() => { setTaken(agent); countCopy(item.name, agent ? "prompt" : "command"); }}
            className={cn("absolute bottom-2 right-2 bg-primary text-primary-foreground transition-[min-width] duration-350 motion-reduce:transition-none", agent ? "min-w-[7.35rem]" : "min-w-[4.1rem]")}>
            Copy<span aria-hidden={!agent} className={cn("inline-grid align-bottom transition-[grid-template-columns] duration-350 motion-reduce:transition-none", agent ? "grid-cols-[1fr]" : "grid-cols-[0fr]")}><span className="overflow-hidden whitespace-pre"> prompt</span></span>
          </Copy>
        </div>
      </div>
      <div>
        <motion.p key={note} initial={changed ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ duration: 0.35 }} className="text-muted-foreground">
          {note === "guide" && <>New to shadcn? Start with the <Link href="/install" className="font-medium text-foreground underline underline-offset-4">install guide</Link>.</>}
          {note === "paste" && "Paste it into your agent, in your project's folder."}
          {note === "opened" && "Nothing opened? Copy the prompt and paste it into your agent."}
        </motion.p>
        <Fold on={agent}>
          <div className="grid grid-cols-1 gap-3 pt-6">
            <p><span className="font-medium">Using more than one?</span> <span className="text-muted-foreground">Add this skill once, and your agent knows every component.</span></p>
            <SkillCommand />
          </div>
        </Fold>
      </div>
    </>
  );
}
