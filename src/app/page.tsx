import { Dashboard } from "@/components/dashboard";
import { getSeismographDataset } from "@/lib/seismograph";

export const dynamic = "force-dynamic";

export default async function Home() {
  const initialData = await getSeismographDataset();
  return <Dashboard initialData={initialData} />;
}
