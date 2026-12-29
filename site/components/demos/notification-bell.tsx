"use client";

import * as React from "react";
import { PushButton } from "@/components/site/controls";
import { NotificationBell } from "@/components/ui/notification-bell";
import type { DemoProps } from ".";

const texts = ["Alex accepted your invite", "Your export is ready", "Invoice 1042 was paid", "Sam commented on Cover photos, and asks if the title could be shorter", "Backup finished", "Kim moved Launch page to Done", "Robin asked for access"];
type News = { id: number; text: string; time: string; unread: boolean };
const first: News[] = [0, 1, 2].map((id) => ({ id, text: texts[id], time: ["2 min", "1 h", "Mon"][id], unread: id < 2 }));

const projects = [
  { name: "Launch page", by: "Kim, 5 min ago", state: "In review", look: "from-visitor/70 to-visitor/25" },
  { name: "Cover photos", by: "Sam, 1 h ago", state: "12 files", look: "from-sale/70 to-sale/25" },
  { name: "Spring newsletter", by: "Robin, yesterday", state: "Draft", look: "from-foreground/45 to-foreground/15" },
  { name: "Price list", by: "Alex, Monday", state: "Done", look: "from-visitor/40 to-sale/40" },
];

function NotificationBellDemo({ controls }: DemoProps) {
  const next = React.useRef(first.length);
  const [news, setNews] = React.useState(first), unread = news.filter((one) => one.unread).length;
  const add = (count: number) => {
    const fresh = Array.from({ length: count }, () => { const id = next.current++; return { id, text: texts[id % texts.length], time: "now", unread: true }; }).reverse();
    setNews((all) => [...fresh, ...all].slice(0, 200));
  };
  const read = (id?: number) => setNews((all) => all.map((one) => (id === undefined || one.id === id ? { ...one, unread: false } : one)));
  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-5">
      <div className="h-[372px] w-full max-w-[400px] rounded-3xl bg-card">
        <div className="flex h-16 items-center gap-3 border-b pl-5 pr-3">
          <span aria-hidden className="grid size-7 place-items-center rounded-lg bg-foreground text-sm font-semibold text-card">S</span>
          <span className="mr-auto text-[17px] font-semibold tracking-tight">Studio</span>
          <NotificationBell count={unread}>
            <NotificationBell.Button />
            {/* It opens over the projects and stays inside this card. */}
            <NotificationBell.Panel className="max-h-[324px]">
              <NotificationBell.Header>
                <NotificationBell.Title>News</NotificationBell.Title>
                <NotificationBell.Action disabled={!unread} onClick={() => read()}>Mark all read</NotificationBell.Action>
              </NotificationBell.Header>
              <NotificationBell.List>
                {news.map((one) => <NotificationBell.Item key={one.id} unread={one.unread} time={one.time} onClick={() => read(one.id)}>{one.text}</NotificationBell.Item>)}
              </NotificationBell.List>
            </NotificationBell.Panel>
          </NotificationBell>
        </div>
        <ul className="flex flex-col gap-1 px-5 py-3 max-[360px]:px-4">
          {projects.map(({ name, by, state, look }) => (
            <li key={name} className="flex h-[66px] items-center gap-3.5 max-[360px]:gap-2.5">
              <span aria-hidden className={`size-11 shrink-0 rounded-xl max-[360px]:size-9 bg-linear-to-br ${look}`} />
              <span className="min-w-0 flex-1 leading-snug"><span className="block truncate font-medium">{name}</span><span className="block truncate text-sm text-muted-foreground">{by}</span></span>
              <span className="shrink-0 text-sm text-muted-foreground">{state}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <PushButton onClick={() => add(1)}>1 more</PushButton>
        {controls && <PushButton onClick={() => add(5)}>5 more</PushButton>}
        <PushButton onClick={() => add(60)}>60 more</PushButton>
      </div>
    </div>
  );
}

export default NotificationBellDemo;
