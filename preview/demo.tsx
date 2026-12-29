import * as React from "react";
import { createRoot } from "react-dom/client";
import { cn } from "@/lib/utils";
import { Globe } from "@/components/ui/globe";
import { PostLift } from "@/components/ui/post-lift";
import { StatCard, type StatRange } from "@/components/ui/stat-card";
import { ThemeSwitch } from "@/components/ui/theme-switch";
import { VisitorJar, type Exit, type Visitor } from "@/components/ui/visitor-jar";
import globeUsage from "../registry/default/examples/globe-demo.tsx?raw";
import statUsage from "../registry/default/examples/stat-card-demo.tsx?raw";
import liftUsage from "../registry/default/examples/post-lift-demo.tsx?raw";
import jarUsage from "../registry/default/examples/visitor-jar-demo.tsx?raw";
import globeSource from "../registry/default/ui/globe.tsx?raw";
import statSource from "../registry/default/ui/stat-card.tsx?raw";
import liftSource from "../registry/default/ui/post-lift.tsx?raw";
import jarSource from "../registry/default/ui/visitor-jar.tsx?raw";

// All data below is made up for the preview.
const cities: [string, number, number, number][] = [
  ["Montréal", 45.5, -73.6, 29], ["São Paulo", -23.6, -46.6, 49], ["Lisbon", 38.7, -9.1, 49], ["Berlin", 52.5, 13.4, 19],
  ["Nairobi", -1.3, 36.8, 29], ["Tokyo", 35.7, 139.7, 99], ["Sydney", -33.9, 151.2, 79], ["Papeete", -17.5, -149.6, 19],
];
const crowd = [[40.7, -74], [51.5, -0.1], [19.4, -99.1], [28.6, 77.2], [1.35, 103.8], [34, -118.2], [48.9, 2.4], [6.5, 3.4], [-34.6, -58.4], [37.6, 127], [25.2, 55.3], [59.3, 18.1]];
const countries: [string, string, number, string][] = [
  ["US", "United States", 412, "text-visitor"], ["FR", "France", 188, "text-visitor/75"], ["IN", "India", 131, "text-visitor/60"],
  ["BR", "Brazil", 95, "text-visitor/45"], ["AU", "Australia", 40, "text-visitor/30"],
];
type Mark = { id: string; lat: number; lng: number; label?: string };

function GlobeDemo({ filled }: { filled: boolean }) {
  const [visits, setVisits] = React.useState<Mark[]>(() => crowd.slice(0, 7).map(([lat, lng], i) => ({ id: `v${i}`, lat, lng })));
  const [sales, setSales] = React.useState<Mark[]>([]);
  React.useEffect(() => {
    let n = 0, t = 0;
    const next = () => {
      const [name, lat, lng, price] = cities[n % cities.length], v = crowd[(n * 5 + 7) % crowd.length], k = n++;
      setVisits((all) => [...all.slice(-8), { id: `w${k}`, lat: v[0], lng: v[1] }]);
      setSales((all) => [...all.slice(-5), { id: `s${k}`, lat, lng, label: `$${price} from ${name}` }]);
      t = window.setTimeout(next, 4800);
    };
    t = window.setTimeout(next, 500);
    return () => clearTimeout(t);
  }, []);
  return (
    <Globe autoRotate className="max-w-[480px]">
      {filled && countries.map(([code, name, n, className]) => <Globe.Country key={code} code={code} label={`${name}, ${n} visitors`} className={className} />)}
      {visits.map(({ id, ...at }) => <Globe.Pulse key={id} {...at} />)}
      {sales.map(({ id, ...at }) => <Globe.Pin key={id} {...at} />)}
      <Globe.Tooltip />
    </Globe>
  );
}

const make = (label: string, against: string, previous: number, names: string[], values: number[]): StatRange =>
  ({ label, against, previous, value: values.reduce((a, b) => a + b, 0), points: values.map((value, i) => ({ label: names[i], value })) });
const ranges = [
  make("Today", "yesterday", 402, Array.from({ length: 12 }, (_, i) => `${i * 2}:00`), [19, 0, 0, 29, 48, 29, 78, 49, 127, 98, 58, 49]),
  make("7 days", "last week", 3391, ["Tue 22 Dec", "Wed 23 Dec", "Thu 24 Dec", "Fri 25 Dec", "Sat 26 Dec", "Sun 27 Dec", "Mon 28 Dec"], [512, 471, 233, 146, 398, 455, 584]),
  make("30 days", "last month", 9120, Array.from({ length: 10 }, (_, i) => `Days ${i * 3 + 1} to ${i * 3 + 3}`), [780, 910, 860, 1240, 1105, 1690, 1420, 1210, 990, 1437]),
];
const StatDemo = () => (
  <StatCard ranges={ranges} className="border-transparent">
    <StatCard.Header><StatCard.Title>Sales</StatCard.Title><StatCard.Change /></StatCard.Header>
    <StatCard.Value format={{ style: "currency", currency: "USD" }} />
    <StatCard.Chart />
    <StatCard.Footer><StatCard.Ranges /></StatCard.Footer>
  </StatCard>
);

