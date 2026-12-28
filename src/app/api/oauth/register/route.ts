import { NextRequest, NextResponse } from "next/server";
import { MCP_SCOPES, registerOAuthClient } from "@/lib/mcpOAuth";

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
    const body = (await request.json().catch(() => null)) as {
      client_name?: unknown;
      redirect_uris?: unknown;
      token_endpoint_auth_method?: unknown;
      scope?: unknown;
    } | null;

    if (!body || !Array.isArray(body.redirect_uris) || body.redirect_uris.length === 0) {
      return NextResponse.json(
        {
          error: "invalid_client_metadata",
          error_description: "redirect_uris must be a non-empty array of valid URIs",
        },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const redirectUris: string[] = [];
    for (const rawUri of body.redirect_uris) {
      if (typeof rawUri !== "string") {
        return NextResponse.json(
          { error: "invalid_redirect_uri", error_description: "Invalid redirect_uri" },
          { status: 400, headers: CORS_HEADERS }
        );
      }
      try {
        const parsed = new URL(rawUri);
        if (parsed.protocol !== "https:" && parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1") {
          return NextResponse.json(
            {
              error: "invalid_redirect_uri",
              error_description: "Redirect URIs must use https or localhost",
            },
            { status: 400, headers: CORS_HEADERS }
          );
        }
        redirectUris.push(rawUri);
      } catch {
        return NextResponse.json(
          { error: "invalid_redirect_uri", error_description: `Malformed URI: ${rawUri}` },
          { status: 400, headers: CORS_HEADERS }
        );
      }
    }

    const { client, clientSecret } = await registerOAuthClient({
      clientName: typeof body.client_name === "string" ? body.client_name : "ChatGPT MCP Client",
      redirectUris,
      tokenEndpointAuthMethod:
        typeof body.token_endpoint_auth_method === "string"
          ? body.token_endpoint_auth_method
          : "none",
    });

    const responsePayload: Record<string, unknown> = {
      client_id: client.clientId,
      client_id_issued_at: Math.floor(client.createdAt / 1000),
      client_name: client.clientName,
      redirect_uris: client.redirectUris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: client.tokenEndpointAuthMethod,
      scope: MCP_SCOPES.join(" "),
    };
    if (clientSecret) {
      responsePayload.client_secret = clientSecret;
      responsePayload.client_secret_expires_at = 0;
    }

    return NextResponse.json(responsePayload, { status: 201, headers: CORS_HEADERS });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error: "server_error",
        error_description: err instanceof Error ? err.message : "Failed to register client",
      },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
