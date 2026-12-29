import type * as React from "react";
/** The one-file version has a #name for each page instead of an address. */
const toHash = (href: string) => (href === "/" ? "#home" : `#${href.split("/").pop()}`);
export const Link = ({ href, ...props }: React.ComponentProps<"a"> & { href: string }) => <a href={toHash(href)} {...props} />;
