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

The wall, the menus, the sitemap, the suggestions on the 404 page, `llms.txt`, the Markdown version of each page, its prompt for coding agents and its install file in `r/` follow by themselves. A new kit gets its name from its category, or from `content/kits.ts`.

When you add a page that isn't a component, add it to `content/pages.ts` too, so the 404 page can suggest it.

## Install files

The build also writes the whole registry to `/r`: `registry.json` is the list, and each component has a file with its source, such as `r/globe.json`. shadcn's registry directory sends `@twiddlekit/globe` to that address, and the commands on the site use this short name. So these files must stay where they are. Installing from GitHub works without them.

## Copies and installs

The live site counts how often each component is copied and installed. A small script in `worker/` does it on Cloudflare: it runs for `/r` and for the counter, and everything else stays plain files. It keeps one number per component and day, and nothing about who it was. If the counter fails, the install still works.

- A copy is a press on a copy button, or on a link that opens the prompt in an app. Someone who turned the counting off on the privacy page isn't counted.
- An install is a download by shadcn's command line from twiddlekit.dev. The same computer counts once in ten minutes for each component. It also counts when someone only looks with `view` or `--dry-run`. Installs from GitHub are not counted.

To read the numbers, add a secret named `COUNTS_PASSWORD` to the Worker in Cloudflare, under Settings, Variables and Secrets. Use a long random one, because nothing limits how often someone can guess. Then open `/counts` and give it as the password, with any name. Without that secret the page doesn't exist.

On Cloudflare's free plan, the script can run 100,000 times a day. After that, `/r` answers with an error until midnight UTC, and only installs from GitHub work. The pages of the site aren't affected.

To try it on your computer, run `bun run build` and then `bunx wrangler dev`, with `COUNTS_PASSWORD=...` in a file named `.dev.vars`.

## Hosting

`wrangler.jsonc` and `public/_headers` set it up on Cloudflare Workers. Root directory `site`, build command `bun run build`, deploy command `bunx wrangler deploy`. Until a domain is connected, nobody can open it.

## Launch

1. Make the GitHub repository public, so the install commands work for everyone, and turn on `github` in `content/site.ts`. It shows the commands, the prompt for coding agents, the install guide and the links to GitHub.
2. Turn on `launched` in the same file. It lets search engines in and counts the visits.
3. Connect the domain in Cloudflare.

The live site counts its visits, with the settings under `visits` in `content/site.ts`. The privacy page explains it and has a switch to turn it off.
