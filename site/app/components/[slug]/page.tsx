import type { Metadata } from "next";
import { ComponentPage } from "@/components/site/component-page";
import { JsonLd } from "@/components/site/json-ld";
import { detailsOf } from "@/content/details";
import { find, items } from "@/content/library";
import { imageOf, meta } from "@/content/meta";
import { site, summaryOf, titleOf } from "@/content/site";

type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => items.map((item) => ({ slug: item.name }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = find((await params).slug)!;
  return meta({ path: `/components/${item.name}/`, title: titleOf(item), description: summaryOf(item), image: item.name, markdown: `/components/${item.name}.md` });
}

export default async function Page({ params }: Props) {
  const item = find((await params).slug)!, url = `${site.url}/components/${item.name}/`;
  const crumb = (position: number, name: string, at: string) => ({ "@type": "ListItem", position, name, item: at });
  return (
    <>
      <JsonLd data={{
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "SoftwareSourceCode", name: item.title, description: item.description, url, image: site.url + imageOf(item.name),
            programmingLanguage: "TypeScript", runtimePlatform: "React", license: "https://opensource.org/license/mit", isAccessibleForFree: true,
            isPartOf: { "@type": "WebSite", name: site.name, url: `${site.url}/` },
            ...(site.launched && { codeRepository: `https://github.com/${site.repo}` }),
          },
          { "@type": "BreadcrumbList", itemListElement: [crumb(1, "Components", `${site.url}/components/`), crumb(2, item.title, url)] },
        ],
      }} />
      <ComponentPage name={item.name} details={detailsOf(item.name)} />
    </>
  );
}
