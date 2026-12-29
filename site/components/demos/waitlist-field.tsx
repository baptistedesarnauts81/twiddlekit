"use client";

import { WaitlistField } from "@/components/ui/waitlist-field";

/** Nothing is sent anywhere. It only waits a moment, as a real one would. */
async function join(email: string) {
  await new Promise((done) => setTimeout(done, 900));
  if (email.startsWith("taken")) throw new Error("This email is already on the list.");
  return 1248;
}

const WaitlistFieldDemo = () => (
  <WaitlistField onJoin={join}>
    <WaitlistField.Paper ticket={<WaitlistField.Ticket stub="in line"><WaitlistField.Place /></WaitlistField.Ticket>}>
      <WaitlistField.Input autoComplete="off" />
      <WaitlistField.Button>Join</WaitlistField.Button>
    </WaitlistField.Paper>
    <WaitlistField.Note joined={<>You&apos;re on the list. <WaitlistField.Reset>Use another email</WaitlistField.Reset></>}>One email when it&apos;s ready, nothing else.</WaitlistField.Note>
  </WaitlistField>
);

export default WaitlistFieldDemo;
