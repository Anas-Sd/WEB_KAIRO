import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  createSignedExportToken,
  getRequestOrigin,
  MCP_SCOPES,
  verifyBearerAccessToken,
} from "@/lib/mcpOAuth";
import {
  filterTasksByCriteria,
  loadUserTasksAndSnapshots,
  mcpCreateTask,
  mcpDeleteTasks,
  mcpGetNextAlarm,
  mcpGetTaskDetails,
  mcpListAlarmTones,
  mcpListTasks,
  mcpReactivateTasksForToday,
  mcpSnoozeTask,
  mcpToggleTasksCompletion,
  mcpUpdateTask,
} from "@/lib/mcpTasks";
import { buildTasksCsv, buildTasksTxt } from "@/lib/mcpExport";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Accept, Mcp-Session-Id, MCP-Protocol-Version",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, WWW-Authenticate",
};

function unauthorizedResponse(request: NextRequest) {
  const origin = getRequestOrigin(request);
  const path = request.nextUrl.pathname === "/mcp" ? "/mcp" : "/api/mcp";
  const resourceMetadataUrl = `${origin}/.well-known/oauth-protected-resource${path}`;
  return NextResponse.json(
    {
      jsonrpc: "2.0",
      error: {
        code: -32001,
        message: "Authentication required. Connect with your Kairo account via OAuth.",
      },
      id: null,
    },
    {
      status: 401,
      headers: {
        ...CORS_HEADERS,
        "WWW-Authenticate": `Bearer resource_metadata="${resourceMetadataUrl}", scope="${MCP_SCOPES.join(" ")}"`,
        "Cache-Control": "no-store",
      },
    }
  );
}

