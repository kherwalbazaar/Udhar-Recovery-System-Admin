import { NextRequest, NextResponse } from "next/server";
import { updateOnlineOrderStatus } from "@/lib/server/onlineCommerceStore";
import type { OrderStatus } from "@/lib/online-types";

const VALID_STATUSES = new Set<OrderStatus>([
  "PENDING_PAYMENT",
  "CONFIRMED",
  "PACKED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
]);

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  try {
    const { orderId } = await context.params;
    const body = await req.json();
    const orderStatus = String(body?.orderStatus || "") as OrderStatus;
    if (!VALID_STATUSES.has(orderStatus)) {
      return NextResponse.json(
        { error: "Invalid order status." },
        { status: 400 }
      );
    }

    const order = await updateOnlineOrderStatus({ orderId, orderStatus });
    return NextResponse.json({ order }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to update order status";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
