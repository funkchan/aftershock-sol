import { NextRequest, NextResponse } from "next/server";
import { getSeismographDataset } from "@/lib/seismograph";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const rawHour = request.nextUrl.searchParams.get("hour");
  let timestamp: number | undefined;
  if (rawHour !== null) {
    const parsed = Number(rawHour);
    if (!Number.isFinite(parsed)) {
      return NextResponse.json({ error: "hour must be a Unix timestamp in seconds or milliseconds" }, { status: 400 });
    }
    timestamp = Math.floor((parsed < 10_000_000_000 ? parsed * 1000 : parsed) / 3_600_000) * 3_600_000;
  }
  const dataset = await getSeismographDataset(timestamp);
  if (timestamp !== undefined && !dataset.selectedShock) {
    return NextResponse.json({ error: "hour is outside the available 14-day window" }, { status: 400 });
  }
  return NextResponse.json(dataset, { headers: { "Cache-Control": "no-store" } });
}
