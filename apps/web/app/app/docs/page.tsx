import type { Metadata } from "next";
import { Hub } from "../_home/Hub";

export const metadata: Metadata = { title: "Docs · Velaq" };
export const dynamic = "force-dynamic";

export default function DocsHub() {
  return <Hub tab={2} />;
}
