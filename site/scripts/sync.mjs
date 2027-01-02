// Brings the components in exactly as `shadcn add` would, and prepares their code for display.
// The demos and the code on the site therefore always match what people install.
import fs from "node:fs";
import path from "node:path";
import { createHighlighter } from "shiki";
import ts from "typescript";
import { notes, wordsIntro } from "../content/props.ts";
import { addCommand, questions, site, skillCommand, soon } from "../content/site.ts";

const root = path.resolve(import.meta.dirname, "..");
const library = [process.env.TWIDDLEKIT, path.join(root, ".."), path.join(root, "../twiddlekit")]
  .find((dir) => dir && fs.existsSync(path.join(dir, "registry.json")));
if (!library) throw new Error("Can't find registry.json. Set TWIDDLEKIT to the library's folder.");

const folder = { "registry:ui": "components/ui", "registry:lib": "lib", "registry:hook": "hooks" };
const highlighter = await createHighlighter({ themes: ["github-light-default", "github-dark-default"], langs: ["tsx", "css", "bash"] });
const html = (code, lang = "tsx") =>
  highlighter.codeToHtml(code.trim(), { lang, themes: { light: "github-light-default", dark: "github-dark-default" }, defaultColor: false });
const read = (file) => fs.readFileSync(path.join(library, file), "utf8")
  .replaceAll("@/registry/default/ui/", "@/components/ui/").replaceAll("@/registry/default/lib/", "@/lib/").replaceAll("@/registry/default/hooks/", "@/hooks/");

// A component goes on the site once it has a demo here, so a new one in the library never breaks the build.
const registry = JSON.parse(fs.readFileSync(path.join(library, "registry.json"), "utf8")), all = registry.items;
const items = all.filter((item) => fs.existsSync(path.join(root, `components/demos/${item.name}.tsx`)));
const waiting = all.filter((item) => !items.includes(item));
const generated = path.join(root, "generated"), pages = path.join(root, "public/components"), served = path.join(root, "public/r");
for (const dir of [generated, pages, served]) fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(path.join(generated, "details"), { recursive: true });
fs.mkdirSync(pages, { recursive: true });
const save = (file, data) => fs.writeFileSync(path.join(generated, file), JSON.stringify(data));

const list = items.map((item) => ({ name: item.name, title: item.title, description: item.description, category: item.categories?.[0] ?? "more" }));
save("list.json", list);
for (const item of items) {
  const files = item.files.map((file) => {
    const code = read(file.path), target = `${folder[file.type]}/${path.basename(file.path)}`;
    fs.mkdirSync(path.join(root, path.dirname(target)), { recursive: true });
    fs.writeFileSync(path.join(root, target), code);
    return { target, html: html(code), words: wordsOf(code) };
  });
  const usage = read(`registry/default/examples/${item.name}-demo.tsx`);
  save(`details/${item.name}.json`, { dependencies: item.dependencies ?? [], colors: Object.keys(item.cssVars?.light ?? {}).length, usage: html(usage), files: files.map(({ target, html }) => ({ target, html })), words: files.flatMap((file) => file.words) });
  fs.writeFileSync(path.join(pages, `${item.name}.md`), guide(item, usage, files));
}

// The registry as files, the way `shadcn build` writes them, for installs by name or address: `@twiddlekit/globe` is twiddlekit.dev/r/globe.json.
if (site.github) {
  fs.mkdirSync(served, { recursive: true });
  const serve = (name, data) => fs.writeFileSync(path.join(served, `${name}.json`), JSON.stringify(data, null, 2));
  serve("registry", registry);
  for (const item of all) serve(item.name, { $schema: "https://ui.shadcn.com/schema/registry-item.json", ...item, files: item.files.map((file) => ({ ...file, content: fs.readFileSync(path.join(library, file.path), "utf8") })) });
}

const css = `:root {\n  --visitor: var(--chart-1);\n  --sale: var(--chart-2);\n}`;
const server = `import { Globe, GlobeCountry, GlobeTooltip } from "@/components/ui/globe";\n\nexport default function Page() {\n  return (\n    <Globe autoRotate>\n      <GlobeCountry code="FR" label="France, 188 visitors" />\n      <GlobeTooltip />\n    </Globe>\n  );\n}`;
save("snippets.json", { css: html(css, "css"), server: html(server) });

/** A value that shows its own name in braces when it is written, and counts as two when it is compared. */
function stand(name) {
  return { toString: () => `{${name}}`, valueOf: () => 2 };
}

