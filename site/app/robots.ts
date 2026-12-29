import type { MetadataRoute } from "next";
import { site } from "@/content/site";

export const dynamic = "force-static";
/** Open to everyone, search engines and AI assistants alike. Before the launch, a tag on each page keeps them out of results. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${site.url}/sitemap.xml` };
}
