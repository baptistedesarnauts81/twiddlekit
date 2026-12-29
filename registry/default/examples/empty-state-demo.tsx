"use client";

import { EmptyState } from "@/components/ui/empty-state";

export default function EmptyStateDemo() {
  return (
    <EmptyState>
      <EmptyState.Title>No projects yet</EmptyState.Title>
      <EmptyState.Description>Everything you make will show up here.</EmptyState.Description>
      <EmptyState.Floor>
        <EmptyState.Action onClick={() => console.log("Create a project")}>New project</EmptyState.Action>
      </EmptyState.Floor>
    </EmptyState>
  );
}
