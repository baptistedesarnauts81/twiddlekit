// The numbers as a page, for whoever knows the password. It is the secret COUNTS_PASSWORD in Cloudflare, never in the code.
const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" };

/** The browser asks for a name and a password. Only the password matters. */
async function allowed(request, password) {
  try {
    const sent = atob(/^Basic (.+)$/.exec(request.headers.get("Authorization") ?? "")[1]);
    const given = new TextDecoder().decode(Uint8Array.from(sent.slice(sent.indexOf(":") + 1), (letter) => letter.charCodeAt(0)));
    const [a, b] = await Promise.all([given, password].map((text) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));
    return crypto.subtle.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export async function countsPage(request, env, list) {
  if (!(await allowed(request, env.COUNTS_PASSWORD))) return new Response("This page needs a password.", { status: 401, headers: { ...headers, "WWW-Authenticate": 'Basic realm="Counts", charset="UTF-8"' } });
  try {
    return new Response(html(list, await env.COUNTS.getByName("counts").read()), { headers });
  } catch {
    return new Response("The numbers can't be read right now. Try again later.", { status: 503, headers });
  }
}

const kinds = ["command", "code", "prompt"];

function html(list, { totals, since }) {
  const rows = list.map(({ name, title }) => {
    const of = Object.fromEntries(totals.filter((row) => row.name === name).map((row) => [row.what, row]));
    const copied = kinds.map((what) => of[what]).filter(Boolean), sum = (key) => copied.reduce((all, row) => all + row[key], 0);
    return { title, detail: copied.map((row) => `${row.what} ${row.total}`).join(", "), copies: { total: sum("total"), week: sum("week") }, installs: of.install ?? { total: 0, week: 0 } };
  }).sort((a, b) => b.installs.total - a.installs.total || b.copies.total - a.copies.total);
  const all = (key) => rows.reduce((sum, row) => ({ total: sum.total + row[key].total, week: sum.week + row[key].week }), { total: 0, week: 0 });
  const cell = ({ total, week }) => `<td>${total}${week ? `<small>${week} this week</small>` : ""}</td>`;
  const line = (row) => `<tr${row.copies.total + row.installs.total ? "" : ' class="none"'}><th scope="row">${row.title}${row.detail ? `<small>${row.detail}</small>` : ""}</th>${cell(row.copies)}${cell(row.installs)}</tr>`;
  const from = since && new Date(since).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Copies and installs</title>
<style>
:root { color-scheme: light dark; --soft: light-dark(#666, #a6a6a6); --line: light-dark(#e2e2e2, #2c2c2c) }
body { max-width: 640px; margin: 0 auto; padding: 40px 16px 64px; font: 16px/1.5 ui-sans-serif, system-ui, sans-serif; background: light-dark(#fff, #0a0a0a); color: light-dark(#171717, #fafafa) }
h1 { margin: 0; font-size: 32px; line-height: 1.1; letter-spacing: -.03em }
p { margin: 12px 0 32px; color: var(--soft) }
table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums }
th, td { padding: 12px 0; border-top: 1px solid var(--line); text-align: left; vertical-align: top; font-weight: 500 }
td, thead th + th { width: 88px; text-align: right }
thead th { border: 0; color: var(--soft); font-size: 14px }
tfoot th, tfoot td { font-weight: 650 }
small { display: block; color: var(--soft); font-size: 13px; font-weight: 400 }
.none { color: var(--soft) }
</style></head>
<body><h1>Copies and installs</h1>
<p>${from ? `Since ${from}. A week is the last seven days.` : "Nothing counted yet."}</p>
<table><thead><tr><th scope="col">Component</th><th scope="col">Copied</th><th scope="col">Installed</th></tr></thead>
<tbody>${rows.map(line).join("\n")}</tbody>
<tfoot><tr><th scope="row">Together</th>${cell(all("copies"))}${cell(all("installs"))}</tr></tfoot></table>
</body></html>`;
}
