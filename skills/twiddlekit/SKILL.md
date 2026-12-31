---
name: twiddlekit
description: Adds and adapts twiddlekit components, playful animated UI for React, Tailwind CSS 4 and shadcn. Use it when someone names twiddlekit or links to twiddlekit.dev, and when they want an animated or more playful version of something it covers, such as a globe, stat card, pricing switch, waitlist form, testimonials, logo cloud, before and after slider, tabs, toasts, date picker, notification bell, one-time code input, feedback form, sortable priority list, file upload, upload progress, invoice list, team seat picker, usage limit chart, plan picker, onboarding checklist, empty state, team invite form, 404 page, broken link report, product tour, AI agent approval, AI citations and sources, goal bar, streak calendar, achievement badges or dark mode switch.
---

# twiddlekit

Free React components that are copied into the project as source files. There is no twiddlekit package to install or import.

## Find the right component

- https://twiddlekit.dev/llms.txt lists every component, with a line on what each one does.
- https://twiddlekit.dev/components/NAME.md is the guide to one component: a full example, every part and every prop. Read it before you write any code, because the parts and props are specific to each component.

If you can't open web pages, `npx shadcn@latest view baptistedesarnauts81/twiddlekit/NAME` prints the source instead.

## Add it

1. Look for `components.json`. Without it, shadcn isn't set up yet. Ask before you run `npx shadcn@latest init`, because it changes the project's CSS file and fonts. The project needs React and Tailwind CSS 4.
2. Look in the project's `ui` folder. If the component is already there, use that copy. Never add it again with `--overwrite`, because the person may have changed it.
3. Run the command with the project's own package manager (`npx`, `pnpm dlx`, `yarn dlx` or `bunx --bun`):

   ```bash
   npx shadcn@latest add https://twiddlekit.dev/r/NAME.json
   ```

   It copies the source, installs Motion if it is missing, and adds the colours the component needs to the CSS file. Two components can share a file, so "Skipped 1 file" is normal.

## Use it

- Start from the example in the guide. Leave out the parts you don't need, and change their order if it helps.
- The dotted names, such as `Globe.Country`, need a client component. In a Next.js server component, use the plain names, such as `GlobeCountry`. They are the same parts.
- Replace the sample data with the project's own. If there is none yet, keep the sample and say so.
- Style a part with `className` first, then the elements inside it with `classNames`. If that isn't enough, edit the source, because it belongs to the project now.
- Every word a component writes, also for screen readers, can be changed with `labels` on its root, such as `labels={{ remaining: "{left} to go" }}`. The guide lists them under "Words". If the project isn't in English, translate all of them and set `locale`. In a server component, use text and not functions.
- Colours follow the shadcn theme. `--visitor` (blue) and `--sale` (green) are added next to it, and can point at the project's own colours.
- Don't wrap a component in more animation. It already moves, and it respects the "reduce motion" setting.

## Check it

Run the project's type check. If you can open the page, look at it in light and dark mode and at the width of a phone.
