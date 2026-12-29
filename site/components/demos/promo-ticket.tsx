"use client";

import * as React from "react";
import { PushButton } from "@/components/site/controls";
import { PromoTicket } from "@/components/ui/promo-ticket";
import { cn } from "@/lib/utils";

function PromoTicketDemo() {
  const [torn, setTorn] = React.useState(false);
  return (
    <PromoTicket torn={torn} onTornChange={setTorn} labels={{ tear: "Tear off the stub to get the code" }}>
      <PromoTicket.Body className="flex h-48 flex-col justify-between">
        <p className="text-[15px] font-medium">Early bird</p>
        <div>
          <p className="text-7xl font-semibold tracking-tighter">20%</p>
          <p className="mt-1 text-[17px]">off your first year</p>
        </div>
      </PromoTicket.Body>
      {/* Where the stub was, so nothing moves when it shows up. */}
      <div className="relative"><PushButton disabled={!torn} onClick={() => setTorn(false)} className={cn("absolute top-5 left-1/2 -translate-x-1/2 transition-opacity", !torn && "opacity-0")}>Put it back</PushButton></div>
      <PromoTicket.Stub back={<PromoTicket.Code value="EARLY20" />}>
        <div className="flex h-full items-center px-6 pt-1 text-[17px] font-medium">Tear here for the code</div>
      </PromoTicket.Stub>
      <div className="mt-10"><PromoTicket.Field placeholder="Promo code" /></div>
    </PromoTicket>
  );
}

export default PromoTicketDemo;
