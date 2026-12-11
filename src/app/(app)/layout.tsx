import { IconRail } from "@/components/shell/IconRail";
import { MobileTabBar } from "@/components/shell/MobileNav";
import { AppMain } from "@/components/shell/AppMain";
import { DataProvider } from "@/lib/data-store";
import { LabProvider } from "@/lib/lab-store";
import { GoalsProvider } from "@/lib/goals-store";
import { TagsProvider } from "@/lib/tags-store";
import { RuleNudge } from "@/components/lab/LabWidgets";
import { ReminderScheduler } from "@/components/reminders/ReminderScheduler";
import { Toaster } from "@/lib/toast";
import { CommandLayer } from "@/components/shell/CommandPalette";
import { SyncStatus } from "@/components/shell/SyncStatus";
import { AlertLayer } from "@/components/alerts/AlertLayer";

/** Shared app shell: icon rail on the left (bottom tab bar on phones). */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <DataProvider>
      <LabProvider>
        <GoalsProvider>
          <TagsProvider>
            <ReminderScheduler />
            <div className="flex h-dvh bg-canvas text-ink md:p-3 lg:p-4">
              <div className="flex min-w-0 flex-1 overflow-hidden bg-surface md:rounded-3xl md:border md:border-line md:shadow-[0_20px_50px_-20px_rgb(0_0_0/0.25)]">
                <IconRail />
                <AppMain>{children}</AppMain>
              </div>
              <MobileTabBar />
            </div>
            <RuleNudge />
            <CommandLayer />
            {/* Phones: top centre. Larger screens: bottom left, next to the icon rail. */}
            <SyncStatus className="inset-x-0 top-[max(0.5rem,env(safe-area-inset-top))] md:inset-x-auto md:left-28 md:top-auto md:bottom-7" />
            <AlertLayer />
            <Toaster />
          </TagsProvider>
        </GoalsProvider>
      </LabProvider>
    </DataProvider>
  );
}
