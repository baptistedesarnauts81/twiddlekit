import type { Metadata } from "next";
import { MissingPage } from "@/components/site/missing-page";

export const metadata: Metadata = { title: { absolute: "Page not found | twiddlekit" }, robots: { index: false } };

export default function NotFound() {
  return <MissingPage />;
}
