# USPS Envelope Tracker (Frontend + Bun Proxy)

## English

This project is a frontend-only USPS envelope tool with a **local Bun proxy** to bypass browser CORS limits when calling USPS APIs. USPS API servers do **not** send CORS headers, so direct browser calls will fail even with valid tokens.

### Why a proxy is required
- Browsers enforce Same-Origin Policy.
- `apis.usps.com` does not include `Access-Control-Allow-Origin`.
- Result: requests from the browser are blocked.

### Minimal proxy (already included)
A small Bun proxy is provided at `proxy.ts`. It forwards requests from:

- `http://localhost:8787/api/usps/*` → `https://apis.usps.com/*`

It also adds permissive CORS headers so the browser can read the response.

### How to run the proxy
```bash
bun run proxy
```

### Local dev workaround
- Run the proxy in one terminal.
- Run the frontend in another terminal.
- The frontend calls the proxy base URL instead of `https://apis.usps.com`.

If you *must* do a quick local test without a proxy, you can use a browser with disabled CORS
(for example, Chrome with `--disable-web-security`). This is **unsafe** and not suitable for real use.

---

## 中文

本项目是一个纯前端 USPS 信封工具，配套一个 **本地 Bun 代理** 用来绕过浏览器 CORS 限制。USPS 的 API **不会**返回 CORS 头，所以浏览器直接访问必然失败。

### 为什么必须用代理
- 浏览器强制同源策略（Same-Origin Policy）。
- `apis.usps.com` 没有 `Access-Control-Allow-Origin`。
- 所以前端直连会被浏览器拦截。

### 最小代理（已提供）
项目包含 `proxy.ts`，将：

- `http://localhost:8787/api/usps/*` → `https://apis.usps.com/*`

并自动加 CORS 头，允许前端读取响应。

### 启动代理
```bash
bun run proxy
```

### 本地开发绕过方式
- 一个终端启动代理。
- 另一个终端启动前端。
- 前端请求使用代理地址而不是 `https://apis.usps.com`。

如果只是临时测试，可以用关闭 CORS 的浏览器启动方式（例如 Chrome 加 `--disable-web-security`），
但这是 **不安全** 的，只适合短暂调试。
