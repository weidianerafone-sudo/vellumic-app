import { DataProvider } from "@/lib/data-store";

/** Print pages: the user's data without the app shell. */
export default function PrintLayout({ children }: LayoutProps<"/print">) {
  return <DataProvider>{children}</DataProvider>;
}
