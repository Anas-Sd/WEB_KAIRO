import { NextRequest, NextResponse } from "next/server";
import {
  createAuthorizationCode,
  getRequestOrigin,
  isValidRedirectUriForClient,
  MCP_SCOPES,
  resolveOAuthClient,
  verifyKairoAccessCode,
} from "@/lib/mcpOAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function buildRedirectUrl(
  redirectUri: string,
  params: Record<string, string | undefined | null>
): string {
  const url = new URL(redirectUri);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      url.searchParams.set(k, v);
    }
  }
  return url.toString();
}

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const mode = sp.get("mode");

  if (mode !== "info") {
    const origin = getRequestOrigin(request);
    return NextResponse.redirect(`${origin}/oauth/authorize?${sp.toString()}`);
  }

  const clientId = sp.get("client_id") || "";
  const redirectUri = sp.get("redirect_uri") || "";
  const responseType = sp.get("response_type") || "";
  const codeChallenge = sp.get("code_challenge") || "";
  const codeChallengeMethod = sp.get("code_challenge_method") || "";

  if (!clientId || !redirectUri) {
    return NextResponse.json(
      { valid: false, error: "Missing client_id or redirect_uri." },
      { status: 400 }
    );
  }
  if (responseType !== "code") {
    return NextResponse.json(
      { valid: false, error: "Unsupported response_type. Expected 'code'." },
      { status: 400 }
    );
  }
  if (!codeChallenge || codeChallengeMethod !== "S256") {
    return NextResponse.json(
      { valid: false, error: "PKCE with code_challenge_method=S256 is required." },
      { status: 400 }
    );
  }

  const client = await resolveOAuthClient(clientId);
  if (!client) {
    return NextResponse.json(
      { valid: false, error: "Unknown OAuth client_id. Please reconnect in ChatGPT." },
      { status: 400 }
    );
  }
  if (!isValidRedirectUriForClient(client, redirectUri)) {
    return NextResponse.json(
      { valid: false, error: "redirect_uri is not registered for this client." },
      { status: 400 }
    );
  }

  return NextResponse.json({
    valid: true,
    clientName: client.clientName,
    clientId: client.clientId,
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as {
      accessCode?: string;
      decision?: "allow" | "deny";
      client_id?: string;
      redirect_uri?: string;
      response_type?: string;
      scope?: string;
      state?: string;
      code_challenge?: string;
      code_challenge_method?: string;
      resource?: string;
    } | null;

    if (!body) {
      return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
    }

    const clientId = body.client_id || "";
    const redirectUri = body.redirect_uri || "";
    const client = await resolveOAuthClient(clientId);

    if (!client || !isValidRedirectUriForClient(client, redirectUri)) {
      return NextResponse.json(
        { error: "Invalid client_id or unregistered redirect_uri." },
        { status: 400 }
      );
    }

    if (body.decision === "deny") {
      return NextResponse.json({
        redirectUrl: buildRedirectUrl(redirectUri, {
          error: "access_denied",
          error_description: "User denied access",
          state: body.state,
        }),
      });
    }

    if (body.response_type !== "code") {
      return NextResponse.json(
        { error: "Unsupported response_type." },
        { status: 400 }
      );
    }

    if (!body.code_challenge || body.code_challenge_method !== "S256") {
      return NextResponse.json(
        { error: "PKCE code_challenge with S256 is required." },
        { status: 400 }
      );
    }

    const accessCode = (body.accessCode || "").trim();
    if (!accessCode) {
      return NextResponse.json(
        { error: "Please enter your Kairo Access Code." },
        { status: 400 }
      );
    }

    const user = await verifyKairoAccessCode(accessCode);
    if (!user) {
      return NextResponse.json(
        { error: "Invalid Kairo Access Code. Please check and try again." },
        { status: 401 }
      );
    }

    const requestedScopes = (body.scope || "")
      .split(/\s+/)
      .filter((s) => (MCP_SCOPES as readonly string[]).includes(s));
    const effectiveScope =
      requestedScopes.length > 0 ? requestedScopes.join(" ") : MCP_SCOPES.join(" ");

    const authCode = await createAuthorizationCode({
      clientId,
      redirectUri,
      userCode: user.code,
      scope: effectiveScope,
      codeChallenge: body.code_challenge,
      resource: body.resource,
    });

    return NextResponse.json({
      redirectUrl: buildRedirectUrl(redirectUri, {
        code: authCode,
        state: body.state,
      }),
      userName: user.name,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Authorization failed" },
      { status: 500 }
    );
  }
}
