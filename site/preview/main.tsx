import * as React from "react";
import { createRoot } from "react-dom/client";
import { Footer, Header } from "@/components/site/chrome";
import { ComponentPage } from "@/components/site/component-page";
import { HomePage } from "@/components/site/home";
import { InstallPage } from "@/components/site/install-page";
import { PrivacyPage } from "@/components/site/privacy-page";
import { IndexPage } from "@/components/site/index-page";
import { find, items, type Details, type Snippets } from "@/content/library";
import all from "@/generated/all.json";

const { details, snippets } = all as { details: Record<string, Details>; snippets: Snippets };

const subscribe = (f: () => void) => { addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); };
function Preview() {
  const at = React.useSyncExternalStore(subscribe, () => location.hash.slice(1));
  const first = React.useRef(true);
  React.useLayoutEffect(() => { if (!first.current) scrollTo(0, 0); first.current = false; }, [at]);
  return <><Header />{find(at) ? <ComponentPage key={at} name={at} details={details[at]} /> : at === "install" ? <InstallPage item={items[0]} details={details[items[0].name]} snippets={snippets} /> : at === "privacy" ? <PrivacyPage /> : at === "components" ? <IndexPage /> : <HomePage />}<Footer /></>;
}
const root = document.documentElement;
const theme = () => {
  const t = root.dataset.theme;
  root.classList.toggle("dark", t ? t === "dark" : matchMedia("(prefers-color-scheme:dark)").matches);
};
theme();
new MutationObserver(theme).observe(root, { attributeFilter: ["data-theme"] });
createRoot(document.getElementById("root")!).render(<Preview />);
