import { NextRequest, NextResponse } from "next/server";
import { dispatchAndroidAlarmWakeup } from "@/lib/mcpFcm";
import { verifyKairoAccessCode } from "@/lib/mcpOAuth";
import { Task } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as {
      userCode?: string;
      action?: "SYNC_AND_SCHEDULE" | "DELETE_TASK" | "SYNC";
      task?: Partial<Task> & { id?: string };
    } | null;

    if (!body?.userCode?.trim()) {
      return NextResponse.json({ ok: false, error: "Missing userCode" }, { status: 400 });
    }

    const user = await verifyKairoAccessCode(body.userCode);
    if (!user) {
      return NextResponse.json({ ok: false, error: "Invalid userCode" }, { status: 401 });
    }

    const wakeup = await dispatchAndroidAlarmWakeup(user.code, {
      action: body.action || "SYNC_AND_SCHEDULE",
      task: body.task,
    });

    return NextResponse.json({ ok: true, wakeup }, { status: 200 });
  } catch (err: unknown) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Wakeup error" },
      { status: 500 }
    );
  }
}
