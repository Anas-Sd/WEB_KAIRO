import { NextRequest, NextResponse } from "next/server";
import { getRequestOrigin, MCP_SCOPES } from "@/lib/mcpOAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ resourcePath?: string[] }> }
) {
  const origin = getRequestOrigin(request);
  const { resourcePath } = await context.params;
  const suffix =
    resourcePath && resourcePath.length > 0 ? `/${resourcePath.join("/")}` : "/api/mcp";

  return NextResponse.json(
    {
      resource: `${origin}${suffix}`,
      authorization_servers: [origin],
      scopes_supported: [...MCP_SCOPES],
      bearer_methods_supported: ["header"],
    },
    {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        "Cache-Control": "no-store",
      },
    }
  );
}
