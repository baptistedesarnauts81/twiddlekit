"use client";

import * as React from "react";

const subscribe = (f: () => void) => {
  const watch = new MutationObserver(f);
  watch.observe(document.documentElement, { attributeFilter: ["class"] });
  return () => watch.disconnect();
};
const setDark = (dark: boolean) => {
  document.documentElement.classList.toggle("dark", dark);
  try { localStorage.setItem("theme", dark ? "dark" : "light"); } catch { /* the choice just won't be remembered */ }
};

/** The site's theme. Every switch on the page stays in step. */
export const useDark = () => [React.useSyncExternalStore(subscribe, () => document.documentElement.classList.contains("dark"), () => false), setDark] as const;
