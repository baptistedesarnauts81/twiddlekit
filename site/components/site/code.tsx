"use client";

import * as React from "react";
import { addCommand, managers, shadcn, skillCommand, soon, type Manager } from "@/content/site";
import { cn } from "@/lib/utils";
import { Choice, Copy } from "./controls";
import { countCopy } from "./visits";

/** Code with a copy button. With the name of a component, its copies are counted. */
export function CodeBlock({ html, title, tall, name }: { html: string; title: string; tall?: boolean; name?: string }) {
  const code = React.useRef<HTMLDivElement>(null);
  return (
    <figure className="overflow-hidden rounded-2xl bg-muted">
      <figcaption className="flex items-center justify-between py-1.5 pl-5 pr-1.5 text-sm text-muted-foreground">
        <span className="min-w-0 truncate">{title}</span>
        <Copy text={() => code.current?.textContent ?? ""} onCopied={() => name && countCopy(name, "code")} className="text-foreground hover:bg-card" />
      </figcaption>
      {/* Made from our own source files at build time. */}
      <div ref={code} tabIndex={0} role="region" aria-label={title} className={cn("code overflow-auto px-5 pb-5", tall && "max-h-[520px]")} dangerouslySetInnerHTML={{ __html: html }} />
    </figure>
  );
}

/** Remembers a choice while someone moves around the site. */
export function remember<T>(first: T) {
  let chosen = first;
  const listeners = new Set<() => void>();
  return () => [
    React.useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => chosen, () => first),
    (value: T) => { chosen = value; listeners.forEach((f) => f()); },
  ] as const;
}
export const useManager = remember<Manager>("npm");

/** Stands in for a command that people can't use yet. */
export const Soon = () => (
  <p className="rounded-2xl bg-muted px-5 py-4"><strong className="font-medium">{soon.title}.</strong> <span className="text-muted-foreground">{soon.text}</span></p>
);

export function Managers() {
  const [manager, setManager] = useManager();
  return <Choice label="Package manager" items={managers.map((m) => [m, m] as const)} value={manager} onChange={setManager} className="w-fit bg-transparent p-0" />;
}

/** One command, ready to copy. */
export function Line({ text, children, onCopied }: { text: string; children?: React.ReactNode; onCopied?: () => void }) {
  return (
    <div className="rounded-2xl bg-muted p-2">
      {children}
      <div className="flex items-center gap-2 pl-3">
        <code tabIndex={0} className="quiet-scroll min-w-0 flex-1 overflow-x-auto whitespace-nowrap py-3 font-mono text-sm">{text}</code>
        <Copy text={text} onCopied={onCopied} className="bg-primary text-primary-foreground" />
      </div>
    </div>
  );
}

/** The command that adds a component, or any other shadcn command. */
export function Command({ name, args }: { name?: string; args?: string }) {
  const [manager] = useManager();
  return <Line text={name ? addCommand(manager, name) : shadcn(manager, args!)} onCopied={() => name && countCopy(name, "command")}><Managers /></Line>;
}

/** The command that adds the skill for coding agents. */
export function SkillCommand() {
  const [manager] = useManager();
  return <Line text={skillCommand(manager)} />;
}
