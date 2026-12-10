import { NextResponse } from "next/server";
import { listOnlineCommerceData } from "@/lib/server/onlineCommerceStore";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function GET() {
  try {
    const data = await listOnlineCommerceData();
    return NextResponse.json(data, {
      status: 200,
      headers: { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" },
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to load online orders";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
