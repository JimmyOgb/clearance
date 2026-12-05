export interface McpRpcResult {
  ok: boolean;
  status: number;
  latencyMs: number;
  request: unknown;
  response: unknown;
  error?: string;
}

function parseSseOrJson(rawText: string, contentType: string): unknown {
  if (contentType.includes("text/event-stream") || rawText.trimStart().startsWith("event:") || rawText.trimStart().startsWith("data:")) {
    const lines = rawText.split(/\r?\n/);
    const dataPayloads: string[] = [];
    for (const line of lines) {
      if (line.startsWith("data:")) {
        const jsonPart = line.slice(5).trim();
        if (jsonPart) dataPayloads.push(jsonPart);
      }
    }
    if (dataPayloads.length > 0) {
      const lastPayload = dataPayloads[dataPayloads.length - 1];
      return JSON.parse(lastPayload);
    }
  }
  return JSON.parse(rawText);
}

export async function callMcpEndpoint(
  method: string,
  params: Record<string, unknown> = {},
  id: number | string = Date.now()
): Promise<McpRpcResult> {
  const requestPayload = {
    jsonrpc: "2.0",
    id,
    method,
    params,
  };

  const startedAt = performance.now();
  try {
    const res = await fetch("/api/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify(requestPayload),
    });

    const latencyMs = Math.round(performance.now() - startedAt);
    const contentType = res.headers.get("content-type") ?? "";
    const rawText = await res.text();

    let parsed: unknown = rawText;
    try {
      parsed = rawText ? parseSseOrJson(rawText, contentType) : null;
    } catch {
      parsed = { raw: rawText };
    }

    const rpcError =
      parsed && typeof parsed === "object" && "error" in parsed
        ? String((parsed as { error?: { message?: string } }).error?.message ?? "JSON-RPC error")
        : undefined;

    return {
      ok: res.ok && !rpcError,
      status: res.status,
      latencyMs,
      request: requestPayload,
      response: parsed,
      error: rpcError ?? (!res.ok ? `HTTP ${res.status}` : undefined),
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - startedAt);
    return {
      ok: false,
      status: 0,
      latencyMs,
      request: requestPayload,
      response: null,
      error: err instanceof Error ? err.message : "Network error",
    };
  }
}

export async function callRawMcpPayload(rawBody: string): Promise<McpRpcResult> {
  const startedAt = performance.now();
  let requestObj: unknown = rawBody;
  try {
    requestObj = JSON.parse(rawBody);
  } catch {
    requestObj = rawBody;
  }

  try {
    const res = await fetch("/api/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: rawBody,
    });

    const latencyMs = Math.round(performance.now() - startedAt);
    const contentType = res.headers.get("content-type") ?? "";
    const rawText = await res.text();

    let parsed: unknown = rawText;
    try {
      parsed = rawText ? parseSseOrJson(rawText, contentType) : null;
    } catch {
      parsed = { raw: rawText };
    }

    const rpcError =
      parsed && typeof parsed === "object" && "error" in parsed
        ? String((parsed as { error?: { message?: string } }).error?.message ?? "JSON-RPC error")
        : undefined;

    return {
      ok: res.ok && !rpcError,
      status: res.status,
      latencyMs,
      request: requestObj,
      response: parsed,
      error: rpcError ?? (!res.ok ? `HTTP ${res.status}` : undefined),
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - startedAt);
    return {
      ok: false,
      status: 0,
      latencyMs,
      request: requestObj,
      response: null,
      error: err instanceof Error ? err.message : "Network error",
    };
  }
}
