export default async function handler(req, res) {
  const targetUrl = (req.query.url || "").trim();
  if (!targetUrl) {
    return res.status(400).send("URLが指定されていません。");
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(targetUrl);
    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
      return res.status(400).send("http または https のURLのみ対応しています。");
    }
  } catch {
    return res.status(400).send("無効なURL形式です。");
  }

  const host = parsedUrl.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host.startsWith("192.168.") ||
    host.startsWith("10.") ||
    host.endsWith(".local")
  ) {
    return res.status(403).send("内部ネットワークへのアクセスは禁止されています。");
  }

  try {
    const upstream = await fetch(parsedUrl.toString(), {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept":
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "ja,en-US;q=0.9,en;q=0.8"
      },
      redirect: "follow"
    });

    const finalUrl = upstream.url || parsedUrl.toString();
    const contentType = upstream.headers.get("content-type") || "application/octet-stream";

    if (!contentType.includes("text/html")) {
      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "public, max-age=300");
      return res.status(upstream.status).send(buffer);
    }

    let html = await upstream.text();

    // iframe表示を妨げるmetaタグを除去
    html = html.replace(/<meta[^>]+http-equiv=["']?(Content-Security-Policy|X-Frame-Options)["']?[^>]*>/gi, "");

    // <base>タグによるパスの乗っ取りを防ぐため、window.location.originを使った絶対パスでプロキシを維持
    const injectedHead = `
      <base href="${finalUrl.replace(/"/g, "&quot;")}" />
      <script>
        (function() {
          const BASE = ${JSON.stringify(finalUrl)};
          const PROXY_ENDPOINT = window.location.origin + "/api/proxy?url=";
          function toProxy(rawHref) {
            try {
              const abs = new URL(rawHref, BASE);
              if (!["http:", "https:"].includes(abs.protocol)) return null;
              return PROXY_ENDPOINT + encodeURIComponent(abs.toString());
            } catch {
              return null;
            }
          }
          window.open = function(url) {
            const p = toProxy(url);
            if (p) window.location.href = p;
            return null;
          };
          document.addEventListener("click", function(e) {
            const a = e.target.closest("a[href]");
            if (!a) return;
            const href = a.getAttribute("href");
            if (!href || href.startsWith("#") || href.startsWith("javascript:")) return;
            const proxied = toProxy(href);
            if (proxied) {
              e.preventDefault();
              e.stopPropagation();
              a.removeAttribute("target");
              try {
                const abs = new URL(href, BASE).toString();
                window.parent.postMessage({ type: "PROXY_NAVIGATE", url: abs, title: a.textContent.trim() || abs }, "*");
              } catch {}
              window.location.href = proxied;
            }
          }, true);
          document.addEventListener("submit", function(e) {
            const form = e.target;
            if (!form || (form.method && form.method.toUpperCase() !== "GET")) return;
            const action = form.getAttribute("action") || BASE;
            try {
              const abs = new URL(action, BASE);
              const fd = new FormData(form);
              for (const [k, v] of fd.entries()) {
                abs.searchParams.set(k, String(v));
              }
              e.preventDefault();
              window.parent.postMessage({ type: "PROXY_NAVIGATE", url: abs.toString(), title: abs.toString() }, "*");
              window.location.href = PROXY_ENDPOINT + encodeURIComponent(abs.toString());
            } catch {}
          }, true);
        })();
      <\/script>
    `;

    if (/<head[^>]*>/i.test(html)) {
      html = html.replace(/<head[^>]*>/i, (m) => `${m}\n${injectedHead}`);
    } else {
      html = injectedHead + html;
    }

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(upstream.status).send(html);
  } catch (err) {
    return res.status(502).send("対象サイトへの接続に失敗しました: " + (err?.message || "Unknown error"));
  }
}
