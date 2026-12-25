import { NextRequest, NextResponse } from "next/server";
import {
  getShareCookieName,
  resolveShareView,
  verifyAndUnlockShareFolder,
} from "@/lib/shareServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  let body: { lockTargetId?: string; pin?: string } = {};
  try {
    body = (await request.json()) as { lockTargetId?: string; pin?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const lockTargetId = typeof body.lockTargetId === "string" ? body.lockTargetId.trim() : "";
  const pin = typeof body.pin === "string" ? body.pin : "";

  if (!lockTargetId || !pin) {
    return NextResponse.json(
      { error: "lockTargetId and pin are required" },
      { status: 400 }
    );
  }

  const cookieName = getShareCookieName(token);
  const rawCookie = request.cookies.get(cookieName)?.value;

  const result = await verifyAndUnlockShareFolder(
    token,
    lockTargetId,
    pin,
    rawCookie
  );

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      {
        status: result.httpStatus,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  const response = NextResponse.json(result.view, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });

  response.cookies.set(result.cookieName, result.cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });

  return response;
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const cookieName = getShareCookieName(token);

  const { httpStatus, body } = await resolveShareView(token, undefined);
  const response = NextResponse.json(body, {
    status: httpStatus,
    headers: { "Cache-Control": "no-store" },
  });

  response.cookies.set(cookieName, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });

  return response;
}
