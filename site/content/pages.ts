import type { SitePage } from "@/lib/addresses";
import { items } from "./library";

/** Every page of this site, to find the closest one to an address that doesn't exist. When none is close, the first ones are where to start. The words are other addresses people try. */
export const pages: SitePage[] = [
  { href: "/components", title: "All components", words: ["ui", "docs/components", "registry", "r/{name}.json"] },
  { href: "/install", title: "Install guide", words: ["docs", "documentation", "getting-started", "r/{name}.json"] },
  { href: "/", title: "Home" },
  ...items.map(({ name, title }) => ({ href: `/components/${name}`, title })),
  { href: "/privacy", title: "Privacy" },
];
