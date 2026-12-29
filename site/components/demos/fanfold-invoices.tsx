"use client";

import * as React from "react";
import { Choice } from "@/components/site/controls";
import { FanfoldInvoices, type Invoice, type InvoiceStatus } from "@/components/ui/fanfold-invoices";

type Line = [label: string, amount: number];
const invoice = (id: string, date: Date, lines: Line[], status: InvoiceStatus = "paid"): Invoice => ({
  id, date: date.toISOString().slice(0, 10), status, amount: lines.reduce((sum, [, amount]) => sum + amount, 0), lines: lines.map(([label, amount]) => ({ label, amount })),
});
const month = (back: number) => new Date(Date.UTC(2026, 11 - back, 1));
const clients = ["Atelier Nord", "Bright & Co", "Café Lumen", "Dune Studio", "Fjord Bikes", "Good Bakery", "Harbour Books"];

/** The same strip for what you pay, what others owe you, and what a shop sends you every month. */
const examples = {
  "Your plan": {
    title: "Invoices",
    invoices: Array.from({ length: 24 }, (_, i) => {
      const seats = Math.max(2, 9 - Math.floor(i / 3)), extra = [0, 14.4, 0, 6.2, 31.75][i % 5];
      return invoice(`INV-${1042 - i}`, month(i), [["Pro plan", 29], [`${seats} seats`, seats * 6], ...(extra ? [["Extra storage", extra] as Line] : [])], i === 0 ? "due" : i === 4 ? "refunded" : "paid");
    }),
  },
  Freelance: {
    title: "Sent to clients",
    dates: { day: "numeric", month: "short", year: "numeric" } as const,
    invoices: Array.from({ length: 160 }, (_, i) => {
      const hours = 4 + ((i * 7) % 23);
      return invoice(clients[(i * 3) % 7], new Date(Date.UTC(2026, 11, 22 - i * 6)), [[`Design, ${hours} hours`, hours * 85], ...(i % 4 === 1 ? [["Font licence", 180] as Line] : [])], i === 3 ? "failed" : i < 3 ? "due" : "paid");
    }).map((one, i) => ({ ...one, id: `${160 - i} ${one.id}` })),
  },
  Electricity: {
    title: "Electricity",
    invoices: [142.3, 118.6, 74.1, 52.9, 49.4, 51.2, 58.8, 83.7, 121.5].map((used, i) => invoice(`No. ${88213 - i * 31}`, month(i), [["Electricity used", used], ["Standing charge", 12.5]])),
  },
};
type Example = keyof typeof examples;
const names = Object.keys(examples).map((name) => [name as Example, name] as const);

function FanfoldInvoicesDemo() {
  const [name, setName] = React.useState<Example>("Your plan");
  const { title, invoices, ...more } = examples[name];
  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-4">
      {/* Nothing is downloaded here. The arrow only shows how it waits for a file. */}
      <FanfoldInvoices key={name} invoices={invoices} dateFormat={"dates" in more ? more.dates : undefined} onDownload={() => new Promise((done) => setTimeout(done, 900))} className="border-transparent">
        <FanfoldInvoices.Header>
          <FanfoldInvoices.Title>{title}</FanfoldInvoices.Title>
          <FanfoldInvoices.Count />
        </FanfoldInvoices.Header>
        <FanfoldInvoices.Paper />
      </FanfoldInvoices>
      <Choice label="Whose invoices" items={names} value={name} onChange={setName} className="w-full max-w-[340px]" />
    </div>
  );
}

export default FanfoldInvoicesDemo;
