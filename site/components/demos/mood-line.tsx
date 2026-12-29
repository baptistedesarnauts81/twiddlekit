"use client";

import * as React from "react";
import { Choice } from "@/components/site/controls";
import { MoodLine } from "@/components/ui/mood-line";
import type { DemoProps } from ".";

const uses = [["week", "First week"], ["support", "Support"], ["article", "Article"]] as const;
const pretend = () => new Promise<void>((done) => setTimeout(done, 1400));

function MoodLineDemo({ controls }: DemoProps) {
  const [use, setUse] = React.useState<(typeof uses)[number][0]>("week"), [round, setRound] = React.useState(0), [sent, setSent] = React.useState(false);
  const [article, setArticle] = React.useState<number>();
  const again = () => { setRound(round + 1); setSent(false); };
  const send = async () => { await pretend(); setSent(true); };
  return (
    <div className="grid w-full max-w-[380px] justify-items-center gap-6">
      <div className="relative grid h-[400px] w-full content-center justify-items-center rounded-3xl bg-card px-6">
        {use === "week" && (
          <MoodLine key={round} onSend={send}>
            <MoodLine.Question>How was your first week with us?</MoodLine.Question>
            <MoodLine.Line />
            <MoodLine.Word />
            <MoodLine.Note>We read every answer, and we&apos;ll write back if you asked for something.</MoodLine.Note>
            <MoodLine.Comment />
            <MoodLine.Send />
          </MoodLine>
        )}
        {use === "support" && (
          <MoodLine key={round} moods={["Not solved", "Partly", "Solved"]} onSend={send} labels={{ placeholder: "What is still missing?" }}>
            <MoodLine.Question>Did Kim solve your problem?</MoodLine.Question>
            <MoodLine.Line />
            <MoodLine.Word />
            <MoodLine.Note>If something is still open, Kim will write to you today.</MoodLine.Note>
            <MoodLine.Comment />
            <MoodLine.Send>Close the conversation</MoodLine.Send>
          </MoodLine>
        )}
        {use === "article" && (
          <MoodLine value={article} onValueChange={setArticle} moods={["Lost me", "A bit long", "Fine", "Useful", "Loved it"]}>
            <MoodLine.Question>How was this article?</MoodLine.Question>
            <MoodLine.Line />
            <MoodLine.Word />
            <p className="mt-1 min-h-6 text-[15px] leading-6 text-muted-foreground">{article ? "Saved. Bend it again to change your mind." : "7 minutes, by Robin"}</p>
          </MoodLine>
        )}
        {sent && <button type="button" onClick={again} className="absolute bottom-3 h-11 cursor-pointer rounded-full px-4 text-[15px] font-medium text-muted-foreground outline-none transition-opacity duration-300 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60 starting:opacity-0">Start over</button>}
      </div>
      {controls && <Choice label="Where it is used" items={uses} value={use} onChange={(next) => { setUse(next); again(); }} className="w-full max-w-[300px]" />}
    </div>
  );
}

export default MoodLineDemo;
