import { Suspense } from "react";
import { SearchView } from "@/components/search/SearchView";
import { PageSkeleton } from "@/components/shell/ui";

export const metadata = { title: "Search" };

export default function SearchPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SearchView />
    </Suspense>
  );
}
