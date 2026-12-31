// Bundles the same pages into one HTML file and one script.
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";

const root = path.resolve(import.meta.dirname, "..");
process.chdir(root);
// Links and the router work with a #name for each page here.
const link = { name: "link", setup: (b) => b.onResolve({ filter: /^(\.|@\/components\/site)\/(link|go)$/ }, ({ path: file }) => ({ path: path.join(root, "preview", `${path.basename(file)}.tsx`) })) };
const json = (file) => JSON.parse(fs.readFileSync(`generated/${file}`, "utf8"));
fs.writeFileSync("generated/all.json", JSON.stringify({ details: Object.fromEntries(json("list.json").map(({ name }) => [name, json(`details/${name}.json`)])), snippets: json("snippets.json") }));
fs.mkdirSync("out-preview", { recursive: true });
await build({ entryPoints: ["preview/main.tsx"], bundle: true, minify: true, jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' }, outfile: "out-preview/app.js", plugins: [link], target: "es2022", legalComments: "none", logLevel: "warning" });
execSync("bunx @tailwindcss/cli -i app/globals.css -o out-preview/site.css --minify", { stdio: "pipe" });
fs.writeFileSync("out-preview/index.html", `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>twiddlekit website preview</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400..700&family=Geist+Mono:wght@400..600&display=swap">
<link rel="stylesheet" href="site.css"></head><body><div id="root"></div><script src="app.js"></script></body></html>`);
console.log("app.js", fs.statSync("out-preview/app.js").size);
