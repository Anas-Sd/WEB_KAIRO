import { NextRequest, NextResponse } from "next/server";
import {
  constantTimeEquals,
  consumeAuthorizationCode,
  issueTokenPair,
  resolveOAuthClient,
  rotateRefreshToken,
  sha256Hex,
} from "@/lib/mcpOAuth";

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

function parseBasicAuth(header: string | null): { clientId: string; clientSecret: string } | null {
  if (!header || !header.toLowerCase().startsWith("basic ")) return null;
  try {
    const raw = Buffer.from(header.slice(6).trim(), "base64").toString("utf8");
    const idx = raw.indexOf(":");
    if (idx === -1) return null;
    return {
      clientId: decodeURIComponent(raw.slice(0, idx)),
      clientSecret: decodeURIComponent(raw.slice(idx + 1)),
    };
  } catch {
    return null;
  }
}

async function parseTokenBody(request: NextRequest): Promise<Record<string, string>> {
  const ct = request.headers.get("content-type") || "";
  if (ct.includes("application/json")) {
    const obj = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj || {})) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  }
  const text = await request.text();
  const params = new URLSearchParams(text);
  const out: Record<string, string> = {};
  for (const [k, v] of params.entries()) {
    out[k] = v;
  }
  return out;
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseTokenBody(request);
    const basic = parseBasicAuth(request.headers.get("authorization"));

    const clientId = basic?.clientId || body.client_id || "";
    const clientSecret = basic?.clientSecret || body.client_secret || "";
    const grantType = body.grant_type || "";

    if (!clientId) {
      return NextResponse.json(
        { error: "invalid_request", error_description: "Missing client_id" },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const client = await resolveOAuthClient(clientId);
    if (!client) {
      return NextResponse.json(
        { error: "invalid_client", error_description: "Unknown client_id" },
        { status: 401, headers: CORS_HEADERS }
      );
    }

    if (client.clientSecretHash) {
      if (!clientSecret || !constantTimeEquals(sha256Hex(clientSecret), client.clientSecretHash)) {
        return NextResponse.json(
          { error: "invalid_client", error_description: "Invalid client_secret" },
          { status: 401, headers: CORS_HEADERS }
        );
      }
    }

    if (grantType === "authorization_code") {
      const code = body.code || "";
      const redirectUri = body.redirect_uri || "";
      const codeVerifier = body.code_verifier || "";

      if (!code || !redirectUri || !codeVerifier) {
        return NextResponse.json(
          {
            error: "invalid_request",
            error_description: "code, redirect_uri, and code_verifier are required",
          },
          { status: 400, headers: CORS_HEADERS }
        );
      }

      const consumed = await consumeAuthorizationCode({
        code,
        clientId,
        redirectUri,
        codeVerifier,
      });

      if (!consumed.ok) {
        return NextResponse.json(
          { error: "invalid_grant", error_description: consumed.error },
          { status: 400, headers: CORS_HEADERS }
        );
      }

      const tokens = await issueTokenPair({
        userCode: consumed.record.userCode,
        clientId: consumed.record.clientId,
        scope: consumed.record.scope,
        issueRefresh: true,
      });

      return NextResponse.json(tokens, {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          "Cache-Control": "no-store",
          Pragma: "no-cache",
        },
      });
    }

    if (grantType === "refresh_token") {
      const refreshToken = body.refresh_token || "";
      if (!refreshToken) {
        return NextResponse.json(
          { error: "invalid_request", error_description: "Missing refresh_token" },
          { status: 400, headers: CORS_HEADERS }
        );
      }

      const rotated = await rotateRefreshToken({ refreshToken, clientId });
      if (!rotated.ok) {
        return NextResponse.json(
          { error: "invalid_grant", error_description: rotated.error },
          { status: 400, headers: CORS_HEADERS }
        );
      }

      return NextResponse.json(rotated.tokens, {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          "Cache-Control": "no-store",
          Pragma: "no-cache",
        },
      });
    }

    return NextResponse.json(
      {
        error: "unsupported_grant_type",
        error_description: "Supported grant_type values: authorization_code, refresh_token",
      },
      { status: 400, headers: CORS_HEADERS }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error: "server_error",
        error_description: err instanceof Error ? err.message : "Token exchange failed",
      },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
