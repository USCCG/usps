import { fetchLocalProxy } from "./localProxy";

const USPS_OAUTH_CLIENT_ID = "687b8a36-db61-42f7-83f7-11c79bf7785e";
export const USPS_ADDRESS_API_BASE = "https://apis.usps.com";
const IV_OAUTH_BASE = "https://services.usps.com";
const IV_API_BASE = "https://iv.usps.com/ivws_api/informedvisapi";

export type AddressDirectConfig = {
  baseUrl: string;
  clientId: string;
  clientSecret: string;
};

export type IvClientConfig = {
  oauthBaseUrl: string;
  apiBaseUrl: string;
};

export type IvAuthResponse = {
  access_token: string;
  token_type: string;
  refresh_token: string;
  expires_in: number;
  scope?: string;
};

export type IvAuthError = {
  error: string;
  error_description?: string;
};

export type PieceTrackingResponse = unknown;

export type UspsAddressInput = {
  firm?: string;
  streetAddress?: string;
  secondaryAddress?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  zipPlus4?: string;
};

export type UspsStandardizedAddress = {
  firm: string;
  streetAddress: string;
  secondaryAddress: string;
  city: string;
  state: string;
  zipCode: string;
  zipPlus4: string;
  deliveryPoint: string;
};

type UspsAddressResponse = {
  firm?: string;
  address?: {
    streetAddress?: string;
    secondaryAddress?: string;
    city?: string;
    state?: string;
    ZIPCode?: string;
    ZIPPlus4?: string;
  };
  additionalInfo?: {
    deliveryPoint?: string;
  };
  errors?: unknown;
};

export async function authenticateInformedVisibility(
  username: string,
  password: string,
  config?: IvClientConfig,
): Promise<IvAuthResponse | IvAuthError> {
  assertNonEmpty(username, "username");
  assertNonEmpty(password, "password");
  return postJson<IvAuthResponse | IvAuthError>(
    `${config?.oauthBaseUrl ?? IV_OAUTH_BASE}/oauth/authenticate`,
    {
      username,
      password,
      grant_type: "authorization",
      response_type: "token",
      scope: "user.info.ereg,iv1.apis",
      client_id: USPS_OAUTH_CLIENT_ID,
    },
    Boolean(config),
  );
}

export async function refreshInformedVisibilityToken(
  refreshToken: string,
  config?: IvClientConfig,
): Promise<IvAuthResponse | IvAuthError> {
  assertNonEmpty(refreshToken, "refreshToken");
  return postJson<IvAuthResponse | IvAuthError>(
    `${config?.oauthBaseUrl ?? IV_OAUTH_BASE}/oauth/token`,
    {
      refresh_token: refreshToken,
      grant_type: "authorization",
      response_type: "token",
      scope: "user.info.ereg,iv1.apis",
    },
    Boolean(config),
  );
}

export async function getPieceTracking(
  imb: string,
  accessToken: string,
  tokenType = "Bearer",
  config?: IvClientConfig,
): Promise<PieceTrackingResponse> {
  assertImb(imb);
  assertNonEmpty(accessToken, "accessToken");
  return getJson<PieceTrackingResponse>(
    `${config?.apiBaseUrl ?? IV_API_BASE}/api/mt/get/piece/imb/${encodeURIComponent(imb)}`,
    {
      Authorization: `${tokenType} ${accessToken}`,
    },
    Boolean(config),
  );
}

export async function validateAddressWithLocalProxy(
  address: UspsAddressInput,
  localProxyBaseUrl: string,
): Promise<UspsStandardizedAddress> {
  const params = buildAddressParams(address);
  const response = await fetchLocalProxy(`${localProxyBaseUrl}/api/address/validate?${params.toString()}`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });

  if (!response.ok) {
    throw await buildHttpError(response);
  }

  return normalizeAddressResponse((await safeReadJson(response)) as UspsAddressResponse);
}

