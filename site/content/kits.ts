import { items, type Item } from "./library";

/** Names for the categories in registry.json, in the order the site shows them. Others get their own name, last. */
const names: Record<string, string> = { analytics: "Analytics", everyday: "Everyday app", forms: "Forms", "landing-page": "Landing page", billing: "Billing", milestones: "Milestones", onboarding: "Onboarding", ai: "AI", controls: "Controls" };
/** Shorter names, for a small screen. */
const shortNames: Record<string, string> = { everyday: "App", "landing-page": "Landing", milestones: "Goals", onboarding: "Setup" };
const nameOf = (id: string) => names[id] ?? id.charAt(0).toUpperCase() + id.slice(1).replaceAll("-", " ");
const order = Object.keys(names);
const rank = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);

export const kits: { id: string; name: string; short: string; items: Item[] }[] = [...new Set(items.map((item) => item.category))]
  .sort((a, b) => rank(a) - rank(b))
  .map((id) => ({ id, name: nameOf(id), short: shortNames[id] ?? nameOf(id), items: items.filter((item) => item.category === id) }));
