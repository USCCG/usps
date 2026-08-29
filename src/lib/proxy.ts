const USPS_API_BASE = "https://apis.usps.com";
const DEFAULT_ALLOWED_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"];
const UPSTREAM_TIMEOUT_MS = 15_000;
const ADDRESS_PARAMS = ["firm", "streetAddress", "secondaryAddress", "city", "state", "ZIPCode", "ZIPPlus4"] as const;

type AddressToken = {
  value: string;
  expiresAt: number;
};

const allowedOrigins = new Set([
  ...DEFAULT_ALLOWED_ORIGINS,
  ...parseAllowedOrigins(process.env.USPS_PROXY_ALLOWED_ORIGINS),
]);
const port = parsePort(process.env.USPS_PROXY_PORT);
let addressToken: AddressToken | null = null;
let addressTokenRequest: Promise<AddressToken> | null = null;

const server = Bun.serve({
  port,
  hostname: "127.0.0.1",
  async fetch(request) {
    const url = new URL(request.url);
    const origin = request.headers.get("origin");

    if (origin && !allowedOrigins.has(origin)) {
      return jsonResponse({ error: "Origin is not allowed by the local proxy." }, 403);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: responseHeaders(request, origin),
      });
    }

    try {
      let response: Response;
      if (url.pathname === "/health" && request.method === "GET") {
        response = jsonResponse({
          status: "ok",
          addressValidationConfigured: hasAddressCredentials(),
        });
      } else if (url.pathname === "/api/address/validate" && request.method === "GET") {
        response = await handleAddressValidation(url);
      } else {
        response = jsonResponse({ error: "Not found." }, 404);
      }

      applyResponseHeaders(response.headers, request, origin);
      return response;
    } catch (error) {
      const message =
        error instanceof Error && error.name === "TimeoutError"
          ? "The USPS request timed out."
          : "The local proxy could not complete the USPS request.";
      const response = jsonResponse({ error: message }, 502);
      applyResponseHeaders(response.headers, request, origin);
      return response;
    }
  },
});

console.log(`USPS proxy running on http://127.0.0.1:${server.port}`);
console.log(`Allowed web origins: ${[...allowedOrigins].join(", ")}`);

async function handleAddressValidation(url: URL): Promise<Response> {
  if (!hasAddressCredentials()) {
    return jsonResponse(
      {
        error: "Address validation is not configured. Set USPS_CLIENT_ID and USPS_CLIENT_SECRET.",
      },
      503,
    );
  }

  const params = new URLSearchParams();
  for (const name of ADDRESS_PARAMS) {
    const value = url.searchParams.get(name)?.trim();
    if (value) {
      if (value.length > 100) {
        return jsonResponse({ error: `${name} is too long.` }, 400);
      }
      params.set(name, value);
    }
  }

  if (!params.has("streetAddress") || !params.has("state") || (!params.has("city") && !params.has("ZIPCode"))) {
    return jsonResponse(
      {
        error: "streetAddress, state, and either city or ZIPCode are required.",
      },
      400,
    );
  }

  let token = await getAddressToken();
  let upstream = await requestAddress(params, token.value);
  if (upstream.status === 401) {
    addressToken = null;
    token = await getAddressToken();
    upstream = await requestAddress(params, token.value);
  }

  return copyUpstreamJson(upstream);
}

async function getAddressToken(): Promise<AddressToken> {
  if (addressToken && addressToken.expiresAt > Date.now() + 60_000) {
    return addressToken;
  }

  if (!addressTokenRequest) {
    addressTokenRequest = requestAddressToken();
  }

  try {
    addressToken = await addressTokenRequest;
    return addressToken;
  } finally {
    addressTokenRequest = null;
  }
}

async function requestAddressToken(): Promise<AddressToken> {
  const clientId = process.env.USPS_CLIENT_ID?.trim();
  const clientSecret = process.env.USPS_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error("USPS address credentials are not configured.");
  }

  const body = {
    grant_type: "client_credentials",
    client_id: clientId,
    client_secret: clientSecret,
  };
  const response = await fetch(`${USPS_API_BASE}/oauth2/v3/token`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`USPS OAuth failed with status ${response.status}.`);
  }

  const payload = (await response.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!payload.access_token) {
    throw new Error("USPS OAuth returned no access token.");
  }

  return {
    value: payload.access_token,
    expiresAt: Date.now() + Math.max(60, payload.expires_in ?? 300) * 1000,
  };
}

function requestAddress(params: URLSearchParams, token: string): Promise<Response> {
  return fetch(`${USPS_API_BASE}/addresses/v3/address?${params.toString()}`, {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
}

async function copyUpstreamJson(upstream: Response): Promise<Response> {
  const body = await upstream.text();
  return new Response(body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: {
      "Content-Type": upstream.headers.get("content-type") ?? "application/json; charset=utf-8",
    },
  });
}

function jsonResponse(payload: unknown, status = 200): Response {
  return Response.json(payload, { status });
}

function responseHeaders(request: Request, origin: string | null): Headers {
  const headers = new Headers({
    "Access-Control-Allow-Methods": "GET,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    Vary: "Origin",
  });
  if (origin) headers.set("Access-Control-Allow-Origin", origin);
  if (request.headers.get("access-control-request-private-network") === "true") {
    headers.set("Access-Control-Allow-Private-Network", "true");
  }
  return headers;
}

function applyResponseHeaders(headers: Headers, request: Request, origin: string | null): void {
  for (const [name, value] of responseHeaders(request, origin)) {
    headers.set(name, value);
  }
}

function hasAddressCredentials(): boolean {
  return Boolean(process.env.USPS_CLIENT_ID?.trim() && process.env.USPS_CLIENT_SECRET?.trim());
}

function parseAllowedOrigins(value?: string): string[] {
  return (value ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);
}

function parsePort(value?: string): number {
  const candidate = Number(value ?? 8787);
  return Number.isInteger(candidate) && candidate >= 1024 && candidate <= 65535 ? candidate : 8787;
}
