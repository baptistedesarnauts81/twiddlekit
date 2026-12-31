"use client";

import * as React from "react";
import type { Details, Item, Snippets } from "@/content/library";
import { site } from "@/content/site";
import { CodeBlock, Command, SkillCommand, Soon } from "./code";
import { Link } from "./link";

const Step = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="grid grid-cols-1 gap-4 border-t pt-8"><h2 className="text-2xl font-semibold tracking-tight">{title}</h2>{children}</section>
);

export function InstallPage({ item, details, snippets }: { item: Item; details: Details; snippets: Snippets }) {
  if (!site.github) return (
    <main className="mx-auto max-w-[868px] px-4 pt-10 sm:px-6 sm:pt-16">
      <h1 className="mb-8 text-5xl font-semibold leading-none tracking-[-.04em] sm:text-6xl">Install</h1>
      <div className="grid grid-cols-1 gap-4">
        <Soon />
        <p className="text-muted-foreground">Until then, you can try <Link href="/components" className="font-medium text-foreground underline underline-offset-4">every component</Link> live.</p>
      </div>
    </main>
  );
  return (
    <main className="mx-auto max-w-[868px] px-4 pt-10 sm:px-6 sm:pt-16">
      <h1 className="text-5xl font-semibold leading-none tracking-[-.04em] sm:text-6xl">Install</h1>
      <p className="mb-14 mt-5 max-w-[56ch] text-lg text-muted-foreground">There is no package to install. A command copies the source into your project, and from then on it&apos;s your code.</p>
      <div className="grid grid-cols-1 gap-14">
        <Step title="Set up shadcn">
          <p className="text-muted-foreground">You need React and Tailwind CSS 4. If your project already has a components.json file, shadcn is there and you can skip this.</p>
          <Command args="init" />
        </Step>
        <Step title="Add a component">
          <p className="text-muted-foreground">Every component has its own command, on <Link href="/components" className="font-medium text-foreground underline underline-offset-4">its page</Link>. This one adds the {item.title.toLowerCase()}.</p>
          <Command name={item.name} />
          <div>
            <p className="text-muted-foreground">This adds {details.dependencies.length ? "Motion" : ""}{details.colors ? `, ${details.colors === 2 ? "two" : details.colors} colours in your CSS file` : ""} and {details.files.length === 1 ? "one file" : `${details.files.length} files`}:</p>
            <ul className="mt-2 grid gap-1 font-mono text-sm">{details.files.map((f) => <li key={f.target}>{f.target}</li>)}</ul>
          </div>
        </Step>
        <Step title="Or let your agent do it">
          <p className="text-muted-foreground">Every component&apos;s page has a prompt to copy into Claude Code, Codex or any other coding agent. If you use more than one component, add this skill to your project. Your agent then knows how to find, add and adapt them all.</p>
          <SkillCommand />
          <p className="text-muted-foreground">It&apos;s one <a href={`https://github.com/${site.repo}/blob/main/skills/twiddlekit/SKILL.md`} className="font-medium text-foreground underline underline-offset-4">short text file</a>, so you can read it first. Then ask for what you want, such as &ldquo;add the {item.title.toLowerCase()} to my dashboard&rdquo;.</p>
        </Step>
        <Step title="Put it on a page">
          <CodeBlock name={item.name} html={details.usage} title={`${item.name}-demo.tsx`} />
          <p className="text-muted-foreground">The dotted names, such as Globe.Country, need a client component. In a Next.js server component, use the plain names:</p>
          <CodeBlock html={snippets.server} title="app/page.tsx" />
        </Step>
        <Step title="Make it yours">
          <p className="text-muted-foreground">Everything follows your shadcn theme. Many components add one or two colours: --visitor, a blue, and --sale, a green. Change them in your CSS file, or point them at colours you already have:</p>
          <CodeBlock html={snippets.css} title="globals.css" />
        </Step>
      </div>
    </main>
  );
}
