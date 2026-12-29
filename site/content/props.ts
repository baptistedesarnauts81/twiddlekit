/** What each part takes. Every part also takes `className` and the props of the element it renders. */
export type Prop = [name: string, type: string, fallback: string, about: string];
export type Part = { part: string; about: string; props?: Prop[] };
export type Notes = { parts: Part[]; types?: string; colors?: string; keys?: string };

export const notes: Record<string, Notes> = {
  globe: {
    parts: [
      { part: "Globe", about: "Holds everything. Drag it to spin it.", props: [["autoRotate", "boolean", "false", "Turns slowly when nobody touches it."]] },
      { part: "Globe.Country", about: "Fills a country with coloured dots. Fade it with an opacity, such as text-visitor/40, to make a heat map.", props: [
        ["code", "string", "required", "Two-letter country code, such as \"FR\"."],
        ["label", "ReactNode", "the country's name", "Shown in the tooltip and read by screen readers."],
        ["focus", "boolean", "false", "Turns the globe to it when it appears."],
      ] },
      { part: "Globe.Pin", about: "Something that just happened. The globe turns to it, then the pin glides down and sends out a ripple.", props: [
        ["lat, lng", "number", "required", "Where it lands."],
        ["label", "ReactNode", "none", "Shown in the tooltip and read by screen readers."],
        ["focus", "boolean", "true", "Turns the globe to it when it appears."],
      ] },
      { part: "Globe.Pulse", about: "A small beating dot, such as someone on your site right now.", props: [
        ["lat, lng", "number", "required", "Where it beats."],
        ["label", "ReactNode", "none", "Shown in the tooltip and read by screen readers."],
        ["focus", "boolean", "false", "Turns the globe to it when it appears."],
      ] },
      { part: "Globe.Tooltip", about: "Shows the label of whatever is under the pointer, or else of the latest pin." },
    ],
    colors: "Countries and pulses use --visitor, pins use --sale. The globe itself takes --globe-sea and --globe-land. To colour one marker, give it a text colour class.",
  },
  "visitor-jar": {
    parts: [
      { part: "VisitorJar", about: "Everyone on your site right now. Pick people up and toss them around.", props: [
        ["visitors", "Visitor[]", "required", "Who is here. Add or remove someone and they arrive or leave."],
        ["exit", "\"close\" | \"balloon\" | \"ufo\" | \"portal\"", "\"close\"", "How people leave."],
        ["group", "boolean", "true", "Joins ten people into one bigger character once there are more than max."],
        ["max", "number", "70, or 200 without group", "The most characters drawn at once."],
        ["total", "number", "visitors.length", "Everyone, when visitors lists only the latest few of a big crowd."],
        ["buyers", "number", "counted from visitors", "How many of the total have bought. Fills the groups with green to that level."],
      ] },
      { part: "VisitorJar.Count", about: "The exact number of people, above the jar.", props: [["children", "ReactNode", "\"here now\"", "The words after the number."]] },
      { part: "VisitorJar.Glass", about: "The outline of the jar. Leave it out to let people pile up at the bottom of your own card." },
      { part: "VisitorJar.Tooltip", about: "Says who is under the pointer.", props: [["children", "(tip) => ReactNode", "name and purchase", "A function that writes your own tooltip."]] },
    ],
    types: "A Visitor is { id: string | number, label?: string, bought?: boolean }. Set bought to true and that person turns green.",
    colors: "People use --visitor and turn to --sale when they buy.",
  },
  "stat-card": {
    parts: [
      { part: "StatCard", about: "Holds the data and the range being shown.", props: [
        ["ranges", "StatRange[]", "required", "One entry for each range, such as today or 7 days."],
        ["defaultRange", "string", "the first range", "Label of the range to start on."],
        ["range", "string", "none", "Set it with onRangeChange to control the range yourself."],
        ["onRangeChange", "(label: string) => void", "none", "Called when someone picks a range."],
      ] },
      { part: "StatCard.Header", about: "A row for the title and the change." },
      { part: "StatCard.Title", about: "The title. It names the day or hour instead while someone slides along the chart." },
      { part: "StatCard.Change", about: "How much the value went up or down." },
      { part: "StatCard.Value", about: "The number, on wheels.", props: [
        ["format", "Intl.NumberFormatOptions", "whole numbers", "Such as { style: \"currency\", currency: \"EUR\" }."],
        ["locale", "string", "\"en-US\"", "How the number is written."],
      ] },
      { part: "StatCard.Chart", about: "The line. Slide along it and the title and value follow. Set its height with className." },
      { part: "StatCard.Footer", about: "Carries the chart's colour on to the bottom of the card." },
      { part: "StatCard.Ranges", about: "One button for each range." },
    ],
    types: "A StatRange is { label: string, value: number, previous: number, against: string, points: { label: string, value: number }[] }. The against text says what previous was, such as \"last week\".",
    colors: "The accent is --stat, which starts as --sale. Change it on one card with className=\"[--stat:var(--visitor)]\".",
  },
  "theme-switch": {
    parts: [
      { part: "ThemeSwitch", about: "A switch for dark mode. Set its size with className, such as size-16. It only draws the switch and tells you what was picked, so it works with next-themes or your own code.", props: [
        ["checked", "boolean", "required", "True in dark mode."],
        ["onCheckedChange", "(dark: boolean) => void", "required", "Called when someone uses the switch. Change the theme here."],
        ["reveal", "boolean", "true", "Sweeps the new theme across the page, like the edge of a shadow. Browsers that can't do this just switch."],
      ] },
    ],
    keys: "It is a standard switch. Tab to it, then press Space or Enter.",
  },
  "post-lift": {
    parts: [
      { part: "PostLift", about: "Compares the days inside a window with a usual day, which is the middle value of all the other days.", props: [
        ["days", "{ label: string, value: number }[]", "required", "One entry for each day. Labels must be unique."],
        ["defaultValue", "[start, end]", "[0, 4]", "The first compared day, and the one after the last. [12, 16] is four days."],
        ["value", "[start, end]", "none", "Set it with onValueChange to control the window yourself."],
        ["onValueChange", "(range) => void", "none", "Called when the window moves to other days."],
        ["threshold", "number", "1.5", "How many times a usual day counts as a real change. A rule of thumb, not a statistical test."],
      ] },
      { part: "PostLift.Dates", about: "The compared days, in words." },
      { part: "PostLift.Value", about: "The daily average inside the window.", props: [["children", "ReactNode", "\"a day\"", "The words after the number."]] },
      { part: "PostLift.Summary", about: "What a usual day looks like, and whether the window beats it." },
      { part: "PostLift.Chart", about: "Holds the bars, window, usual line and badge, in any order." },
      { part: "PostLift.Bars", about: "One bar for each day." },
      { part: "PostLift.Usual", about: "A dashed line at the height of a usual day." },
      { part: "PostLift.Window", about: "The window. Drag it to compare other days, or pull an edge to resize it." },
      { part: "PostLift.Badge", about: "A tag above the window with how many times a usual day it is.", props: [["children", "ReactNode", "\"usual\"", "The word after the number."]] },
      { part: "PostLift.Axis", about: "The first and last day, below the chart." },
    ],
    colors: "The window and its bars use --visitor. The badge turns to --sale above usual, and to --destructive below.",
    keys: "Tab to the window or one of its edges, then use the left and right arrow keys.",
  },
};
