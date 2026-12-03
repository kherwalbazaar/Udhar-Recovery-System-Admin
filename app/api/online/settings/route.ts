import { NextRequest, NextResponse } from "next/server";
import {
  listOnlineCommerceData,
  updateOnlinePaymentSettings,
} from "@/lib/server/onlineCommerceStore";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await listOnlineCommerceData();
    return NextResponse.json(
      { data: data.settings, connected: data.connected },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to load online settings";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const updated = await updateOnlinePaymentSettings(body || {});
    return NextResponse.json({ data: updated }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to update online settings";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
