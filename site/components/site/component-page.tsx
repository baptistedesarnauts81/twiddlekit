"use client";

import * as React from "react";
import { demos } from "@/components/demos";
import { kits } from "@/content/kits";
import { find, type Details, type Words } from "@/content/library";
import { notes, wordsIntro, type Notes, type Part } from "@/content/props";
import { site } from "@/content/site";
import { cn } from "@/lib/utils";
import { AddIt } from "./add-it";
import { CodeBlock, Soon } from "./code";
import { Choice } from "./controls";
import { Link } from "./link";

const focus = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60";
const heading = "text-2xl font-semibold tracking-tight";

function PartDocs({ part, about, props }: Part) {
  return (
    <div className="border-t py-6">
      <h3 className="font-mono text-[15px] font-semibold">{part}</h3>
      <p className="mt-1 max-w-[62ch] text-muted-foreground">{about}</p>
      {props && (
        <dl className="mt-4 grid grid-cols-1 gap-2">
          {props.map(([name, type, fallback, note]) => (
            <div key={name} className="grid gap-x-6 gap-y-1 rounded-xl bg-muted px-4 py-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              <dt className="min-w-0"><code className="font-mono text-sm font-semibold">{name}</code><code className="block break-words font-mono text-[13px] text-muted-foreground">{type}</code></dt>
              <dd className="text-[15px]">{note}<span className="block text-sm text-muted-foreground">{fallback === "required" ? "Required" : fallback === "none" ? "Optional" : `Default: ${fallback}`}</span></dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/** Text with code between backticks. */
const withCode = (text: string) => text.split("`").map((part, i) => (i % 2 ? <code key={i} className="font-mono text-[.9em] text-foreground">{part}</code> : part));

/** Words that belong together, with what they say when nobody changes them. */
function WordsDocs({ about, words }: Words) {
  const extra = [...new Set(words.flatMap(({ text, values }) => values.filter((value) => !text.includes(`{${value}}`))))];
  return (
    <div className="grid gap-x-6 gap-y-1 rounded-xl bg-muted px-4 py-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <dt className="grid min-w-0 gap-2">
        {words.map(({ name, text }) => <span key={name} className="block"><code className="font-mono text-sm font-semibold">{name}</code><span className="block break-words text-sm text-muted-foreground">{text}</span></span>)}
      </dt>
      <dd className="text-[15px]">{withCode(about)}{extra.length > 0 && <span className="block text-sm text-muted-foreground">Can also use {extra.map((value) => `{${value}}`).join(" and ")}</span>}</dd>
    </div>
  );
}

export function ComponentPage({ name, details }: { name: string; details: Details }) {
  const item = find(name)!, note: Notes = notes[name] ?? { parts: [] }, { Demo, hint, room, pageRoom } = demos[name];
  const [view, setView] = React.useState<"demo" | "code">("demo");
  const [file, setFile] = React.useState(details.files[0].target);
  const order = kits.flatMap((kit) => kit.items), next = order[(order.indexOf(item) + 1) % order.length];
  // The list can be longer than the screen, so start it at the component on this page.
  const list = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    const nav = list.current!, here = nav.querySelector<HTMLElement>("[aria-current]")!;
    nav.scrollTo({ left: here.offsetLeft - (nav.clientWidth - here.clientWidth) / 2, top: here.offsetTop - (nav.clientHeight - here.clientHeight) / 2, behavior: "instant" });
  }, [name]);
  return (
    <div className="mx-auto grid max-w-[1320px] grid-cols-1 gap-x-6 px-4 sm:px-6 lg:grid-cols-[200px_minmax(0,1fr)]">
      <nav ref={list} aria-label="Components" className={cn("quiet-scroll relative -mx-4 flex gap-1 overflow-x-auto px-4 pb-2 pt-2 lg:sticky lg:top-0 lg:max-h-[calc(100dvh-4.5rem)] lg:mx-0 lg:flex-col lg:self-start lg:px-0 lg:pb-14 lg:pt-14",
        "max-lg:[mask-image:linear-gradient(to_right,transparent,#000_16px,#000_calc(100%-32px),transparent)] max-lg:[scrollbar-width:none] lg:[mask-image:linear-gradient(transparent,#000_40px,#000_calc(100%-56px),transparent)]")}>
        {kits.map((kit) => (
          <React.Fragment key={kit.id}>
            <p className="hidden px-4 pb-1 pt-5 text-sm text-muted-foreground first:pt-0 lg:block">{kit.name}</p>
            {kit.items.map((other) => (
              <Link key={other.name} href={`/components/${other.name}`} aria-current={other === item ? "page" : undefined}
                className={cn("inline-flex h-11 shrink-0 items-center rounded-full px-4 text-[15px] font-medium text-muted-foreground hover:text-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground lg:h-10", focus)}>{other.title}</Link>
            ))}
          </React.Fragment>
        ))}
      </nav>
      <main className="min-w-0 pt-6 lg:pt-10">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <h1 className="text-5xl font-semibold leading-none tracking-[-.04em] sm:text-6xl">{item.title}</h1>
            <p className="mt-4 max-w-[54ch] text-lg text-muted-foreground">{item.description}</p>
          </div>
          <Choice label="View" items={[["demo", "Preview"], ["code", "Code"]] as const} value={view} onChange={setView} className="w-52 bg-muted" />
        </div>
        <div className="mt-8">
          {view === "demo" ? (
            <div className="rounded-[28px] bg-muted p-4 sm:p-8">
              <div className="grid min-h-[440px] grid-cols-1 place-items-center py-2"><React.Suspense fallback={<div aria-hidden className={cn("w-full", pageRoom ?? room)} />}><Demo controls /></React.Suspense></div>
              <p className="pt-5 text-center text-[15px] text-muted-foreground">{hint}</p>
            </div>
          ) : <CodeBlock name={name} html={details.usage} title={`${name}-demo.tsx`} />}
        </div>

        <div className="mx-auto mt-16 grid max-w-[820px] grid-cols-1 gap-16">
          <section className="grid grid-cols-1 gap-4">
            {site.github ? <AddIt item={item} /> : <><h2 className={heading}>Add it to your project</h2><Soon /></>}
          </section>
          {view === "demo" && (
            <section className="grid grid-cols-1 gap-4">
              <h2 className={heading}>Use it</h2>
              <CodeBlock name={name} html={details.usage} title={`${name}-demo.tsx`} />
            </section>
          )}
          {note.parts.length > 0 && (
            <section>
              <h2 className={heading}>{note.parts.length > 1 ? "Parts" : "Options"}</h2>
              <p className="mb-6 mt-2 text-muted-foreground">{note.parts.length > 1 ? "Each part" : "It"} also takes className and the usual props of the element it renders.{note.types && ` ${note.types}`}</p>
              {note.parts.map((part) => <PartDocs key={part.part} {...part} />)}
            </section>
          )}
          {details.words.length > 0 && (
            <section>
              <h2 className={heading}>Words</h2>
              <p className="mb-6 mt-2 text-muted-foreground">{withCode(wordsIntro(note.parts[0].part, details.words))}</p>
              <dl className="grid grid-cols-1 gap-2">{details.words.map((group) => <WordsDocs key={group.words[0].name} {...group} />)}</dl>
            </section>
          )}
          <section className="grid grid-cols-1 gap-8 sm:grid-cols-2">
            {note.colors && <div><h2 className={heading}>Colours</h2><p className="mt-2 text-muted-foreground">{note.colors}</p></div>}
            {note.keys && <div><h2 className={heading}>Keyboard</h2><p className="mt-2 text-muted-foreground">{note.keys}</p></div>}
          </section>
          <section className="grid grid-cols-1 gap-4">
            <h2 className={heading}>Source</h2>
            <p className="text-muted-foreground">{site.github ? "These are the exact files the command adds, and the ones running on this page." : "These are the exact files running on this page."}</p>
            {details.files.length > 1 && (
              <div role="group" aria-label="File" className="-ml-1 flex flex-wrap gap-1">
                {details.files.map((f) => <button key={f.target} type="button" aria-pressed={f.target === file} onClick={() => setFile(f.target)} className={cn("h-11 cursor-pointer rounded-full px-4 font-mono text-[13px] text-muted-foreground hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground", focus)}>{f.target.split("/").pop()}</button>)}
              </div>
            )}
            <CodeBlock name={name} html={details.files.find((f) => f.target === file)!.html} title={file} tall />
          </section>
          <Link href={`/components/${next.name}`} className={cn("flex items-center justify-between gap-6 rounded-[28px] bg-primary px-7 py-8 text-primary-foreground", focus)}>
            <span><span className="block text-sm opacity-75">Next component</span><span className="text-3xl font-semibold tracking-tight">{next.title}</span></span>
            <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden><path d="M4 12h16M13 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </Link>
        </div>
      </main>
    </div>
  );
}
