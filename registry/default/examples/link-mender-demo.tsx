"use client";

import { LinkMender } from "@/components/ui/link-mender";

// On your own 404 page, leave `address` and `from` out: both are read from the browser.
export default function LinkMenderDemo() {
  return (
    <LinkMender
      address="/blog/launch-week"
      from={{ href: "#", title: "Ten tools for makers" }}
      onMend={async () => {
        await new Promise((done) => setTimeout(done, 600)); // tell your server about { address, from } here
      }}
    >
      <LinkMender.Source />
      <LinkMender.Link />
      <LinkMender.Note />
      <LinkMender.Button />
    </LinkMender>
  );
}
