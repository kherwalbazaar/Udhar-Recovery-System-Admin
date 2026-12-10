import { NextRequest, NextResponse } from "next/server";
import {
  deleteOnlineCustomerFromStore,
  setOnlineCustomerBlockedInStore,
} from "@/lib/server/onlineCommerceStore";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function PATCH(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      key?: string;
      email?: string;
      uid?: string;
      blocked?: boolean;
    };
    const result = await setOnlineCustomerBlockedInStore({
      key: body.key,
      email: body.email,
      uid: body.uid,
      blocked: Boolean(body.blocked),
    });
    return NextResponse.json({ ok: true, ...result }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to update customer block status";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      key?: string;
      email?: string;
      uid?: string;
      phone?: string;
    };
    const result = await deleteOnlineCustomerFromStore({
      key: body.key,
      email: body.email,
      uid: body.uid,
      phone: body.phone,
    });
    return NextResponse.json({ ok: true, ...result }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to delete customer from store";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
