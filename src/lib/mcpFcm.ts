import crypto from "node:crypto";
import { Task } from "@/types";
import { getServerSupabase } from "@/lib/mcpOAuth";

interface ServiceAccountCreds {
  project_id: string;
  client_email: string;
  private_key: string;
}

export interface FcmDispatchResult {
  sent: boolean;
  status: "sent" | "not_configured" | "no_device_token" | "failed";
  detail?: string;
}

function loadFirebaseCredentials(): ServiceAccountCreds | null {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const decoded = rawJson.startsWith("{")
        ? rawJson
        : Buffer.from(rawJson, "base64").toString("utf8");
      const parsed = JSON.parse(decoded) as Partial<ServiceAccountCreds>;
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          project_id: parsed.project_id,
          client_email: parsed.client_email,
          private_key: parsed.private_key.replace(/\\n/g, "\n"),
        };
      }
    } catch {
      return null;
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.trim();
  if (projectId && clientEmail && privateKey) {
    return {
      project_id: projectId,
      client_email: clientEmail,
      private_key: privateKey.replace(/\\n/g, "\n"),
    };
  }

  return null;
}

let cachedGoogleToken: { token: string; expiresAt: number; clientEmail: string } | null = null;

async function getFirebaseAccessToken(creds: ServiceAccountCreds): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    cachedGoogleToken &&
    cachedGoogleToken.clientEmail === creds.client_email &&
    nowSec < cachedGoogleToken.expiresAt - 60
  ) {
    return cachedGoogleToken.token;
  }

  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" }), "utf8").toString(
    "base64url"
  );
  const claimSet = Buffer.from(
    JSON.stringify({
      iss: creds.client_email,
      sub: creds.client_email,
      aud: "https://oauth2.googleapis.com/token",
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      iat: nowSec,
      exp: nowSec + 3600,
    }),
    "utf8"
  ).toString("base64url");

  const unsignedJwt = `${header}.${claimSet}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsignedJwt);
  signer.end();
  const signature = signer.sign(creds.private_key, "base64url");
  const assertion = `${unsignedJwt}.${signature}`;

  const resp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    signal: AbortSignal.timeout(8000),
  });

  const data = (await resp.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };
  if (!resp.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || `OAuth token HTTP ${resp.status}`);
  }

  cachedGoogleToken = {
    token: data.access_token,
    expiresAt: nowSec + (data.expires_in || 3600),
    clientEmail: creds.client_email,
  };
  return data.access_token;
}

export async function getUserFcmTokens(userCode: string): Promise<string[]> {
  if (!userCode) return [];
  const db = getServerSupabase();
  const tokens = new Set<string>();

  // 1. Primary system row in tasks table (`sys_kairo_fcm_<userCode>`)
  const { data: sysRow } = await db
    .from("tasks")
    .select("notes")
    .eq("id", `sys_kairo_fcm_${userCode}`)
    .eq("user_code", userCode)
    .maybeSingle();

  if (sysRow?.notes) {
    try {
      const parsed = JSON.parse(sysRow.notes) as
        | { fcmToken?: string; tokens?: string[] }
        | string;
      if (typeof parsed === "string" && parsed.trim()) {
        tokens.add(parsed.trim());
      } else if (parsed && typeof parsed === "object") {
        if (typeof parsed.fcmToken === "string" && parsed.fcmToken.trim()) {
          tokens.add(parsed.fcmToken.trim());
        }
        if (Array.isArray(parsed.tokens)) {
          for (const t of parsed.tokens) {
            if (typeof t === "string" && t.trim()) tokens.add(t.trim());
          }
        }
      }
    } catch {
      if (sysRow.notes.trim().length > 20) tokens.add(sysRow.notes.trim());
    }
  }

  // 2. Fallback check: access_codes.fcm_token if present
  try {
    const { data: acRow } = await db
      .from("access_codes")
      .select("fcm_token")
      .eq("code", userCode)
      .maybeSingle();
    if (acRow && typeof (acRow as { fcm_token?: unknown }).fcm_token === "string") {
      const tok = ((acRow as { fcm_token?: string }).fcm_token || "").trim();
      if (tok) tokens.add(tok);
    }
  } catch {
    // Column may not exist; safe to ignore
  }

  return Array.from(tokens);
}

function buildFcmDataPayload(
  action: "SYNC_AND_SCHEDULE" | "DELETE_TASK" | "SYNC",
  task?: Partial<Task> & { id?: string }
): Record<string, string> {
  const payload: Record<string, string> = {
    action,
    sentAt: String(Date.now()),
  };

  if (task?.id) {
    payload.id = String(task.id);
    payload.taskId = String(task.id);
  }
  if (task?.title) payload.title = String(task.title);
  if (task?.dueDate) payload.dueDate = String(task.dueDate);
  if (task?.dueDateMillis !== undefined && task.dueDateMillis !== null) {
    payload.dueDateMillis = String(task.dueDateMillis);
  }
  if (task?.dueTime) payload.dueTime = String(task.dueTime);
  if (task?.priority) payload.priority = String(task.priority);
  if (task?.section) payload.section = String(task.section);
  if (task?.isCompleted !== undefined) {
    payload.isCompleted = task.isCompleted ? "true" : "false";
    payload.is_completed = task.isCompleted ? "true" : "false";
  }
  if (task?.completedAt !== undefined && task.completedAt !== null) {
    payload.completedAt = String(task.completedAt);
    payload.completed_at = String(task.completedAt);
  }
  if (task?.notes) payload.notes = String(task.notes);
  if (task?.alarmToneUri) payload.alarmToneUri = String(task.alarmToneUri);
  if (task?.alarmToneTitle) payload.alarmToneTitle = String(task.alarmToneTitle);
  if (task?.repeatType) payload.repeatType = String(task.repeatType);
  if (task?.repeatDays) payload.repeatDays = String(task.repeatDays);
  if (task?.repeatDates) payload.repeatDates = String(task.repeatDates);
  if (task?.location) payload.location = String(task.location);
  if (task?.snoozeUntilMillis !== undefined && task.snoozeUntilMillis !== null) {
    payload.snoozeUntilMillis = String(task.snoozeUntilMillis);
  }

  return payload;
}

export async function dispatchAndroidAlarmWakeup(
  userCode: string,
  options?: {
    action?: "SYNC_AND_SCHEDULE" | "DELETE_TASK" | "SYNC";
    task?: Partial<Task> & { id?: string };
  }
): Promise<FcmDispatchResult> {
  try {
    const creds = loadFirebaseCredentials();
    if (!creds) {
      return {
        sent: false,
        status: "not_configured",
        detail: "FIREBASE_SERVICE_ACCOUNT_JSON env var is not configured on the server.",
      };
    }

    const tokens = await getUserFcmTokens(userCode);
    if (tokens.length === 0) {
      return {
        sent: false,
        status: "no_device_token",
        detail: "No Android FCM device token registered for this account yet.",
      };
    }

    const accessToken = await getFirebaseAccessToken(creds);
    const dataPayload = buildFcmDataPayload(
      options?.action || "SYNC_AND_SCHEDULE",
      options?.task
    );

    const endpoint = `https://fcm.googleapis.com/v1/projects/${creds.project_id}/messages:send`;
    let anySucceeded = false;
    const errors: string[] = [];

    for (const deviceToken of tokens) {
      const resp = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: {
            token: deviceToken,
            data: dataPayload,
            android: {
              priority: "HIGH",
              direct_boot_ok: true,
            },
          },
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (resp.ok) {
        anySucceeded = true;
      } else {
        const errBody = await resp.text().catch(() => "");
        errors.push(`HTTP ${resp.status}: ${errBody.slice(0, 180)}`);
      }
    }

    if (anySucceeded) {
      return {
        sent: true,
        status: "sent",
        detail: `High-priority FCM wakeup dispatched to ${tokens.length} device(s).`,
      };
    }

    return {
      sent: false,
      status: "failed",
      detail: errors.join("; ") || "FCM send failed",
    };
  } catch (err: unknown) {
    return {
      sent: false,
      status: "failed",
      detail: err instanceof Error ? err.message : "FCM dispatch error",
    };
  }
}
