"use client";

import * as React from "react";
import { PushButton, Toggle } from "@/components/site/controls";
import { Globe } from "@/components/ui/globe";
import type { DemoProps } from ".";
import { cities, countries, crowd } from "./data";

type Mark = { id: string; lat: number; lng: number; label?: string };
function GlobeDemo({ controls }: DemoProps) {
  const [filled, setFilled] = React.useState(true);
  const [visits, setVisits] = React.useState<Mark[]>(() => crowd.slice(0, 7).map(([lat, lng], i) => ({ id: `v${i}`, lat, lng })));
  const [sales, setSales] = React.useState<Mark[]>([]);
  const made = React.useRef(0);
  const sell = React.useCallback(() => {
    const k = made.current++, [name, lat, lng, price] = cities[k % cities.length], v = crowd[(k * 5 + 7) % crowd.length];
    setVisits((all) => [...all.slice(-8), { id: `w${k}`, lat: v[0], lng: v[1] }]);
    setSales((all) => [...all.slice(-5), { id: `s${k}`, lat, lng, label: `$${price} from ${name}` }]);
  }, []);
  React.useEffect(() => {
    const first = setTimeout(sell, 600), rest = setInterval(sell, 5200);
    return () => { clearTimeout(first); clearInterval(rest); };
  }, [sell]);
  return (
    <div className="flex w-full flex-col items-center gap-4">
      <Globe autoRotate className="max-w-[540px]">
        {filled && countries.map(([code, name, n, className]) => <Globe.Country key={code} code={code} label={`${name}, ${n} visitors`} className={className} />)}
        {visits.map(({ id, ...at }) => <Globe.Pulse key={id} {...at} />)}
        {sales.map(({ id, ...at }) => <Globe.Pin key={id} {...at} />)}
        <Globe.Tooltip />
      </Globe>
      {controls && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <PushButton onClick={sell}>Make a sale</PushButton>
          <Toggle on={filled} onChange={setFilled}>Fill countries</Toggle>
        </div>
      )}
    </div>
  );
}

export default GlobeDemo;
