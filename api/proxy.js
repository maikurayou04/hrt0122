export default async function handler(req, res) {
  const targetUrl = req.query.url;
  if (!targetUrl) {
    return res.status(400).send("URLが指定されていません。");
  }

  try {
    const parsed = new URL(targetUrl);

    // セキュリティ対策：http/https以外のスキームや内部ネットワークへのアクセス（SSRF）をブロック
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return res.status(400).send("許可されていないプロトコルです。");
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host.startsWith("127.") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      host === "0.0.0.0"
    ) {
      return res.status(403).send("内部ネットワークへのアクセスは禁止されています。");
    }

    const response = await fetch(parsed.toString(), {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36"
      }
    });

    const contentType = response.headers.get("content-type") || "text/html; charset=utf-8";
    res.setHeader("Content-Type", contentType);
    res.setHeader("X-Frame-Options", "SAMEORIGIN");

    if (contentType.includes("text/html")) {
      let html = await response.text();
      // 相対パスの画像やCSSが壊れないように<base>タグを注入
      const baseTag = `<base href="${parsed.origin}/">`;
      if (html.includes("<head>")) {
        html = html.replace("<head>", `<head>${baseTag}`);
      } else {
        html = baseTag + html;
      }
      return res.status(200).send(html);
    } else {
      const buffer = await response.arrayBuffer();
      return res.status(200).send(Buffer.from(buffer));
    }
  } catch (err) {
    return res.status(500).send("ページの取得に失敗しました。");
  }
}
