"use client";

import { WaitlistField } from "@/components/ui/waitlist-field";

/** Replace this with your own: save the email, then return the person's place in line. */
async function join(email: string) {
  await new Promise((done) => setTimeout(done, 900));
  if (email.startsWith("taken")) throw new Error("This email is already on the list.");
  return 1248;
}

export default function WaitlistFieldDemo() {
  return (
    <WaitlistField onJoin={join}>
      <WaitlistField.Paper
        ticket={<WaitlistField.Ticket stub="in line"><WaitlistField.Place /></WaitlistField.Ticket>}
      >
        <WaitlistField.Input />
        <WaitlistField.Button>Join</WaitlistField.Button>
      </WaitlistField.Paper>
      <WaitlistField.Note joined={<>You&apos;re on the list. <WaitlistField.Reset>Use another email</WaitlistField.Reset></>}>
        One email when it&apos;s ready, nothing else.
      </WaitlistField.Note>
    </WaitlistField>
  );
}
