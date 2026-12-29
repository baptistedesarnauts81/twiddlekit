"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Choice } from "@/components/site/controls";
import { EmptyState } from "@/components/ui/empty-state";
import type { DemoProps } from ".";

const pages = {
  Projects: { title: "No projects yet", text: "Everything you make will show up here.", action: "New project", first: "Untitled project", note: "Just now" },
  Inbox: { title: "Your inbox is empty", text: "Share your address to get your first message.", action: "Copy my address", first: "Welcome to your inbox", note: "Just now" },
  Files: { title: "No files here", text: "Files you add stay private until you share them.", action: "Add a file", first: "cover.png", note: "1.2 MB" },
};
type Page = keyof typeof pages;
const names = (Object.keys(pages) as Page[]).map((name) => [name, name] as const);

function EmptyStateDemo({ controls }: DemoProps) {
  const [name, setName] = React.useState<Page>("Projects"), [filled, setFilled] = React.useState(false), page = pages[name];
  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-5">
      <div className="grid h-[320px] w-full max-w-[400px] content-center justify-items-center rounded-3xl bg-card px-4">
        <AnimatePresence mode="wait" initial={false}>
          {filled ? (
            <motion.div key="full" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} className="flex w-full max-w-[320px] items-center gap-3 rounded-2xl border py-2 pl-4 pr-2">
              <span className="min-w-0 flex-1 leading-snug"><span className="block truncate font-medium">{page.first}</span><span className="block text-sm text-muted-foreground">{page.note}</span></span>
              <button type="button" onClick={() => setFilled(false)} className="h-11 shrink-0 cursor-pointer rounded-xl px-3 text-[15px] font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60">Delete</button>
            </motion.div>
          ) : (
            <EmptyState key={name}>
              <EmptyState.Title>{page.title}</EmptyState.Title>
              <EmptyState.Description>{page.text}</EmptyState.Description>
              <EmptyState.Floor><EmptyState.Action onClick={() => setFilled(true)}>{page.action}</EmptyState.Action></EmptyState.Floor>
            </EmptyState>
          )}
        </AnimatePresence>
      </div>
      {controls && <Choice label="The page it is on" items={names} value={name} onChange={(next) => { setName(next); setFilled(false); }} className="w-full max-w-[300px]" />}
    </div>
  );
}

export default EmptyStateDemo;
