"use client";

import { VisitorJar } from "@/components/ui/visitor-jar";

const visitors = Array.from({ length: 20 }, (_, id) => ({ id, label: "Lisbon, on /pricing", bought: id % 9 === 0 }));

export default function VisitorJarDemo() {
  return (
    <VisitorJar visitors={visitors} exit="close">
      <VisitorJar.Count>here now</VisitorJar.Count>
      <VisitorJar.Glass />
      <VisitorJar.Tooltip />
    </VisitorJar>
  );
}