/** The words a component writes by itself: the texts in `LABELS`, with the comments on its `Labels` type. A comment goes for every word up to the next one. */
function wordsOf(code) {
  const { statements } = ts.createSourceFile("component.tsx", code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX), groups = [];
  const list = statements.filter(ts.isVariableStatement).flatMap((one) => one.declarationList.declarations).find((one) => one.name.getText() === "LABELS");
  if (!list) return groups;
  const texts = new Map(list.initializer.properties.map((one) => [one.name.getText(), one.initializer]));
  const type = statements.find((one) => ts.isTypeAliasDeclaration(one) && one.name.text === list.type.getText());
  for (const member of type.type.members) {
    const name = member.name.getText(), ours = texts.get(name), about = ts.getJSDocCommentsAndTags(member).map((one) => one.comment).join(" ");
    const values = member.type.typeArguments?.[0].members.map((value) => value.name.getText()) ?? [];
    // Some of ours are functions, for plurals. Those are shown as they are written for two.
    const text = ours && ts.isArrowFunction(ours) ? new Function(`return ${ours.getText()}`)()(Object.fromEntries(values.map((value) => [value, stand(value)]))) : ours?.text;
    if (typeof text !== "string") throw new Error(`No text found for ${type.name.text}.${name} in LABELS`);
    if (about || !groups.length) groups.push({ about, words: [] });
    groups[groups.length - 1].words.push({ name, text, values });
  }
  return groups;
}

/** The same page as plain Markdown, for AI assistants and coding agents. */
function guide(item, usage, files) {
  const note = notes[item.name] ?? { parts: [] };
  const cell = (text) => text.replaceAll("|", "\\|");
  const parts = note.parts.map(({ part, about, props }) => [
    `### ${part}\n\n${about}`,
    props && `| Prop | Type | Default | What it does |\n| --- | --- | --- | --- |\n${props.map(([name, type, fallback, text]) => `| \`${name}\` | \`${cell(type)}\` | ${cell(fallback)} | ${cell(text)} |`).join("\n")}`,
  ].filter(Boolean).join("\n\n"));
  const words = files.flatMap((file) => file.words), root = note.parts[0]?.part;
  const wordRows = words.flatMap(({ about, words }) => words.map(({ name, text, values }, i) => `| \`${name}\` | ${cell(text)} | ${values.map((value) => `\`${value}\``).join(", ")} | ${i ? "" : cell(about)} |`));
  return [
    `# ${item.title}`, item.description,
    `Part of twiddlekit, a free library of React components for shadcn and Tailwind CSS. Page with a live demo: ${site.url}/components/${item.name}/`,
    "## Install", ...(!site.github ? [`${soon.title}. ${soon.text}`] : ["The project needs React, Tailwind CSS 4 and shadcn. If it has no `components.json` file, shadcn isn't set up yet.", `\`\`\`bash\n${addCommand("npm", item.name)}\n\`\`\``, `Adds ${files.map((f) => `\`${f.target}\``).join(", ")}${item.dependencies?.length ? `, and installs ${item.dependencies.join(", ")}` : ""}.`]),
    "## Example", item.docs, `\`\`\`tsx\n${usage.trim()}\n\`\`\``,
    parts.length && "## Parts", ...parts, note.types,
    words.length && `## Words\n\n${wordsIntro(root, words)}\n\n| Word | Default | Values | What it is |\n| --- | --- | --- | --- |\n${wordRows.join("\n")}`,
    note.colors && `## Colours\n\n${note.colors}`, note.keys && `## Keyboard\n\n${note.keys}`,
  ].filter(Boolean).join("\n\n") + "\n";
}
fs.writeFileSync(path.join(root, "public/llms.txt"), `# ${site.name}

> ${site.description}

${site.github
  ? `Components are added with the shadcn command line, which copies their source into the project. There is no package to install. The licence is MIT. React, Tailwind CSS 4 and shadcn are needed.

- [Install guide](${site.url}/install/)
- Skill for coding agents: \`${skillCommand("npm")}\``
  : `The components can't be installed yet. ${soon.title}: ${soon.text.charAt(0).toLowerCase()}${soon.text.slice(1)} There will be no package to install. React, Tailwind CSS 4 and shadcn will be needed.`}

## Components

${list.map((item) => `- [${item.title}](${site.url}/components/${item.name}.md): ${item.description}`).join("\n")}

## Questions

${questions.map(([q, a]) => `### ${q}\n\n${a}`).join("\n\n")}
`);
console.log(`Synced ${items.map((i) => i.name).join(", ")} from ${library}`);
if (waiting.length) console.warn(`Not on the site yet, no demo: ${waiting.map((i) => i.name).join(", ")}`);
