import list from "@/generated/list.json";

/** What every page may know about every component. Kept small, because all pages carry it. */
export type Item = { name: string; title: string; description: string; category: string };
/** Words a component writes by itself, that belong together. */
export type Words = { about: string; words: { name: string; text: string; /** What can be filled in. */ values: string[] }[] };
/** The rest, which only the component's own page and the install guide carry. Code is ready to show, as HTML. */
export type Details = {
  dependencies: string[]; /** How many colours it adds to the CSS file. */ colors: number;
  usage: string; files: { target: string; html: string }[]; words: Words[];
};
export type Snippets = { css: string; server: string };
export const items: Item[] = list;
export const find = (name: string) => items.find((item) => item.name === name);