export async function validateAddressDirect(
  address: UspsAddressInput,
  config: AddressDirectConfig,
): Promise<UspsStandardizedAddress> {
  assertNonEmpty(config.clientId, "clientId");
  assertNonEmpty(config.clientSecret, "clientSecret");
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const tokenResponse = await postJson<{ access_token?: string }>(`${baseUrl}/oauth2/v3/token`, {
    client_id: config.clientId.trim(),
    client_secret: config.clientSecret.trim(),
    grant_type: "client_credentials",
  });
  if (!tokenResponse.access_token) {
    throw new Error("USPS OAuth returned no access token.");
  }

  const params = buildAddressParams(address);
  const response = await fetch(`${baseUrl}/addresses/v3/address?${params.toString()}`, {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${tokenResponse.access_token}`,
    },
    cache: "no-store",
  });
  if (!response.ok) {
    throw await buildHttpError(response);
  }
  return normalizeAddressResponse((await safeReadJson(response)) as UspsAddressResponse);
}

export function normalizeBaseUrl(value: string): string {
  const url = new URL(value.trim());
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("Base URL must use HTTP or HTTPS.");
  }
  return url.toString().replace(/\/$/, "");
}

function buildAddressParams(address: UspsAddressInput): URLSearchParams {
  const params = new URLSearchParams();
  addParam(params, "firm", address.firm);
  addParam(params, "streetAddress", address.streetAddress);
  addParam(params, "secondaryAddress", address.secondaryAddress);
  addParam(params, "city", address.city);
  addParam(params, "state", address.state);
  addParam(params, "ZIPCode", address.zipCode);
  addParam(params, "ZIPPlus4", address.zipPlus4);
  return params;
}

function normalizeAddressResponse(response: UspsAddressResponse): UspsStandardizedAddress {
  if (!response || typeof response !== "object") {
    throw new Error("USPS address API returned an invalid response.");
  }

  if (response.errors) {
    throw new Error(`USPS address API error: ${JSON.stringify(response.errors)}`);
  }

  return {
    firm: response.firm ?? "",
    streetAddress: response.address?.streetAddress ?? "",
    secondaryAddress: response.address?.secondaryAddress ?? "",
    city: response.address?.city ?? "",
    state: response.address?.state ?? "",
    zipCode: response.address?.ZIPCode ?? "",
    zipPlus4: response.address?.ZIPPlus4 ?? "",
    deliveryPoint: response.additionalInfo?.deliveryPoint ?? "",
  };
}

async function postJson<T>(url: string, body: unknown, throughProxy = false): Promise<T> {
  const response = await requestUrl(
    url,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
    },
    throughProxy,
  );
  if (!response.ok) {
    throw await buildHttpError(response);
  }
  const payload = await safeReadJson(response);
  return payload as T;
}

async function getJson<T>(url: string, headers: Record<string, string>, throughProxy = false): Promise<T> {
  const response = await requestUrl(
    url,
    {
      headers: {
        Accept: "application/json",
        ...headers,
      },
    },
    throughProxy,
  );
  if (!response.ok) {
    throw await buildHttpError(response);
  }
  const payload = await safeReadJson(response);
  return payload as T;
}

function requestUrl(url: string, init: RequestInit, throughProxy: boolean): Promise<Response> {
  return throughProxy ? fetchLocalProxy(url, init) : fetch(url, init);
}

async function buildHttpError(response: Response): Promise<Error> {
  const body = await safeReadJson(response);
  const detail = body ? ` - ${stringifyBody(body)}` : "";
  return new Error(`USPS request failed: ${response.status}${detail}`);
}

function assertNonEmpty(value: string, name: string): void {
  if (!value || value.trim().length === 0) {
    throw new Error(`${name} is required`);
  }
}

function assertImb(imb: string): void {
  if (!imb || !/^\d+$/.test(imb)) {
    throw new Error("imb must be numeric");
  }
}

function addParam(params: URLSearchParams, key: string, value?: string): void {
  if (value && value.trim().length > 0) {
    params.set(key, value);
  }
}

async function safeReadJson(response: Response): Promise<unknown> {
  const contentType = response.headers.get("content-type") ?? "";
  try {
    const buffer = await response.arrayBuffer();
    const text = new TextDecoder("utf-8", { fatal: false }).decode(buffer);
    if (contentType.includes("application/json")) {
      return JSON.parse(text);
    }
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  } catch {
    return null;
  }
}

function stringifyBody(body: unknown): string {
  if (typeof body === "string") return body;
  try {
    return JSON.stringify(body);
  } catch {
    return String(body);
  }
}
