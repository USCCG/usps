import { useEffect, useState } from "react";
import { useI18n } from "../i18n-context";
import { checkIvProxy, IV_PROXY_BASE_URL, normalizeProxyUrl } from "../lib/localProxy";
import { authenticateInformedVisibility, getPieceTracking, refreshInformedVisibilityToken } from "../lib/uspsApi";

type IvProxyStatus = "idle" | "checking" | "online" | "offline";

export function EnvelopeTracker() {
  const { LL } = useI18n();
  const text = LL.tracker;
  const [login, setLogin] = useState({ username: "", password: "" });
  const [token, setToken] = useState("");
  const [refreshToken, setRefreshToken] = useState("");
  const [tokenExpiresAt, setTokenExpiresAt] = useState<number | null>(null);
  const [tokenRemaining, setTokenRemaining] = useState(0);
  const [imb, setImb] = useState("");
  const [tracking, setTracking] = useState<string>("");
  const [status, setStatus] = useState("");
  const [useIvProxy, setUseIvProxy] = useState(false);
  const [ivProxyUrl, setIvProxyUrl] = useState(IV_PROXY_BASE_URL);
  const [ivProxyStatus, setIvProxyStatus] = useState<IvProxyStatus>("idle");

  const ivConfig =
    useIvProxy && ivProxyStatus === "online"
      ? {
          oauthBaseUrl: normalizeProxyUrl(ivProxyUrl),
          apiBaseUrl: normalizeProxyUrl(ivProxyUrl),
        }
      : undefined;

  const handleCheckIvProxy = async () => {
    setIvProxyStatus("checking");
    try {
      await checkIvProxy(ivProxyUrl);
      setIvProxyStatus("online");
    } catch {
      setIvProxyStatus("offline");
    }
  };

  const proxyIsReady = () => {
    if (!useIvProxy || ivProxyStatus === "online") return true;
    setStatus(text.proxyRequired());
    return false;
  };

  const handleFetchToken = async () => {
    if (!proxyIsReady()) return;
    setStatus(text.authenticating());
    setTracking("");
    try {
      const auth = await authenticateInformedVisibility(login.username, login.password, ivConfig);
      if (!auth || typeof auth !== "object") {
        setStatus(text.authEmpty());
        return;
      }
      if ("error" in auth) {
        const err = auth as { error?: string; error_description?: string };
        setStatus(text.authFailed({ reason: err.error_description ?? err.error ?? LL.unknownError() }));
        return;
      }
      const ok = auth as { access_token: string; refresh_token?: string; expires_in: number };
      setToken(ok.access_token);
      setRefreshToken(ok.refresh_token ?? "");
      setTokenExpiresAt(Date.now() + ok.expires_in * 1000);
      setTokenRemaining(ok.expires_in);
      setStatus(text.tokenFetched());
    } catch (error) {
      setStatus(text.authFailed({ reason: error instanceof Error ? error.message : LL.unknownError() }));
    }
  };

  const handleRefreshToken = async () => {
    if (!proxyIsReady()) return;
    if (!refreshToken.trim()) {
      setStatus(text.refreshRequired());
      return;
    }
    setStatus(text.refreshing());
    try {
      const refreshed = await refreshInformedVisibilityToken(refreshToken.trim(), ivConfig);
      if ("error" in refreshed) {
        setStatus(text.refreshFailed({ reason: refreshed.error_description ?? refreshed.error }));
        return;
      }
      setToken(refreshed.access_token);
      setTokenExpiresAt(Date.now() + refreshed.expires_in * 1000);
      setTokenRemaining(refreshed.expires_in);
      setStatus(text.tokenRefreshed());
    } catch (error) {
      setStatus(text.refreshFailed({ reason: error instanceof Error ? error.message : LL.unknownError() }));
    }
  };

  const handleTrack = async () => {
    if (!proxyIsReady()) return;
    if (!token.trim()) {
      setStatus(text.tokenRequired());
      return;
    }
    setStatus(text.fetching());
    setTracking("");
    try {
      const data = await getPieceTracking(imb.trim(), token.trim(), "Bearer", ivConfig);
      setTracking(JSON.stringify(data, null, 2));
      setStatus(text.trackingReceived());
    } catch (error) {
      setStatus(text.trackingFailed({ reason: error instanceof Error ? error.message : LL.unknownError() }));
    }
  };

  useEffect(() => {
    if (!tokenExpiresAt) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((tokenExpiresAt - Date.now()) / 1000));
      setTokenRemaining(remaining);
    };
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [tokenExpiresAt]);

  const tokenCountdown = (() => {
    if (!tokenExpiresAt) return text.tokenNotSet();
    const minutes = Math.floor(tokenRemaining / 60);
    const seconds = tokenRemaining % 60;
    return text.expiresIn({ time: `${minutes}:${String(seconds).padStart(2, "0")}` });
  })();

  return (
    <section>
      <h2>{text.title()}</h2>
      <p>{text.description()}</p>

      <fieldset>
        <legend>{text.credentialLegend()}</legend>
        <p>
          <label>
            <input
              checked={useIvProxy}
              onChange={(event) => {
                const enabled = event.target.checked;
                setUseIvProxy(enabled);
                setIvProxyStatus(enabled ? "checking" : "idle");
                if (enabled) void handleCheckIvProxy();
              }}
              type="checkbox"
            />{" "}
            {text.useProxy()}
          </label>
        </p>
        {useIvProxy ? (
          <div className="proxy-row">
            <label className="field">
              {text.proxyUrl()}
              <input
                onChange={(event) => {
                  setIvProxyUrl(event.target.value);
                  setIvProxyStatus("idle");
                }}
                placeholder="http://127.0.0.1:8788"
                value={ivProxyUrl}
              />
            </label>
            <IvProxyStatusText status={ivProxyStatus} />
            <button disabled={ivProxyStatus === "checking"} onClick={() => void handleCheckIvProxy()} type="button">
              {text.checkProxy()}
            </button>
          </div>
        ) : (
          <small>{text.directUsps()}</small>
        )}
        {useIvProxy && ivProxyStatus === "offline" ? <p>{text.proxyOffline()}</p> : null}
        <div className="credential-grid">
          <label className="field">
            {text.username()}
            <input
              value={login.username}
              onChange={(event) => setLogin((prev) => ({ ...prev, username: event.target.value }))}
            />
          </label>
          <label className="field">
            {text.password()}
            <input
              type="password"
              value={login.password}
              onChange={(event) => setLogin((prev) => ({ ...prev, password: event.target.value }))}
            />
          </label>
          <label className="field">
            {text.accessToken()}
            <input value={token} onChange={(event) => setToken(event.target.value)} />
          </label>
          <label className="field">
            {text.refreshToken()}
            <input value={refreshToken} onChange={(event) => setRefreshToken(event.target.value)} />
          </label>
        </div>
        <div className="inline-row">
          <button type="button" onClick={handleFetchToken}>
            {text.getToken()}
          </button>
          <button type="button" onClick={handleRefreshToken}>
            {text.refresh()}
          </button>
          <span>{tokenCountdown}</span>
        </div>
        <small>{text.memoryNote()}</small>
      </fieldset>

      <div className="tracking-row">
        <label className="field">
          {text.imb()}
          <input
            value={imb}
            onChange={(event) => setImb(event.target.value)}
            placeholder="1145141919810364364889464114514"
          />
        </label>
        <button type="button" onClick={handleTrack}>
          {text.fetch()}
        </button>
      </div>
      <p role="status">{status}</p>
      <pre>{tracking || text.outputPlaceholder()}</pre>
    </section>
  );
}

function IvProxyStatusText({ status }: { status: IvProxyStatus }) {
  const { LL } = useI18n();
  const text = LL.tracker;
  const labels: Record<IvProxyStatus, string> = {
    idle: text.proxyNotChecked(),
    checking: text.proxyChecking(),
    online: text.proxyReady(),
    offline: text.proxyUnavailable(),
  };
  return <span role="status">{labels[status]}</span>;
}
