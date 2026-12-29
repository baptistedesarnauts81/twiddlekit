"use client";

import * as React from "react";

import { InviteBoat, type Teammate } from "@/components/ui/invite-boat";

const team: Teammate[] = [
  { email: "you@example.com", name: "You", joined: true, owner: true },
  { email: "alex@example.com", name: "Alex", joined: true },
  { email: "sam@example.com" },
];

export default function InviteBoatDemo() {
  const [people, setPeople] = React.useState(team);
  return (
    <InviteBoat
      people={people} seats={8}
      onInvite={(emails) => setPeople((all) => [...all, ...emails.map((email) => ({ email }))])}
      onRemove={(person) => setPeople((all) => all.filter((one) => one.email !== person.email))}
    >
      <InviteBoat.Header>
        <InviteBoat.Title>Invite your team</InviteBoat.Title>
        <InviteBoat.Count />
      </InviteBoat.Header>
      <InviteBoat.Form>
        <InviteBoat.Input />
        <InviteBoat.Button>Invite</InviteBoat.Button>
      </InviteBoat.Form>
      <InviteBoat.Note>One email, or a whole list.</InviteBoat.Note>
      <InviteBoat.Water>
        <InviteBoat.Tooltip />
      </InviteBoat.Water>
    </InviteBoat>
  );
}
