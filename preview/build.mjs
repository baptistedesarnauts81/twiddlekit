import fs from "fs";import path from "path";import {build} from "esbuild";import {execSync} from "child_process";
const raw={name:"raw",setup(b){b.onResolve({filter:/\?raw$/},a=>({path:path.resolve(a.resolveDir,a.path.slice(0,-4)),namespace:"raw"}));b.onLoad({filter:/.*/,namespace:"raw"},a=>({contents:fs.readFileSync(a.path,"utf8").replaceAll("@/registry/default/lib/","@/lib/").replaceAll("@/registry/default/hooks/","@/hooks/"),loader:"text"}))}};
fs.mkdirSync("out/site",{recursive:true});
await build({entryPoints:["preview/demo.tsx"],bundle:true,minify:true,define:{"process.env.NODE_ENV":'"production"'},outfile:"out/site/app.js",plugins:[raw],logLevel:"warning",target:"es2020",legalComments:"none"});
execSync("bunx tailwindcss -i preview/page.css -o out/site.css --minify",{stdio:"pipe"});
fs.writeFileSync("out/site/index.html",`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>twiddlekit: playful UI components</title>
<meta name="claude:search" content="twiddlekit, a library of playful, composable UI components for React and shadcn. A playable gallery of the first four, all for analytics: a globe where sales land as pins and countries fill with colour, a jar holding everyone on the site right now, a stat card with rolling digits, and a bar chart that compares the days after a post with usual days. Light and dark mode. Each has a full screen view for screen recording, a usage example and its source code.">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400..700&display=swap">
<style>${fs.readFileSync("out/site.css","utf8")}</style></head><body>
<div id="root"></div><div id="hint" role="status"></div>
<script src="app.js"></script></body></html>`);
console.log(fs.statSync("out/site/app.js").size,fs.statSync("out/site/index.html").size);
