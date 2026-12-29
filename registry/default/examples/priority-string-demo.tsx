"use client";

import { PriorityString } from "@/components/ui/priority-string";

const tasks = [
  { id: "export", name: "Fix Safari export", amount: 4 },
  { id: "invoice", name: "Send Kim’s invoice", amount: 1 },
  { id: "launch", name: "Write launch post", amount: 6 },
  { id: "onboarding", name: "Simpler onboarding", amount: 8 },
  { id: "emails", name: "Dark mode emails", amount: 5 },
  { id: "photos", name: "New team photos", amount: 3 },
];

export default function PriorityStringDemo() {
  return (
    <PriorityString
      items={tasks} limit={16} format={{ style: "unit", unit: "hour" }} labels={{ now: "This week" }}
      defaultValue={{ now: ["export", "invoice", "launch"], later: ["onboarding", "emails", "photos"] }}
    >
      <PriorityString.Header />
      <PriorityString.List />
      <PriorityString.Note>Slide the knot to take on more.</PriorityString.Note>
    </PriorityString>
  );
}
