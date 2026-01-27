const USPS_OAUTH_CLIENT_ID = "687b8a36-db61-42f7-83f7-11c79bf7785e";

export type IvEnvironment = "test" | "prod";

export type IvClientConfig = {
  environment?: IvEnvironment;
  oauthBaseUrl?: string;
  apiBaseUrl?: string;
};

const DEFAULT_OAUTH_BASE: Record<IvEnvironment, string> = {
  test: "https://cat-services.usps.com",
  prod: "https://services.usps.com",
};

const DEFAULT_API_BASE: Record<IvEnvironment, string> = {
  test: "https://qiv.usps.com/ivws_api/informedvisapi",
  prod: "https://iv.usps.com/ivws_api/informedvisapi",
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

export type UspsAddressApiToken = {
  access_token: string;
  token_type: string;
  expires_in: number;
  scope?: string;
};

export type UspsAddressApiError = {
  error: string;
  error_description?: string;
};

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

export async function authenticateInformedVisibility(
  username: string,
  password: string,
  config?: IvClientConfig,
): Promise<IvAuthResponse | IvAuthError> {
  assertNonEmpty(username, "username");
  assertNonEmpty(password, "password");
  const { oauthBaseUrl } = resolveConfig(config);
  return postJson<IvAuthResponse | IvAuthError>(
    `${oauthBaseUrl}/oauth/authenticate`,
    {
      username,
      password,
      grant_type: "authorization",
      response_type: "token",
      scope: "user.info.ereg,iv1.apis",
      client_id: USPS_OAUTH_CLIENT_ID,
    },
  );
}

export async function refreshInformedVisibilityToken(
  refreshToken: string,
  config?: IvClientConfig,
): Promise<IvAuthResponse | IvAuthError> {
  assertNonEmpty(refreshToken, "refreshToken");
  const { oauthBaseUrl } = resolveConfig(config);
  return postJson<IvAuthResponse | IvAuthError>(`${oauthBaseUrl}/oauth/token`, {
    refresh_token: refreshToken,
    grant_type: "authorization",
    response_type: "token",
    scope: "user.info.ereg,iv1.apis",
  });
}

export async function getPieceTracking(
  imb: string,
  accessToken: string,
  tokenType = "Bearer",
  config?: IvClientConfig,
): Promise<PieceTrackingResponse> {
  assertImb(imb);
  assertNonEmpty(accessToken, "accessToken");
  const { apiBaseUrl } = resolveConfig(config);
  return getJson<PieceTrackingResponse>(
    `${apiBaseUrl}/api/mt/get/piece/imb/${encodeURIComponent(imb)}`,
    {
      Authorization: `${tokenType} ${accessToken}`,
    },
  );
}

// 在 https://cop.usps.com/cop-navigator?wf=API&showCC=false 获取
// https://developers.usps.com/user/***/apps 好像是旧的
export async function authenticateAddressApi(
  clientId: string,
  clientSecret: string,
  baseUrl = "https://apis.usps.com",
): Promise<UspsAddressApiToken | UspsAddressApiError> {
  assertNonEmpty(clientId, "clientId");
  assertNonEmpty(clientSecret, "clientSecret");
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: clientId,
    client_secret: clientSecret,
  });
  return postForm<UspsAddressApiToken | UspsAddressApiError>(
    `${baseUrl}/oauth2/v3/token`,
    body,
  );
}

export async function validateAddressNewApi(
  address: UspsAddressInput,
  accessToken: string,
  tokenType = "Bearer",
  baseUrl = "https://apis.usps.com",
): Promise<UspsStandardizedAddress> {
  assertNonEmpty(accessToken, "accessToken");
  const params = new URLSearchParams();
  addParam(params, "firm", address.firm);
  addParam(params, "streetAddress", address.streetAddress);
  addParam(params, "secondaryAddress", address.secondaryAddress);
  addParam(params, "city", address.city);
  addParam(params, "state", address.state);
  addParam(params, "ZIPCode", address.zipCode);
  addParam(params, "ZIPPlus4", address.zipPlus4);

  const response = await getJson<{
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
  }>(`${baseUrl}/addresses/v3/address?${params.toString()}`, {
    Authorization: `${tokenType} ${accessToken}`,
  });

  if (response.errors) {
    throw new Error(
      `USPS address API error: ${JSON.stringify(response.errors)}`,
    );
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

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw await buildHttpError(response);
  }
  const payload = await safeReadJson(response);
  return payload as T;
}

async function postForm<T>(url: string, body: URLSearchParams): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: body.toString(),
  });
  if (!response.ok) {
    throw await buildHttpError(response);
  }
  const payload = await safeReadJson(response);
  return payload as T;
}

async function getJson<T>(
  url: string,
  headers: Record<string, string>,
): Promise<T> {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      ...headers,
    },
  });
  if (!response.ok) {
    throw await buildHttpError(response);
  }
  const payload = await safeReadJson(response);
  return payload as T;
}

function resolveConfig(config?: IvClientConfig): {
  oauthBaseUrl: string;
  apiBaseUrl: string;
} {
  const environment = config?.environment ?? "prod";
  return {
    oauthBaseUrl: config?.oauthBaseUrl ?? DEFAULT_OAUTH_BASE[environment],
    apiBaseUrl: config?.apiBaseUrl ?? DEFAULT_API_BASE[environment],
  };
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
