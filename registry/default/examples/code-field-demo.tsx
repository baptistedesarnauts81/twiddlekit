"use client";

import { CodeField } from "@/components/ui/code-field";

export default function CodeFieldDemo() {
  return (
    <CodeField onCheck={async (code) => code === "482913"}>
      <CodeField.Label>Enter the code we sent to your phone</CodeField.Label>
      <CodeField.Lock>
        <CodeField.Behind>Welcome back, Alex</CodeField.Behind>
      </CodeField.Lock>
      <CodeField.Note>The right one here is 482913.</CodeField.Note>
      <CodeField.Resend onResend={() => {}} />
    </CodeField>
  );
}
