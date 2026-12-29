"use client";

import * as React from "react";

import { ApprovalPunch, type ApprovalAnswer } from "@/components/ui/approval-punch";

export default function ApprovalPunchDemo() {
  const [answer, setAnswer] = React.useState<ApprovalAnswer>(null); // "once", "always", or false
  return (
    <ApprovalPunch answer={answer} onAnswer={setAnswer}>
      <ApprovalPunch.Slip>
        <ApprovalPunch.Title>Put Monday’s signup form back</ApprovalPunch.Title>
        <ApprovalPunch.Detail>Changes one file on acme.app. Visitors see it within a minute.</ApprovalPunch.Detail>
        <ApprovalPunch.Choices>
          <ApprovalPunch.Choice value="once" result="Allowed this time">This time</ApprovalPunch.Choice>
          <ApprovalPunch.Choice value="always" result="Allowed from now on">Every time</ApprovalPunch.Choice>
        </ApprovalPunch.Choices>
      </ApprovalPunch.Slip>
      <ApprovalPunch.Result />
    </ApprovalPunch>
  );
}
