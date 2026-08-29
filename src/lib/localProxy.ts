const DEFAULT_LOCAL_PROXY_URL = "http://127.0.0.1:8787";
const DEFAULT_IV_PROXY_URL = "http://127.0.0.1:8788";

export type LocalProxyHealth = {
  status: "ok";
  addressValidationConfigured: boolean;
};

export const LOCAL_PROXY_BASE_URL = resolveLocalProxyUrl(import.meta.env.VITE_USPS_PROXY_URL);
export const IV_PROXY_BASE_URL = resolveProxyUrl(import.meta.env.VITE_USPS_IV_PROXY_URL, DEFAULT_IV_PROXY_URL);

export async function checkLocalProxy(baseUrl = LOCAL_PROXY_BASE_URL, timeoutMs = 3_000): Promise<LocalProxyHealth> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchLocalProxy(`${normalizeProxyUrl(baseUrl)}/health`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Local proxy health check failed: ${response.status}`);
    }

    const payload = (await response.json()) as Partial<LocalProxyHealth>;
    if (payload.status !== "ok") {
      throw new Error("Local proxy returned an invalid health response.");
    }

    return {
      status: "ok",
      addressValidationConfigured: payload.addressValidationConfigured === true,
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function checkIvProxy(baseUrl = IV_PROXY_BASE_URL, timeoutMs = 3_000): Promise<void> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchLocalProxy(`${normalizeProxyUrl(baseUrl)}/health`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`IV proxy health check failed: ${response.status}`);
    const payload = (await response.json()) as { status?: unknown };
    if (payload.status !== "ok") throw new Error("IV proxy returned an invalid health response.");
  } finally {
    window.clearTimeout(timeout);
  }
}

export function normalizeProxyUrl(value: string): string {
  const candidate = value.trim();
  const url = new URL(candidate.includes("://") ? candidate : `http://${candidate}`);
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("Proxy URL must use HTTP or HTTPS.");
  }
  return url.toString().replace(/\/$/, "");
}

export function fetchLocalProxy(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const localNetworkInit = {
    ...init,
    targetAddressSpace: "local",
  } as RequestInit & { targetAddressSpace: "local" };

  return fetch(input, localNetworkInit);
}

function resolveLocalProxyUrl(configuredUrl?: string): string {
  return resolveProxyUrl(configuredUrl, DEFAULT_LOCAL_PROXY_URL);
}

function resolveProxyUrl(configuredUrl: string | undefined, fallback: string): string {
  const candidate = configuredUrl?.trim() || fallback;

  try {
    return normalizeProxyUrl(candidate);
  } catch {
    return fallback;
  }
}
