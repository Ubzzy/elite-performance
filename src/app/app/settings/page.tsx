import type { Metadata } from "next";

import { SettingsView } from "@/components/settings/settings-view";

import packageJson from "../../../../package.json";

export const metadata: Metadata = { title: "Settings" };

export default function Page() {
  // Read at build time on the server; only the version string reaches the client.
  return <SettingsView version={packageJson.version} />;
}
