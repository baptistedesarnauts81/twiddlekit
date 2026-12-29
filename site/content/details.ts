import fs from "node:fs";
import path from "node:path";
import type { Details, Snippets } from "./library";

// Only for server components: reads what scripts/sync.mjs prepared.
const read = (file: string) => JSON.parse(fs.readFileSync(path.join(process.cwd(), "generated", file), "utf8"));
export const detailsOf = (name: string): Details => read(`details/${name}.json`);
export const snippets = (): Snippets => read("snippets.json");
