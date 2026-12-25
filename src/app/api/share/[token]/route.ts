import { NextRequest, NextResponse } from "next/server";
import { getShareCookieName, resolveShareView } from "@/lib/shareServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const cookieName = getShareCookieName(token);
  const rawCookie = request.cookies.get(cookieName)?.value;

  const { httpStatus, body } = await resolveShareView(token, rawCookie);
  return NextResponse.json(body, {
    status: httpStatus,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}
