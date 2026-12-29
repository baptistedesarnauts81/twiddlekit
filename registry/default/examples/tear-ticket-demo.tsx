"use client";

import { TearTicket } from "@/components/ui/tear-ticket";

export default function TearTicketDemo() {
  return (
    <TearTicket>
      <TearTicket.Body className="flex h-64 flex-col justify-between">
        <p className="text-[15px] font-medium">Early bird</p>
        <div>
          <p className="text-7xl font-semibold tracking-tighter">20%</p>
          <p className="mt-1 text-[17px]">off your first year</p>
        </div>
      </TearTicket.Body>
      <TearTicket.Stub label="Tear off the stub to get the code" back={<TearTicket.Code value="EARLY20" />}>
        <div className="flex h-full items-center px-6 pt-1 text-[17px] font-medium">Tear here for the code</div>
      </TearTicket.Stub>
    </TearTicket>
  );
}
