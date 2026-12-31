// The site is only files. This runs for the few addresses in `run_worker_first` in wrangler.jsonc, to count how often each component is copied and installed.
// It keeps one number per component and day, and nothing about who copied or installed it.
import { DurableObject } from "cloudflare:workers";
import list from "../generated/list.json";
import { countsPage } from "./page.mjs";

const names = new Set(list.map((item) => item.name));
const copies = new Set(["command", "code", "prompt"]);
/** One install asks for the same file several times, with minutes in between when shadcn has to be set up first. So the same computer counts once in this time. */
const ONE_INSTALL = 10 * 60_000;

export class Counts extends DurableObject {
  /** Who just installed what. Only ever in memory, and gone after ONE_INSTALL, as the privacy page says. */
  recent = new Set();

  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS counts (day TEXT, name TEXT, what TEXT, total INTEGER, PRIMARY KEY (day, name, what)) WITHOUT ROWID");
  }

  add(name, what, address) {
    if (what === "install") {
      const install = `${name} ${address}`;
      if (this.recent.has(install)) return;
      this.recent.add(install);
      setTimeout(() => this.recent.delete(install), ONE_INSTALL);
    }
    this.sql.exec("INSERT INTO counts VALUES (date('now'), ?, ?, 1) ON CONFLICT DO UPDATE SET total = total + 1", name, what);
  }

  /** Every total since the first day, and in the last seven days. */
  read() {
    const totals = this.sql.exec("SELECT name, what, SUM(total) AS total, SUM(IIF(day > date('now', '-7 days'), total, 0)) AS week FROM counts GROUP BY name, what").toArray();
    return { totals, since: this.sql.exec("SELECT MIN(day) AS day FROM counts").one().day };
  }
}

/** Counting comes after the answer and may fail: nobody waits for it. */
function count(env, ctx, name, what, address) {
  if (names.has(name)) ctx.waitUntil((async () => env.COUNTS.getByName("counts").add(name, what, address))().catch(() => {}));
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), { pathname } = url;

    if (pathname === "/count" && request.method === "POST") {
      const what = url.searchParams.get("what");
      if (request.headers.get("Origin") === url.origin && copies.has(what)) count(env, ctx, url.searchParams.get("name"), what);
      return new Response(null, { status: 204 });
    }

    // Without a password in Cloudflare, this page doesn't exist.
    if (/^\/counts\/?$/.test(pathname) && env.COUNTS_PASSWORD) return countsPage(request, env, list);

    const file = await env.ASSETS.fetch(request);
    // Only shadcn's command line counts: not browsers, search engines or the checks of a registry directory.
    if (request.method === "GET" && file.ok && /^shadcn(\/|$)/.test(request.headers.get("User-Agent") ?? "")) count(env, ctx, /^\/r\/([a-z0-9-]+)\.json$/.exec(pathname)?.[1], "install", request.headers.get("CF-Connecting-IP"));
    return file;
  },
};
