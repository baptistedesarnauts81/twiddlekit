/** Compares an address that doesn't exist with the pages that do. */

export type SitePage = {
  href: string;
  title: string;
  /** Other words people may use for it, such as an address it had before. */
  words?: string[];
};

/** Without accents and capitals. */
const fold = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** An address without what makes no difference: its site, query, ending, accents and capitals. */
function tidy(address: string): string {
  let path = address.trim().replace(/^[a-z][a-z\d+.-]*:\/\/[^/]*/i, "").split(/[?#]/)[0]!;
  try { path = decodeURIComponent(path); } catch { /* a stray % */ }
  path = fold(`/${path}`).replace(/\/{2,}/g, "/");
  return path.replace(/\.(html?|php|aspx?|jsp|json)$/, "").replace(/\/index$/, "/").replace(/(.)\/$/, "$1");
}

/** How many letters to change, add, leave out or swap to get from one text to the other. */
function apart(a: string, b: string): number {
  const wide = b.length + 1, rows = new Uint16Array(wide * 3); // this row and the two before it
  for (let j = 0; j < wide; j++) rows[j] = j;
  for (let i = 1; i <= a.length; i++) {
    const row = (i % 3) * wide, last = ((i + 2) % 3) * wide, before = ((i + 1) % 3) * wide, letter = a.charCodeAt(i - 1);
    rows[row] = i;
    for (let j = 1; j < wide; j++) {
      const other = b.charCodeAt(j - 1);
      let least = Math.min(rows[last + j]!, rows[row + j - 1]!) + 1;
      least = Math.min(least, rows[last + j - 1]! + (letter === other ? 0 : 1));
      if (i > 1 && j > 1 && letter === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === other) least = Math.min(least, rows[before + j - 2]! + 1);
      rows[row + j] = least;
    }
  }
  return rows[(a.length % 3) * wide + b.length]!;
}
/** 1 for the same text, 0 when less than half of it is the same. */
const alike = (a: string, b: string) => {
  const long = Math.max(a.length, b.length);
  return a === b ? 1 : Math.abs(a.length - b.length) * 2 > long ? 0 : 1 - apart(a, b) / long;
};
const wordsOf = (text: string) => text.split(/[^\p{L}\p{M}\p{N}]+/u).filter((word) => word.length > 1);
const endOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);

/** What there is to compare in a page. Kept, because someone who types asks for it with each letter. */
type Known = { paths: string[]; ends: string[]; words: string[]; end: string[] };
const pagesKnown = new WeakMap<SitePage, Known>();
function known(page: SitePage): Known {
  let one = pagesKnown.get(page);
  if (!one) {
    const paths = [page.href, ...(page.words ?? []).map((word) => (word.includes("/") ? word : `/${word}`))].map(tidy);
    one = { paths, ends: paths.map(endOf), words: [...new Set(wordsOf(`${paths[0]} ${fold(`${page.title} ${(page.words ?? []).join(" ")}`)}`))], end: wordsOf(endOf(paths[0]!)) };
    pagesKnown.set(page, one);
  }
  return one;
}

/** What there is to compare in the address. The end of an endless one is enough to go by. */
const typed = (address: string) => { const path = tidy(address).slice(-160); return { path, end: endOf(path), words: wordsOf(path).slice(-12) }; };
/** From 0 to 1: how likely it is that someone who typed this wanted that page. */
function closeness(asked: ReturnType<typeof typed>, page: SitePage): number {
  const { paths, ends, words, end } = known(page), a = asked.path;
  let best = 0;
  for (const [i, path] of paths.entries()) {
    if (path === a) return 1;
    best = Math.max(best, alike(a.slice(1), path.slice(1)) * 0.99, ends[i]!.length > 2 && asked.end.length > 2 ? alike(asked.end, ends[i]!) * 0.95 : 0); // the same page, in another folder
    if (path !== "/" && a.startsWith(`${path}/`)) best = Math.max(best, 0.5 + 0.02 * path.split("/").length); // the folder it would be in
  }
  // Some of its words, in any order, and the page's own words in a longer address.
  const share = shared(asked.words, words), cover = end.join("").length > 5 ? shared(end, asked.words) : 0;
  return Math.min(0.999, Math.max(best, share * 0.9, cover * 0.85) * 0.94 + share * 0.05);
}

const SAME = 0.68; // two words that are more alike than this are the same one, with a typo
/** How much of the first words is also in the others, more or less. */
function shared(some: string[], others: string[]): number {
  let all = 0, met = 0;
  for (const word of some) {
    let most = 0;
    for (const other of others) {
      if (other.startsWith(word) || (other.length > 3 && word.startsWith(other))) { most = Math.max(most, 0.94); continue; }
      const long = Math.max(word.length, other.length);
      if (Math.abs(word.length - other.length) < (1 - SAME) * long) most = Math.max(most, alike(word, other));
    }
    all += word.length; if (most > SAME) met += word.length * most;
  }
  return all ? met / all : 0;
}

/** The pages closest to an address, the best first. Empty when nothing comes near it. */
export function closest(address: string, pages: SitePage[], count = 3, least = 0.5): SitePage[] {
  const asked = typed(address);
  return pages.map((page, i) => ({ page, i, near: closeness(asked, page) })).filter((one) => one.near >= least)
    .sort((a, b) => b.near - a.near || a.i - b.i).slice(0, count).map((one) => one.page);
}

/** One letter on the way from one text to another. Without `from` it is new, without `to` it goes. */
export type Step = { from?: number; to?: number; same: boolean };

/** The shortest way from one text to another, letter by letter. */
export function steps(from: string[], to: string[]): Step[] {
  const cost = Array.from({ length: from.length + 1 }, (_, i) => Array.from({ length: to.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  // A change costs a little more than one letter, so that a gap opens where a letter is missing.
  const change = 1.2;
  for (let i = 1; i <= from.length; i++) for (let j = 1; j <= to.length; j++)
    cost[i]![j] = Math.min(cost[i - 1]![j]! + 1, cost[i]![j - 1]! + 1, cost[i - 1]![j - 1]! + (from[i - 1] === to[j - 1] ? 0 : change));
  const way: Step[] = [];
  for (let i = from.length, j = to.length; i || j;) {
    const here = cost[i]![j]!, same = i > 0 && j > 0 && from[i - 1] === to[j - 1];
    if (same && here === cost[i - 1]![j - 1]!) way.push({ from: --i, to: --j, same: true });
    else if (i && j && Math.abs(here - cost[i - 1]![j - 1]! - change) < 1e-9) way.push({ from: --i, to: --j, same: false });
    else if (i && here === cost[i - 1]![j]! + 1) way.push({ from: --i, same: false });
    else way.push({ to: --j, same: false });
  }
  return way.reverse();
}

const DIVIDER = /[/\-_.~+%\s]/;
/** The words of `from` that differ from `to`, as true for each of their letters. Like a spellcheck, it marks whole words. */
export function wrong(from: string[], to: string[]): boolean[] {
  const marks = from.map(() => false), mark = (at: number) => {
    if (at < 0 || at >= from.length) return;
    marks[at] = true;
    if (DIVIDER.test(from[at]!)) return;
    for (let i = at - 1; i >= 0 && !DIVIDER.test(from[i]!); i--) marks[i] = true;
    for (let i = at + 1; i < from.length && !DIVIDER.test(from[i]!); i++) marks[i] = true;
  };
  let at = 0;
  for (const step of steps(from, to)) {
    if (step.from !== undefined) { at = step.from + 1; if (!step.same) mark(step.from); }
    // Something is missing here: that is wrong with the word it touches.
    else if (at > 0 && !DIVIDER.test(from[at - 1]!)) mark(at - 1); else mark(at < from.length ? at : at - 1);
  }
  return marks;
}
