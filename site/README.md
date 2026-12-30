# twiddlekit website

A static Next.js site that shows the twiddlekit components, for https://twiddlekit.dev. It copies them from the library the way `shadcn add` does, so the demos and the code always match what people install.

It uses [bun](https://bun.sh).

```bash
bun install
bun run dev      # work on the site
bun run build    # static site in out/
bun run images   # sharing images and phone icon, from the real components
bun run preview  # the whole site as one page, in out-preview/
```

The library is the folder above. To use another copy, set `TWIDDLEKIT` to its path.

## Add a component

1. Add it to the library's `registry.json`, with an example. Its first category is the kit it appears under.
2. Add its demo in `components/demos/<name>.tsx`, and a line in `components/demos/index.tsx`. Until then the site leaves it out.
3. Add its options to `content/props.ts`.
4. Give its page the title people would search for, in `content/site.ts`.
5. Run `bun run images <name>` and commit the new picture. Set `CHROMIUM` to a browser's path if Chrome is not installed.

The wall, the menus, the sitemap, `llms.txt`, the Markdown version of each page, its prompt for coding agents and its install file in `r/` follow by themselves. A new kit gets its name from its category, or from `content/kits.ts`.

## Install files

The build also writes the whole registry to `/r`: `registry.json` is the list, and each component has a file with its source, such as `r/globe.json`. That is the address shadcn's registry directory needs. Installing from GitHub works without them.

## Hosting

`wrangler.jsonc` and `public/_headers` set it up as static files on Cloudflare Workers. Root directory `site`, build command `bun run build`, deploy command `bunx wrangler deploy`. Until a domain is connected, nobody can open it.

## Launch

1. Make the GitHub repository public, so the install commands work for everyone, and turn on `github` in `content/site.ts`. It shows the commands, the prompt for coding agents, the install guide and the links to GitHub.
2. Turn on `launched` in the same file. It lets search engines in and counts the visits.
3. Connect the domain in Cloudflare.

The live site counts its visits, with the settings under `visits` in `content/site.ts`. The privacy page explains it and has a switch to turn it off.
