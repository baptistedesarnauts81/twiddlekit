import * as React from "react";

/** The same as components/site/go.ts, for the one-file version. */
const subscribe = (f: () => void) => { addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); };
export const usePath = () => React.useSyncExternalStore(subscribe, () => `/components/${location.hash.slice(1)}`);
export const useGo = () => (href: string) => { location.hash = href === "/" ? "home" : href.split("/").pop()!; };
