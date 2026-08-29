const IV_OAUTH_BASE = "https://services.usps.com";
const IV_API_BASE = "https://iv.usps.com/ivws_api/informedvisapi";
const DEFAULT_ALLOWED_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"];
const MAX_BODY_BYTES = 64 * 1024;
const UPSTREAM_TIMEOUT_MS = 15_000;

const allowedOrigins = new Set([
  ...DEFAULT_ALLOWED_ORIGINS,
  ...parseAllowedOrigins(process.env.USPS_IV_PROXY_ALLOWED_ORIGINS),
]);
const port = parsePort(process.env.USPS_IV_PROXY_PORT);

const server = Bun.serve({
  hostname: "127.0.0.1",
  port,
  async fetch(request) {
    const url = new URL(request.url);
    const origin = request.headers.get("origin");

    if (origin && !allowedOrigins.has(origin)) {
      return json({ error: "Origin is not allowed by the IV proxy." }, 403);
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request, origin) });
    }
    if (url.pathname === "/health" && request.method === "GET") {
      const response = json({ status: "ok" });
      applyCors(response.headers, request, origin);
      return response;
    }

    const upstreamUrl = resolveUpstream(url.pathname, request.method);
    if (!upstreamUrl) {
      const response = json({ error: "Not found." }, 404);
      applyCors(response.headers, request, origin);
      return response;
    }

    try {
      const body = request.method === "GET" ? undefined : await request.arrayBuffer();
      if (body && body.byteLength > MAX_BODY_BYTES) {
        const response = json({ error: "Request body is too large." }, 413);
        applyCors(response.headers, request, origin);
        return response;
      }

      const upstream = await fetch(upstreamUrl, {
        method: request.method,
        headers: upstreamHeaders(request.headers),
        body,
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
      const response = new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: {
          "Content-Type": upstream.headers.get("content-type") ?? "application/json; charset=utf-8",
        },
      });
      applyCors(response.headers, request, origin);
      return response;
    } catch {
      const response = json({ error: "The IV proxy could not complete the USPS request." }, 502);
      applyCors(response.headers, request, origin);
      return response;
    }
  },
});

console.log(`USPS IV proxy running on http://127.0.0.1:${server.port}`);
console.log(`Allowed web origins: ${[...allowedOrigins].join(", ")}`);

function resolveUpstream(pathname: string, method: string): string | null {
  if (method === "POST" && (pathname === "/oauth/authenticate" || pathname === "/oauth/token")) {
    return `${IV_OAUTH_BASE}${pathname}`;
  }
  if (method === "GET" && /^\/api\/mt\/get\/piece\/imb\/\d+$/.test(pathname)) {
    return `${IV_API_BASE}${pathname}`;
  }
  return null;
}

function upstreamHeaders(source: Headers): Headers {
  const headers = new Headers();
  for (const name of ["accept", "authorization", "content-type"]) {
    const value = source.get(name);
    if (value) headers.set(name, value);
  }
  headers.set("user-agent", `USPS-Envelope-Tracker/${Bun.version}`);
  return headers;
}

function corsHeaders(request: Request, origin: string | null): Headers {
  const headers = new Headers({
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Cache-Control": "no-store",
    Vary: "Origin",
    "X-Content-Type-Options": "nosniff",
  });
  if (origin) headers.set("Access-Control-Allow-Origin", origin);
  if (request.headers.get("access-control-request-private-network") === "true") {
    headers.set("Access-Control-Allow-Private-Network", "true");
  }
  return headers;
}

function applyCors(headers: Headers, request: Request, origin: string | null): void {
  for (const [name, value] of corsHeaders(request, origin)) headers.set(name, value);
}

function json(payload: unknown, status = 200): Response {
  return Response.json(payload, { status });
}

function parseAllowedOrigins(value?: string): string[] {
  return (value ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);
}

function parsePort(value?: string): number {
  const candidate = Number(value ?? 8788);
  return Number.isInteger(candidate) && candidate >= 1024 && candidate <= 65535 ? candidate : 8788;
}
