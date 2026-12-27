"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";

import { PageHeader } from "@/components/app/page-header";
import { Segmented } from "@/components/ui/segmented";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDataStore, useStore } from "@/lib/data/provider";
import { localIsoDate, sessionLocalDate } from "@/lib/domain/coach/context";
import { useAsync } from "@/lib/hooks/use-async";

import { BodyTab } from "./body-tab";
import { NutritionTab } from "./nutrition-tab";
import { OverviewTab } from "./overview-tab";
import { PhotosTab } from "./photos-tab";
import { RecordsTab } from "./records-tab";
import { RANGE_SHORT, RANGES, isRangeKey, resolveRange, type RangeKey } from "./range";
import { LoadError, TabSkeleton } from "./shared";
import { StrengthTab } from "./strength-tab";
import { VolumeTab } from "./volume-tab";

const TABS = ["overview", "body", "strength", "records", "volume", "photos", "nutrition"] as const;
type TabKey = (typeof TABS)[number];
const TAB_LABEL: Record<TabKey, string> = {
  overview: "Overview",
  body: "Body",
  strength: "Strength",
  records: "Records",
  volume: "Volume",
  photos: "Photos",
  nutrition: "Nutrition",
};

export function ProgressView() {
  const store = useStore();
  const { profile } = useDataStore();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const nutritionOn = profile?.nutritionEnabled ?? false;
  const tabs = TABS.filter((t) => t !== "nutrition" || nutritionOn);
  const requested = params.get("tab");
  const tab: TabKey = (tabs as readonly string[]).includes(requested ?? "")
    ? (requested as TabKey)
    : "overview";
  const rangeParam = params.get("range");
  const rangeKey: RangeKey = isRangeKey(rangeParam) ? rangeParam : "12w";

  const setParam = React.useCallback(
    (key: string, value: string) => {
      const next = new URLSearchParams(params.toString());
      next.set(key, value);
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [params, pathname, router],
  );

  const { data, error, loading, reload } = useAsync(async () => {
    const [program, sessions, bodyMetrics] = await Promise.all([
      store.getActiveProgram(),
      store.listSessions(),
      store.listBodyMetrics(),
    ]);
    return {
      program,
      sessions: sessions.filter((s) => s.session.completedAt),
      bodyMetrics: [...bodyMetrics].sort((a, b) => a.measuredOn.localeCompare(b.measuredOn)),
      today: localIsoDate(),
    };
  }, [store]);

  const range = React.useMemo(() => {
    if (!data) return null;
    const dates = [
      ...data.sessions.map(sessionLocalDate),
      ...data.bodyMetrics.map((m) => m.measuredOn),
    ].sort();
    return resolveRange(rangeKey, data.today, dates[0] ?? null);
  }, [data, rangeKey]);

  if (!profile) return null;

  let body: React.ReactNode;
  if (error && !data) body = <LoadError what="your progress" onRetry={reload} />;
  else if (!data || !range) body = <TabSkeleton />;
  else {
    const common = { profile, range, today: data.today };
    body = (
      <>
        <TabsContent value="overview">
          <OverviewTab
            {...common}
            sessions={data.sessions}
            bodyMetrics={data.bodyMetrics}
            program={data.program}
          />
        </TabsContent>
        <TabsContent value="body">
          <BodyTab {...common} bodyMetrics={data.bodyMetrics} onChanged={reload} busy={loading} />
        </TabsContent>
        <TabsContent value="strength">
          <StrengthTab {...common} sessions={data.sessions} />
        </TabsContent>
        <TabsContent value="records">
          <RecordsTab {...common} sessions={data.sessions} />
        </TabsContent>
        <TabsContent value="volume">
          <VolumeTab {...common} sessions={data.sessions} program={data.program} />
        </TabsContent>
        <TabsContent value="photos">
          <PhotosTab today={data.today} />
        </TabsContent>
        {nutritionOn ? (
          <TabsContent value="nutrition">
            <NutritionTab {...common} />
          </TabsContent>
        ) : null}
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Progress"
        description={
          <>
            Trends over vanity metrics: strength, body measurements, consistency and volume.{" "}
            <Link href="/app/review" className="font-medium text-accent-ink hover:text-accent-hover">
              Open this week&apos;s review
            </Link>
          </>
        }
        actions={
          tab !== "photos" ? (
            <Segmented
              label="Date range"
              size="sm"
              value={rangeKey}
              onValueChange={(v) => setParam("range", v)}
              options={RANGES.map((r) => ({ value: r, label: RANGE_SHORT[r] }))}
            />
          ) : null
        }
      />
      <Tabs value={tab} onValueChange={(v) => setParam("tab", v)}>
        <TabsList label="Progress sections">
          {tabs.map((t) => (
            <TabsTrigger key={t} value={t}>
              {TAB_LABEL[t]}
            </TabsTrigger>
          ))}
        </TabsList>
        {body}
      </Tabs>
    </>
  );
}
