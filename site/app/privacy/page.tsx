import { PrivacyPage } from "@/components/site/privacy-page";
import { meta } from "@/content/meta";

export const metadata = meta({ path: "/privacy/", title: "Privacy", description: "What twiddlekit.dev counts when you visit, copy or install, the cookie it keeps, and a switch to turn the counting off." });

export default function Page() {
  return <PrivacyPage />;
}
