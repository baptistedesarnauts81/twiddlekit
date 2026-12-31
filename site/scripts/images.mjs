// Takes the pictures shown when someone shares a page, from the real components, and the icon for phones.
// Run it after adding or changing components, all or only some: `bun run images` or `bun run images globe stat-card`.
// The pictures are kept in the repository.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "..");
const site = path.join(root, "out-preview"), out = path.join(root, "public/og");
const only = process.argv.slice(2);
const list = JSON.parse(fs.readFileSync(path.join(root, "generated/list.json"), "utf8")).filter(({ name }) => !only.length || only.includes(name));
const type = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp" };
const server = http.createServer((req, res) => {
  const file = path.join(site, path.basename(req.url === "/" ? "index.html" : req.url.split("?")[0]));
  const picture = path.join(root, "public/demos", path.basename(file)); // pictures that belong to a demo
  const found = [file, picture].find((one) => fs.existsSync(one));
  if (!found) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": type[path.extname(found)] }).end(fs.readFileSync(found));
}).listen(0);
const address = `http://localhost:${server.address().port}/`;
// CHROMIUM can point at a browser that is already installed.
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: "chrome" });
fs.mkdirSync(out, { recursive: true });

/** When each demo looks its best, in milliseconds after it appears. */
const moment = { globe: 2600 };

/** The demo on its own, on the grey of the cards, once everything has settled. */
async function shoot(name) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2, colorScheme: "light" });
  await page.goto(address);
  const demo = page.locator(`[data-demo="${name}"] [data-slot]`).first();
  await page.locator(`[data-demo="${name}"]`).scrollIntoViewIfNeeded();
  await page.waitForTimeout(moment[name] ?? 4500);
  const picture = `data:image/png;base64,${(await (views[name]?.(page, demo) ?? demo.screenshot())).toString("base64")}`;
  await page.close();
  return picture;
}

/** Components that show best while they are at work, or that don't fill their own box. */
const views = {
  // The pile takes the whole width it can get, so this leaves out the empty sides.
  async "testimonial-pile"(page, demo) {
    const { x, y, width, height } = await demo.boundingBox();
    return page.screenshot({ clip: { x: x + width / 2 - 180, y, width: 360, height } });
  },
  // The tour only shows once it runs, and it covers the whole page, so this takes the part around its first stop.
  async spotlight(page) {
    await page.getByRole("button", { name: "Take the tour" }).click();
    await page.waitForTimeout(2500);
    const { x, y, width } = await page.locator('[data-demo="spotlight"] .bg-card').first().boundingBox();
    return page.screenshot({ clip: { x: x - 16, y: y - 48, width: width + 150, height: 440 } });
  },
  // The bell is small, so this opens it and takes the app around it.
  async "notification-bell"(page) {
    await page.locator('[data-slot="notification-bell-button"]').first().click();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(1500);
    return page.locator('[data-demo="notification-bell"] .bg-card').first().screenshot();
  },
  // It has no background of its own, so this takes the card it is on.
  "empty-state": (page) => page.locator('[data-demo="empty-state"] .bg-card').first().screenshot(),
  // Its tabs come first on the page, so this takes the calendar itself.
  "streak-calendar": (page) => page.locator('[data-slot="streak-calendar"]').first().screenshot(),
  // The stack itself has no height, so this takes the box around it.
  async "toast-stack"(page, demo) {
    await page.getByRole("button", { name: "Invite", exact: true }).click();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(1600);
    const { x, y, width, height } = await demo.locator("..").boundingBox();
    return page.screenshot({ clip: { x, y: y + height - 170, width, height: 180 } });
  },
  async "undo-shredder"(page, demo) {
    await page.getByRole("button", { name: "Still up?" }).click();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(2300);
    return demo.screenshot();
  },
  // Plain until someone winds it.
  async "number-stepper"(page, demo) {
    const { x, y, width, height } = await demo.locator('[data-slot="number-stepper-increase"]').boundingBox();
    const at = (turn) => [x + width / 2 + 40 * Math.cos(turn), y + height / 2 + 40 * Math.sin(turn)];
    await page.mouse.move(x + width - 4, y + height / 2);
    await page.mouse.down();
    for (let turn = 0; turn < 7; turn += 0.2) await page.mouse.move(...at(turn));
    await page.waitForTimeout(900);
    return demo.screenshot();
  },
  // Plain until someone holds it, so this takes all three while the first one fills.
  async "hold-to-confirm"(page, demo) {
    const { x, y, width, height } = await demo.boundingBox();
    await page.mouse.move(x + width * 0.3, y + height / 2);
    await page.mouse.down();
    await page.waitForTimeout(620);
    return page.screenshot({ clip: { x, y, width, height: height * 3 + 24 } });
  },
  // With a sale that still hangs from the top.
  async "goal-bar"(page, demo) {
    await page.getByRole("button", { name: "+$900" }).click();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(420);
    return demo.screenshot();
  },
  // Two columns are easier to read this small, and the pointer shows what they do.
  async "polite-logos"(page, demo) {
    await page.setViewportSize({ width: 420, height: 1000 });
    await demo.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await demo.boundingBox();
    await page.mouse.move(x + width * 0.62, y + height * 0.55);
    await page.waitForTimeout(1600);
    return demo.screenshot();
  },
  // Empty until someone fills it, so this takes it with three files, while they upload.
  async "upload-pocket"(page, demo) {
    for (const name of ["Teaser", "Ginger", "Launch"]) { await page.locator('[data-demo="upload-pocket"]').getByRole("button", { name: `Put ${name}` }).click(); await page.waitForTimeout(450); }
    await page.mouse.move(0, 0);
    await page.waitForTimeout(1300);
    return demo.screenshot();
  },
  // With one source pulled out, on the card it is on.
  async "source-threads"(page, demo) {
    await demo.locator('[data-slot="source-threads-claim-tag"]').last().click();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(1500);
    return page.locator('[data-demo="source-threads"] .bg-card').first().screenshot();
  },
  // The slip in its message.
  "approval-punch": (page) => page.locator('[data-demo="approval-punch"] .bg-card').first().screenshot(),
  // On its way, before everything has arrived.
  async "cable-car"(page, demo) {
    await page.locator('[data-demo="cable-car"]').getByRole("button", { name: "Start again" }).click();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(2600);
    // Not while a number rolls or a row changes places.
    await page.waitForFunction(() => {
      const all = (slot) => [...document.querySelectorAll(`[data-demo="cable-car"] [data-slot="cable-car-${slot}"]`)];
      return all("count").every((one) => one.childElementCount === 1) && all("row").every((one) => getComputedStyle(one).transform === "none");
    });
    return demo.screenshot();
  },
  // Back with a page.
  async "fetch-dog"(page, demo) {
    await demo.locator('[data-slot="fetch-dog-button"]').click();
    await page.mouse.move(0, 0);
    await demo.locator('[data-slot="fetch-dog-card"]').waitFor();
    await page.waitForTimeout(1500);
    return demo.screenshot();
  },
  // With most of the code in, on the card it is on.
  async "code-field"(page) {
    await page.locator('[data-slot="code-field-input"]').first().pressSequentially("4829", { delay: 80 });
    await page.waitForTimeout(900);
    return page.locator('[data-demo="code-field"] .bg-card').first().screenshot();
  },
  // Straight and grey until someone answers.
  async "mood-line"(page) {
    await page.locator('[data-slot="mood-line-line"]').first().press("End");
    await page.locator('[data-slot="mood-line-line"]').first().blur();
    await page.waitForTimeout(1200);
    return page.locator('[data-demo="mood-line"] .bg-card').first().screenshot();
  },
  // On the card it is on, with a bit more above the knot than fits.
  async "priority-string"(page) {
    await page.locator('[data-demo="priority-string"] [role=slider]').press("ArrowDown");
    await page.locator('[data-demo="priority-string"] [role=slider]').blur();
    await page.waitForTimeout(1200);
    return page.locator('[data-demo="priority-string"] .bg-card').first().screenshot();
  },
  // It is only two keys until it opens.
  async "command-palette"(page) {
    const demo = page.locator('[data-demo="command-palette"]');
    await demo.getByRole("tab", { name: "Music" }).click();
    await demo.locator('[data-slot="command-palette-trigger"]').click();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(1600);
    return page.locator('[data-slot="command-palette-panel"]').screenshot();
  },
};

