# USPS Envelope Tracker

A static Vite/React web app for creating printable envelopes with Intelligent
Mail barcodes and viewing IV-MTR tracking data.

The production site is a pure static web app. IMb generation and printing run
entirely in the browser. USPS address validation is optional and disabled by
default. When enabled, it calls USPS directly by default; a loopback-only Bun
proxy remains available as an alternative.

## Features

- Generate and print a #10 envelope and IMb without a server.
- Select #10 envelope, landscape B5, 6 × 4 inch label, or 8.5 × 5.5 inch
  label output.
- Optionally print a dimensioned FIM A and an ancillary service endorsement
  directly above the delivery address area.
- Paste a two- or three-line result from the free USPS ZIP Code Lookup and
  click **Parse** to fill the recipient address.
- Keep Delivery Point Code as a separate parser input; clicking **Parse**
  appends it to the ZIP routing field, defaulting to `99`.
- Turn USPS address validation on or off.
- Validate addresses directly against USPS by default, or detect and use the
  optional local proxy.
- Query IV-MTR directly from the browser by default, or use the separately
  configurable IV proxy on port `8788`.
- Keep USPS API credentials out of the web bundle and browser storage.
- Use `codingcommons/typesafe-i18n` for all interface text, with an English/中文
  selector that defaults to the browser language.
- Use a small handwritten stylesheet with no CSS framework. The print window
  retains the layout rules required to position the envelope.

## Free address lookup

If you do not want to use the paid address-validation API, open the
[USPS ZIP Code Lookup](https://tools.usps.com/zip-code-lookup.htm), search for
the address, paste its two- or three-line result into the app, and click
**Parse**. The optional first line is treated as the firm name, the next line
as the street address, and the last line as `City, ST ZIP+4`.

## Run the static web app

```bash
bun install
bun run dev
```

For a production build:

```bash
bun run build
```

Deploy the generated `dist/` directory to any static host. Address validation
remains off until the user explicitly enables it.

## Enable USPS address validation

Enable address validation and enter the USPS API Client ID and Client Secret.
The browser directly calls `https://apis.usps.com` by default. This requires
USPS to allow CORS, a browser with CORS disabled, or a user script/extension
that adjusts the response headers. The credentials stay in page memory and are
cleared when the tab closes.

To use the optional local proxy instead:

1. Copy `.env.example` to `.env`.
2. Set `USPS_CLIENT_ID` and `USPS_CLIENT_SECRET` in `.env`.
3. Add the exact deployed web origin to `USPS_PROXY_ALLOWED_ORIGINS`.
4. Start the local proxy:

```bash
bun run proxy
```

5. Open the web app, enable **USPS address validation**, then enable **Use
   address proxy**.

The proxy URL field defaults to `http://127.0.0.1:8787`. Users can enter another
HTTP/HTTPS hostname or IP address and port before checking the connection. The
app calls `/health` on that address before enabling validation. Current Chromium
browsers may show a Local Network Access permission prompt when a public HTTPS
site connects to a local proxy; allow it for the deployed site.

For address validation only, the proxy performs OAuth and caches its access
token in memory. The address API Client ID, Client Secret, and token never enter
the web app. Do not put secrets in a `VITE_*` environment variable because Vite
embeds those values in the public JavaScript bundle.

IV OAuth and tracking also call USPS directly by default. This works when CORS is
disabled by the user or allowed by USPS. To use the optional IV proxy instead:

```bash
bun run iv-proxy
```

Enable **Use IV proxy** in the IV credential section. Its default URL is
`http://127.0.0.1:8788`, and users may replace it with another HTTP/HTTPS IP,
hostname, and port. Set `USPS_IV_PROXY_ALLOWED_ORIGINS` when using a deployed
site.

## Proxy security model

The proxy:

- binds only to `127.0.0.1`;
- accepts browser requests only from explicitly allowed origins;
- exposes a purpose-built address-validation route instead of a general USPS
  relay;
- applies upstream timeouts and disables caching;
- never writes USPS address API credentials to disk or browser `localStorage`.

The separate IV proxy exposes only IV authentication, token refresh, and exact
IMb piece-tracking routes. It stores no credentials or tokens.

`USPS_PROXY_ALLOWED_ORIGINS` is a comma-separated list of exact origins, without
paths or trailing slashes. The development origins
`http://localhost:5173` and `http://127.0.0.1:5173` are allowed by default.

## Network endpoints

Direct USPS requests made by the app:

- `POST https://apis.usps.com/oauth2/v3/token`
- `GET https://apis.usps.com/addresses/v3/address?<address parameters>`
- `POST https://services.usps.com/oauth/authenticate`
- `POST https://services.usps.com/oauth/token`
- `GET https://iv.usps.com/ivws_api/informedvisapi/api/mt/get/piece/imb/<31-digit IMb>`

The ZIP Code Lookup link opens
`https://tools.usps.com/zip-code-lookup.htm`; it is not fetched by the app.

Optional local proxy requests:

- `GET http://127.0.0.1:8787/health`
- `GET http://127.0.0.1:8787/api/address/validate?<address parameters>`
- `GET http://127.0.0.1:8788/health`
- `POST http://127.0.0.1:8788/oauth/authenticate`
- `POST http://127.0.0.1:8788/oauth/token`
- `GET http://127.0.0.1:8788/api/mt/get/piece/imb/<31-digit IMb>`

## 中文说明

线上部署仍然是纯静态 Web App。IMb 生成和信封打印不需要任何服务。

- 地址验证默认关闭；关闭时直接使用用户输入的地址。
- 开启地址验证后默认直连 `https://apis.usps.com`，可以修改 base URL；需要
  关闭/绕过浏览器 CORS。Client ID/Secret 仅保存在当前页面内存中。
- 如需地址验证 proxy，可自行填写 IP/hostname 和端口；默认检查
  `127.0.0.1:8787`。
- USPS Client ID/Secret 只放在本机 `.env`，不会进入网页或
  `localStorage`。
- 将线上站点的完整 origin（例如 `https://mail.example.com`）加入
  `USPS_PROXY_ALLOWED_ORIGINS` 后运行 `bun run proxy`。
- 浏览器如果弹出“本地网络访问”权限，需要允许后才能从线上页面访问本机代理。
- IV 默认由浏览器直接请求 USPS，适合用户关闭 CORS 或使用扩展的情况。
- 如需 IV proxy，运行 `bun run iv-proxy`，在 IV credential 中启用并填写
  IP/hostname 和端口；默认是 `127.0.0.1:8788`。
- 如果不想使用付费地址验证 API，可以去
  [USPS ZIP Code Lookup](https://tools.usps.com/zip-code-lookup.htm) 查询，粘贴
  2 行或 3 行结果，再点击“解析”；页面会拆分公司名、街道、城市、州和
  ZIP+4，失败时会显示具体原因。
- Delivery Point Code 保留为 parser 旁边的独立输入框；点击“解析”时把它
  追加到 ZIP routing 输入中，留空则使用 `99`。

如果不运行任何代理，应用仍可生成、打印信封，并尝试直连地址验证和
IV-MTR；两者的直连都受浏览器 CORS 设置影响。
