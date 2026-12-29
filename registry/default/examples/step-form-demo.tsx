"use client";

import { StepForm } from "@/components/ui/step-form";

const sizes = [
  { value: "1", label: "Just me" },
  { value: "2-10", label: "2 to 10" },
  { value: "11-50", label: "11 to 50" },
  { value: "51+", label: "More" },
];

export default function StepFormDemo() {
  return (
    <StepForm onComplete={(answers) => console.log(Object.fromEntries(answers))}>
      <StepForm.Progress />
      <StepForm.Steps>
        <StepForm.Step>
          <StepForm.Question htmlFor="name">What should we call you?</StepForm.Question>
          <StepForm.Hint>Your first name is fine.</StepForm.Hint>
          <StepForm.Input id="name" name="name" autoComplete="given-name" required />
        </StepForm.Step>
        <StepForm.Step>
          <StepForm.Question>How big is your team?</StepForm.Question>
          <StepForm.Choices name="team" label="Team size" options={sizes} />
        </StepForm.Step>
        <StepForm.Step>
          <StepForm.Question htmlFor="email">Where can we reach you?</StepForm.Question>
          <StepForm.Hint>Only for your account, no newsletter.</StepForm.Hint>
          <StepForm.Input id="email" name="email" type="email" autoComplete="email" required />
        </StepForm.Step>
        <StepForm.Done>All done. Welcome in.</StepForm.Done>
      </StepForm.Steps>
      <StepForm.Footer>
        <StepForm.Back />
        <StepForm.Next />
      </StepForm.Footer>
    </StepForm>
  );
}
