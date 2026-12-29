"use client";

import * as React from "react";
import { NotificationBell } from "@/components/ui/notification-bell";

const first = [
  { id: 1, text: "Alex accepted your invite", time: "2 min", unread: true },
  { id: 2, text: "Your export is ready", time: "1 h", unread: true },
  { id: 3, text: "Invoice 1042 was paid", time: "Mon", unread: false },
];

export default function NotificationBellDemo() {
  const [news, setNews] = React.useState(first);
  const read = (id?: number) => setNews((all) => all.map((one) => (id === undefined || one.id === id ? { ...one, unread: false } : one)));
  const unread = news.filter((one) => one.unread).length;
  return (
    <NotificationBell count={unread}>
      <NotificationBell.Button />
      <NotificationBell.Panel align="center">
        <NotificationBell.Header>
          <NotificationBell.Title>News</NotificationBell.Title>
          <NotificationBell.Action disabled={!unread} onClick={() => read()}>Mark all read</NotificationBell.Action>
        </NotificationBell.Header>
        <NotificationBell.List empty="Nothing new">
          {news.map((one) => (
            <NotificationBell.Item key={one.id} unread={one.unread} time={one.time} onClick={() => read(one.id)}>{one.text}</NotificationBell.Item>
          ))}
        </NotificationBell.List>
      </NotificationBell.Panel>
    </NotificationBell>
  );
}
