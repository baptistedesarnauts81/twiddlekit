# twiddlekit

Playful UI components for React, made to be twiddled with. Minimal to look at, fun to touch.

There is no package to install. One command puts the source in your project, and it is yours to change. You need [shadcn](https://ui.shadcn.com) with Tailwind CSS v4. The command also installs [Motion](https://motion.dev).

```bash
npx shadcn@latest add https://twiddlekit.dev/r/globe.json
```

The site counts how often each component is installed, and nothing about who installs it. `npx shadcn@latest add baptistedesarnauts81/twiddlekit/globe` does the same from GitHub, without counting.

| Component | What it does |
| --- | --- |
| `globe` | Turns to each new sale and marks it with a beam of light. Fills countries, shows live visitors. |
| `visitor-jar` | Everyone on your site right now, as characters you can pick up and toss around. |
| `stat-card` | A number on wheels, with a chart you can slide along. |
| `post-lift` | Slide a window over the days after a post to see whether it worked. |
| `funnel` | A funnel that pours. People who leave sink away under each step, and grips show what you would gain. |
| `traffic-river` | Each traffic source is a stream, and they join into one river as wide as your traffic. |
| `goal-bar` | A goal that fills with liquid. Each gain hangs as a drop with its amount, then falls in. |
| `streak-calendar` | A year of days that ripples out from the one you point at. |
| `flip-dots` | Numbers and words on discs that turn over, like an old departures board. |
| `trophy-shelf` | Badges that drop in, press the shelf down a little and roll up to the others. |
| `string-slider` | A slider on a taut string that you can pluck. |
| `theme-switch` | A sun that goes into eclipse when you turn on dark mode. Pull it sideways to drag the night across the page. |
| `promo-ticket` | A ticket with a stub you tear off. Drop it on a field and it turns into the code. |
| `pricing-switch` | A dot for each month. Go yearly and they fill up, with the free months in green. |
| `waitlist-field` | An email field that folds into a ticket with your place in line. |
| `testimonial-pile` | A loose pile of quotes you pull open by hand, where faces turn to the card you point at. |
| `before-after` | Two pictures and a soft curtain between them. The old one gathers in the folds as you pull. |
| `polite-logos` | Customer logos that drift by and step aside for the pointer. |
| `setup-checklist` | Finished steps fold up like paper and are filed in the progress row. |
| `step-form` | One question at a time, with an elastic line that stretches as you answer. |
| `spotlight` | A tour of the page, led by a soft pool of light. |
| `welcome-guide` | A character that watches your form, and closes its eyes for passwords. Mostly. |
| `flow-tabs` | Tabs with a highlight that flows like a drop of liquid. You can slide it too. |
| `toast-stack` | Notifications that settle on each other like paper. Flick them away or spread them out. |
| `number-stepper` | A number you wind up like a crank, by circling the plus. Hold it to go faster, or roll a digit. |
| `hold-to-confirm` | A button that fills with liquid while you hold it. The words float on the surface. |
| `undo-shredder` | Deletes things by shredding them. The strips fall one by one as the time to undo runs out. |
| `upload-pocket` | Drop files on a stitched pocket. Its dashed outline is a seam that opens for them, and is sewn shut as they upload. |
| `cable-car` | Upload status on a cable. Each file rides up in a cabin, big ones make it sag, and a failed one rolls back down. |
| `address-fix` | A 404 page with a spellcheck for the address. Point at a page and it is pulled straight, until 404 reads 200. |
| `link-mender` | A 404 page where the broken link hangs by a thread. Pull the halves together, and you hear which link to repair. |
| `porthole` | A 404 whose zero is a hole with your own pages behind it. Look around in it, then go through. |
| `fetch-dog` | A 404 page with a balloon dog. Throw the ball, and it comes back with the page closest to the address. |
| `approval-punch` | An AI agent asks before it acts. Punch its slip to allow it, or push it back into the slot. |
| `source-threads` | Sentences sewn to their sources. Pull a small tag, and the source hangs on the thread. |
| `command-palette` | Search and actions on ⌘K. The key unfolds into the palette, and folds back when it closes. |
| `date-picker` | Months slide under your finger, and a range is an elastic you pull. |
| `notification-bell` | The unread number is the clapper. The number drops and pulls the list out of the bell like a cloth, then stays as the first unread dot. |
| `empty-state` | A ball of wool searches the empty page, then points at your first action with its thread. |
| `invite-boat` | Everyone you invite hops into a boat, which lies a little lower with each of them. |
| `fanfold-invoices` | Past invoices on one long strip of folded paper. Pull it up and the months unfold from the pile. |
| `team-chairs` | Seats for a team, as chairs around a table. Pull the table longer and more of them come up to it. |
| `usage-runway` | What is left of a plan, spread over the days to come. Pull its end to make it last longer. |
| `plan-telescope` | Plans as a telescope. Pull it out for a bigger one, or tap the features you need and it comes out just far enough. |
| `code-field` | A one-time code behind two doors. Each digit turns a disc that holds them shut, and the right code lines them all up. |
| `mood-line` | Feedback with one line. Bend it into a smile or a frown, and it folds into a tick once it is sent. |
| `priority-string` | A priority list on a string. Slide the knot to say how far you get, and what no longer fits changes colour. |

## With your coding agent

Each component's page on [twiddlekit.dev](https://twiddlekit.dev/components/) has a prompt to copy into Claude Code, Codex or any other coding agent. If you use more than one component, add the skill, and your agent knows how to find, add and adapt them all:

```bash
npx skills add baptistedesarnauts81/twiddlekit
```

It is one short file, [`skills/twiddlekit/SKILL.md`](skills/twiddlekit/SKILL.md).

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
| `Funnel` | `Title`, `Value`, `Note`, `Flow`, `Stream`, `Steps`, `WhatIf` |
| `TrafficRiver` | `Title`, `Value`, `Note`, `Map`, `Water`, `Sources` |
| `GoalBar` | `Tank`, `Title`, `Mark`, `Footer`, `Value`, `Remaining` |
| `StreakCalendar` | `Header`, `Title`, `Total`, `Count`, `Detail`, `Grid` |
| `FlipDots` | `Header`, `Title`, `Board`, `Number`, `Text`, `Progress` |
| `TrophyShelf` | `Header`, `Title`, `Shelves`, `Badge`, `Detail` |
| `StringSlider` | `Label`, `Value`, `String` |
| `PromoTicket` | `Body`, `Stub`, `Code`, `Field` |
| `PricingSwitch` | `Toggle`, `Price`, `Note`, `When` |
| `WaitlistField` | `Paper`, `Input`, `Button`, `Ticket`, `Place`, `Note`, `Reset` |
| `TestimonialPile` | `Cards`, `Card`, `Quote`, `Author`, `Controls`, `Previous`, `Next`, `Spread` |
| `BeforeAfter` | `Before`, `After`, `Label`, `Grip` |
| `PoliteLogos` | `Logo` |
| `SetupChecklist` | `Header`, `Title`, `Count`, `Progress`, `Card`, `Step`, `Complete`, `Done`, `Next` |
| `StepForm` | `Progress`, `Steps`, `Step`, `Question`, `Hint`, `Input`, `Choices`, `Done`, `Footer`, `Back`, `Next` |
| `Spotlight` | `Light`, `Tip`, `Text`, `Footer`, `Count`, `Skip`, `Back`, `Next` |
| `WelcomeGuide` | `Character` |
| `FlowTabs` | `List`, `Tab`, `Panels`, `Panel` |
| `ToastStack` | `Icon`, `Title`, `Description`, `Action`, `Close` |
| `NumberStepper` | `Label`, `Field`, `Decrease`, `Value`, `Increase` |
| `HoldToConfirm` | `Label`, `Done` |
| `UndoShredder` | `List`, `Sheet`, `Button`, `Slot`, `Undo` |
| `UploadPocket` | `Files`, `Front`, `Title`, `Description`, `Browse`, `Peek` |
| `CableCar` | `Line`, `Title`, `Time`, `Pause`, `List` |
| `AddressFix` | `Status`, `Field`, `Matches` |
| `LinkMender` | `Source`, `Link`, `Note`, `Button` |
| `Porthole` | `Code`, `Pages` |
| `FetchDog` | `Yard`, `Page`, `Button` |
| `ApprovalPunch` | `Slip`, `Title`, `Detail`, `Choices`, `Choice`, `Result` |
| `SourceThreads` | `Claim`, `Tag`, `List` |
| `CommandPalette` | `Trigger`, `Key`, `Panel`, `Input`, `List`, `Group`, `Item`, `Name`, `Empty`, `Preview`, `Footer` |
| `DatePicker` | `Header`, `Title`, `Previous`, `Next`, `Months`, `Footer`, `Value`, `Length` |
| `NotificationBell` | `Button`, `Panel`, `Header`, `Title`, `Action`, `List`, `Item` |
| `EmptyState` | `Title`, `Description`, `Floor`, `Action` |
| `InviteBoat` | `Header`, `Title`, `Count`, `Form`, `Input`, `Button`, `Note`, `Water`, `Tooltip` |
| `FanfoldInvoices` | `Header`, `Title`, `Count`, `Paper` |
| `TeamChairs` | `Count`, `Price`, `Each`, `Table`, `Footer`, `Remove`, `Note`, `Add` |
| `UsageRunway` | `Header`, `Title`, `Left`, `Pace`, `Note`, `Chart`, `Action` |
| `PlanTelescope` | `Price`, `Note`, `Tube`, `Features`, `Action` |
| `CodeField` | `Label`, `Lock`, `Behind`, `Note`, `Resend` |
| `MoodLine` | `Question`, `Line`, `Word`, `Note`, `Comment`, `Send` |
| `PriorityString` | `Header`, `List`, `Note` |

There is a full example of each in [`registry/default/examples`](registry/default/examples).

### Change the words and the looks

Every word a component writes by itself can be changed, also the ones only screen readers read. Pass the ones you want to change as `labels`, and the rest stay as they are. What is in braces gets filled in, and a function works too, for plurals:

```tsx
<GoalBar
  value={6480} goal={10000} locale="fr-CA"
  labels={{ reached: "Objectif atteint", remaining: ({ left, count }) => `Il reste ${left} ${count > 1 ? "ventes" : "vente"}` }}
>
  <GoalBar.Tank className="h-64 rounded-xl" classNames={{ liquid: "bg-emerald-600", amount: "text-lg" }}>
    …
  </GoalBar.Tank>
</GoalBar>
```

`className` goes on the part itself, and `classNames` on the elements inside it. Both come after the component's own classes, so yours win. Numbers follow `locale` and `format`. Each component's page on [twiddlekit.dev](https://twiddlekit.dev/components/) lists all its words and class names.

### In a Next.js server component

The dotted names only work in client components. In a server component, use the plain names, which are the same parts, and write `labels` as text, because a server component can't pass functions:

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

The tickets have their own colours, `--ticket` and `--ticket-ink`. Set them on the component, for example with `className="[--ticket:var(--primary)] [--ticket-ink:var(--primary-foreground)]"`.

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
