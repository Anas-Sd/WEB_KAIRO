import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "@/lib/supabase";
import { parseItemMetadata } from "@/lib/listMetadata";
import { ShareTargetType, SublistStyle } from "@/types";

interface StoredShareTokenPayload {
  token: string;
  secret: string;
  targetType: ShareTargetType;
  targetId: string;
  listId: string;
  userCode: string;
  createdAt: number;
}

interface StoredShareIndexEntry {
  token: string;
  secret?: string;
  targetType: ShareTargetType;
  targetId: string;
  listId: string;
  createdAt: number;
}

interface RawTaskListRow {
  id: string;
  user_code: string;
  name: string;
  icon_name: string | null;
  position: number | null;
  created_at: number | null;
  updated_at: number | null;
}

interface RawListItemRow {
  id: string;
  user_code: string;
  list_id: string;
  parent_id: string | null;
  title: string;
  icon_name: string | null;
  notes: string | null;
  target_date: string | null;
  target_date_millis: number | null;
  is_completed: boolean | null;
  position: number | null;
  completed_at: number | null;
  created_at: number | null;
  updated_at: number | null;
}

export interface SharedItemDTO {
  id: string;
  parentId: string | null;
  title: string;
  iconName: string;
  sublistStyle: SublistStyle;
  notes: string | null;
  targetDate: string | null;
  targetDateMillis: number | null;
  isCompleted: boolean;
  position: number;
  completedAt: number | null;
  createdAt: number;
  updatedAt: number;
  images: string[];
  hasSubtasks: boolean;
  isLocked: boolean;
}

export type SharedViewResponse =
  | {
      status: "NOT_FOUND";
      error: string;
    }
  | {
      status: "LOCKED";
      lockTargetId: string;
      lockLabel: string;
      isAncestorLock: boolean;
      targetType: ShareTargetType;
    }
  | {
      status: "OK";
      targetType: ShareTargetType;
      root: {
        id: string;
        title: string;
        iconName: string;
        sublistStyle: SublistStyle;
        notes: string | null;
        targetDate: string | null;
        images: string[];
        hasPin: boolean;
      };
      items: SharedItemDTO[];
      stats: {
        total: number;
        completed: number;
      };
    };

