const USPS_API_BASE = "https://apis.usps.com";
const USPS_IV_BASE = "https://iv.usps.com/ivws_api/informedvisapi";
const USPS_IV_OAUTH_BASE = "https://services.usps.com";
const ALLOWED_ORIGIN = "*";

const server = Bun.serve({
  port: 8787,
  hostname: "0.0.0.0",
  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders(),
      });
    }

    const upstreamBase = resolveUpstreamBase(url.pathname);
    if (!upstreamBase) {
      return new Response("Not found", { status: 404 });
    }

    const upstreamUrl = new URL(joinUpstreamUrl(upstreamBase, stripPrefix(url.pathname)));
    upstreamUrl.search = url.search;

    const body =
      request.method === "GET" || request.method === "HEAD"
        ? undefined
        : await request.arrayBuffer();

    const headers = filterHeaders(request.headers, body);

    const upstream = await fetch(upstreamUrl.toString(), {
      method: request.method,
      headers,
      body,
    });

    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.delete("content-encoding");
    responseHeaders.delete("content-length");
    responseHeaders.delete("transfer-encoding");
    const cors = corsHeaders();
    for (const [key, value] of Object.entries(cors)) {
      responseHeaders.set(key, value);
    }

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  },
});

console.log(`USPS proxy running on http://localhost:${server.port}`);

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  } as const;
}

function resolveUpstreamBase(pathname: string): string | null {
  if (pathname.startsWith("/api/usps/")) return USPS_API_BASE;
  if (pathname.startsWith("/api/iv-oauth/")) return USPS_IV_OAUTH_BASE;
  if (pathname.startsWith("/api/iv/")) return USPS_IV_BASE;
  return null;
}

function stripPrefix(pathname: string): string {
  if (pathname.startsWith("/api/usps/")) return pathname.replace("/api/usps", "");
  if (pathname.startsWith("/api/iv-oauth/")) return pathname.replace("/api/iv-oauth", "");
  if (pathname.startsWith("/api/iv/")) return pathname.replace("/api/iv", "");
  return pathname;
}

function joinUpstreamUrl(base: string, path: string): string {
  const baseTrimmed = base.endsWith("/") ? base.slice(0, -1) : base;
  const pathTrimmed = path.startsWith("/") ? path : `/${path}`;
  return `${baseTrimmed}${pathTrimmed}`;
}

function filterHeaders(source: Headers, body?: ArrayBuffer): Headers {
  const headers = new Headers();
  const accept = source.get("accept");
  const contentType = source.get("content-type");
  const authorization = source.get("authorization");
  const contentLength = source.get("content-length");

  if (accept) headers.set("accept", accept);
  if (contentType) headers.set("content-type", contentType);
  if (authorization) headers.set("authorization", authorization);
  if (contentLength) headers.set("content-length", contentLength);
  if (!contentLength && body) headers.set("content-length", String(body.byteLength));
  headers.set("user-agent", `Bun/${Bun.version}`);

  return headers;
}
