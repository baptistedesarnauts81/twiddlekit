import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { Footer, Header } from "@/components/site/chrome";
import { countVisits } from "@/components/site/visits";
import { site } from "@/content/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  applicationName: site.name,
  robots: site.launched ? { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } : { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" }] };

/** Sets the theme before anything is drawn, so the page never flashes. */
const theme = `try{var t=localStorage.getItem("theme")}catch(e){}if(t?t==="dark":matchMedia("(prefers-color-scheme:dark)").matches)document.documentElement.classList.add("dark")`;

const live = site.launched && process.env.NODE_ENV === "production";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: theme }} />
        {live && <script dangerouslySetInnerHTML={{ __html: countVisits }} />}
      </head>
      <body><Header />{children}<Footer /></body>
    </html>
  );
}
