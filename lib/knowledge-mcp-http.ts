import { z } from "zod";
import { authenticateMcp, authorizeSitesMcp, checkMcpOrigin } from "@/adapters/mcp-identity";
import { fieldValue, inputPointer, valueType, zodInputDetails } from "@/domain/input-details";
import { knowledgeMcpInstructions as instructions } from "@/domain/knowledge-mcp";
import { Problem } from "@/domain/problem";
import { privateHeaders, readBody } from "@/lib/http";
import { callKnowledgeMcpTool, knowledgeMcpTools } from "@/services/knowledge-mcp";

const protocolVersions = ["2025-11-25", "2025-06-18"];
const sitesProtocolVersion = "2026-07-28";
const serverInfo = { name: "knowledge-base", title: "Knowledge Base", version: "0.4.2" };
const rpcBodyLimit = 904_096; // 900,000-byte import plus the JSON-RPC envelope.
const object = z.custom<Record<string, unknown>>((value) => value !== null && typeof value === "object" && !Array.isArray(value));
const messageSchema = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number().int().safe()]).optional(),
  method: z.string().min(1),
  params: object.optional(),
}).strict();
const initializeParams = z.object({
  protocolVersion: z.string().min(1),
  capabilities: object,
  clientInfo: z.object({ name: z.string().min(1), version: z.string().min(1) }),
});
const callParams = z.object({
  name: z.string().min(1),
  arguments: object.optional(),
  _meta: object.optional(),
}).strict();

function rpcError(id: string | number | null, code: number, message: string, status = 200, data?: Record<string, unknown>) {
  return Response.json({ jsonrpc: "2.0", id, error: { code, message, data } }, { status, headers: privateHeaders });
}

function rpcResult(id: string | number, result: Record<string, unknown>) {
  return Response.json({ jsonrpc: "2.0", id, result }, { headers: privateHeaders });
}

function collectSchemaFields() {
  const fields = new Set<string>();
  const visited = new WeakSet<object>();
  function visit(schema: unknown) {
    if (!schema || typeof schema !== "object" || visited.has(schema)) return;
    visited.add(schema);
    if ("properties" in schema && schema.properties && typeof schema.properties === "object") {
      for (const key of Object.keys(schema.properties)) fields.add(key);
    }
    for (const child of Object.values(schema)) visit(child);
  }
  for (const tool of knowledgeMcpTools) visit(tool.inputSchema);
  return fields;
}
const knownInputFields = collectSchemaFields();

function validationLog(error: z.ZodError, args: unknown) {
  return error.issues.slice(0, 12).map((issue) => {
    const path = inputPointer(issue.path.map((part) =>
      typeof part === "number" || knownInputFields.has(part) ? part : "<unknown>")) || "/";
    if (issue.code === "unrecognized_keys") {
      return { path, code: issue.code,
        keys: issue.keys.slice(0, 12).map((key) => knownInputFields.has(key) ? key : "<unknown>") };
    }
    return {
      path, code: issue.code, actual: valueType(fieldValue(args, issue.path)),
      ...(issue.code === "invalid_type" && { expected: issue.expected }),
      ...(issue.code === "invalid_string" && { rule: typeof issue.validation === "string" ? issue.validation : "format" }),
      ...(issue.code === "too_small" && typeof issue.minimum === "number" && { minimum: issue.minimum }),
      ...(issue.code === "too_big" && typeof issue.maximum === "number" && { maximum: issue.maximum }),
    };
  });
}

function safeError(error: unknown, requestId: string, args?: unknown) {
  const problem = error instanceof Problem ? error : error instanceof z.ZodError
    ? new Problem(422, "INVALID_INPUT", "Check the tool arguments.", zodInputDetails(error.issues, args))
    : new Problem(500, "SERVER_ERROR", "MCP could not complete the request. Retry later.");
  if (problem.status === 500) console.error("MCP request failed", requestId);
  return {
    status: problem.status,
    data: { error: { code: problem.code, message: problem.message, fields: problem.fields, retryable: problem.status >= 500 }, requestId },
  };
}

