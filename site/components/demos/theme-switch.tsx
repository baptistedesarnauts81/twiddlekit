"use client";

import { useDark } from "@/components/site/theme";
import { ThemeSwitch } from "@/components/ui/theme-switch";

/** This one is real: it changes the theme of the site. */
function ThemeSwitchDemo() {
  const [dark, setDark] = useDark();
  return <ThemeSwitch checked={dark} onCheckedChange={setDark} className="size-40 sm:size-56" />;
}

export default ThemeSwitchDemo;
