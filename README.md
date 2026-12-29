# twiddlekit

Playful UI components for React, made to be twiddled with. Minimal to look at, fun to touch.

There is no package to install. One command puts the source in your project, and it is yours to change. You need [shadcn](https://ui.shadcn.com) with Tailwind CSS v4. The command also installs [Motion](https://motion.dev).

```bash
npx shadcn@latest add baptistedesarnauts81/twiddlekit/globe
```

| Component | What it does |
| --- | --- |
| `globe` | Turns to each new sale and sets down a pin. Fills countries, shows live visitors. |
| `visitor-jar` | Everyone on your site right now, as characters you can pick up and toss around. |
| `stat-card` | A number on wheels, with a chart you can slide along. |
| `post-lift` | Slide a window over the days after a post to see whether it worked. |
| `theme-switch` | A sun that goes into eclipse when you turn on dark mode, while a shadow crosses the page. |

## Put the parts together

Most components are a set of small parts. Leave out the ones you don't need, change their order, and style each with `className`.

```tsx
import { Globe } from "@/components/ui/globe";

<Globe autoRotate>
  <Globe.Country code="FR" className="text-visitor/60" label="France, 188 visitors" />
  <Globe.Pulse lat={51.5} lng={-0.1} />
  <Globe.Pin lat={45.5} lng={-73.6} label="$29 from Montréal" />
  <Globe.Tooltip />
</Globe>
```

| Component | Parts |
| --- | --- |
| `Globe` | `Country`, `Pin`, `Pulse`, `Tooltip` |
| `VisitorJar` | `Count`, `Glass`, `Tooltip` |
| `StatCard` | `Header`, `Title`, `Change`, `Value`, `Chart`, `Footer`, `Ranges` |
| `PostLift` | `Dates`, `Value`, `Summary`, `Chart`, `Bars`, `Usual`, `Window`, `Badge`, `Axis` |

There is a full example of each in [`registry/default/examples`](registry/default/examples).

### In a Next.js server component

The dotted names only work in client components. In a server component, use the plain names, which are the same parts:

```tsx
import { Globe, GlobeCountry, GlobeTooltip } from "@/components/ui/globe";
```

## Colours

Everything follows your shadcn theme, in light and dark mode. Two colours are added to your CSS file: `--visitor` (blue) and `--sale` (green). Change them there, or point them at your own:

```css
:root {
  --visitor: var(--chart-1);
}
```

## Good to know

- All components respect the "reduce motion" setting.
- The globe's map is made from [Natural Earth](https://www.naturalearthdata.com), which is in the public domain. No map or image file is loaded.

## Working on the components

This repository uses [bun](https://bun.sh).

```bash
bun install
bun run check    # types and registry.json
bun run preview  # builds the preview page into out/site
```

The website is in [`site`](site), and shows these same files. Its README says how to add a new component to it.

## Licence

[MIT](LICENSE). Use the components anywhere, including in paid products, as long as you keep the copyright notice.
