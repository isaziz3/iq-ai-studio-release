import http from "node:http";
import { Readable } from "node:stream";

const PORT = Number(process.env.PORT || 10000);
const HOST = process.env.HOST || "0.0.0.0";
const NODE_NAME = process.env.NODE_NAME || "iq-pool-node";
const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
const GROQ_KEY = String(process.env.GROQ_API_KEY || "").trim();
const POOL_KEY = String(process.env.POOL_API_KEY || "").trim();
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MAX_BODY = 8 * 1024 * 1024;
const TIMEOUT_MS = 180_000;

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,OPTIONS",
  "access-control-allow-headers": "authorization,content-type,accept",
  "access-control-max-age": "86400",
};

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    ...CORS,
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "content-length": Buffer.byteLength(body),
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error("body_too_large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function authorized(req) {
  if (!POOL_KEY) return true;
  return (req.headers.authorization || "") === `Bearer ${POOL_KEY}`;
}

async function handle(req, res) {
  if (req.method === "OPTIONS") {
    res.writeHead(204, CORS);
    return res.end();
  }
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  if (url.pathname === "/health") {
    return sendJson(res, 200, {
      ok: true,
      node: NODE_NAME,
      model: MODEL,
      provider: "groq",
      service: "iq-pool-node",
      configured: Boolean(GROQ_KEY),
      uptimeSeconds: Math.round(process.uptime()),
    });
  }
  if (url.pathname === "/v1/models") {
    return sendJson(res, 200, {
      object: "list",
      data: [{ id: MODEL, object: "model", owned_by: "iq-pool" }],
    });
  }
  if (url.pathname !== "/v1/chat/completions" || req.method !== "POST") {
    return sendJson(res, 404, { error: "not_found" });
  }
  if (!authorized(req)) return sendJson(res, 401, { error: "unauthorized" });
  if (!GROQ_KEY) return sendJson(res, 503, { error: "node_not_configured" });

  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch (error) {
    return sendJson(res, error.status || 400, { error: error.status === 413 ? "body_too_large" : "invalid_json" });
  }
  if (!Array.isArray(body?.messages) || body.messages.length === 0) {
    return sendJson(res, 400, { error: "messages_required" });
  }

  const payload = {
    model: MODEL,
    messages: body.messages,
    stream: body.stream !== false,
    temperature: typeof body.temperature === "number" ? body.temperature : 0.7,
    max_tokens: Math.min(Number(body.max_tokens) || 2048, 8192),
  };
  if (Array.isArray(body.tools) && body.tools.length) {
    payload.tools = body.tools;
    payload.tool_choice = body.tool_choice || "auto";
  }

  let upstream;
  try {
    upstream = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${GROQ_KEY}`,
        "content-type": "application/json",
        accept: payload.stream ? "text/event-stream" : "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    return sendJson(res, 502, { error: "upstream_unreachable" });
  }

  const headers = {};
  for (const [key, value] of upstream.headers) {
    if (["content-length", "content-encoding", "transfer-encoding", "connection"].includes(key.toLowerCase())) continue;
    headers[key] = value;
  }
  Object.assign(headers, CORS, {
    "cache-control": "no-store",
    "x-iq-node": NODE_NAME,
  });
  res.writeHead(upstream.status, headers);
  if (!upstream.body) return res.end();
  Readable.fromWeb(upstream.body).pipe(res);
}

const server = http.createServer((req, res) => {
  handle(req, res).catch(() => {
    if (!res.headersSent) sendJson(res, 500, { error: "internal_error" });
    else res.end();
  });
});

server.listen(PORT, HOST, () => {
  console.log(`iq-pool-node ${NODE_NAME} listening on ${HOST}:${PORT}`);
});
