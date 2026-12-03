import { NextRequest, NextResponse } from "next/server";
import {
  fetchOnlineProducts,
  mutateOnlineProduct,
} from "@/lib/server/onlineCommerceStore";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const products = await fetchOnlineProducts();
    return NextResponse.json(
      { products },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to load online products";
    return NextResponse.json({ error: message, products: [] }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const product = body?.data ?? body;
    if (!product?.name || !product?.slug || !product?.price) {
      return NextResponse.json(
        { error: "Product name, slug, and price are required." },
        { status: 400 }
      );
    }

    const res = await mutateOnlineProduct("create", {
      data: {
        ...product,
        productName: product.productName || product.name,
        name: product.name || product.productName,
        sellingPrice: product.sellingPrice || product.price,
        categorySlug: product.categorySlug || product.category || "",
      },
    });

    if (res.status === "error") {
      return NextResponse.json(
        { error: res.message || "Failed to add product" },
        { status: 400 }
      );
    }
    return NextResponse.json(res, { status: 201 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to create online product";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const product = body?.data ?? body;
    if (!product?.slug) {
      return NextResponse.json(
        { error: "Product slug is required for update." },
        { status: 400 }
      );
    }

    const res = await mutateOnlineProduct("update", {
      data: {
        ...product,
        productName: product.productName || product.name,
        name: product.name || product.productName,
        sellingPrice: product.sellingPrice || product.price,
        categorySlug: product.categorySlug || product.category || "",
      },
    });

    if (res.status === "error") {
      return NextResponse.json(
        { error: res.message || "Failed to update product" },
        { status: 400 }
      );
    }
    return NextResponse.json(res, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to update online product";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const slugParam = req.nextUrl.searchParams.get("slug");
    let slug = slugParam || "";
    if (!slug) {
      const body = await req.json().catch(() => ({}));
      slug = String(body?.slug || "");
    }
    if (!slug) {
      return NextResponse.json(
        { error: "Product slug is required for deletion." },
        { status: 400 }
      );
    }

    const res = await mutateOnlineProduct("delete", { slug });
    if (res.status === "error") {
      return NextResponse.json(
        { error: res.message || "Failed to delete product" },
        { status: 400 }
      );
    }
    return NextResponse.json(res, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to delete online product";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
