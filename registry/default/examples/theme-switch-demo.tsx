"use client";

import * as React from "react";
import { ThemeSwitch } from "@/components/ui/theme-switch";

export default function ThemeSwitchDemo() {
  const [dark, setDark] = React.useState(false);
  // With next-themes, use its `resolvedTheme` and `setTheme` here instead.
  const change = (next: boolean) => {
    document.documentElement.classList.toggle("dark", next);
    setDark(next);
  };
  return <ThemeSwitch checked={dark} onCheckedChange={change} />;
}
