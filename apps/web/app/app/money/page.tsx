import type { Metadata } from "next";
import { Hub } from "../_home/Hub";

export const metadata: Metadata = { title: "Finance · Velaq" };
export const dynamic = "force-dynamic";

export default function MoneyHub() {
  return <Hub tab={1} />;
}
