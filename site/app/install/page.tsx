import { InstallPage } from "@/components/site/install-page";
import { detailsOf, snippets } from "@/content/details";
import { items } from "@/content/library";
import { meta } from "@/content/meta";
import { site } from "@/content/site";

export const metadata = meta({
  path: "/install/",
  ...(site.github
    ? { title: "How to install twiddlekit components with shadcn", description: "Add twiddlekit components to a React project in four steps: set up shadcn, run one command, put the component on a page and change its colours." }
    : { title: "Install, coming soon", description: "Soon, one shadcn command will copy a twiddlekit component into your React project. Until then, you can try every component live." }),
});

export default function Page() {
  return <InstallPage item={items[0]} details={detailsOf(items[0].name)} snippets={snippets()} />;
}
