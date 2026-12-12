import { NextResponse } from "next/server";
import { isCoinGeckoConfigured } from "@/lib/coingecko";

export function GET() {
  return NextResponse.json({
    status: "ok",
    service: "aftershock",
    ...(process.env.NODE_ENV === "production" ? {} : { liveDataConfigured: isCoinGeckoConfigured() }),
  } as const);
}