function getServerSupabase() {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function getShareCookieName(token: string): string {
  return `kairo_sh_${token.slice(0, 12)}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

function constantTimeEquals(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function signUnlockPayload(payloadB64: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
}

export function parseUnlockCookie(
  rawCookie: string | undefined,
  secret: string
): Record<string, string> {
  if (!rawCookie || !secret) return {};
  const parts = rawCookie.split(".");
  if (parts.length !== 2) return {};
  const [payloadB64, sig] = parts;
  const expectedSig = signUnlockPayload(payloadB64, secret);
  if (!constantTimeEquals(sig, expectedSig)) return {};
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (!parsed || typeof parsed !== "object") return {};
    if (typeof parsed.exp === "number" && Date.now() > parsed.exp) return {};
    if (!parsed.unlocked || typeof parsed.unlocked !== "object") return {};
    return parsed.unlocked as Record<string, string>;
  } catch {
    return {};
  }
}

export function encodeUnlockCookie(
  unlockedMap: Record<string, string>,
  secret: string
): string {
  const payload = {
    unlocked: unlockedMap,
    exp: Date.now() + 12 * 60 * 60 * 1000, // 12 hours
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signUnlockPayload(payloadB64, secret);
  return `${payloadB64}.${sig}`;
}

export function pinDigestPrefix(pin: string): string {
  return sha256Hex(pin).slice(0, 16);
}

function isFolderUnlockedInCookie(
  unlockedMap: Record<string, string>,
  folderId: string,
  actualPin: string | undefined
): boolean {
  if (!actualPin) return true;
  const digest = unlockedMap[folderId];
  if (!digest || typeof digest !== "string") return false;
  return constantTimeEquals(digest, pinDigestPrefix(actualPin));
}

async function fetchShareContext(token: string): Promise<
  | { error: string; status: number }
  | {
      share: StoredShareTokenPayload;
      pinsMap: Record<string, string>;
      taskList: RawTaskListRow;
      listItems: RawListItemRow[];
      listImages: string[];
    }
> {
  if (!/^[a-zA-Z0-9_-]{16,128}$/.test(token)) {
    return { error: "Invalid share link", status: 404 };
  }

  const db = getServerSupabase();

  const { data: tokenRow, error: tokenErr } = await db
    .from("tasks")
    .select("id, user_code, title, notes")
    .eq("id", `sys_kairo_share_${token}`)
    .maybeSingle();

  if (tokenErr || !tokenRow || tokenRow.title !== "__SYSTEM_SHARE_TOKEN__" || !tokenRow.notes) {
    return { error: "Share link not found or revoked", status: 404 };
  }

  let parsedShare: StoredShareTokenPayload;
  try {
    parsedShare = JSON.parse(tokenRow.notes) as StoredShareTokenPayload;
  } catch {
    return { error: "Invalid share record", status: 404 };
  }

  if (
    !parsedShare ||
    parsedShare.token !== token ||
    !parsedShare.secret ||
    !parsedShare.targetId ||
    !parsedShare.listId ||
    !parsedShare.userCode ||
    (parsedShare.targetType !== "LIST" && parsedShare.targetType !== "ITEM")
  ) {
    return { error: "Invalid share record", status: 404 };
  }

  // Confirm against user share index to enforce instant revocation
  const { data: shareIndexRow } = await db
    .from("tasks")
    .select("notes")
    .eq("id", `sys_kairo_list_shares_${parsedShare.userCode}`)
    .maybeSingle();

  if (shareIndexRow?.notes) {
    try {
      const sharesIndex = JSON.parse(shareIndexRow.notes) as Record<
        string,
        StoredShareIndexEntry
      >;
      const entry = sharesIndex?.[parsedShare.targetId];
      if (!entry || entry.token !== token) {
        return { error: "This share link has been revoked", status: 404 };
      }
    } catch {
      return { error: "Share link unavailable", status: 404 };
    }
  } else {
    return { error: "Share link has been revoked", status: 404 };
  }

  const [pinsRes, listRes, itemsRes, imagesRes] = await Promise.all([
    db
      .from("tasks")
      .select("notes")
      .eq("id", `sys_kairo_list_pins_${parsedShare.userCode}`)
      .maybeSingle(),
    db
      .from("task_lists")
      .select("id, user_code, name, icon_name, position, created_at, updated_at")
      .eq("id", parsedShare.listId)
      .eq("user_code", parsedShare.userCode)
      .maybeSingle(),
    db
      .from("list_items")
      .select("*")
      .eq("list_id", parsedShare.listId)
      .eq("user_code", parsedShare.userCode)
      .order("position", { ascending: true }),
    parsedShare.targetType === "LIST"
      ? db
          .from("tasks")
          .select("notes")
          .eq("id", `sys_kairo_list_images_${parsedShare.userCode}`)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  if (listRes.error || !listRes.data) {
    return { error: "Shared list no longer exists", status: 404 };
  }

  let pinsMap: Record<string, string> = {};
  if (pinsRes.data?.notes) {
    try {
      const parsed = JSON.parse(pinsRes.data.notes);
      if (parsed && typeof parsed === "object") {
        pinsMap = parsed as Record<string, string>;
      }
    } catch {}
  }

  let listImages: string[] = [];
  if (parsedShare.targetType === "LIST" && imagesRes.data?.notes) {
    try {
      const parsedImgs = JSON.parse(imagesRes.data.notes) as Record<string, string[]>;
      const arr = parsedImgs?.[parsedShare.listId];
      if (Array.isArray(arr)) {
        listImages = arr.filter((x) => typeof x === "string");
      }
    } catch {}
  }

  return {
    share: parsedShare,
    pinsMap,
    taskList: listRes.data as RawTaskListRow,
    listItems: (itemsRes.data || []) as RawListItemRow[],
    listImages,
  };
}

function buildAncestorLockChain(
  share: StoredShareTokenPayload,
  listItems: RawListItemRow[]
): { ok: boolean; chain: string[]; rootItem?: RawListItemRow } {
  if (share.targetType === "LIST") {
    return { ok: true, chain: [share.listId] };
  }

  const byId = new Map(listItems.map((i) => [i.id, i]));
  const rootItem = byId.get(share.targetId);
  if (!rootItem) {
    return { ok: false, chain: [] };
  }

  const itemAncestors: string[] = [];
  let curr: RawListItemRow | undefined = rootItem;
  const visited = new Set<string>();
  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    itemAncestors.unshift(curr.id);
    curr = curr.parent_id ? byId.get(curr.parent_id) : undefined;
  }

  return { ok: true, chain: [share.listId, ...itemAncestors], rootItem };
}

function collectScopedSubtree(
  share: StoredShareTokenPayload,
  taskList: RawTaskListRow,
  listItems: RawListItemRow[],
  pinsMap: Record<string, string>,
  unlockedMap: Record<string, string>,
  listImages: string[]
): {
  root: {
    id: string;
    title: string;
    iconName: string;
    sublistStyle: SublistStyle;
    notes: string | null;
    targetDate: string | null;
    images: string[];
    hasPin: boolean;
  };
  items: SharedItemDTO[];
  stats: { total: number; completed: number };
  visibleLockedFolderIds: Set<string>;
} | null {
  const childrenByParent = new Map<string, RawListItemRow[]>();
  const topLevelItems: RawListItemRow[] = [];

  for (const row of listItems) {
    if (!row.parent_id) {
      topLevelItems.push(row);
    } else {
      const arr = childrenByParent.get(row.parent_id) || [];
      arr.push(row);
      childrenByParent.set(row.parent_id, arr);
    }
  }

  const byId = new Map(listItems.map((i) => [i.id, i]));
  const visibleLockedFolderIds = new Set<string>();
  const output: SharedItemDTO[] = [];
  const visited = new Set<string>();

  const queue: Array<{ row: RawListItemRow; exposeParentId: string | null }> = [];
  let rootMeta: {
    id: string;
    title: string;
    iconName: string;
    sublistStyle: SublistStyle;
    notes: string | null;
    targetDate: string | null;
    images: string[];
    hasPin: boolean;
  };

  if (share.targetType === "LIST") {
    rootMeta = {
      id: taskList.id,
      title: taskList.name,
      iconName: taskList.icon_name || "list",
      sublistStyle: "PAGE",
      notes: null,
      targetDate: null,
      images: listImages,
      hasPin: Boolean(pinsMap[taskList.id]),
    };
    for (const r of topLevelItems) {
      queue.push({ row: r, exposeParentId: null });
    }
  } else {
    const rootRow = byId.get(share.targetId);
    if (!rootRow) return null;
    const parsedRoot = parseItemMetadata(rootRow.notes);
    rootMeta = {
      id: rootRow.id,
      title: rootRow.title,
      iconName: rootRow.icon_name || "list",
      sublistStyle: parsedRoot.sublistStyle,
      notes: parsedRoot.notes,
      targetDate: rootRow.target_date ?? null,
      images: parsedRoot.images,
      hasPin: Boolean(pinsMap[rootRow.id]),
    };
    for (const child of childrenByParent.get(rootRow.id) || []) {
      queue.push({ row: child, exposeParentId: null });
    }
  }

  let total = 0;
  let completed = 0;

  while (queue.length > 0) {
    const { row, exposeParentId } = queue.shift()!;
    if (visited.has(row.id)) continue;
    visited.add(row.id);

    const directChildren = childrenByParent.get(row.id) || [];
    const hasSubtasks = directChildren.length > 0;
    const pin = pinsMap[row.id];
    const isLocked = Boolean(pin) && !isFolderUnlockedInCookie(unlockedMap, row.id, pin);
    const parsed = parseItemMetadata(row.notes);

    total += 1;
    if (row.is_completed) completed += 1;

    if (isLocked) {
      visibleLockedFolderIds.add(row.id);
      output.push({
        id: row.id,
        parentId: exposeParentId,
        title: row.title,
        iconName: row.icon_name || "list",
        sublistStyle: parsed.sublistStyle,
        notes: null,
        targetDate: null,
        targetDateMillis: null,
        isCompleted: Boolean(row.is_completed),
        position: row.position ?? 0,
        completedAt: null,
        createdAt: row.created_at ?? 0,
        updatedAt: row.updated_at ?? 0,
        images: [],
        hasSubtasks,
        isLocked: true,
      });
      // Do NOT traverse children of a locked folder!
      continue;
    }

    output.push({
      id: row.id,
      parentId: exposeParentId,
      title: row.title,
      iconName: row.icon_name || "list",
      sublistStyle: parsed.sublistStyle,
      notes: parsed.notes,
      targetDate: row.target_date ?? null,
      targetDateMillis: row.target_date_millis ?? null,
      isCompleted: Boolean(row.is_completed),
      position: row.position ?? 0,
      completedAt: row.completed_at ?? null,
      createdAt: row.created_at ?? 0,
      updatedAt: row.updated_at ?? 0,
      images: parsed.images,
      hasSubtasks,
      isLocked: false,
    });

    for (const child of directChildren) {
      queue.push({ row: child, exposeParentId: row.id });
    }
  }

  return {
    root: rootMeta,
    items: output,
    stats: { total, completed },
    visibleLockedFolderIds,
  };
}

export async function resolveShareView(
  token: string,
  rawCookie: string | undefined
): Promise<{ httpStatus: number; body: SharedViewResponse }> {
  const ctx = await fetchShareContext(token);
  if ("error" in ctx) {
    return {
      httpStatus: ctx.status,
      body: { status: "NOT_FOUND", error: ctx.error },
    };
  }

  const { share, pinsMap, taskList, listItems, listImages } = ctx;
  const unlockedMap = parseUnlockCookie(rawCookie, share.secret);

  const chainRes = buildAncestorLockChain(share, listItems);
  if (!chainRes.ok) {
    return {
      httpStatus: 404,
      body: { status: "NOT_FOUND", error: "Shared folder no longer exists" },
    };
  }

  for (const lockId of chainRes.chain) {
    const pin = pinsMap[lockId];
    if (pin && !isFolderUnlockedInCookie(unlockedMap, lockId, pin)) {
      const isDirectTarget = lockId === share.targetId;
      const label = isDirectTarget
        ? share.targetType === "LIST"
          ? taskList.name
          : chainRes.rootItem?.title || "Shared Folder"
        : "Protected Folder";

      return {
        httpStatus: 200,
        body: {
          status: "LOCKED",
          lockTargetId: lockId,
          lockLabel: label,
          isAncestorLock: !isDirectTarget,
          targetType: share.targetType,
        },
      };
    }
  }

  const scoped = collectScopedSubtree(
    share,
    taskList,
    listItems,
    pinsMap,
    unlockedMap,
    listImages
  );
  if (!scoped) {
    return {
      httpStatus: 404,
      body: { status: "NOT_FOUND", error: "Shared folder not found" },
    };
  }

  return {
    httpStatus: 200,
    body: {
      status: "OK",
      targetType: share.targetType,
      root: scoped.root,
      items: scoped.items,
      stats: scoped.stats,
    },
  };
}

export async function verifyAndUnlockShareFolder(
  token: string,
  lockTargetId: string,
  pin: string,
  rawCookie: string | undefined
): Promise<
  | { ok: false; httpStatus: number; error: string }
  | { ok: true; cookieName: string; cookieValue: string; view: SharedViewResponse }
> {
  const ctx = await fetchShareContext(token);
  if ("error" in ctx) {
    return { ok: false, httpStatus: ctx.status, error: ctx.error };
  }

  const { share, pinsMap, taskList, listItems, listImages } = ctx;
  const unlockedMap = { ...parseUnlockCookie(rawCookie, share.secret) };

  const chainRes = buildAncestorLockChain(share, listItems);
  if (!chainRes.ok) {
    return { ok: false, httpStatus: 404, error: "Shared folder not found" };
  }

  // Ensure lockTargetId is actually reachable either on the lock chain to the target
  // OR inside the currently unlocked subtree of the shared target!
  let isPermittedTarget = false;
  for (const lockId of chainRes.chain) {
    if (lockId === lockTargetId) {
      isPermittedTarget = true;
      break;
    }
    const lockPin = pinsMap[lockId];
    if (lockPin && !isFolderUnlockedInCookie(unlockedMap, lockId, lockPin)) {
      // Must unlock earlier ancestor locks first before probing deeper folders
      break;
    }
  }

  if (!isPermittedTarget) {
    const preView = collectScopedSubtree(
      share,
      taskList,
      listItems,
      pinsMap,
      unlockedMap,
      listImages
    );
    if (preView && preView.visibleLockedFolderIds.has(lockTargetId)) {
      isPermittedTarget = true;
    }
  }

  if (!isPermittedTarget) {
    return { ok: false, httpStatus: 403, error: "Folder is not accessible in this share" };
  }

  const expectedPin = pinsMap[lockTargetId];
  if (!expectedPin || !constantTimeEquals(pin.trim(), expectedPin.trim())) {
    return { ok: false, httpStatus: 403, error: "Incorrect PIN. Please try again." };
  }

  unlockedMap[lockTargetId] = pinDigestPrefix(expectedPin);
  const cookieValue = encodeUnlockCookie(unlockedMap, share.secret);

  // Re-resolve view with updated unlock state
  for (const lockId of chainRes.chain) {
    const p = pinsMap[lockId];
    if (p && !isFolderUnlockedInCookie(unlockedMap, lockId, p)) {
      const isDirectTarget = lockId === share.targetId;
      const label = isDirectTarget
        ? share.targetType === "LIST"
          ? taskList.name
          : chainRes.rootItem?.title || "Shared Folder"
        : "Protected Folder";
      return {
        ok: true,
        cookieName: getShareCookieName(token),
        cookieValue,
        view: {
          status: "LOCKED",
          lockTargetId: lockId,
          lockLabel: label,
          isAncestorLock: !isDirectTarget,
          targetType: share.targetType,
        },
      };
    }
  }

  const scoped = collectScopedSubtree(
    share,
    taskList,
    listItems,
    pinsMap,
    unlockedMap,
    listImages
  );
  if (!scoped) {
    return { ok: false, httpStatus: 404, error: "Shared folder not found" };
  }

  return {
    ok: true,
    cookieName: getShareCookieName(token),
    cookieValue,
    view: {
      status: "OK",
      targetType: share.targetType,
      root: scoped.root,
      items: scoped.items,
      stats: scoped.stats,
    },
  };
}
