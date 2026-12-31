"use client";

import * as React from "react";

export type DemoProps = { /** Show buttons to try the options. */ controls?: boolean };
type Entry = {
  /** Loaded on its own, so a page only carries the components it shows. */
  Demo: React.ComponentType<DemoProps>;
  load: () => Promise<unknown>;
  /** What to do with it, in one short line. */
  hint: string;
  /** Classes for the space the wall keeps free until the demo has loaded, so nothing moves when it arrives. */
  room?: string;
  /** The same for its own page, when more buttons make it taller there. */
  pageRoom?: string;
  /** Gets the wider place in its row on the wall. */
  wide?: boolean;
};

/**
 * A demo that is loaded on its own. Once `load` is done it shows at once, without the empty moment of a lazy component,
 * so the wall can swap in demos in the middle of a transition.
 */
function later(get: () => Promise<{ default: React.ComponentType<DemoProps> }>) {
  let ready: React.ComponentType<DemoProps> | undefined;
  const load = () => get().then((file) => { ready = file.default; return file; });
  const Lazy = React.lazy(load);
  function Demo(props: DemoProps) {
    const [Shown] = React.useState(() => ready ?? Lazy); // stays the same for as long as the demo is on the page
    return <Shown {...props} />;
  }
  return { Demo, load };
}

