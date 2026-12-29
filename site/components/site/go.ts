"use client";

import { useRouter } from "next/navigation";

export { usePathname as usePath } from "next/navigation";

/** Opens a page of the site from code, where a link won't do. */
export function useGo() {
  const router = useRouter();
  return (href: string) => router.push(href);
}
