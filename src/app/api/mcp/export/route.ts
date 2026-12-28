import { NextRequest, NextResponse } from "next/server";
import { verifySignedExportToken } from "@/lib/mcpOAuth";
import { filterTasksByCriteria, loadUserTasksAndSnapshots } from "@/lib/mcpTasks";
import { buildSearchableTasksPdf, buildTasksCsv, buildTasksTxt } from "@/lib/mcpExport";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") || "";
  const verified = await verifySignedExportToken(token);

  if (!verified) {
    return NextResponse.json(
      { error: "Export link is invalid or expired. Generate a new export from ChatGPT." },
      { status: 403 }
    );
  }

  const now = Date.now();
  const { tasks } = await loadUserTasksAndSnapshots(verified.userCode);
  const { tasks: filtered } = filterTasksByCriteria(tasks, verified.filters, now);

  const stamp = new Date(now + 19800_000).toISOString().slice(0, 10);

  if (verified.format === "CSV") {
    const csv = buildTasksCsv(filtered, now);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="kairo_tasks_${stamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (verified.format === "TXT") {
    const txt = buildTasksTxt(filtered, now);
    return new NextResponse(txt, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="kairo_tasks_${stamp}.txt"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const filterParts = [
    verified.filters.section ? `section=${verified.filters.section}` : null,
    verified.filters.date ? `date=${verified.filters.date}` : null,
    verified.filters.startDate || verified.filters.endDate
      ? `range=${verified.filters.startDate || "*"}..${verified.filters.endDate || "*"}`
      : null,
    verified.filters.priority ? `priority=${verified.filters.priority}` : null,
    verified.filters.query ? `query="${verified.filters.query}"` : null,
  ].filter(Boolean);

  const pdfBytes = await buildSearchableTasksPdf(
    filtered,
    filterParts.length > 0 ? filterParts.join(", ") : "All Tasks",
    now
  );

  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="kairo_tasks_${stamp}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