const days = [74, 88, 81, 69, 92, 78, 85, 71, 90, 83, 77, 86, 262, 301, 224, 173, 96, 82, 75, 89, 80, 72, 84, 79].map((value, i) => ({ label: `${i + 1} Dec`, value }));
const LiftDemo = () => (
  <PostLift days={days} defaultValue={[12, 16]} className="border-transparent">
    <PostLift.Dates />
    <PostLift.Value>visitors a day</PostLift.Value>
    <PostLift.Summary />
    <PostLift.Chart><PostLift.Bars /><PostLift.Usual /><PostLift.Window /><PostLift.Badge /></PostLift.Chart>
    <PostLift.Axis />
  </PostLift>
);

let ids = 0;
const pages = ["/pricing", "/", "/docs", "/blog", "/templates", "/pricing", "/changelog"];
const arrive = (n: number): Visitor[] => Array.from({ length: n }, () => {
  const id = ids++;
  return { id, label: `${cities[(id * 5) % cities.length][0]}, on ${pages[(id * 3) % pages.length]}` };
});
const manyPeople = (n: number): Visitor[] => arrive(n).map((v, i) => ({ ...v, bought: n > 50 && i % 9 === 4 }));
const ways: [Exit, string][] = [["close", "Close tab"], ["balloon", "Balloon"], ["ufo", "UFO"], ["portal", "Portal"]];
const sizes = [20, 100, 1000, 10000];
const Pick = <T,>({ label, items, value, onPick }: { label: string; items: [T, string][]; value: T; onPick: (v: T) => void }) => (
  <div role="group" aria-label={label} className="controls mt-2 grid grid-cols-4 rounded-[14px] bg-card p-1">
    {items.map(([v, name]) => (
      <button key={name} aria-pressed={value === v} onClick={() => onPick(v)} className="h-11 cursor-pointer whitespace-nowrap rounded-[11px] text-sm font-medium text-muted-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground">{name}</button>
    ))}
  </div>
);
const Switch = ({ children, on, onChange }: { children: React.ReactNode; on: boolean; onChange: (on: boolean) => void }) => (
  <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="controls mt-2 flex h-[52px] w-full cursor-pointer items-center justify-between rounded-[14px] bg-card px-4 text-[15px] font-medium">
    {children}
    <span className={cn("flex h-7 w-12 rounded-full p-1 transition-colors", on ? "bg-primary" : "bg-muted-foreground/60")}><span className={cn("size-5 rounded-full bg-card transition-transform", on && "translate-x-5")} /></span>
  </button>
);
function JarDemo() {
  const [size, setSize] = React.useState(20);
  const [people, setPeople] = React.useState<Visitor[]>(() => arrive(20));
  const [exit, setExit] = React.useState<Exit>("close");
  const [group, setGroup] = React.useState(true);
  const [glass, setGlass] = React.useState(true);
  const buy = () => setPeople((p) => { let i = p.length - 1; while (i > 0 && p[i].bought) i--; return p.map((v, k) => (k === i ? { ...v, bought: true } : v)); });
  const leave = () => setPeople((p) => { const i = Math.floor(Math.random() * p.length); const rest = p.filter((_, k) => k !== i); return rest.length < 9 ? [...rest, ...arrive(1)] : rest; });
  React.useEffect(() => {
    const t = setInterval(() => {
      const roll = Math.random();
      if (roll < 0.3) buy();
      else setPeople((p) => {
        if (p.length > size * 1.1 || (roll < 0.62 && p.length > size * 0.9)) { const i = Math.floor(Math.random() * p.length); return p.filter((_, k) => k !== i); }
        return [...p, ...arrive(1)];
      });
    }, size > 50 ? 2000 : 3200);
    return () => clearInterval(t);
  }, [size]);
  return (
    <div className="w-full max-w-[340px]">
      <VisitorJar visitors={people} exit={exit} group={group} className="max-w-none">
        <VisitorJar.Count />
        {glass && <VisitorJar.Glass />}
        <VisitorJar.Tooltip />
      </VisitorJar>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <button className="btn" onClick={() => setPeople((p) => [...p, ...arrive(1)])}>Arrive</button>
        <button className="btn" onClick={buy}>Buy</button>
        <button className="btn" onClick={leave}>Leave</button>
      </div>
      <Pick label="People in the jar" value={size} items={sizes.map((n) => [n, n.toLocaleString("en-US")])} onPick={(n) => {
        setSize(n);
        setPeople((p) => (n < p.length ? p.slice(-n) : [...manyPeople(n - p.length), ...p]));
      }} />
      <Pick label="Way to leave" value={exit} items={ways} onPick={(v) => { setExit(v); leave(); }} />
      <Switch on={group} onChange={setGroup}>Group big crowds</Switch>
      <Switch on={glass} onChange={setGlass}>Show the glass</Switch>
    </div>
  );
}

