import { HomePage } from "@/components/site/home";
import { JsonLd } from "@/components/site/json-ld";
import { meta } from "@/content/meta";
import { site } from "@/content/site";

export const metadata = meta({ path: "/", title: site.title, description: site.description });

export default function Page() {
  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "WebSite", name: site.name, alternateName: "twiddlekit.dev", url: `${site.url}/`, description: site.description }} />
      <HomePage />
    </>
  );
}
