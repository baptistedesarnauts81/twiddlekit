"use client";

import * as React from "react";
import { demos } from "@/components/demos";
import { CommandPalette, type CommandPaletteEvent } from "@/components/ui/command-palette";
import { kits } from "@/content/kits";
import { find, items, type Item } from "@/content/library";
import { addCommand, site, soon, titleOf } from "@/content/site";
import { cn } from "@/lib/utils";
import { useGo, usePath } from "./go";
import { useDark } from "./theme";
import { countCopy } from "./visits";

/** Other words people may use for a component. Its title and description count too. */
const words: Record<string, string[]> = {
  globe: ["map", "world", "earth", "countries", "realtime"],
  "visitor-jar": ["live visitors", "online", "presence", "realtime", "physics"],
  "stat-card": ["metric", "kpi", "chart", "graph", "number", "counter"],
  "post-lift": ["graph", "comparison", "bars", "range"],
  funnel: ["conversion", "drop off", "chart", "steps", "leak"],
  "traffic-river": ["sources", "referrers", "sankey", "stream", "chart"],
  "theme-switch": ["dark mode", "light mode", "toggle", "night"],
  "goal-bar": ["target", "revenue", "mrr", "loader"],
  "streak-calendar": ["contributions", "commits", "habit", "activity"],
  "flip-dots": ["counter", "departures", "display", "led"],
  "trophy-shelf": ["achievements", "awards", "badges", "medals", "gamification"],
  "string-slider": ["input", "range", "volume"],
  "number-stepper": ["input", "quantity", "counter", "spinner", "crank"],
  "hold-to-confirm": ["button", "long press", "delete", "pay", "publish"],
  "pricing-switch": ["billing", "toggle", "plans", "yearly"],
  "waitlist-field": ["signup", "newsletter", "email", "input", "form"],
  "testimonial-pile": ["reviews", "quotes", "cards", "social proof"],
  "promo-ticket": ["coupon", "discount", "code", "tear-off"],
  "before-after": ["image comparison", "compare", "slider", "photo", "curtain"],
  "polite-logos": ["logo cloud", "magnetic", "customers", "clients", "brands", "marquee", "social proof"],
  "setup-checklist": ["todo", "tasks", "progress"],
  "step-form": ["wizard", "survey", "questions", "input"],
  spotlight: ["tour", "walkthrough", "tips", "popover"],
  "welcome-guide": ["login", "password", "mascot", "character", "sign in"],
  "empty-state": ["blank slate", "no results", "zero", "placeholder", "mascot", "wool"],
  "invite-boat": ["team", "members", "seats", "email", "collaborators"],
  "flow-tabs": ["segmented", "navigation", "menu"],
  "toast-stack": ["notifications", "alerts", "snackbar", "sonner"],
  "date-picker": ["calendar", "range", "booking", "schedule", "deadline", "month"],
  "notification-bell": ["inbox", "alerts", "unread", "badge", "popover", "news"],
  "undo-shredder": ["delete", "remove", "trash", "undo"],
  "upload-pocket": ["file upload", "uploader", "dropzone", "drag and drop", "attachments", "input", "form"],
  "cable-car": ["file upload", "upload status", "progress", "uploads", "loader"],
  "address-fix": ["404", "not found", "error page", "did you mean", "broken link", "typo", "url", "spellcheck", "search"],
  "link-mender": ["404", "not found", "error page", "broken link", "report", "dead link", "string"],
  porthole: ["404", "not found", "error page", "lost", "window", "hole", "zoom", "preview"],
  "fetch-dog": ["404", "not found", "error page", "did you mean", "broken link", "mascot", "character", "balloon", "game"],
  "fanfold-invoices": ["billing", "invoice", "receipts", "payments", "history", "list"],
  "team-chairs": ["billing", "seats", "team", "members", "quantity", "pricing", "slider"],
  "usage-runway": ["billing", "usage", "quota", "limit", "credits", "budget", "forecast", "chart", "slider"],
  "plan-telescope": ["billing", "pricing", "plans", "tiers", "features", "upgrade", "compare", "slider"],
  "code-field": ["otp", "one-time code", "verification", "two-factor", "2fa", "pin", "log in", "voucher", "input", "form"],
  "mood-line": ["feedback", "rating", "survey", "satisfaction", "review", "smile", "emoji", "form"],
  "priority-string": ["sortable", "reorder", "drag and drop", "ranking", "backlog", "roadmap", "budget", "todo", "list"],
  "approval-punch": ["ai", "agent", "human in the loop", "in", "permission", "allow", "confirm", "tool call"],
  "source-threads": ["ai", "sources", "references", "footnotes", "inline citation", "chat", "answer"],
};
const wordsOf = (item: Item) => [...(words[item.name] ?? []), titleOf(item), item.description];

