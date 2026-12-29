"use client";

import { FanfoldInvoices, type Invoice } from "@/components/ui/fanfold-invoices";

const invoices: Invoice[] = [
  { id: "INV-1042", date: "2026-12-01", amount: 83, status: "due", lines: [{ label: "Pro plan", amount: 29 }, { label: "9 seats", amount: 54 }] },
  { id: "INV-1041", date: "2026-11-01", amount: 97.4, status: "paid", lines: [{ label: "Pro plan", amount: 29 }, { label: "9 seats", amount: 54 }, { label: "Extra storage", amount: 14.4 }] },
  { id: "INV-1040", date: "2026-10-01", amount: 77, status: "paid", lines: [{ label: "Pro plan", amount: 29 }, { label: "8 seats", amount: 48 }] },
  { id: "INV-1039", date: "2026-09-01", amount: 77, status: "paid", lines: [{ label: "Pro plan", amount: 29 }, { label: "8 seats", amount: 48 }] },
  { id: "INV-1038", date: "2026-08-01", amount: 71, status: "refunded", lines: [{ label: "Pro plan", amount: 29 }, { label: "7 seats", amount: 42 }] },
  { id: "INV-1037", date: "2026-07-01", amount: 71, status: "paid", lines: [{ label: "Pro plan", amount: 29 }, { label: "7 seats", amount: 42 }] },
  { id: "INV-1036", date: "2026-06-01", amount: 53, status: "paid", lines: [{ label: "Pro plan", amount: 29 }, { label: "4 seats", amount: 24 }] },
  { id: "INV-1035", date: "2026-05-01", amount: 47, status: "paid", lines: [{ label: "Pro plan", amount: 29 }, { label: "3 seats", amount: 18 }] },
  { id: "INV-1034", date: "2026-04-01", amount: 9, status: "paid", lines: [{ label: "Starter plan", amount: 9 }] },
  { id: "INV-1033", date: "2026-03-01", amount: 9, status: "paid", lines: [{ label: "Starter plan", amount: 9 }] },
];

export default function FanfoldInvoicesDemo() {
  return (
    <FanfoldInvoices invoices={invoices} onDownload={(invoice) => window.open(`/api/invoices/${invoice.id}`)}>
      <FanfoldInvoices.Header>
        <FanfoldInvoices.Title>Invoices</FanfoldInvoices.Title>
        <FanfoldInvoices.Count />
      </FanfoldInvoices.Header>
      <FanfoldInvoices.Paper />
    </FanfoldInvoices>
  );
}
