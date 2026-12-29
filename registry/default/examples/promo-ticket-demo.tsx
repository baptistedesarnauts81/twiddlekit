"use client";

import { PromoTicket } from "@/components/ui/promo-ticket";

export default function PromoTicketDemo() {
  return (
    <PromoTicket labels={{ tear: "Tear off the stub to get the code" }}>
      <PromoTicket.Body className="flex h-48 flex-col justify-between">
        <p className="text-[15px] font-medium">Early bird</p>
        <div>
          <p className="text-7xl font-semibold tracking-tighter">20%</p>
          <p className="mt-1 text-[17px]">off your first year</p>
        </div>
      </PromoTicket.Body>
      <PromoTicket.Stub back={<PromoTicket.Code value="EARLY20" />}>
        <div className="flex h-full items-center px-6 pt-1 text-[17px] font-medium">Tear here for the code</div>
      </PromoTicket.Stub>
      <div className="mt-10"><PromoTicket.Field placeholder="Promo code" /></div>
    </PromoTicket>
  );
}
