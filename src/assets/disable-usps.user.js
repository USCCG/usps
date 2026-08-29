// ==UserScript==
// @name         USPS CORS Bypass
// @namespace    usps-cors-bypass
// @version      1.0.0
// @description  Bypass CORS only for explicitly whitelisted USPS APIs
// @author GPT 5.6 + 美卡论坛
//
// @match        http://*/*
// @match        https://*/*
//
// @connect      apis.usps.com
// @connect      services.usps.com
// @connect      iv.usps.com
//
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @run-at       document-start
// ==/UserScript==

(() => {
    'use strict';

    const page = unsafeWindow;

    const NativeRequest  = page.Request;
    const NativeResponse = page.Response;
    const NativeHeaders  = page.Headers;

    const originalFetch = page.fetch.bind(page);

    /*
     * Exact allowlist.
     *
     * Allowed:
     *
     * POST https://apis.usps.com/oauth2/v3/token
     * GET  https://apis.usps.com/addresses/v3/address
     *
     * POST https://services.usps.com/oauth/authenticate
     * POST https://services.usps.com/oauth/token
     *
     * GET  https://iv.usps.com/ivws_api/informedvisapi/api/mt/get/piece/imb/{31-digit IMb}
     *
     * Query strings are allowed.
     */
    function isAllowed(method, urlString) {
        let url;

        try {
            url = new URL(urlString);
        } catch {
            return false;
        }

        if (url.protocol !== 'https:')
            return false;

        method = method.toUpperCase();

        if (
            url.hostname === 'apis.usps.com' &&
            url.pathname === '/oauth2/v3/token'
        ) {
            return method === 'POST';
        }

        if (
            url.hostname === 'apis.usps.com' &&
            url.pathname === '/addresses/v3/address'
        ) {
            return method === 'GET';
        }

        if (
            url.hostname === 'services.usps.com' &&
            url.pathname === '/oauth/authenticate'
        ) {
            return method === 'POST';
        }

        if (
            url.hostname === 'services.usps.com' &&
            url.pathname === '/oauth/token'
        ) {
            return method === 'POST';
        }

        if (
            url.hostname === 'iv.usps.com' &&
            /^\/ivws_api\/informedvisapi\/api\/mt\/get\/piece\/imb\/\d{31}$/
                .test(url.pathname)
        ) {
            return method === 'GET';
        }

        return false;
    }


    /*
     * Parse raw response headers returned by GM_xmlhttpRequest
     * into a normal Headers object.
     */
    function parseHeaders(raw) {
        const headers = new NativeHeaders();

        for (const line of (raw || '').split(/\r?\n/)) {
            const i = line.indexOf(':');

            if (i <= 0)
                continue;

            const name = line.slice(0, i).trim();
            const value = line.slice(i + 1).trim();

            // JS normally cannot observe Set-Cookie anyway.
            if (
                name.toLowerCase() === 'set-cookie' ||
                name.toLowerCase() === 'set-cookie2'
            ) {
                continue;
            }

            try {
                headers.append(name, value);
            } catch {
                // Ignore headers rejected by the browser Headers API.
            }
        }

        return headers;
    }


    /*
     * Replace fetch().
     */
    page.fetch = async function(input, init = undefined) {
        let request;

        try {
            request = new NativeRequest(input, init);
        } catch {
            return originalFetch(input, init);
        }

        if (!isAllowed(request.method, request.url)) {
            return originalFetch(input, init);
        }

        const headers = {};

        request.headers.forEach((value, key) => {
            headers[key] = value;
        });

        let body;

        if (
            request.method !== 'GET' &&
            request.method !== 'HEAD'
        ) {
            body = await request.clone().arrayBuffer();
        }

        return new Promise((resolve, reject) => {
            if (request.signal?.aborted) {
                reject(new DOMException(
                    'The operation was aborted.',
                    'AbortError'
                ));
                return;
            }

            let gmRequest;

            const abortHandler = () => {
                try {
                    gmRequest?.abort();
                } catch {}

                reject(new DOMException(
                    'The operation was aborted.',
                    'AbortError'
                ));
            };

            request.signal?.addEventListener(
                'abort',
                abortHandler,
                { once: true }
            );

            gmRequest = GM_xmlhttpRequest({
                method: request.method,
                url: request.url,

                headers,
                data: body,

                // Allow USPS cookies when applicable.
                anonymous: false,

                responseType: 'arraybuffer',

                onload(r) {
                    request.signal?.removeEventListener(
                        'abort',
                        abortHandler
                    );

                    const response = new NativeResponse(
                        r.response,
                        {
                            status: r.status,
                            statusText: r.statusText,
                            headers: parseHeaders(r.responseHeaders),
                        }
                    );

                    /*
                     * Synthetic Response normally has url === "".
                     * Some libraries inspect response.url, so expose
                     * the actual final URL when possible.
                     */
                    try {
                        Object.defineProperty(response, 'url', {
                            value: r.finalUrl || request.url,
                            configurable: true,
                        });
                    } catch {}

                    resolve(response);
                },

                onerror(r) {
                    request.signal?.removeEventListener(
                        'abort',
                        abortHandler
                    );

                    reject(
                        new TypeError(
                            'USPS network request failed: ' +
                            (r?.error || 'network error')
                        )
                    );
                },

                ontimeout() {
                    request.signal?.removeEventListener(
                        'abort',
                        abortHandler
                    );

                    reject(
                        new TypeError('USPS request timed out')
                    );
                },
            });
        });
    };


    /*
     * Visible warning banner.
     */
    function addWarningBanner() {
        if (document.getElementById('usps-cors-disabled-warning'))
            return;

        const banner = document.createElement('div');

        banner.id = 'usps-cors-disabled-warning';
        banner.textContent = '⚠ CORS DISABLED FOR USPS ON ALL PAGES INCLUDING THIS ONE; DISABLE THIS USERSCRIPT UNLESS YOU NEED IT';

        banner.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            z-index: 2147483647;

            box-sizing: border-box;
            padding: 7px 12px;

            background: #b00020;
            color: white;

            font-family: system-ui, -apple-system, BlinkMacSystemFont,
                         "Segoe UI", sans-serif;
            font-size: 13px;
            font-weight: 700;
            line-height: 18px;
            text-align: center;

            pointer-events: none;

            box-shadow: 0 1px 5px rgba(0, 0, 0, .35);
        `;

        document.documentElement.appendChild(banner);
    }

    if (document.documentElement) {
        addWarningBanner();
    } else {
        new MutationObserver((_, observer) => {
            if (document.documentElement) {
                observer.disconnect();
                addWarningBanner();
            }
        }).observe(document, {
            childList: true,
            subtree: true
        });
    }

    console.warn(
        '[USPS CORS Bypass] Enabled. ' +
        'Cross-origin access is restricted to the USPS allowlist.'
    );
})();