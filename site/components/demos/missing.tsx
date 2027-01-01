"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/** A line that says where a made-up link would lead. Its place is kept free. */
export function useWouldOpen() {
  const [told, setTold] = React.useState({ text: "", on: false });
  React.useEffect(() => {
    if (!told.on) return;
    const timer = setTimeout(() => setTold(({ text }) => ({ text, on: false })), 3600);
    return () => clearTimeout(timer);
  }, [told]);
  return {
    tell: (text: string) => setTold({ text, on: true }),
    line: <p role="status" className={cn("h-6 max-w-full truncate text-[15px] leading-6 text-muted-foreground transition-opacity duration-300 motion-reduce:transition-none", !told.on && "opacity-0")}>{told.text}</p>,
  };
}
