/** Whether the GitHub repository is public. Until then the site has no links to it, and says "Coming soon" where the install commands go. */
const github = true;

export const site = {
  name: "twiddlekit",
  url: "https://twiddlekit.dev",
  repo: "baptistedesarnauts81/twiddlekit",
  title: "twiddlekit: playful UI components for React and shadcn",
  description: `Free, playful UI components for React, Tailwind CSS and shadcn. Try each one live${github ? ", then copy its source into your project with one command." : ". The command to add them to your project is coming soon."}`,
  /** Turn on for the launch. Until then search engines are asked to stay away, and visits are not counted. */
  launched: true,
  github,
  /** Counts visits to the live site. Use your own id, or take this out, if you host a copy. */
  visits: { src: "https://storepin.me/script.js", id: "144b7417-4763-413f-9af2-bc539182ac98", cookie: "_lc_sid" },
};

/** Every command people can copy, for each package manager. */
export const managers = ["npm", "pnpm", "yarn", "bun"] as const;
export type Manager = (typeof managers)[number];
const run: Record<Manager, string> = { npm: "npx", pnpm: "pnpm dlx", yarn: "yarn dlx", bun: "bunx --bun" };
export const shadcn = (manager: Manager, args: string) => `${run[manager]} shadcn@latest ${args}`;
/** The short name is in shadcn's registry directory, which sends it to /r on this site. Installs can be counted there, and not on GitHub. */
export const shortName = (name: string) => `@${site.name}/${name}`;
export const addCommand = (manager: Manager, name: string) => shadcn(manager, `add ${shortName(name)}`);
/** Teaches a coding agent the whole library. The skill is in the repository's skills folder. */
export const skillCommand = (manager: Manager) => `${manager === "bun" ? "bunx" : run[manager]} skills add ${site.repo}`;

/** What people give their coding agent. The command has its own place in the middle, because the page shows it there. */
export function promptFor(manager: Manager, item: { name: string; title: string }) {
  const before = [
    `Add the ${item.title.toLowerCase()} from ${site.name} to this project.`,
    `Read its guide first: ${site.url}/components/${item.name}.md`,
    "Then run:",
  ];
  const after = [
    "If there is no components.json file, ask me before you set up shadcn.",
    "Put it where it fits best and use the project's own data. If you're not sure where it goes, ask me.",
  ];
  return { before, after, text: [...before, addCommand(manager, item.name), ...after].join("\n") };
}
/** Apps that open with a prompt filled in. Nothing is sent until the person presses Enter. Grok Build kept the links it had as Cursor. */
export const agents: [name: string, note: string, link: string][] = [
  ["Claude Code", "Opens the Claude desktop app", "claude://code/new?q="],
  ["Codex", "Opens the Codex app", "codex://new?prompt="],
  ["Grok Build", "Opens Grok Build, formerly Cursor", "cursor://anysphere.cursor-deeplink/prompt?text="],
];

/** What stands in for the commands until people can use them. */
export const soon = { title: "Coming soon", text: "One command will copy the source into your project." };

/** The words people search for. A component without an entry gets a title made from its name. */
const titles: Record<string, string> = {
  globe: "Animated globe component for React",
  "visitor-jar": "Live visitor counter component for React",
  "stat-card": "Animated stat card component for React",
  "post-lift": "Before and after bar chart component for React",
  funnel: "Funnel chart component for React",
  "traffic-river": "Traffic sources flow chart for React",
  "theme-switch": "Animated dark mode switch for React",
  "promo-ticket": "Tear-off coupon component for React",
  "pricing-switch": "Monthly and yearly pricing switch for React",
  "waitlist-field": "Animated waitlist form component for React",
  "testimonial-pile": "Testimonial card stack component for React",
  "goal-bar": "Animated goal progress bar for React",
  "streak-calendar": "Streak calendar heatmap component for React",
  "flip-dots": "Flip-dot display component for React",
  "trophy-shelf": "Achievement badges component for React",
  "string-slider": "Animated range slider component for React",
  "number-stepper": "Number input with stepper buttons for React",
  "hold-to-confirm": "Hold to confirm button for React",
  "before-after": "Before and after image slider for React",
  "polite-logos": "Interactive logo cloud component for React",
  "setup-checklist": "Onboarding checklist component for React",
  "step-form": "Multi-step form component for React",
  spotlight: "Product tour component for React",
  "welcome-guide": "Animated login form character for React",
  "empty-state": "Animated empty state component for React",
  "invite-boat": "Invite team members form for React",
  "flow-tabs": "Animated tabs component for React",
  "toast-stack": "Stacked toast notifications for React",
  "undo-shredder": "Delete animation with undo for React",
  "date-picker": "Date range picker component for React",
  "notification-bell": "Notification bell dropdown for React",
  "upload-pocket": "File upload dropzone component for React",
  "cable-car": "File upload progress component for React",
  "address-fix": "404 page with URL suggestions for React",
  "link-mender": "404 page with a broken link report for React",
  porthole: "Interactive 404 page component for React",
  "fetch-dog": "Animated 404 page with a dog for React",
  "fanfold-invoices": "Billing history component for React",
  "team-chairs": "Team seat picker component for React",
  "usage-runway": "Usage forecast chart component for React",
  "plan-telescope": "Pricing plan picker component for React",
  "code-field": "One-time code (OTP) input for React",
  "mood-line": "Feedback rating component for React",
  "priority-string": "Drag and drop priority list for React",
  "approval-punch": "AI agent approval component for React",
  "source-threads": "AI citations component for React",
  "command-palette": "Command palette (⌘K) component for React",
};
export const titleOf = (item: { name: string; title: string }) => titles[item.name] ?? `${item.title} component for React`;
export const summaryOf = (item: { description: string }) => `${item.description} Free React component for shadcn and Tailwind CSS.`;

export const questions: [question: string, answer: string][] = [
  ["What lands in my project?", "The source files, in your own components folder, plus Motion for the animation. There is no twiddlekit package to keep up to date."],
  ["Can I use them in paid products?", "Yes. They have the MIT licence, so you can use and change them anywhere, as long as you keep the copyright notice."],
  ["Do I need shadcn?", "You need a React project set up with shadcn and Tailwind CSS 4. The components then follow your theme, in light and dark."],
  ["Can I use them in server components?", "Yes. Use the plain names there, such as GlobeCountry instead of Globe.Country. They are the same parts."],
  ["What if someone prefers less motion?", "Every component respects the reduced motion setting of their device."],
];
