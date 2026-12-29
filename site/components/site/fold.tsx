"use client";

import type * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

/** Folds something away instead of cutting it, so what is around it glides into place. */
export function Fold({ on, children }: { on: boolean; children: React.ReactNode }) {
  const calm = useReducedMotion();
  const shut = { height: 0, opacity: 0 };
  return (
    <AnimatePresence initial={false}>
      {on && (
        <motion.div className="overflow-hidden" initial={shut} animate={{ height: "auto", opacity: 1 }} exit={shut} transition={{ duration: calm ? 0 : 0.35, ease: [0.3, 0, 0.1, 1] }}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
