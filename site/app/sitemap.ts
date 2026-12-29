import type { MetadataRoute } from "next";
import { items } from "@/content/library";
import { site } from "@/content/site";

export const dynamic = "force-static";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/components/", "/install/", "/privacy/", ...items.map((item) => `/components/${item.name}/`)].map((path) => ({ url: site.url + path }));
}
