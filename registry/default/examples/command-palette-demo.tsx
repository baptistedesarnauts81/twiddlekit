"use client";

import { CommandPalette } from "@/components/ui/command-palette";

const pages = [
  { name: "Orders", href: "/orders", keywords: ["sales"] },
  { name: "Customers", href: "/customers", keywords: ["people"] },
  { name: "Settings", href: "/settings", keywords: ["preferences"] },
];

export default function CommandPaletteDemo() {
  return (
    <CommandPalette>
      <CommandPalette.Trigger />
      <CommandPalette.Panel>
        <CommandPalette.Input placeholder="Find a page or do something" />
        <CommandPalette.List>
          <CommandPalette.Group label="Pages">
            {pages.map((page) => (
              <CommandPalette.Item key={page.href} value={page.name} keywords={page.keywords} onSelect={() => { location.href = page.href; }} />
            ))}
          </CommandPalette.Group>
          <CommandPalette.Group label="Actions">
            <CommandPalette.Item value="Copy this link" keywords={["share", "url"]} onSelect={() => navigator.clipboard.writeText(location.href)} />
            <CommandPalette.Item value="Print" onSelect={() => window.print()} />
          </CommandPalette.Group>
          <CommandPalette.Empty />
        </CommandPalette.List>
        <CommandPalette.Footer />
      </CommandPalette.Panel>
    </CommandPalette>
  );
}
