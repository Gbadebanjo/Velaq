import type { Metadata } from "next";
import { Hub } from "../_home/Hub";

export const metadata: Metadata = { title: "Business · Velaq" };
export const dynamic = "force-dynamic";

export default function WorkHub() {
  return <Hub tab={3} />;
}