const pages: { name: string; href: string; about: string; words: string[] }[] = [
  { name: "All components", href: "/components", about: `${items.length} components, by kit.`, words: ["list", "index", "browse"] },
  site.github
    ? { name: "Install guide", href: "/install", about: "Set up shadcn, add a component and put it on a page.", words: ["setup", "start", "docs", "shadcn", "help"] }
    : { name: "Install", href: "/install", about: `${soon.title}. ${soon.text}`, words: ["setup", "docs"] },
  { name: "Home", href: "/", about: "Every component on one wall, ready to play with.", words: ["start", "wall"] },
  { name: "Privacy", href: "/privacy", about: "What is counted here, and the switch to turn it off.", words: ["cookies", "analytics", "tracking"] },
];
const github = `https://github.com/${site.repo}`;
const alternate = (e: CommandPaletteEvent) => e.metaKey || e.ctrlKey;

/** Components that need the whole page, so they can't be played in here. */
const elsewhere: Record<string, string> = {
  "command-palette": "You're using it right now. On its page you can try it in a shop, with music and with emoji.",
  spotlight: "It darkens the whole page around the thing it explains. Take the tour on its page.",
  porthole: "You go through the hole, and the page behind it fills the whole window. Try it on its page.",
};

/** The same component in the preview as on its page. */
function Play({ name }: { name: string }) {
  const { Demo, wide } = demos[name];
  return <div className={cn("w-full", !wide && "max-w-[440px]")}><React.Suspense fallback={null}><div className="grid w-full grid-cols-1 place-items-center"><Demo /></div></React.Suspense></div>;
}
const Card = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="w-full max-w-[340px]"><p className="text-3xl font-semibold leading-tight tracking-tight">{title}</p><p className="mt-2 text-muted-foreground">{children}</p></div>
);

