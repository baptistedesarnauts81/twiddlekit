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
  "tear-ticket": {
    parts: [
      { part: "TearTicket", about: "The ticket. It bends like paper, and stays half torn if you stop.", props: [
        ["defaultTorn", "boolean", "false", "Starts with the stub already off."],
        ["torn", "boolean", "none", "Set it with onTornChange to control it yourself, for example to put the stub back."],
        ["onTornChange", "(torn: boolean) => void", "none", "Called when the stub comes off."],
      ] },
      { part: "TearTicket.Body", about: "The part that stays. Put anything in it." },
      { part: "TearTicket.Stub", about: "The part you tear off, from whichever side you pull. Keep what is on it to text and pictures, because it is drawn once for each strip of paper.", props: [
        ["back", "ReactNode", "none", "What is on the other side. The stub turns over once it is off."],
        ["label", "string", "\"Tear off the stub\"", "Read out by screen readers."],
      ] },
      { part: "TearTicket.Code", about: "A code with a button to copy it. Made for the back of the stub.", props: [
        ["value", "string", "required", "The code."],
        ["labels", "[string, string]", "[\"Copy\", \"Copied\"]", "Words on the button, before and after copying."],
      ] },
    ],
    colors: "The paper is --ticket and what is on it --ticket-ink. Change both with className, such as \"[--ticket:var(--primary)] [--ticket-ink:var(--primary-foreground)]\".",
    keys: "Tab to the stub and press Enter to tear it off.",
  },
  "pricing-switch": {
    parts: [
      { part: "PricingSwitch", about: "Holds the period. Put the switch and any number of prices inside, in any layout.", props: [
        ["monthsFree", "number", "2", "How many of the twelve months a yearly plan gives away."],
        ["defaultPeriod", "\"monthly\" | \"yearly\"", "\"monthly\"", "The period to start on."],
        ["period", "\"monthly\" | \"yearly\"", "none", "Set it with onPeriodChange to control the period yourself."],
        ["onPeriodChange", "(period) => void", "none", "Called when someone picks a period."],
      ] },
      { part: "PricingSwitch.Toggle", about: "The switch, with a dot for each month. Click it or drag it.", props: [["labels", "[string, string]", "[\"Monthly\", \"Yearly\"]", "Names of the two periods."]] },
      { part: "PricingSwitch.Price", about: "The price of one month. It rolls when the period changes.", props: [
        ["monthly", "number", "required", "Price of a month, paid monthly."],
        ["yearly", "number", "from monthsFree", "Price of a month, paid yearly."],
        ["format", "Intl.NumberFormatOptions", "US dollars", "Such as { style: \"currency\", currency: \"EUR\" }."],
        ["locale", "string", "\"en-US\"", "How the number is written."],
      ] },
      { part: "PricingSwitch.Note", about: "Holds a text for each period in the same place, so nothing around it moves." },
      { part: "PricingSwitch.When", about: "Shown during one of the two periods.", props: [["period", "\"monthly\" | \"yearly\"", "required", "When to show it."]] },
    ],
    colors: "The free months use --sale. Everything else follows your theme.",
    keys: "It is a standard switch. Tab to it, then press Space or Enter.",
  },
  "waitlist-field": {
    parts: [
      { part: "WaitlistField", about: "Holds the email and what became of it. It keeps its height, so nothing around it moves.", props: [
        ["onJoin", "(email: string) => number | Promise<number>", "required", "Save the email here and return the person's place in line. Throw an Error to show its message instead."],
        ["invalid", "string", "\"That email looks incomplete.\"", "Shown when the email doesn't look like one."],
      ] },
      { part: "WaitlistField.Paper", about: "The strip of paper. The input and the button are on the inside.", props: [["ticket", "ReactNode", "required", "What is on the outside, once it is folded."]] },
      { part: "WaitlistField.Input", about: "The email input." },
      { part: "WaitlistField.Button", about: "The submit button. A light passes over it while the email is being saved." },
      { part: "WaitlistField.Ticket", about: "The face of the ticket, with a perforation and a stub.", props: [["stub", "ReactNode", "none", "What is on the stub."]] },
      { part: "WaitlistField.Place", about: "The place in line. The last few people ahead roll by as the ticket closes." },
      { part: "WaitlistField.Note", about: "The line below. An error shows in the same place.", props: [["joined", "ReactNode | (email, place) => ReactNode", "none", "Shown once the person is on the list."]] },
      { part: "WaitlistField.Reset", about: "Unfolds the paper again, to use another email." },
    ],
    colors: "The ticket is --ticket and what is on it --ticket-ink, both set with className.",
  },
  "testimonial-pile": {
    parts: [
      { part: "TestimonialPile", about: "Holds the pile and its buttons.", props: [
        ["defaultSpread", "boolean", "false", "Starts with the cards spread out."],
        ["spread", "boolean", "none", "Set it with onSpreadChange to control it yourself."],
        ["onSpreadChange", "(spread: boolean) => void", "none", "Called when the cards are spread out or gathered."],
      ] },
      { part: "TestimonialPile.Cards", about: "The cards. Set the height of all of them with className. Only those in view are drawn, so hundreds are fine." },
      { part: "TestimonialPile.Card", about: "One testimonial." },
      { part: "TestimonialPile.Quote", about: "What they said." },
      { part: "TestimonialPile.Author", about: "Who said it.", props: [
        ["avatar", "ReactNode", "a small face", "A picture. The face that is there without one looks where the card is going."],
        ["color", "string", "\"var(--visitor)\"", "Colour of the face."],
      ] },
      { part: "TestimonialPile.Controls", about: "A row for the buttons." },
      { part: "TestimonialPile.Previous", about: "Brings the last card back." },
      { part: "TestimonialPile.Spread", about: "Spreads the cards out in a row, and gathers them again.", props: [["labels", "[string, string]", "[\"Spread out\", \"Gather\"]", "Words on the button."]] },
      { part: "TestimonialPile.Next", about: "Sends the top card under the pile." },
    ],
    keys: "Tab to the cards, then use the left and right arrow keys.",
  },
  "goal-bar": {
    parts: [
      { part: "GoalBar", about: "Holds the value and the goal. Change the value and the difference falls in as a drop.", props: [
        ["value", "number", "required", "Where you are. It can go past the goal."],
        ["goal", "number", "required", "Where you want to be."],
        ["format", "Intl.NumberFormatOptions", "whole numbers", "Such as { style: \"currency\", currency: \"EUR\" }."],
        ["locale", "string", "\"en-US\"", "How numbers are written."],
      ] },
      { part: "GoalBar.Tank", about: "Holds the liquid. Words inside change colour where it covers them. Everything in it is drawn twice for that, so don't use ids. Set its height with className." },
      { part: "GoalBar.Title", about: "What the goal is for. It stands on the goal's line." },
      { part: "GoalBar.Mark", about: "A line across the tank.", props: [["value", "number", "the goal", "Where to draw it."]] },
      { part: "GoalBar.Footer", about: "A row at the bottom of the tank." },
      { part: "GoalBar.Value", about: "The value. It counts up as the liquid rises." },
      { part: "GoalBar.Remaining", about: "How much is left.", props: [["children", "ReactNode", "\"Goal reached\"", "The words shown once the goal is reached."]] },
    ],
    colors: "The liquid is --goal, which starts as --visitor, and --goal-reached at the end, made from --sale. Change them with className, such as \"[--goal:var(--chart-1)]\".",
  },
  "streak-calendar": {
    parts: [
      { part: "StreakCalendar", about: "Holds a year of days and finds the streaks in it.", props: [
        ["days", "StreakDay[]", "required", "One entry for each day with something on it. Days you leave out are empty."],
        ["today", "string", "today in UTC", "The last day shown, such as \"2026-12-29\". Pass the date where your visitor is."],
        ["unit", "[string, string]", "[\"entry\", \"entries\"]", "What is being counted, for one and for many."],
        ["weekStart", "0 | 1", "1", "0 for Sunday, 1 for Monday."],
        ["locale", "string", "\"en-US\"", "How dates and numbers are written."],
      ] },
      { part: "StreakCalendar.Header", about: "A row for the title and the total." },
      { part: "StreakCalendar.Title", about: "The title. It names the day instead while someone points at one." },
      { part: "StreakCalendar.Total", about: "Everything in the year, added up." },
      { part: "StreakCalendar.Count", about: "The current streak, or what happened on the day someone points at. An empty today doesn't break the streak until tomorrow." },
      { part: "StreakCalendar.Detail", about: "The best streak, or where a day sits in its own." },
      { part: "StreakCalendar.Grid", about: "The days. Point at one, or slide a finger along them. It makes two rows of weeks when there is little room." },
    ],
    types: "A StreakDay is { date: string, value: number }, with a date such as \"2026-12-29\".",
    colors: "The days use --streak, which starts as --visitor. Change it with className=\"[--streak:var(--sale)]\".",
    keys: "Tab to the days, then use the arrow keys. Escape lets go of the day.",
  },
  "flip-dots": {
    parts: [
      { part: "FlipDots", about: "A card for the board. Leave it out to put a board in your own layout." },
      { part: "FlipDots.Header", about: "A row for the title and anything next to it." },
      { part: "FlipDots.Title", about: "The title." },
      { part: "FlipDots.Board", about: "The board. Stack as many lines in it as you like, and brush over the discs to turn them.", props: [["columns", "number", "33", "How many discs wide. Fewer means bigger discs."]] },
      { part: "FlipDots.Number", about: "A number. It switches to a short form, such as 12.8K, when the board is too narrow.", props: [
        ["value", "number", "required", "The number. Only the discs that change turn over."],
        ["align", "\"left\" | \"center\" | \"right\"", "\"right\"", "Where it stands on the board."],
        ["format", "Intl.NumberFormatOptions", "whole numbers", "Such as { style: \"currency\", currency: \"EUR\" }."],
        ["locale", "string", "\"en-US\"", "How the number is written."],
      ] },
      { part: "FlipDots.Text", about: "Words, in capital letters, digits and simple signs.", props: [
        ["children", "string", "required", "The words."],
        ["align", "\"left\" | \"center\" | \"right\"", "\"left\"", "Where they stand on the board."],
      ] },
      { part: "FlipDots.Progress", about: "A bar of discs, for how far along something is.", props: [
        ["value", "number", "required", "How far."],
        ["max", "number", "100", "The end of the bar."],
        ["rows", "number", "2", "How many discs high."],
      ] },
    ],
    colors: "Lit discs take the text colour of the board and the others --disc. For the look of an old bus, try className=\"bg-[#111113] text-[#f3f23a] [--disc:#2b2b2f] rounded-xl p-2\".",
  },
  "string-slider": {
    parts: [
      { part: "StringSlider", about: "Holds the value.", props: [
        ["defaultValue", "number", "min", "The value to start on."],
        ["value", "number", "none", "Set it with onValueChange to control it yourself."],
        ["onValueChange", "(value: number) => void", "none", "Called when the value changes."],
        ["min, max", "number", "0 and 100", "The two ends of the string."],
        ["step", "number", "1", "The size of one step."],
        ["name", "string", "none", "Sends the value along with a form."],
        ["format", "Intl.NumberFormatOptions", "plain numbers", "Such as { style: \"currency\", currency: \"EUR\" }."],
        ["locale", "string", "\"en-US\"", "How the number is written."],
      ] },
      { part: "StringSlider.Label", about: "What the slider sets." },
      { part: "StringSlider.Value", about: "The value.", props: [["children", "ReactNode", "none", "The words after the number."]] },
      { part: "StringSlider.String", about: "The string and its bead. The shorter side swings faster.", props: [["sound", "boolean", "false", "Plays a soft note when the string is plucked."]] },
    ],
    colors: "The string is --string, which starts as --visitor. Change it with className=\"[--string:var(--sale)]\".",
    keys: "Tab to the bead, then use the arrow keys. Page Up and Page Down take bigger steps, Home and End go to the ends.",
  },
  "setup-checklist": {
    parts: [
      { part: "SetupChecklist", about: "Holds the steps and which are done.", props: [
        ["steps", "SetupStep[]", "required", "Every step, in order."],
        ["defaultDone", "string[]", "none done", "Ids of the steps that are done at the start."],
        ["done", "string[]", "none", "Set it with onDoneChange to control it yourself."],
        ["onDoneChange", "(done: string[]) => void", "none", "Called when a step is finished or reopened. Save it here."],
      ] },
      { part: "SetupChecklist.Header", about: "A row for the title and the count." },
      { part: "SetupChecklist.Title", about: "The title of the list." },
      { part: "SetupChecklist.Count", about: "How many steps are done, such as \"2 of 5\"." },
      { part: "SetupChecklist.Progress", about: "One place for each step. Folded steps are filed here, and pressing one unfolds it again." },
      { part: "SetupChecklist.Card", about: "The card for the step to do now. Put every Step inside, and Done." },
      { part: "SetupChecklist.Step", about: "What there is to do in one step. Its title comes from steps.", props: [["id", "string", "required", "The id from steps."]] },
      { part: "SetupChecklist.Complete", about: "Finishes the step it is in. To wait for a request first, call event.preventDefault() in onClick and change done when it is ready." },
      { part: "SetupChecklist.Done", about: "Shown on the card when every step is done." },
      { part: "SetupChecklist.Next", about: "The steps that wait their turn. Press one to do it first." },
    ],
    types: "A SetupStep is { id: string, title: string, note?: string }. The note is a few words next to the title, such as \"2 min\".",
    colors: "The back of the paper is --setup, which starts as --sale. Change it with className=\"[--setup:var(--primary)]\".",
  },
  "step-form": {
    parts: [
      { part: "StepForm", about: "One real form that asks one question at a time. Answers stay when you go back, and the browser's own rules, such as required, are checked at each step.", props: [
        ["onComplete", "(answers: FormData) => void", "none", "Called once, after the last answer."],
        ["onStepChange", "(step: number) => void", "none", "Called with the number of the question that comes up, from 0."],
      ] },
      { part: "StepForm.Progress", about: "An elastic line. A good answer stretches it, and after the last one it bends into a tick." },
      { part: "StepForm.Steps", about: "Holds the questions. It is as high as the tallest one, so nothing around it moves." },
      { part: "StepForm.Step", about: "One question with its field." },
      { part: "StepForm.Question", about: "The question. Give it the htmlFor of its field." },
      { part: "StepForm.Hint", about: "A few words below the question." },
      { part: "StepForm.Input", about: "A text field. Any other field works too, as long as it has a name." },
      { part: "StepForm.Choices", about: "Answers to pick from. A tap also goes on to the next question.", props: [
        ["name", "string", "required", "Name of the answer in the form."],
        ["options", "{ value: string, label: string }[]", "required", "The answers."],
        ["label", "string", "required", "What the choice is about, for screen readers."],
        ["defaultValue", "string", "none", "The answer picked at the start."],
        ["required", "boolean", "true", "Whether an answer is needed to go on."],
      ] },
      { part: "StepForm.Done", about: "Comes after the last question." },
      { part: "StepForm.Footer", about: "A row for the buttons, with room above it for what is wrong with an answer." },
      { part: "StepForm.Back", about: "Goes back one question." },
      { part: "StepForm.Next", about: "Goes on, if the answer is fine.", props: [["last", "ReactNode", "\"Finish\"", "Replaces its text at the last question."]] },
    ],
    colors: "The line is --step, which starts as --visitor. Change it with className=\"[--step:var(--primary)]\".",
    keys: "Enter goes on. In a choice, the arrow keys move between the answers without going on.",
  },
  spotlight: {
    parts: [
      { part: "Spotlight", about: "The tour. It follows its targets while the page scrolls or changes size.", props: [
        ["steps", "SpotlightStep[]", "required", "What to show, in order."],
        ["open", "boolean", "required", "Whether the tour is on."],
        ["onOpenChange", "(open: boolean) => void", "required", "Called when the tour ends or someone leaves it."],
        ["onFinish", "() => void", "none", "Called when someone reaches the end, but not when they skip."],
      ] },
      { part: "Spotlight.Light", about: "The dark, with a soft pool of light in it." },
      { part: "Spotlight.Tip", about: "The card that travels with the light." },
      { part: "Spotlight.Text", about: "The title and text of each step. It is as high as the longest one, so the card keeps its size." },
      { part: "Spotlight.Footer", about: "A row for the count and the buttons." },
      { part: "Spotlight.Count", about: "Where you are, such as \"2 of 4\"." },
      { part: "Spotlight.Skip", about: "Leaves the tour. It is not there at the last step." },
      { part: "Spotlight.Back", about: "Goes back one step." },
      { part: "Spotlight.Next", about: "Goes to the next step.", props: [["last", "ReactNode", "\"Done\"", "Replaces its text at the last step."]] },
    ],
    types: "A SpotlightStep is { target?: string | RefObject, title: string, text?: string }. The target is a CSS selector, such as \"#search\", or a ref. Leave it out to talk about the whole page.",
    colors: "The text colour of Spotlight.Light sets how dark it gets, such as className=\"text-black/80\".",
    keys: "The left and right arrow keys go back and on, and Escape leaves the tour.",
  },
  "welcome-guide": {
    parts: [
      { part: "WelcomeGuide", about: "Watches the fields inside it, for the character to react to. It works with any form.", props: [
        ["shy", "\"shut\" | \"hands\" | \"turn\"", "\"shut\"", "How it gives privacy in a password field: eyes closed, though it tries to sneak a look, hands over its eyes, or turned around."],
        ["mood", "\"calm\" | \"happy\" | \"worried\"", "\"calm\"", "Set it to happy when the form is sent. A field that isn't valid worries it by itself for a moment."],
      ] },
      { part: "WelcomeGuide.Character", about: "The character. It leans on whatever comes right below it, such as the card with your form. Set its size with className, such as w-48." },
    ],
    colors: "The character is --guide, which starts as --visitor. Change it on WelcomeGuide.Character with className=\"[--guide:var(--primary)]\".",
  },
};
