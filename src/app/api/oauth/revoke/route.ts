import { NextRequest, NextResponse } from "next/server";
import { revokeAnyToken } from "@/lib/mcpOAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: NextRequest) {
  try {
    const ct = request.headers.get("content-type") || "";
    let token = "";
    if (ct.includes("application/json")) {
      const json = (await request.json().catch(() => ({}))) as { token?: unknown };
      if (typeof json.token === "string") token = json.token;
    } else {
      const text = await request.text();
      token = new URLSearchParams(text).get("token") || "";
    }

    if (token) {
      await revokeAnyToken(token);
    }
    // RFC 7009 recommends 200 OK even if token was unknown or already revoked
    return new NextResponse(null, { status: 200, headers: CORS_HEADERS });
  } catch {
    return new NextResponse(null, { status: 200, headers: CORS_HEADERS });
  }
}
