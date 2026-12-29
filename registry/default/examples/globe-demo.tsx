"use client";

import { Globe } from "@/components/ui/globe";

const countries = [
  { code: "US", visitors: 412, className: "text-visitor" },
  { code: "FR", visitors: 188, className: "text-visitor/70" },
  { code: "BR", visitors: 95, className: "text-visitor/40" },
];
const sales = [{ id: "a1", lat: 45.5, lng: -73.6, label: "$29 from Montréal" }];

export default function GlobeDemo() {
  return (
    <Globe autoRotate>
      {countries.map(({ code, visitors, className }) => (
        <Globe.Country key={code} code={code} className={className} label={`${code}, ${visitors} visitors`} />
      ))}
      <Globe.Pulse lat={51.5} lng={-0.1} label="Reading /pricing in London" />
      {/* Add a sale to the list and the globe turns to it. */}
      {sales.map((sale) => <Globe.Pin key={sale.id} {...sale} />)}
      <Globe.Tooltip />
    </Globe>
  );
}
