import fs from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import { site } from "./site";

/** The sharing image of a component, or the one of the homepage until `bun run images` has made it. */
export const imageOf = (name: string) => `/og/${fs.existsSync(path.join(process.cwd(), `public/og/${name}.png`)) ? name : "home"}.png`;

/** Title, description, address and sharing image for one page. */
export function meta({ path: url, title, description, image = "home", markdown }: { path: string; title: string; description: string; image?: string; markdown?: string }): Metadata {
  const images = [{ url: imageOf(image), width: 1200, height: 630, alt: title }];
  return {
    title: { absolute: url === "/" ? title : `${title} | ${site.name}` },
    description,
    alternates: { canonical: url, types: markdown ? { "text/markdown": markdown } : undefined },
    openGraph: { type: "website", siteName: site.name, url, title, description, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
