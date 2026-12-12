import { Dashboard } from "@/components/dashboard";
import { getSeismographDataset } from "@/lib/seismograph";
import { after } from "next/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function Home() {
  const initialData = await getSeismographDataset(undefined, (task) => after(async () => { await task(); }));
  return <Dashboard initialData={initialData} />;
}