/** Search for the whole site: components, pages and a few things to do. */
export function Palette() {
  const go = useGo(), path = usePath(), here = find(path.split("/").filter(Boolean).pop() ?? "");
  const [open, setOpen] = React.useState(false), [was, setWas] = React.useState(path);
  if (was !== path) { setWas(path); setOpen(false); } // going back closes it too
  const [dark] = useDark();
  const [copied, setCopied] = React.useState("");
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const copy = (name: string) => {
    const say = (what: string) => { setCopied(what); clearTimeout(timer.current); timer.current = setTimeout(() => setCopied(""), 1800); };
    navigator.clipboard.writeText(addCommand("npm", name)).then(() => { say(name); countCopy(name, "command"); }, () => say("!"));
  };
  const visit = (href: string) => Object.assign(document.createElement("a"), { href, target: "_blank", rel: "noopener" }).click();
  const said = copied === "!" ? "Copying is blocked here" : copied && "Copied";
  const theme = dark ? "Switch to light mode" : "Switch to dark mode";
  const thisOne = here && site.github ? `Copy the command for ${here.title.toLowerCase()}` : undefined;

  const preview = (value: string) => {
    const item = items.find((one) => one.title === value), page = pages.find((one) => one.name === value);
    if (item) return elsewhere[item.name] ? <Card title={item.title}>{elsewhere[item.name]}</Card> : <Play name={item.name} />;
    if (page) return <Card title={page.name}>{page.about}</Card>;
    if (here && value === thisOne) return <Card title={here.title}><code className="font-mono text-sm">{addCommand("npm", here.name)}</code></Card>;
    if (value === "GitHub") return <Card title="GitHub">The source of every component, free under the MIT licence.</Card>;
    return <Play name="theme-switch" />;
  };

  return (
    <CommandPalette open={open} onOpenChange={(next) => { setOpen(next); setCopied(""); }} labels={{ name: "Search twiddlekit" }}>
      <CommandPalette.Trigger className="max-sm:size-11 max-sm:justify-center max-sm:px-0 max-sm:text-foreground sm:ml-2">
        <svg viewBox="0 0 24 24" className="size-[22px] sm:hidden" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
        <span className="flex gap-1 max-sm:hidden"><CommandPalette.Key name="Mod" /><CommandPalette.Key name="k" /></span>
      </CommandPalette.Trigger>
      <CommandPalette.Panel className="md:h-[min(560px,calc(var(--view,100dvh)-24px))] md:w-[min(880px,calc(100%-48px))] md:mt-[max(12px,min(12vh,calc(50vh-280px)))]">
        <CommandPalette.Input placeholder="Find a component" />
        <span role="status" className="sr-only">{said}</span>
        <div className="flex min-h-0 flex-1 md:pr-2">
          <CommandPalette.List className="md:max-w-[340px]">
            {here && thisOne && <CommandPalette.Group label="This page"><CommandPalette.Item value={thisOne} classNames={{ group: "hidden" }} keywords={["install", "npx", "shadcn"]} onSelect={(e) => { e.preventDefault(); copy(here.name); }}>{copied ? said : undefined}</CommandPalette.Item></CommandPalette.Group>}
            {kits.map((kit) => (
              <CommandPalette.Group key={kit.id} label={kit.name}>
                {kit.items.map((item) => (
                  <CommandPalette.Item key={item.name} value={item.title} keywords={wordsOf(item)} onSelect={(e) => {
                    if (!site.github || !alternate(e)) return go(`/components/${item.name}`);
                    e.preventDefault();
                    copy(item.name);
                  }} />
                ))}
              </CommandPalette.Group>
            ))}
            <CommandPalette.Group label="Pages">
              {pages.map((page) => <CommandPalette.Item key={page.name} value={page.name} keywords={page.words} onSelect={() => go(page.href)} />)}
              {site.github && <CommandPalette.Item value="GitHub" keywords={["source", "code", "repository", "star"]} onSelect={() => visit(github)} />}
            </CommandPalette.Group>
            <CommandPalette.Group label="Actions">
              {/* The switch in the header does it, with its shadow across the page. */}
              <CommandPalette.Item value={theme} keywords={["theme", "night", "day", "appearance", "eclipse"]} onSelect={() => document.querySelector<HTMLElement>("header [data-slot=theme-switch]")?.click()} />
            </CommandPalette.Group>
            <CommandPalette.Empty>
              {(query) => (
                <>
                  <p>Nothing called “{query}” yet.</p>
                  {site.github && <a href={`${github}/issues/new?title=${encodeURIComponent(`Component idea: ${query}`)}`} target="_blank" rel="noopener" className="mt-3 inline-flex h-11 items-center gap-2.5 rounded-xl font-medium text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">Suggest it on GitHub<CommandPalette.Key name="Enter" /></a>}
                </>
              )}
            </CommandPalette.Empty>
          </CommandPalette.List>
          <CommandPalette.Preview>{preview}</CommandPalette.Preview>
        </div>
        <CommandPalette.Footer>
          {(value) => {
            const can = items.some((item) => item.title === value);
            return (
              <>
                <Hint keys={["ArrowUp", "ArrowDown"]}>Move</Hint>
                {(value || site.github) && <Hint keys={["Enter"]}>{!value ? "Suggest" : value === thisOne ? "Copy" : value === theme ? "Switch" : "Open"}</Hint>}
                {site.github && <Hint keys={["Mod", "Enter"]} className={cn("transition-opacity", !can && "opacity-0")}>{copied ? said : "Copy command"}</Hint>}
                <Hint keys={["Escape"]} className="ml-auto">Close</Hint>
              </>
            );
          }}
        </CommandPalette.Footer>
      </CommandPalette.Panel>
    </CommandPalette>
  );
}

const Hint = ({ keys, className, children }: { keys: string[]; className?: string; children: React.ReactNode }) => (
  <span className={cn("flex items-center gap-1", className)}>{keys.map((key) => <CommandPalette.Key key={key} name={key} />)}<span className="ml-1.5">{children}</span></span>
);
