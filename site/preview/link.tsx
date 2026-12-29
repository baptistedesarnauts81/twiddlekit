import type * as React from "react";
/** The private preview is one file, so each page is a #name instead of an address. */
const toHash = (href: string) => (href === "/" ? "#home" : `#${href.split("/").pop()}`);
export const Link = ({ href, ...props }: React.ComponentProps<"a"> & { href: string }) => <a href={toHash(href)} {...props} />;
