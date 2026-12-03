import { NextRequest, NextResponse } from "next/server";
import { collectOnlineCodRemaining } from "@/lib/server/onlineCommerceStore";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  try {
    const { orderId } = await context.params;
    const body = await req.json();
    const collectedAmount = Number(body?.collectedAmount);
    const collectionMethod = body?.collectionMethod === "UPI" ? "UPI" : "Cash";
    const note = typeof body?.note === "string" ? body.note : undefined;

    const result = await collectOnlineCodRemaining({
      orderId,
      collectedAmount,
      collectionMethod,
      note,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to collect COD payment";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
