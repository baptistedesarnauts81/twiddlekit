import type { StatRange } from "@/components/ui/stat-card";
import type { Visitor } from "@/components/ui/visitor-jar";

// All of this is sample data.
export const cities: [name: string, lat: number, lng: number, price: number][] = [
  ["Montréal", 45.5, -73.6, 29], ["São Paulo", -23.6, -46.6, 49], ["Lisbon", 38.7, -9.1, 49], ["Berlin", 52.5, 13.4, 19],
  ["Nairobi", -1.3, 36.8, 29], ["Tokyo", 35.7, 139.7, 99], ["Sydney", -33.9, 151.2, 79], ["Papeete", -17.5, -149.6, 19],
];
export const crowd = [[40.7, -74], [51.5, -0.1], [19.4, -99.1], [28.6, 77.2], [1.35, 103.8], [34, -118.2], [48.9, 2.4], [6.5, 3.4], [-34.6, -58.4], [37.6, 127], [25.2, 55.3], [59.3, 18.1]];
export const countries: [code: string, name: string, visitors: number, className: string][] = [
  ["US", "United States", 412, "text-visitor"], ["FR", "France", 188, "text-visitor/75"], ["IN", "India", 131, "text-visitor/60"],
  ["BR", "Brazil", 95, "text-visitor/45"], ["AU", "Australia", 40, "text-visitor/30"],
];

const range = (label: string, against: string, previous: number, names: string[], values: number[]): StatRange =>
  ({ label, against, previous, value: values.reduce((a, b) => a + b, 0), points: values.map((value, i) => ({ label: names[i], value })) });
export const ranges = [
  range("Today", "yesterday", 402, Array.from({ length: 12 }, (_, i) => `${i * 2}:00`), [19, 0, 0, 29, 48, 29, 78, 49, 127, 98, 58, 49]),
  range("7 days", "last week", 3391, ["Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday", "Monday"], [512, 471, 233, 146, 398, 455, 584]),
  range("30 days", "last month", 9120, Array.from({ length: 10 }, (_, i) => `Days ${i * 3 + 1} to ${i * 3 + 3}`), [780, 910, 860, 1240, 1105, 1690, 1420, 1210, 990, 1437]),
];
export const days = [74, 88, 81, 69, 92, 78, 85, 71, 90, 83, 77, 86, 262, 301, 224, 173, 96, 82, 75, 89, 80, 72, 84, 79].map((value, i) => ({ label: `${i + 1} Dec`, value }));

const pages = ["/pricing", "/", "/docs", "/blog", "/templates", "/pricing", "/changelog"];
/** People number `from` onwards. The same number always gives the same person. */
export const people = (from: number, count: number): Visitor[] => Array.from({ length: count }, (_, i) => {
  const id = from + i;
  return { id, label: `${cities[(id * 5) % cities.length][0]}, on ${pages[(id * 3) % pages.length]}`, bought: id % 9 === 4 };
});
