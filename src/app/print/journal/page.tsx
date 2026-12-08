import { Suspense } from "react";
import { JournalPrint } from "@/components/journal/JournalPrint";

export const metadata = { title: "Journal export · Vellumic" };

export default function JournalPrintPage() {
  return (
    <Suspense fallback={null}>
      <JournalPrint />
    </Suspense>
  );
}
