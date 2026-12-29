"use client";

import * as React from "react";
import { Choice, PushButton } from "@/components/site/controls";
import { VisitorJar, type Exit, type Visitor } from "@/components/ui/visitor-jar";
import type { DemoProps } from ".";
import { people } from "./data";

const ways: [Exit, string][] = [["close", "Close tab"], ["balloon", "Balloon"], ["ufo", "UFO"], ["portal", "Portal"]];
const sizes: [number, string][] = [[20, "20"], [100, "100"], [1000, "1,000"], [10000, "10,000"]];

function VisitorJarDemo({ controls }: DemoProps) {
  const [size, setSize] = React.useState(20);
  const [here, setHere] = React.useState<Visitor[]>(() => people(0, 20));
  const [exit, setExit] = React.useState<Exit>("close");
  const next = React.useRef(20);
  const arrive = React.useCallback((n = 1) => {
    const from = next.current;
    next.current += n;
    setHere((all) => [...all, ...people(from, n).map((v) => (n > 1 ? v : { ...v, bought: false }))]);
  }, []);
  const buy = React.useCallback(() => setHere((all) => {
    const i = all.findLastIndex((v) => !v.bought);
    return all.map((v, k) => (k === i ? { ...v, bought: true } : v));
  }), []);
  const leave = React.useCallback(() => setHere((all) => {
    const i = Math.floor(Math.random() * all.length);
    return all.length > 1 ? all.filter((_, k) => k !== i) : all;
  }), []);
  const count = here.length;
  React.useEffect(() => {
    const timer = setTimeout(() => {
      const roll = Math.random();
      if (count < size * 0.8) arrive();
      else if (count > size * 1.1) leave();
      else if (roll < 0.25) buy();
      else if (roll < 0.62) leave();
      else arrive();
    }, 3000);
    return () => clearTimeout(timer);
  }, [here, count, size, arrive, buy, leave]);
  const fill = (n: number) => {
    setSize(n);
    if (n > count) arrive(n - count);
    else setHere((all) => all.slice(-n));
  };
  return (
    <div className="flex w-full flex-col items-center gap-5">
      <VisitorJar visitors={here} exit={exit} className="max-w-[340px]">
        <VisitorJar.Count />
        <VisitorJar.Glass />
        <VisitorJar.Tooltip />
      </VisitorJar>
      {controls && (
        <div className="grid w-full max-w-[420px] gap-3">
          <div className="grid grid-cols-3 gap-2">
            <PushButton onClick={() => arrive()}>Arrive</PushButton>
            <PushButton onClick={buy}>Buy</PushButton>
            <PushButton onClick={leave}>Leave</PushButton>
          </div>
          <Choice label="People in the jar" items={sizes} value={size} onChange={fill} />
          <Choice label="Way to leave" items={ways} value={exit} onChange={(way) => { setExit(way); leave(); }} />
        </div>
      )}
    </div>
  );
}

export default VisitorJarDemo;
