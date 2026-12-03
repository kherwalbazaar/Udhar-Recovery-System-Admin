import { NextRequest, NextResponse } from "next/server";
import { cancelAndRefundOnlineOrder } from "@/lib/server/onlineCommerceStore";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  try {
    const { orderId } = await context.params;
    const body = await req.json().catch(() => ({}));
    const reason = typeof body?.reason === "string" ? body.reason : undefined;

    const result = await cancelAndRefundOnlineOrder({ orderId, reason });
    return NextResponse.json(result, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to cancel/refund order";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
