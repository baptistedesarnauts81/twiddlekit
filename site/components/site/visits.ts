import { site } from "@/content/site";

const KEY = "visits";

/** Runs in the head of every page. It loads the visit counter, unless this browser asked not to be counted or can't remember that it did. */
export const countVisits = `try{if(localStorage.getItem("${KEY}")!=="off"){var s=document.createElement("script");s.dataset.siteId="${site.visits.id}";s.src="${site.visits.src}";document.head.append(s)}}catch(e){}`;

/** Only the live site counts, not a copy of it or a test. */
export const isLive = () => process.env.NODE_ENV === "production" && location.origin === site.url;

export function visitsAreCounted() {
  try { return localStorage.getItem(KEY) !== "off"; } catch { return false; }
}

export function setVisitsCounted(on: boolean) {
  try { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, "off"); } catch { return; }
  if (!on) {
    // The counter keeps its cookie on the widest domain it can, so clear it on all of them.
    const parts = location.hostname.split(".");
    for (const domain of ["", ...parts.map((_, i) => `;domain=${parts.slice(i).join(".")}`)]) document.cookie = `${site.visits.cookie}=;max-age=0;path=/${domain}`;
  }
  // The counter can only be stopped or started with the page.
  if (isLive()) location.reload();
}

const copied = new Set<string>();
/** Adds one to the copies of a component, unless this browser asked not to be counted. Copying the same thing again on the same visit adds nothing. */
export function countCopy(name: string, what: "command" | "code" | "prompt") {
  const copy = new URLSearchParams({ name, what }).toString();
  if (!isLive() || !visitsAreCounted() || navigator.webdriver || copied.has(copy)) return;
  copied.add(copy);
  navigator.sendBeacon(`/count?${copy}`);
}
