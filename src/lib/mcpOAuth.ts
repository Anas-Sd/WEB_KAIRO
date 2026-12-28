import crypto from "node:crypto";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/supabase";
import { CANONICAL_SHARE_ORIGIN } from "@/lib/shareUtils";

export const MCP_SYSTEM_USER_CODE = "__KAIRO_MCP_SYSTEM__";
export const MCP_SCOPES = ["tasks:read", "tasks:write", "offline_access"] as const;
const ACCESS_TOKEN_TTL_SEC = 3600; // 1 hour
const REFRESH_TOKEN_TTL_SEC = 30 * 24 * 3600; // 30 days
const AUTH_CODE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const EXPORT_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes

export function getServerSupabase(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function getRequestOrigin(request?: Request): string {
  if (!request) return CANONICAL_SHARE_ORIGIN;
  try {
    const headers = request.headers;
    const forwardedHost = headers.get("x-forwarded-host") || headers.get("host");
    const forwardedProto = headers.get("x-forwarded-proto") || "https";
    if (forwardedHost) {
      if (forwardedHost.startsWith("localhost") || forwardedHost.startsWith("127.0.0.1")) {
        return `http://${forwardedHost}`;
      }
      return `${forwardedProto}://${forwardedHost}`;
    }
    const url = new URL(request.url);
    return url.origin;
  } catch {
    return CANONICAL_SHARE_ORIGIN;
  }
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function sha256Base64Url(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("base64url");
}

export function constantTimeEquals(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a, "utf8").digest();
  const hb = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(ha, hb);
}

let cachedSecret: string | null = null;

export async function getMcpSigningSecret(): Promise<string> {
  if (process.env.MCP_OAUTH_SECRET && process.env.MCP_OAUTH_SECRET.trim().length >= 16) {
    return process.env.MCP_OAUTH_SECRET.trim();
  }
  if (cachedSecret) return cachedSecret;

  const db = getServerSupabase();
  const { data } = await db
    .from("tasks")
    .select("notes")
    .eq("id", "sys_mcp_server_secret")
    .eq("user_code", MCP_SYSTEM_USER_CODE)
    .maybeSingle();

  if (data?.notes && data.notes.length >= 32) {
    cachedSecret = data.notes;
    return data.notes;
  }

  const generated = crypto.randomBytes(32).toString("hex");
  const now = Date.now();
  await db.from("tasks").upsert(
    {
      id: "sys_mcp_server_secret",
      user_code: MCP_SYSTEM_USER_CODE,
      title: "__SYSTEM_MCP_CONFIG__",
      notes: generated,
      due_date: "2099-01-01",
      due_time: "12:00",
      section: "TODAY",
      is_completed: false,
      created_at: now,
      updated_at: now,
    },
    { onConflict: "id" }
  );
  cachedSecret = generated;
  return generated;
}

async function putSystemRecord(id: string, title: string, payload: unknown): Promise<void> {
  const db = getServerSupabase();
  const now = Date.now();
  const { error } = await db.from("tasks").upsert(
    {
      id,
      user_code: MCP_SYSTEM_USER_CODE,
      title,
      notes: JSON.stringify(payload),
      due_date: "2099-01-01",
      due_time: "12:00",
      section: "TODAY",
      is_completed: false,
      created_at: now,
      updated_at: now,
    },
    { onConflict: "id" }
  );
  if (error) {
    throw new Error(`OAuth store write failed: ${error.message}`);
  }
}

async function getSystemRecord<T>(id: string, expectedTitle: string): Promise<T | null> {
  const db = getServerSupabase();
  const { data, error } = await db
    .from("tasks")
    .select("title, notes")
    .eq("id", id)
    .eq("user_code", MCP_SYSTEM_USER_CODE)
    .maybeSingle();
  if (error || !data || data.title !== expectedTitle || !data.notes) return null;
  try {
    return JSON.parse(data.notes) as T;
  } catch {
    return null;
  }
}

async function deleteSystemRecord(id: string): Promise<void> {
  const db = getServerSupabase();
  await db.from("tasks").delete().eq("id", id).eq("user_code", MCP_SYSTEM_USER_CODE);
}

// ==========================================
// REGISTERED OAUTH CLIENTS (RFC 7591 / CIMD)
// ==========================================

export interface StoredOAuthClient {
  clientId: string;
  clientSecretHash?: string | null;
  clientName: string;
  redirectUris: string[];
  tokenEndpointAuthMethod: "none" | "client_secret_post" | "client_secret_basic";
  createdAt: number;
}

export async function registerOAuthClient(input: {
  clientName?: string;
  redirectUris: string[];
  tokenEndpointAuthMethod?: string;
}): Promise<{ client: StoredOAuthClient; clientSecret?: string }> {
  const clientId = `kairo_cli_${crypto.randomBytes(12).toString("hex")}`;
  const requestedMethod = input.tokenEndpointAuthMethod;
  const authMethod: StoredOAuthClient["tokenEndpointAuthMethod"] =
    requestedMethod === "client_secret_post" || requestedMethod === "client_secret_basic"
      ? requestedMethod
      : "none";

  let clientSecret: string | undefined;
  let clientSecretHash: string | null = null;
  if (authMethod !== "none") {
    clientSecret = `kairo_sec_${crypto.randomBytes(24).toString("hex")}`;
    clientSecretHash = sha256Hex(clientSecret);
  }

  const client: StoredOAuthClient = {
    clientId,
    clientSecretHash,
    clientName: (input.clientName || "ChatGPT MCP Client").slice(0, 120),
    redirectUris: input.redirectUris,
    tokenEndpointAuthMethod: authMethod,
    createdAt: Date.now(),
  };

  await putSystemRecord(`sys_mcp_client_${clientId}`, "__SYSTEM_MCP_CLIENT__", client);
  return { client, clientSecret };
}

export async function resolveOAuthClient(clientId: string): Promise<StoredOAuthClient | null> {
  if (!clientId) return null;
  if (/^kairo_cli_[a-f0-9]{24}$/.test(clientId)) {
    return getSystemRecord<StoredOAuthClient>(
      `sys_mcp_client_${clientId}`,
      "__SYSTEM_MCP_CLIENT__"
    );
  }

  // Optional RFC / MCP CIMD support: HTTPS URL client_id pointing to JSON client metadata
  if (/^https:\/\/[^\s]+$/i.test(clientId)) {
    try {
      const resp = await fetch(clientId, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(4000),
      });
      if (!resp.ok) return null;
      const meta = (await resp.json()) as {
        client_id?: string;
        client_name?: string;
        redirect_uris?: unknown;
      };
      if (
        meta?.client_id === clientId &&
        Array.isArray(meta.redirect_uris) &&
        meta.redirect_uris.every((u) => typeof u === "string")
      ) {
        return {
          clientId,
          clientSecretHash: null,
          clientName: typeof meta.client_name === "string" ? meta.client_name : "External MCP Client",
          redirectUris: meta.redirect_uris as string[],
          tokenEndpointAuthMethod: "none",
          createdAt: Date.now(),
        };
      }
    } catch {
      return null;
    }
  }

  return null;
}