/* ---------- the page ---------- */

const say = (() => {
  let timer = 0;
  return (text: string) => {
    const hint = document.getElementById("hint")!;
    hint.textContent = text; hint.classList.add("on");
    clearTimeout(timer); timer = window.setTimeout(() => hint.classList.remove("on"), 1900);
  };
})();

function Piece({ id, title, first, children, usage, source, stage }: { id: string; title: string; first?: boolean; children: React.ReactNode; usage: string; source: string; stage: React.ReactNode }) {
  const [full, setFull] = React.useState(false);
  const [code, setCode] = React.useState<"usage" | "source" | null>(null);
  const last = React.useRef(0);
  React.useEffect(() => {
    if (!full) return;
    document.body.classList.add("solo"); say("Double-tap the background to leave");
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setFull(false); };
    addEventListener("keydown", key);
    return () => { document.body.classList.remove("solo"); removeEventListener("keydown", key); };
  }, [full]);
  const copy = async () => { try { await navigator.clipboard.writeText(code === "source" ? source : usage); say("Code copied"); } catch { say("Copy was blocked. Select the code instead"); } };
  const Title = first ? "h1" : "h2";
  return (
    <section id={id} className={cn(full && "full")} onPointerUp={(e) => {
      if (!full || !(e.target as Element).matches("section,.in,.stage")) return;
      if (e.timeStamp - last.current < 380) setFull(false);
      last.current = e.timeStamp;
    }}>
      <div className="in">
        <div className="stage">{stage}</div>
        <div className="txt">
          <Title>{title}</Title>
          {children}
          <div className="mt-1.5 flex flex-wrap gap-2">
            <button className="btn primary" onClick={() => setFull(true)}>Full screen</button>
            <button className="btn" aria-expanded={code === "usage"} onClick={() => setCode(code === "usage" ? null : "usage")}>Usage</button>
            <button className="btn" aria-expanded={code === "source"} onClick={() => setCode(code === "source" ? null : "source")}>Source</button>
          </div>
        </div>
      </div>
      {code && (
        <div className="src">
          <div className="flex items-center justify-between py-2 pl-[18px] pr-2 text-sm"><span>{code === "usage" ? "How to use it" : `components/ui/${id}.tsx`}</span><button className="h-11 cursor-pointer rounded-xl px-4 font-medium hover:bg-white/10" onClick={copy}>Copy</button></div>
          <pre tabIndex={0}>{code === "source" ? source : usage}</pre>
        </div>
      )}
    </section>
  );
}

function Page() {
  const [dark, setDark] = React.useState(false);
  const [filled, setFilled] = React.useState(true);
  React.useLayoutEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);
  return (
    <main>
      <div className="top"><ThemeSwitch checked={dark} onCheckedChange={setDark} /></div>
      <Piece id="globe" first title="twiddlekit" usage={globeUsage} source={globeSource}
        stage={<div className="w-full max-w-[480px]"><GlobeDemo filled={filled} /><div className="mx-auto max-w-[340px]"><Switch on={filled} onChange={setFilled}>Fill countries</Switch></div></div>}>
        <p>Playful UI components for React, made to be twiddled with. The first four are for analytics, starting with this sales globe. It glides round to each sale and marks it with a beam of light, and it can fill any country with colour. Drag to spin it, or point at a country.</p>
        <p>Every piece is made of small parts that you can leave out, move or restyle. The colours come from your shadcn theme. All numbers here are made up.</p>
      </Piece>
      <Piece id="stat-card" title="Rolling stat card" usage={statUsage} source={statSource} stage={<StatDemo />}>
        <p>Switch the range and the digits roll into place. Slide a finger along the chart and the number follows.</p>
      </Piece>
      <Piece id="post-lift" title="Post lift chart" usage={liftUsage} source={liftSource} stage={<LiftDemo />}>
        <p>Did the post work? Slide the blue window over any days to compare them with the rest. Pull an edge to resize it.</p>
      </Piece>
      <Piece id="visitor-jar" title="Visitor jar" usage={jarUsage} source={jarSource} stage={<JarDemo />}>
        <p>Everyone on the site right now. They drop in, turn green when they buy, and leave the way you choose below the jar. Point at one to see who it is, or pick it up and toss it. In a big crowd, ten people join up into one bigger character with its number on it.</p>
      </Piece>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Page />);
