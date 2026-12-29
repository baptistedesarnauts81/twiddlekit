"use client";

import * as React from "react";
import { StepForm } from "@/components/ui/step-form";

const sizes = [{ value: "1", label: "Just me" }, { value: "2", label: "2 to 10" }, { value: "11", label: "11 to 50" }, { value: "51", label: "More" }];

function StepFormDemo() {
  const [name, setName] = React.useState("");
  const [round, setRound] = React.useState(0);
  const id = React.useId();
  return (
    <StepForm key={round} className="border-transparent" onComplete={(answers) => setName(String(answers.get("name")))}>
      <StepForm.Progress />
      <StepForm.Steps>
        <StepForm.Step>
          <StepForm.Question htmlFor={`${id}name`}>What should we call you?</StepForm.Question>
          <StepForm.Hint>Your first name is fine.</StepForm.Hint>
          <StepForm.Input id={`${id}name`} name="name" autoComplete="off" placeholder="Name" required />
        </StepForm.Step>
        <StepForm.Step>
          <StepForm.Question>How big is your team?</StepForm.Question>
          <StepForm.Choices name="team" label="Team size" options={sizes} />
        </StepForm.Step>
        <StepForm.Step>
          <StepForm.Question htmlFor={`${id}email`}>Where can we reach you?</StepForm.Question>
          <StepForm.Hint>Try an address that isn&apos;t finished, too.</StepForm.Hint>
          <StepForm.Input id={`${id}email`} name="email" type="email" autoComplete="off" placeholder="you@example.com" required />
        </StepForm.Step>
        <StepForm.Done>
          <p className="text-[23px] font-semibold tracking-tight text-card-foreground">Welcome in, {name}</p>
          <p className="mt-1.5">Nothing was sent, this is only a demo.</p>
          <button type="button" onClick={() => setRound(round + 1)} className="h-11 cursor-pointer rounded-full px-4 text-[15px] font-medium outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60">Start over</button>
        </StepForm.Done>
      </StepForm.Steps>
      <StepForm.Footer>
        <StepForm.Back />
        <StepForm.Next />
      </StepForm.Footer>
    </StepForm>
  );
}

export default StepFormDemo;
