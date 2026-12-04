import { Suspense } from "react";
import { JournalView } from "@/components/journal/JournalView";
import { PageSkeleton } from "@/components/shell/ui";

export const metadata = { title: "Journal · Vellumic" };

export default function JournalPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <JournalView />
    </Suspense>
  );
}