export function isValidRedirectUriForClient(client: StoredOAuthClient, redirectUri: string): boolean {
  if (!redirectUri) return false;
  if (client.redirectUris.includes(redirectUri)) return true;
  // Allow localhost port variations if client registered loopback
  try {
    const parsed = new URL(redirectUri);
    if (
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") &&
      client.redirectUris.some((u) => {
        try {
          const cu = new URL(u);
          return cu.hostname === parsed.hostname && cu.pathname === parsed.pathname;
        } catch {
          return false;
        }
      })
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

// ==========================================
// AUTHORIZATION CODES (PKCE S256)
// ==========================================

export interface StoredAuthCode {
  codeHash: string;
  clientId: string;
  redirectUri: string;
  userCode: string;
  scope: string;
  codeChallenge: string;
  codeChallengeMethod: "S256";
  resource?: string | null;
  expiresAt: number;
}

export async function createAuthorizationCode(input: {
  clientId: string;
  redirectUri: string;
  userCode: string;
  scope: string;
  codeChallenge: string;
  resource?: string | null;
}): Promise<string> {
  const code = `kairo_ac_${crypto.randomBytes(24).toString("base64url")}`;
  const codeHash = sha256Hex(code);
  const record: StoredAuthCode = {
    codeHash,
    clientId: input.clientId,
    redirectUri: input.redirectUri,
    userCode: input.userCode,
    scope: input.scope,
    codeChallenge: input.codeChallenge,
    codeChallengeMethod: "S256",
    resource: input.resource || null,
    expiresAt: Date.now() + AUTH_CODE_TTL_MS,
  };
  await putSystemRecord(`sys_mcp_code_${codeHash}`, "__SYSTEM_MCP_CODE__", record);
  return code;
}

export async function consumeAuthorizationCode(params: {
  code: string;
  clientId: string;
  redirectUri: string;
  codeVerifier: string;
}): Promise<{ ok: true; record: StoredAuthCode } | { ok: false; error: string }> {
  const codeHash = sha256Hex(params.code);
  const rowId = `sys_mcp_code_${codeHash}`;
  const record = await getSystemRecord<StoredAuthCode>(rowId, "__SYSTEM_MCP_CODE__");
  // Delete immediately so auth codes are strictly single-use
  await deleteSystemRecord(rowId);

  if (!record) {
    return { ok: false, error: "Authorization code is invalid or expired" };
  }
  if (Date.now() > record.expiresAt) {
    return { ok: false, error: "Authorization code has expired" };
  }
  if (record.clientId !== params.clientId) {
    return { ok: false, error: "Client ID mismatch" };
  }
  if (record.redirectUri !== params.redirectUri) {
    return { ok: false, error: "Redirect URI mismatch" };
  }

  const expectedChallenge = sha256Base64Url(params.codeVerifier);
  if (!constantTimeEquals(expectedChallenge, record.codeChallenge)) {
    return { ok: false, error: "Invalid PKCE code_verifier" };
  }

  return { ok: true, record };
}

// ==========================================
// ACCESS & REFRESH TOKENS
// ==========================================

export interface StoredAccessToken {
  userCode: string;
  clientId: string;
  scope: string;
  expiresAt: number;
  createdAt: number;
}

export interface StoredRefreshToken {
  userCode: string;
  clientId: string;
  scope: string;
  expiresAt: number;
  createdAt: number;
}

export async function issueTokenPair(params: {
  userCode: string;
  clientId: string;
  scope: string;
  issueRefresh?: boolean;
}): Promise<{
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  scope: string;
  refresh_token?: string;
}> {
  const now = Date.now();
  const accessToken = `kairo_at_${crypto.randomBytes(32).toString("base64url")}`;
  const atHash = sha256Hex(accessToken);

  const atRecord: StoredAccessToken = {
    userCode: params.userCode,
    clientId: params.clientId,
    scope: params.scope,
    expiresAt: now + ACCESS_TOKEN_TTL_SEC * 1000,
    createdAt: now,
  };
  await putSystemRecord(`sys_mcp_at_${atHash}`, "__SYSTEM_MCP_AT__", atRecord);

  let refreshToken: string | undefined;
  const shouldRefresh =
    params.issueRefresh ?? params.scope.split(/\s+/).includes("offline_access");
  if (shouldRefresh) {
    refreshToken = `kairo_rt_${crypto.randomBytes(32).toString("base64url")}`;
    const rtHash = sha256Hex(refreshToken);
    const rtRecord: StoredRefreshToken = {
      userCode: params.userCode,
      clientId: params.clientId,
      scope: params.scope,
      expiresAt: now + REFRESH_TOKEN_TTL_SEC * 1000,
      createdAt: now,
    };
    await putSystemRecord(`sys_mcp_rt_${rtHash}`, "__SYSTEM_MCP_RT__", rtRecord);
  }

  return {
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: ACCESS_TOKEN_TTL_SEC,
    scope: params.scope,
    ...(refreshToken ? { refresh_token: refreshToken } : {}),
  };
}

export async function rotateRefreshToken(params: {
  refreshToken: string;
  clientId: string;
}): Promise<
  | {
      ok: true;
      tokens: {
        access_token: string;
        token_type: "Bearer";
        expires_in: number;
        scope: string;
        refresh_token?: string;
      };
    }
  | { ok: false; error: string }
> {
  const rtHash = sha256Hex(params.refreshToken);
  const rowId = `sys_mcp_rt_${rtHash}`;
  const record = await getSystemRecord<StoredRefreshToken>(rowId, "__SYSTEM_MCP_RT__");
  if (!record) {
    return { ok: false, error: "Invalid refresh token" };
  }
  if (Date.now() > record.expiresAt) {
    await deleteSystemRecord(rowId);
    return { ok: false, error: "Refresh token expired" };
  }
  if (record.clientId !== params.clientId) {
    return { ok: false, error: "Client ID mismatch" };
  }

  await deleteSystemRecord(rowId);
  const tokens = await issueTokenPair({
    userCode: record.userCode,
    clientId: record.clientId,
    scope: record.scope,
    issueRefresh: true,
  });
  return { ok: true, tokens };
}

export async function verifyBearerAccessToken(
  authorizationHeader: string | null
): Promise<StoredAccessToken | null> {
  if (!authorizationHeader) return null;
  const match = authorizationHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  if (!token.startsWith("kairo_at_")) return null;

  const atHash = sha256Hex(token);
  const rowId = `sys_mcp_at_${atHash}`;
  const record = await getSystemRecord<StoredAccessToken>(rowId, "__SYSTEM_MCP_AT__");
  if (!record) return null;
  if (Date.now() > record.expiresAt) {
    await deleteSystemRecord(rowId);
    return null;
  }
  return record;
}

export async function revokeAnyToken(token: string): Promise<void> {
  if (!token) return;
  const hash = sha256Hex(token);
  if (token.startsWith("kairo_at_")) {
    await deleteSystemRecord(`sys_mcp_at_${hash}`);
  } else if (token.startsWith("kairo_rt_")) {
    await deleteSystemRecord(`sys_mcp_rt_${hash}`);
  }
}

export async function verifyKairoAccessCode(
  code: string
): Promise<{ code: string; name: string } | null> {
  const trimmed = code.trim();
  if (!trimmed) return null;
  const db = getServerSupabase();
  const { data, error } = await db
    .from("access_codes")
    .select("code, name")
    .eq("code", trimmed)
    .maybeSingle();
  if (error || !data) return null;
  return { code: data.code, name: data.name || data.code };
}

// ==========================================
// SIGNED EXPORT DOWNLOAD TOKENS
// ==========================================

export interface SignedExportPayload {
  userCode: string;
  format: "CSV" | "TXT" | "PDF";
  filters: {
    section?: string;
    date?: string;
    startDate?: string;
    endDate?: string;
    priority?: string;
    query?: string;
  };
  exp: number;
}

export async function createSignedExportToken(
  payload: Omit<SignedExportPayload, "exp">
): Promise<string> {
  const secret = await getMcpSigningSecret();
  const fullPayload: SignedExportPayload = {
    ...payload,
    exp: Date.now() + EXPORT_TOKEN_TTL_MS,
  };
  const b64 = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(b64).digest("base64url");
  return `${b64}.${sig}`;
}

export async function verifySignedExportToken(
  token: string
): Promise<SignedExportPayload | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [b64, sig] = parts;
  const secret = await getMcpSigningSecret();
  const expected = crypto.createHmac("sha256", secret).update(b64).digest("base64url");
  if (!constantTimeEquals(sig, expected)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(b64, "base64url").toString("utf8")
    ) as SignedExportPayload;
    if (!parsed || typeof parsed.exp !== "number" || Date.now() > parsed.exp) return null;
    if (!parsed.userCode) return null;
    return parsed;
  } catch {
    return null;
  }
}
