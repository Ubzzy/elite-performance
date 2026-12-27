"use client";

import { PageHeader } from "@/components/app/page-header";
import { useDataStore } from "@/lib/data/provider";

import { InstallSection } from "@/components/app/install-app";

import { AboutSection, AccountSection } from "./account-section";
import { DataSection } from "./data-section";
import {
  AiSection,
  ModulesSection,
  NutritionSection,
  ThemeSection,
  UnitsSection,
} from "./preference-sections";
import { ProfileSection } from "./profile-section";

export function SettingsView({ version }: { version: string }) {
  const { profile } = useDataStore();

  return (
    <>
      <PageHeader title="Settings" description="Your profile, preferences and data, all in one place." />
      {profile ? (
        <div className="flex max-w-3xl flex-col gap-6">
          <ProfileSection profile={profile} />
          <UnitsSection profile={profile} />
          <ThemeSection />
          <InstallSection />
          <NutritionSection profile={profile} />
          <ModulesSection profile={profile} />
          <AiSection profile={profile} />
          <DataSection />
          <AccountSection />
          <AboutSection version={version} />
        </div>
      ) : (
        // The app shell sends visitors without a profile to onboarding; this only flashes briefly.
        <p className="text-sm text-muted" role="status">
          Loading your settings…
        </p>
      )}
    </>
  );
}