/** How round the corners of a picture are, when they show the page behind it. */
const round = { spotlight: 28, "command-palette": 19 };

async function card(name, title, line, pictures) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: "light" });
  await page.goto(address);
  await page.evaluate(({ title, line, pictures, round }) => {
    const logo = document.querySelector("header svg").outerHTML;
    document.body.innerHTML = `<div style="position:relative;width:1200px;height:630px;overflow:hidden;background:var(--muted);display:grid;grid-template-columns:500px 1fr;gap:40px;padding:64px">
      <div style="display:flex;flex-direction:column;justify-content:space-between">
        <div style="display:flex;align-items:center;gap:14px;font-size:30px;font-weight:600;letter-spacing:-.03em" id="brand">${logo}twiddlekit</div>
        <div><div style="font-size:76px;line-height:1;font-weight:600;letter-spacing:-.045em">${title}</div><div style="margin-top:22px;text-wrap:balance;font-size:27px;line-height:1.3;color:var(--muted-foreground)">${line}</div></div>
      </div>
      <div style="position:relative;display:grid;place-items:center">${pictures.length > 1
          ? `<img src="${pictures[0]}" style="position:absolute;width:480px;max-width:none;left:236px;top:-124px"><img src="${pictures[1]}" style="position:absolute;height:350px;max-width:none;left:0;bottom:-10px">`
          : `<img src="${pictures[0]}" style="max-width:100%;max-height:502px;border-radius:${round}px">`}</div></div>`;
    for (const [key, value] of Object.entries({ width: 44, height: 44 })) document.querySelector("#brand svg").setAttribute(key, value);
  }, { title, line, pictures, round: round[name] ?? 0 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(out, `${name}.png`) });
  await page.close();
}

const pictures = {};
// A few at a time, so the animations keep up.
for (let i = 0; i < list.length; i += 6) await Promise.all(list.slice(i, i + 6).map(async ({ name }) => { pictures[name] = await shoot(name); }));
for (const { name, title } of list) await card(name, title, "Free React component for shadcn and Tailwind CSS", [pictures[name]]);
if (!only.length) await card("home", "Playful UI components", "Free, for React, shadcn and Tailwind CSS", [pictures.globe, pictures["visitor-jar"]]);

const icon = await browser.newPage({ viewport: { width: 180, height: 180 } });
await icon.setContent(`<body style="margin:0;background:#fff;display:grid;place-items:center;height:180px">${fs.readFileSync(path.join(root, "app/icon.svg"), "utf8").replace("<svg", '<svg width="148"')}`);
await icon.screenshot({ path: path.join(root, "app/apple-icon.png") });
await browser.close();
server.close();
