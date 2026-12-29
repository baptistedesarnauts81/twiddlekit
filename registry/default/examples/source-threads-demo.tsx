import { SourceThreads, SourceThreadsClaim, SourceThreadsList, SourceThreadsTag, type Source } from "@/components/ui/source-threads";

const sources: Source[] = [
  { id: "stats", title: "Signups, last 14 days", site: "Analytics", href: "/analytics", quote: "This week: 184 signups. The week before: 224." },
  { id: "log", title: "Release 2.4", site: "Changelog", href: "/changelog", quote: "Signup form: added a required phone number." },
  { id: "inbox", title: "“Why do you need my number?”", site: "Support inbox", quote: "I wanted to try it, but I won’t give my phone number for that." },
];

export default function SourceThreadsDemo() {
  return (
    <SourceThreads sources={sources} className="max-w-[420px] text-[17px] leading-7">
      <p>
        <SourceThreadsClaim source="stats">Signups fell 18% after Tuesday’s release.</SourceThreadsClaim>{" "}
        <SourceThreadsClaim source="log">The new form asks for a phone number</SourceThreadsClaim>, and{" "}
        <SourceThreadsClaim source={["stats", "inbox"]}>most people who left did so on that field</SourceThreadsClaim>.
      </p>
      <SourceThreadsList />
      <SourceThreadsTag />
    </SourceThreads>
  );
}