export const demos: Record<string, Entry> = {
  globe: { ...later(() => import("./globe")), hint: "Drag it to spin it, or point at a country.", room: "aspect-square max-w-[540px]" },
  "visitor-jar": { ...later(() => import("./visitor-jar")), hint: "Pick someone up and toss them.", room: "h-[420px]" },
  "stat-card": { ...later(() => import("./stat-card")), hint: "Switch the range, or slide along the line.", room: "h-[310px]" },
  "post-lift": { ...later(() => import("./post-lift")), hint: "Slide the window, or pull an edge.", room: "h-[405px]" },
  funnel: { ...later(() => import("./funnel")), hint: "Pull a grip to see what you would gain.", room: "h-[590px]" },
  "traffic-river": { ...later(() => import("./traffic-river")), hint: "Rest your pointer on the water to part it.", room: "h-[518px]" },
  "theme-switch": { ...later(() => import("./theme-switch")), hint: "Tap it, or pull it sideways. It changes this site too.", room: "h-40 sm:h-56" },
  "promo-ticket": { ...later(() => import("./promo-ticket")), hint: "Tear off the stub, then drop it on the field.", room: "h-[400px]" },
  "pricing-switch": { ...later(() => import("./pricing-switch")), hint: "Click the switch or drag it, and watch the months.", room: "h-[215px]" },
  "waitlist-field": { ...later(() => import("./waitlist-field")), hint: "Type any email and join. Nothing is sent.", room: "h-[116px]" },
  "testimonial-pile": { ...later(() => import("./testimonial-pile")), hint: "Pull the pile open, then point at a card.", room: "h-[264px]" },
  "before-after": { ...later(() => import("./before-after")), hint: "Pull the curtain across, fast or slowly.", room: "max-w-[720px] pb-[68px] before:block before:pt-[75%]", wide: true },
  "polite-logos": { ...later(() => import("./polite-logos")), hint: "Run your pointer through them, and they step aside.", room: "h-[308px] min-[576px]:h-[240px] md:h-[172px] lg:h-[308px]", pageRoom: "h-[432px] min-[600px]:h-[308px]", wide: true },
  "goal-bar": { ...later(() => import("./goal-bar")), hint: "Add a few sales quickly, and watch the drops.", room: "h-[354px]" },
  "streak-calendar": { ...later(() => import("./streak-calendar")), hint: "Pick what to count, then slide along the year.", room: "h-[424px] sm:h-[325px]", wide: true },
  "flip-dots": { ...later(() => import("./flip-dots")), hint: "Brush over the discs, or add a few followers.", room: "h-[242px] sm:h-[267px]" },
  "trophy-shelf": { ...later(() => import("./trophy-shelf")), hint: "Earn the next one, or roll them along the shelf.", room: "h-[672px] min-[332px]:h-[502px]", pageRoom: "h-[740px] min-[332px]:h-[570px]" },
  "string-slider": { ...later(() => import("./string-slider")), hint: "Drag the bead, or pluck the string.", room: "h-[218px]" },
  "number-stepper": { ...later(() => import("./number-stepper")), hint: "Circle the plus to wind it up, hold it, or roll a digit.", room: "h-[206px]" },
  "hold-to-confirm": { ...later(() => import("./hold-to-confirm")), hint: "Press and hold. Nothing is sent, paid or deleted.", room: "h-[192px]" },
  "setup-checklist": { ...later(() => import("./setup-checklist")), hint: "Finish a step to fold it away. Press it to get it back.", room: "h-[432px]" },
  "step-form": { ...later(() => import("./step-form")), hint: "Answer, and the line stretches. Nothing is sent.", room: "h-[353px]" },
  spotlight: { ...later(() => import("./spotlight")), hint: "Take the tour. The right arrow key goes on, and Escape skips it.", room: "h-[399px]" },
  "welcome-guide": { ...later(() => import("./welcome-guide")), hint: "Type a password and see if it behaves. Nothing is sent.", room: "h-[321px]" },
  "empty-state": { ...later(() => import("./empty-state")), hint: "Watch it look around, then press the button.", room: "h-[320px]", pageRoom: "h-[388px]" },
  "invite-boat": { ...later(() => import("./invite-boat")), hint: "Invite any made-up email. Nothing is sent.", room: "h-[494px] min-[344px]:h-[442px] min-[361px]:h-[418px]", pageRoom: "h-[562px] min-[344px]:h-[510px] min-[361px]:h-[486px]" },
  "flow-tabs": { ...later(() => import("./flow-tabs")), hint: "Pick a tab, or slide the drop there.", room: "h-[196px]" },
  "toast-stack": { ...later(() => import("./toast-stack")), hint: "Send a few, then flick them away or point at the pile.", room: "h-[380px]" },
  "undo-shredder": { ...later(() => import("./undo-shredder")), hint: "Drag a letter into the slot, then pull it back out.", room: "h-[424px]" },
  "date-picker": { ...later(() => import("./date-picker")), hint: "Pull an end of the range, or slide to another month.", room: "h-[430px]", pageRoom: "h-[498px]" },
  "notification-bell": { ...later(() => import("./notification-bell")), hint: "Ring it with a few more, then open it.", room: "h-[436px]", pageRoom: "h-[488px] min-[354px]:h-[436px]" },
  "upload-pocket": { ...later(() => import("./upload-pocket")), hint: "Drag a file into the pocket, or add your own. Nothing is sent.", room: "h-[446px]", pageRoom: "h-[630px]" },
  "cable-car": { ...later(() => import("./cable-car")), hint: "Pause it, or lose the connection. Nothing is sent.", room: "h-[516px] min-[356px]:h-[464px]", pageRoom: "h-[584px] min-[356px]:h-[532px]" },
  "address-fix": { ...later(() => import("./address-fix")), hint: "Point at a page and the address is put right. You can type in it too.", room: "h-[clamp(376px,225px+45.6vw,448px)]", pageRoom: "h-[clamp(444px,293px+45.6vw,516px)]" },
  "link-mender": { ...later(() => import("./link-mender")), hint: "Pull the ring until both halves meet. Nothing is sent.", room: "h-[max(307px,225px+24.1vw)] min-[494px]:h-[319px]", pageRoom: "h-[max(367px,285px+24.1vw)] min-[494px]:h-[379px]" },
  porthole: { ...later(() => import("./porthole")), hint: "Look around in the hole, then press it to go through.", room: "h-[min(76px+43.7vw,314px)]" },
  "fetch-dog": { ...later(() => import("./fetch-dog")), hint: "Throw the ball to either side. It is after your page.", room: "h-[clamp(322px,125px+42.5vw,356px)] lg:h-[clamp(322px,118px+17.8vw,352px)]", pageRoom: "h-[clamp(322px,125px+42.5vw,356px)]" },
  "fanfold-invoices": { ...later(() => import("./fanfold-invoices")), hint: "Scroll or pull the paper up, then press a month.", room: "h-[460px]" },
  "team-chairs": { ...later(() => import("./team-chairs")), hint: "Pull the end of the table, or hold plus.", room: "h-[448px]" },
  "usage-runway": { ...later(() => import("./usage-runway")), hint: "Pull the end of the blue days, or press a day.", room: "h-[480px] min-[360px]:h-[496px] min-[374px]:h-[472px]" },
  "plan-telescope": { ...later(() => import("./plan-telescope")), hint: "Pull it to the side, or tap what you need.", room: "h-[594px] min-[360px]:h-[610px] pointer-coarse:h-[702px] min-[360px]:pointer-coarse:h-[718px]", pageRoom: "h-[658px] min-[360px]:h-[674px] pointer-coarse:h-[766px] min-[360px]:pointer-coarse:h-[782px]" },
  "code-field": { ...later(() => import("./code-field")), hint: "Type a wrong code first, then the right one. The discs turn by hand too.", room: "h-[276px]" },
  "mood-line": { ...later(() => import("./mood-line")), hint: "Take the line anywhere and bend it, then send it.", room: "h-[400px]" },
  "priority-string": { ...later(() => import("./priority-string")), hint: "Slide the knot, drag a line, or press a bead.", room: "h-[436px]" },
  "approval-punch": { ...later(() => import("./approval-punch")), hint: "Punch the choice you mean, or push the slip back up.", room: "h-[368px] max-[429px]:h-[436px] max-[339px]:h-[460px]", pageRoom: "h-[432px] max-[429px]:h-[500px] max-[339px]:h-[524px]" },
  "source-threads": { ...later(() => import("./source-threads")), hint: "Pull a small tag to see where the words come from.", room: "h-[350px] max-[411px]:h-[404px] max-[350px]:h-[434px] max-[330px]:h-[464px]", pageRoom: "h-[414px] max-[411px]:h-[468px] max-[350px]:h-[498px] max-[330px]:h-[528px]" },
  "command-palette": { ...later(() => import("./command-palette")), hint: "Press these keys, then start typing. The ones on your keyboard search this site.", room: "h-[214px]" },
};