function validateSitesProtocol(request: Request, { id, method, params }: z.infer<typeof messageSchema>) {
  const headerVersion = request.headers.get("MCP-Protocol-Version");
  const headerMethod = request.headers.get("Mcp-Method");
  const headerName = request.headers.get("Mcp-Name");
  const meta = object.safeParse(params?._meta);
  const bodyVersion = meta.data?.["io.modelcontextprotocol/protocolVersion"];
  // The Sites Worker contract is JSON-RPC. Any HTTP routing metadata forwarded
  // by Dispatch must agree with the request body.
  if ((headerVersion !== null && bodyVersion !== undefined && headerVersion !== bodyVersion) ||
    (headerMethod !== null && headerMethod !== method) ||
    (headerName !== null && method === "tools/call" && headerName !== params?.name)) {
    return rpcError(id ?? null, -32020, "MCP request headers do not match the body.", 400);
  }
  const version = bodyVersion ?? headerVersion;
  if (version != null && version !== sitesProtocolVersion) {
    return rpcError(id ?? null, -32022, "Unsupported MCP protocol version.", 400,
      { supported: [sitesProtocolVersion], ...(typeof version === "string" ? { requested: version } : {}) });
  }
}

type ToolContext = { ownerId: string; origin: string };

async function handleRpc(request: Request, authorize: () => Promise<ToolContext>, requestId: string, sites: boolean) {
  if (!sites) {
    const version = request.headers.get("MCP-Protocol-Version");
    if (version !== null && !protocolVersions.includes(version)) {
      throw new Problem(400, "UNSUPPORTED_PROTOCOL_VERSION", "Unsupported MCP protocol version.");
    }
  }

  if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new Problem(415, "INVALID_CONTENT_TYPE", "MCP requires application/json.");
  }
  const raw = await readBody(request, rpcBodyLimit);
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return rpcError(null, -32700, "Invalid JSON.", 400);
  }
  const message = messageSchema.safeParse(value);
  if (!message.success) return rpcError(null, -32600, "Invalid JSON-RPC request.", 400);
  const { id, method, params } = message.data;
  if (sites) {
    const protocolError = validateSitesProtocol(request, message.data);
    if (protocolError) return protocolError;
  }
  if (id === undefined) {
    if (method !== "notifications/initialized" && method !== "notifications/cancelled") {
      return rpcError(null, -32600, "Unsupported JSON-RPC notification.", 400);
    }
    return new Response(null, { status: 202, headers: privateHeaders });
  }
  const respond = (result: Record<string, unknown>) => rpcResult(id, sites
    ? { resultType: "complete", _meta: { "io.modelcontextprotocol/serverInfo": serverInfo }, ...result }
    : result);
  switch (method) {
    case "initialize": {
      if (sites) return rpcError(id, -32601, `Use server/discover with MCP ${sitesProtocolVersion}.`, 404);
      const input = initializeParams.safeParse(params);
      if (!input.success) return rpcError(id, -32602, "Invalid initialize parameters.");
      const requestedVersion = input.data.protocolVersion;
      return respond({
        protocolVersion: protocolVersions.includes(requestedVersion) ? requestedVersion : protocolVersions[0],
        capabilities: { tools: {} },
        serverInfo,
        instructions,
      });
    }
    case "server/discover":
      if (!sites) return rpcError(id, -32601, "Method not found.");
      console.info("HKB MCP discovery", { method, version: serverInfo.version });
      return respond({ supportedVersions: [sitesProtocolVersion], capabilities: { tools: {} }, instructions });
    case "ping":
      return respond({});
    case "tools/list":
      if (params?.cursor !== undefined) return rpcError(id, -32602, "Invalid tools cursor.");
      if (sites) console.info("HKB MCP discovery", { method, version: serverInfo.version });
      return respond({ tools: knowledgeMcpTools });
    case "tools/call": {
      const context = await authorize();
      const input = callParams.safeParse(params);
      if (!input.success) return rpcError(id, -32602, "Invalid tool call parameters.");
      const { name, arguments: args = {} } = input.data;
      if (!knowledgeMcpTools.some((tool) => tool.name === name)) return rpcError(id, -32602, "Unknown tool.");
      const startedAt = performance.now();
      const contextScope = name === "get_knowledge_context"
        ? ["courses", "courseId", "topicId", "questionId", "chapterId", "attemptId", "assetId", "assets"]
          .find((field) => Object.hasOwn(args, field))
        : undefined;
      const respondToCall = (data: Record<string, unknown>, errorCode?: string, diagnostics?: ReturnType<typeof validationLog>) => {
        const serialized = JSON.stringify(data);
        if (sites) {
          // Use schema-owned field names, never input values or free-form validation messages.
          const bytes = new TextEncoder();
          const receiptOutcome = data.outcome;
          console.info("HKB MCP call", {
            requestId, tool: name, argumentBytes: bytes.encode(JSON.stringify(args)).byteLength,
            resultBytes: bytes.encode(serialized).byteLength, outcome: errorCode ?? "ok",
            elapsedMs: Math.round(performance.now() - startedAt),
            ...(contextScope && { contextScope }),
            ...(contextScope && { contextView: ["summary", "edit", "directory", "delete_scope", "attempts", "solution_index"]
              .find((view) => view === args.view) ?? "default" }),
            ...(name === "search_knowledge_base" && {
              searchMode: Object.hasOwn(args, "importLookup") ? "import" : "library",
              resultCount: [data.items, data.questions, data.topics, data.courses]
                .reduce<number>((count, group) => count + (Array.isArray(group) ? group.length : 0), 0),
            }),
            ...(typeof receiptOutcome === "string" && ["apply", "preview", "skipped", "undo"].includes(receiptOutcome)
              && { receiptOutcome }),
            ...(diagnostics && { validation: diagnostics }),
          });
        }
        return respond({ ...(errorCode ? { isError: true } : {}),
          content: [{ type: "text", text: serialized }], structuredContent: data });
      };
      try {
        const data = await callKnowledgeMcpTool(name, args, context);
        if (name === "propose_learning_import") console.info("Learning import proposal accepted", requestId);
        return respondToCall(data);
      } catch (error) {
        const { data } = safeError(error, requestId, args);
        if (name === "propose_learning_import") console.info("Learning import proposal rejected", requestId, data.error.code);
        return respondToCall(data, data.error.code, sites && error instanceof z.ZodError ? validationLog(error, args) : undefined);
      }
    }
    default:
      return rpcError(id, -32601, "Method not found.", sites ? 404 : 200);
  }
}

export async function knowledgeMcpHttp(request: Request, env: Cloudflare.Env, transport: "bearer" | "sites" = "bearer") {
  const requestId = crypto.randomUUID();
  const sites = transport === "sites";
  try {
    // Native discovery and listing are static so the private Site can register
    // its plugin before the app owner is provisioned. Only tools/call uses D1.
    let authorize: () => Promise<ToolContext>;
    if (sites) {
      const origin = checkMcpOrigin(request, env);
      authorize = () => authorizeSitesMcp(request, env, origin);
    } else {
      const context = await authenticateMcp(request, env);
      authorize = async () => context;
    }
    if (request.method !== "POST") {
      return Response.json({ error: { code: "METHOD_NOT_ALLOWED", message: "Use POST for MCP requests.", retryable: false }, requestId }, {
        status: 405, headers: { ...privateHeaders, Allow: "POST" },
      });
    }
    return await handleRpc(request, authorize, requestId, sites);
  } catch (error) {
    const { status, data } = safeError(error, requestId);
    const headers = new Headers(privateHeaders);
    if (!sites && status === 401) headers.set("WWW-Authenticate", 'Bearer realm="hkb-mcp"');
    return Response.json(data, { status, headers });
  }
}