const MCP_TOOLS = [
  {
    name: "list_tasks",
    description:
      "List Kairo tasks filtered by section (OVERDUE, SNOOZED, TODAY, TOMORROW, UPCOMING, COMPLETED, ALL), a specific IST date, date range, priority, or search query. Also returns task counts per section.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    inputSchema: {
      type: "object",
      properties: {
        section: {
          type: "string",
          enum: ["ALL", "OVERDUE", "SNOOZED", "TODAY", "TOMORROW", "UPCOMING", "COMPLETED"],
          description: "Filter by Tasks tab section. Defaults to ALL.",
        },
        date: {
          type: "string",
          description:
            "Filter tasks scheduled/due on a specific IST date, e.g. '2026-12-28', 'Today', 'Tomorrow', or 'Dec 28'.",
        },
        start_date: {
          type: "string",
          description: "Optional inclusive start date (YYYY-MM-DD in IST).",
        },
        end_date: {
          type: "string",
          description: "Optional inclusive end date (YYYY-MM-DD in IST).",
        },
        priority: {
          type: "string",
          enum: ["LOW", "MEDIUM", "HIGH", "URGENT"],
          description: "Optional priority filter.",
        },
        query: {
          type: "string",
          description: "Optional keyword search matching task title, notes, or location.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_next_alarm",
    description:
      "Get the next upcoming task alarm in IST (Asia/Kolkata), including task name, trigger time, alarm tone, remaining countdown, and up to 4 following alarms.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "list_alarm_tones",
    description:
      "List available alarm tones synced from the user's phone (e.g., Default Alarm Tone, None/Silent, custom tones like loudest_alarm.mp3 or mixkit-facility-alarm-sound-999).",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "get_task_details",
    description:
      "Get full details of a specific task: name, due date & time (IST), repeating nature, alarm tone, notes, priority, location, snooze/alarm countdown, and full recurrence history (COMPLETED and MISSED records).",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    inputSchema: {
      type: "object",
      properties: {
        task_id: { type: "string", description: "Exact task ID." },
        title: { type: "string", description: "Task title (exact or partial match)." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "create_task",
    description:
      "Create a new Kairo task in IST. title, due_date, and due_time are ALL MANDATORY.",
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    inputSchema: {
      type: "object",
      required: ["title", "due_date", "due_time"],
      properties: {
        title: { type: "string", description: "Mandatory task name." },
        due_date: {
          type: "string",
          description: "Mandatory IST due date, e.g. '2026-12-28', 'Today', 'Tomorrow', or 'Dec 29'.",
        },
        due_time: {
          type: "string",
          description: "Mandatory IST time, e.g. '18:30', '6:30 PM', or '09:00'.",
        },
        notes: { type: "string", description: "Optional task notes." },
        priority: {
          type: "string",
          enum: ["LOW", "MEDIUM", "HIGH", "URGENT"],
          description: "Optional priority (defaults to LOW).",
        },
        repeat_type: {
          type: "string",
          enum: ["NONE", "DAYS", "DATES", "MONTHLY_DATES", "BOTH", "BOTH_MONTHLY"],
          description: "Optional recurrence rule type.",
        },
        repeat_days: {
          type: "string",
          description: "Comma-separated weekdays when repeat_type uses DAYS/BOTH, e.g. 'MON,WED,FRI'.",
        },
        repeat_dates: {
          type: "string",
          description: "Comma-separated dates or day numbers when repeat_type uses DATES/MONTHLY_DATES.",
        },
        alarm_tone_title: { type: "string", description: "Optional alarm tone name." },
        location: { type: "string", description: "Optional location text." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "update_task",
    description:
      "Update fields of an existing task (title, due_date, due_time, notes, priority, recurrence, alarm_tone_title, location) in IST.",
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    inputSchema: {
      type: "object",
      properties: {
        task_id: { type: "string", description: "Task ID to update." },
        match_title: { type: "string", description: "Current task title if task_id is omitted." },
        title: { type: "string", description: "New task title." },
        due_date: { type: "string", description: "New due date in IST." },
        due_time: { type: "string", description: "New due time in IST." },
        notes: { type: "string", description: "Updated notes." },
        priority: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "URGENT"] },
        repeat_type: {
          type: "string",
          enum: ["NONE", "DAYS", "DATES", "MONTHLY_DATES", "BOTH", "BOTH_MONTHLY"],
        },
        repeat_days: { type: ["string", "null"] },
        repeat_dates: { type: ["string", "null"] },
        alarm_tone_title: { type: "string" },
        location: { type: ["string", "null"] },
      },
      additionalProperties: false,
    },
  },
  {
    name: "toggle_tasks_completion",
    description:
      "Mark one or multiple tasks as completed or uncompleted (or toggle if completed is omitted). Handles recurring task rollover and snapshot history automatically.",
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    inputSchema: {
      type: "object",
      properties: {
        task_ids: {
          type: "array",
          items: { type: "string" },
          description: "List of task IDs to mark completed/uncompleted.",
        },
        titles: {
          type: "array",
          items: { type: "string" },
          description: "List of task titles to mark completed/uncompleted.",
        },
        completed: {
          type: "boolean",
          description: "true = mark completed, false = mark uncompleted (active). Omit to toggle.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "reactivate_tasks_for_today",
    description:
      "Reactivate one or multiple tasks for Today's date in IST (moves them to TODAY and clears completed/snoozed state while keeping past recurrence snapshots intact).",
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    inputSchema: {
      type: "object",
      properties: {
        task_ids: { type: "array", items: { type: "string" } },
        titles: { type: "array", items: { type: "string" } },
      },
      additionalProperties: false,
    },
  },
  {
    name: "snooze_task",
    description:
      "Snooze a task into the SNOOZED section for custom minutes or presets ('15m', '1h', '3h', 'tomorrow').",
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    inputSchema: {
      type: "object",
      properties: {
        task_id: { type: "string" },
        title: { type: "string" },
        minutes: { type: "number", description: "Positive minutes to snooze from now." },
        preset: {
          type: "string",
          enum: ["15m", "1h", "3h", "tomorrow"],
          description: "Quick snooze preset.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "delete_tasks",
    description:
      "Delete one or multiple tasks. ALWAYS requires confirmation: call with confirmed=false first to preview matched tasks and ask the user explicitly; only call with confirmed=true after the user confirms.",
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false },
    inputSchema: {
      type: "object",
      properties: {
        task_ids: { type: "array", items: { type: "string" } },
        titles: { type: "array", items: { type: "string" } },
        confirmed: {
          type: "boolean",
          description:
            "MUST be false/omitted until the user explicitly confirms deleting the exact listed tasks.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "export_tasks",
    description:
      "Export filtered or all tasks in CSV, TXT, or searchable PDF format. Returns a secure temporary download URL (for PDF, CSV, and TXT) plus inline text content for CSV/TXT.",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    inputSchema: {
      type: "object",
      required: ["format"],
      properties: {
        format: {
          type: "string",
          enum: ["CSV", "TXT", "PDF"],
          description: "Export format: CSV, TXT, or PDF (vector searchable PDF).",
        },
        section: {
          type: "string",
          enum: ["ALL", "OVERDUE", "SNOOZED", "TODAY", "TOMORROW", "UPCOMING", "COMPLETED"],
        },
        date: { type: "string", description: "Optional specific IST date filter." },
        start_date: { type: "string" },
        end_date: { type: "string" },
        priority: { type: "string", enum: ["LOW", "MEDIUM", "HIGH", "URGENT"] },
        query: { type: "string" },
      },
      additionalProperties: false,
    },
  },
];

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

async function handleToolCall(
  userCode: string,
  request: NextRequest,
  name: string,
  args: Record<string, unknown>
): Promise<{ content: { type: "text"; text: string }[]; isError?: boolean }> {
  try {
    let result: Record<string, unknown>;

    switch (name) {
      case "list_tasks":
        result = await mcpListTasks(userCode, {
          section: typeof args.section === "string" ? args.section : undefined,
          date: typeof args.date === "string" ? args.date : undefined,
          startDate: typeof args.start_date === "string" ? args.start_date : undefined,
          endDate: typeof args.end_date === "string" ? args.end_date : undefined,
          priority: typeof args.priority === "string" ? args.priority : undefined,
          query: typeof args.query === "string" ? args.query : undefined,
        });
        break;

      case "get_next_alarm":
        result = await mcpGetNextAlarm(userCode);
        break;

      case "list_alarm_tones":
        result = await mcpListAlarmTones(userCode);
        break;

      case "get_task_details":
        result = await mcpGetTaskDetails(userCode, {
          task_id: typeof args.task_id === "string" ? args.task_id : undefined,
          title: typeof args.title === "string" ? args.title : undefined,
        });
        break;

      case "create_task":
        result = await mcpCreateTask(userCode, {
          title: typeof args.title === "string" ? args.title : undefined,
          due_date: typeof args.due_date === "string" ? args.due_date : undefined,
          due_time: typeof args.due_time === "string" ? args.due_time : undefined,
          notes: typeof args.notes === "string" ? args.notes : undefined,
          priority: typeof args.priority === "string" ? args.priority : undefined,
          repeat_type: typeof args.repeat_type === "string" ? args.repeat_type : undefined,
          repeat_days: typeof args.repeat_days === "string" ? args.repeat_days : undefined,
          repeat_dates: typeof args.repeat_dates === "string" ? args.repeat_dates : undefined,
          alarm_tone_title:
            typeof args.alarm_tone_title === "string" ? args.alarm_tone_title : undefined,
          location: typeof args.location === "string" ? args.location : undefined,
        });
        break;

      case "update_task":
        result = await mcpUpdateTask(userCode, {
          task_id: typeof args.task_id === "string" ? args.task_id : undefined,
          match_title: typeof args.match_title === "string" ? args.match_title : undefined,
          title: typeof args.title === "string" ? args.title : undefined,
          due_date: typeof args.due_date === "string" ? args.due_date : undefined,
          due_time: typeof args.due_time === "string" ? args.due_time : undefined,
          notes: typeof args.notes === "string" ? args.notes : undefined,
          priority: typeof args.priority === "string" ? args.priority : undefined,
          repeat_type: typeof args.repeat_type === "string" ? args.repeat_type : undefined,
          repeat_days:
            args.repeat_days === null || typeof args.repeat_days === "string"
              ? args.repeat_days
              : undefined,
          repeat_dates:
            args.repeat_dates === null || typeof args.repeat_dates === "string"
              ? args.repeat_dates
              : undefined,
          alarm_tone_title:
            typeof args.alarm_tone_title === "string" ? args.alarm_tone_title : undefined,
          location:
            args.location === null || typeof args.location === "string"
              ? args.location
              : undefined,
        });
        break;

      case "toggle_tasks_completion":
        result = await mcpToggleTasksCompletion(userCode, {
          task_ids: Array.isArray(args.task_ids)
            ? args.task_ids.filter((x): x is string => typeof x === "string")
            : undefined,
          titles: Array.isArray(args.titles)
            ? args.titles.filter((x): x is string => typeof x === "string")
            : undefined,
          completed: typeof args.completed === "boolean" ? args.completed : undefined,
        });
        break;

      case "reactivate_tasks_for_today":
        result = await mcpReactivateTasksForToday(userCode, {
          task_ids: Array.isArray(args.task_ids)
            ? args.task_ids.filter((x): x is string => typeof x === "string")
            : undefined,
          titles: Array.isArray(args.titles)
            ? args.titles.filter((x): x is string => typeof x === "string")
            : undefined,
        });
        break;

      case "snooze_task":
        result = await mcpSnoozeTask(userCode, {
          task_id: typeof args.task_id === "string" ? args.task_id : undefined,
          title: typeof args.title === "string" ? args.title : undefined,
          minutes: typeof args.minutes === "number" ? args.minutes : undefined,
          preset: typeof args.preset === "string" ? args.preset : undefined,
        });
        break;

      case "delete_tasks":
        result = await mcpDeleteTasks(userCode, {
          task_ids: Array.isArray(args.task_ids)
            ? args.task_ids.filter((x): x is string => typeof x === "string")
            : undefined,
          titles: Array.isArray(args.titles)
            ? args.titles.filter((x): x is string => typeof x === "string")
            : undefined,
          confirmed: args.confirmed === true,
        });
        break;

      case "export_tasks": {
        const rawFmt = typeof args.format === "string" ? args.format.toUpperCase() : "";
        if (rawFmt !== "CSV" && rawFmt !== "TXT" && rawFmt !== "PDF") {
          return {
            isError: true,
            content: [{ type: "text", text: 'format must be one of "CSV", "TXT", or "PDF".' }],
          };
        }
        const filters = {
          section: typeof args.section === "string" ? args.section : undefined,
          date: typeof args.date === "string" ? args.date : undefined,
          startDate: typeof args.start_date === "string" ? args.start_date : undefined,
          endDate: typeof args.end_date === "string" ? args.end_date : undefined,
          priority: typeof args.priority === "string" ? args.priority : undefined,
          query: typeof args.query === "string" ? args.query : undefined,
        };
        const now = Date.now();
        const { tasks } = await loadUserTasksAndSnapshots(userCode);
        const { tasks: filtered } = filterTasksByCriteria(tasks, filters, now);
        const exportToken = await createSignedExportToken({
          userCode,
          format: rawFmt,
          filters,
        });
        const downloadUrl = `${getRequestOrigin(request)}/api/mcp/export?token=${encodeURIComponent(
          exportToken
        )}`;

        result = {
          ok: true,
          format: rawFmt,
          searchablePdf: rawFmt === "PDF",
          totalExported: filtered.length,
          downloadUrl,
          expiresInMinutes: 30,
          ...(rawFmt === "CSV" ? { content: buildTasksCsv(filtered, now) } : {}),
          ...(rawFmt === "TXT" ? { content: buildTasksTxt(filtered, now) } : {}),
        };
        break;
      }

      default:
        return {
          isError: true,
          content: [{ type: "text", text: `Unknown tool: ${name}` }],
        };
    }

    const isLogicalError = result.ok === false && result.requiresConfirmation !== true;
    return {
      ...(isLogicalError ? { isError: true } : {}),
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  } catch (err: unknown) {
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: JSON.stringify({
            ok: false,
            error: err instanceof Error ? err.message : "Tool execution failed",
          }),
        },
      ],
    };
  }
}

async function processRpcMessage(
  msg: JsonRpcRequest,
  userCode: string,
  request: NextRequest
): Promise<{ response: Record<string, unknown> | null; sessionHeader?: string }> {
  const hasId = msg.id !== undefined && msg.id !== null;
  const method = msg.method || "";

  if (!hasId && method.startsWith("notifications/")) {
    return { response: null };
  }

  switch (method) {
    case "initialize": {
      const params = (msg.params || {}) as { protocolVersion?: string };
      const protocolVersion =
        typeof params.protocolVersion === "string" ? params.protocolVersion : "2025-03-26";
      return {
        sessionHeader: crypto.randomUUID(),
        response: {
          jsonrpc: "2.0",
          id: msg.id ?? null,
          result: {
            protocolVersion,
            capabilities: {
              tools: { listChanged: false },
            },
            serverInfo: {
              name: "kairo-tasks-mcp",
              version: "1.0.0",
            },
            instructions:
              "Kairo Tasks MCP Server (Asia/Kolkata IST). Use these tools to query, create, update, complete/uncomplete, snooze, reactivate, export, and delete tasks in the user's Kairo Tasks tab. Always ask the user for explicit confirmation before calling delete_tasks with confirmed=true.",
          },
        },
      };
    }

    case "notifications/initialized":
    case "notifications/cancelled":
      return { response: null };

    case "ping":
      return {
        response: {
          jsonrpc: "2.0",
          id: msg.id ?? null,
          result: {},
        },
      };

    case "tools/list":
      return {
        response: {
          jsonrpc: "2.0",
          id: msg.id ?? null,
          result: {
            tools: MCP_TOOLS,
          },
        },
      };

    case "tools/call": {
      const params = (msg.params || {}) as {
        name?: string;
        arguments?: Record<string, unknown>;
      };
      if (!params.name || typeof params.name !== "string") {
        return {
          response: {
            jsonrpc: "2.0",
            id: msg.id ?? null,
            error: { code: -32602, message: "Missing tool name" },
          },
        };
      }
      const toolResult = await handleToolCall(
        userCode,
        request,
        params.name,
        (params.arguments && typeof params.arguments === "object" ? params.arguments : {}) as Record<
          string,
          unknown
        >
      );
      return {
        response: {
          jsonrpc: "2.0",
          id: msg.id ?? null,
          result: toolResult,
        },
      };
    }

    default:
      if (!hasId) return { response: null };
      return {
        response: {
          jsonrpc: "2.0",
          id: msg.id ?? null,
          error: { code: -32601, message: `Method not found: ${method}` },
        },
      };
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(request: NextRequest) {
  const token = await verifyBearerAccessToken(request.headers.get("authorization"));
  if (!token) {
    return unauthorizedResponse(request);
  }
  return NextResponse.json(
    { error: "SSE streaming on GET is not used; communicate via POST JSON-RPC." },
    { status: 405, headers: { ...CORS_HEADERS, Allow: "POST, DELETE, OPTIONS" } }
  );
}

export async function DELETE(request: NextRequest) {
  const token = await verifyBearerAccessToken(request.headers.get("authorization"));
  if (!token) {
    return unauthorizedResponse(request);
  }
  return new NextResponse(null, { status: 200, headers: CORS_HEADERS });
}

export async function POST(request: NextRequest) {
  const token = await verifyBearerAccessToken(request.headers.get("authorization"));
  if (!token) {
    return unauthorizedResponse(request);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        error: { code: -32700, message: "Parse error: invalid JSON" },
        id: null,
      },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  const messages = Array.isArray(body) ? (body as JsonRpcRequest[]) : [body as JsonRpcRequest];
  const responses: Record<string, unknown>[] = [];
  let sessionHeader: string | undefined;

  for (const msg of messages) {
    const out = await processRpcMessage(msg, token.userCode, request);
    if (out.sessionHeader) sessionHeader = out.sessionHeader;
    if (out.response) responses.push(out.response);
  }

  if (responses.length === 0) {
    return new NextResponse(null, { status: 202, headers: CORS_HEADERS });
  }

  const payload = Array.isArray(body) ? responses : responses[0];
  return NextResponse.json(payload, {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      ...(sessionHeader ? { "Mcp-Session-Id": sessionHeader } : {}),
      "Cache-Control": "no-store",
    },
  });
}
