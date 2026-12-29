"use client";

import { MoodLine } from "@/components/ui/mood-line";

export default function MoodLineDemo() {
  return (
    <MoodLine
      onSend={async ({ value, comment }) => {
        // Send them to your server here. The value goes from 1 to 5.
        console.log(value, comment);
        await new Promise((resolve) => setTimeout(resolve, 1400));
      }}
    >
      <MoodLine.Question>How was your first week with us?</MoodLine.Question>
      <MoodLine.Line />
      <MoodLine.Word />
      <MoodLine.Note>We read every answer, and we’ll write back if you asked for something.</MoodLine.Note>
      <MoodLine.Comment />
      <MoodLine.Send />
    </MoodLine>
  );
}
