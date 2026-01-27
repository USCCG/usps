import { useEffect, useMemo, useState } from "react";
import { authenticateInformedVisibility, getPieceTracking, refreshInformedVisibilityToken } from "../lib/uspsApi";

export function EnvelopeTracker() {
  const [login, setLogin] = useState(() => {
    if (typeof window === "undefined") return { username: "", password: "" };
    const saved = localStorage.getItem("usps.iv.login");
    if (!saved) return { username: "", password: "" };
    try {
      return JSON.parse(saved) as { username: string; password: string };
    } catch {
      return { username: "", password: "" };
    }
  });
  const [token, setToken] = useState("");
  const [refreshToken, setRefreshToken] = useState("");
  const [tokenExpiresAt, setTokenExpiresAt] = useState<number | null>(null);
  const [tokenRemaining, setTokenRemaining] = useState(0);
  const [imb, setImb] = useState("");
  const [tracking, setTracking] = useState<string>("");
  const [status, setStatus] = useState("");

  const handleSaveLogin = () => {
    localStorage.setItem("usps.iv.login", JSON.stringify(login));
    setStatus("IV login saved.");
  };

  const ivConfig =
    typeof window === "undefined"
      ? { environment: "prod" as const }
      : {
          oauthBaseUrl: `http://${window.location.hostname}:8787/api/iv-oauth`,
          apiBaseUrl: `http://${window.location.hostname}:8787/api/iv`,
        };

  const handleFetchToken = async () => {
    setStatus("Authenticating IV login…");
    setTracking("");
    try {
      const auth = await authenticateInformedVisibility(
        login.username,
        login.password,
        ivConfig,
      );
      if (!auth || typeof auth !== "object") {
        setStatus("Auth error: empty response.");
        return;
      }
      if ("error" in auth) {
        const err = auth as { error?: string; error_description?: string };
        setStatus(`Auth error: ${err.error_description ?? err.error ?? "Unknown error"}`);
        return;
      }
      const ok = auth as { access_token: string; refresh_token?: string; expires_in: number };
      setToken(ok.access_token);
      setRefreshToken(ok.refresh_token ?? "");
      setTokenExpiresAt(Date.now() + ok.expires_in * 1000);
      setStatus("Token fetched.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Token fetch failed.");
      console.log(error);
    }
  };

  const handleRefreshToken = async () => {
    if (!refreshToken.trim()) {
      setStatus("Refresh token is required.");
      return;
    }
    setStatus("Refreshing token…");
    try {
      const refreshed = await refreshInformedVisibilityToken(refreshToken.trim(), ivConfig);
      if ("error" in refreshed) {
        setStatus(`Refresh error: ${refreshed.error_description ?? refreshed.error}`);
        return;
      }
      setToken(refreshed.access_token);
      setTokenExpiresAt(Date.now() + refreshed.expires_in * 1000);
      setStatus("Token refreshed.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Token refresh failed.");
    }
  };

  const handleTrack = async () => {
    if (!token.trim()) {
      setStatus("Token is required.");
      return;
    }
    setStatus("Fetching tracking data…");
    setTracking("");
    try {
      const data = await getPieceTracking(
        imb.trim(),
        token.trim(),
        "Bearer",
        ivConfig,
      );
      setTracking(JSON.stringify(data, null, 2));
      setStatus("Tracking received.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Tracking failed.");
    }
  };

  useEffect(() => {
    if (!tokenExpiresAt) {
      setTokenRemaining(0);
      return;
    }
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((tokenExpiresAt - Date.now()) / 1000));
      setTokenRemaining(remaining);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [tokenExpiresAt]);

  const tokenCountdown = useMemo(() => {
    if (!tokenExpiresAt) return "Token not set";
    const minutes = Math.floor(tokenRemaining / 60);
    const seconds = tokenRemaining % 60;
    return `Expires in ${minutes}:${String(seconds).padStart(2, "0")}`;
  }, [tokenExpiresAt, tokenRemaining]);

  return (
    <section className="rounded-3xl border border-slate-200 bg-white/80 p-6 shadow-[0_24px_50px_-40px_rgba(15,23,42,0.6)] backdrop-blur">
      <h2 className="text-xl font-semibold text-slate-900">EnvelopeTracker</h2>
      <p className="mt-1 text-sm text-slate-500">Authenticate IV and fetch tracking info for an IMb.</p>

      <div className="mt-6 space-y-5">
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50 p-4">
          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">USPS IV Login</label>
          <div className="mt-2 grid gap-3">
            <input
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              value={login.username}
              onChange={(event) => setLogin((prev) => ({ ...prev, username: event.target.value }))}
              placeholder="BCG username"
            />
            <input
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              type="password"
              value={login.password}
              onChange={(event) => setLogin((prev) => ({ ...prev, password: event.target.value }))}
              placeholder="BCG password"
            />
          </div>
          <button
            className="mt-3 w-full rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            type="button"
            onClick={handleSaveLogin}
          >
            Save login
          </button>
          <button
            className="mt-3 w-full rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            type="button"
            onClick={handleFetchToken}
          >
            Get token
          </button>
        </div>

        <div>
          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">IV Access Token</label>
          <input
            className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            placeholder="Paste access token here"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <span>{tokenCountdown}</span>
            <button
              className="rounded-xl border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              type="button"
              onClick={handleRefreshToken}
            >
              Refresh token
            </button>
          </div>
          <label className="mt-4 block text-xs font-semibold uppercase tracking-wide text-slate-500">Refresh Token</label>
          <input
            className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            value={refreshToken}
            onChange={(event) => setRefreshToken(event.target.value)}
            placeholder="Refresh token"
          />
        </div>

        <div>
          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">IMb (31-digit)</label>
          <input
            className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            value={imb}
            onChange={(event) => setImb(event.target.value)}
            placeholder="e.g. 0024310753219160736237660321839"
          />
        </div>

        <button
          className="w-full rounded-2xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-500"
          type="button"
          onClick={handleTrack}
        >
          Fetch tracking info
        </button>

        <p className="text-xs text-slate-500">{status}</p>

        <pre className="max-h-64 overflow-auto rounded-2xl border border-slate-200 bg-slate-900/90 p-4 text-xs text-slate-100">
          {tracking || "Tracking output will appear here."}
        </pre>
      </div>
    </section>
  );
}
