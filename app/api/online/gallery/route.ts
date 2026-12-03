import { NextRequest, NextResponse } from "next/server";
import {
  addOnlineGalleryImage,
  deleteOnlineGalleryImage,
  listOnlineGalleryImages,
} from "@/lib/server/onlineCommerceStore";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const images = await listOnlineGalleryImages();
    return NextResponse.json(
      { images },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to load gallery images";
    return NextResponse.json({ error: message, images: [] }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const url = String(body?.url || "").trim();
    const label = typeof body?.label === "string" ? body.label : undefined;

    if (!url) {
      return NextResponse.json(
        { error: "Please paste a valid image URL." },
        { status: 400 }
      );
    }

    const image = await addOnlineGalleryImage({ url, label });
    return NextResponse.json({ image }, { status: 201 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to save image link";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id") || "";
    if (!id) {
      return NextResponse.json(
        { error: "Image ID is required." },
        { status: 400 }
      );
    }
    await deleteOnlineGalleryImage(id);
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to delete gallery image";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
