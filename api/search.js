export default async function handler(req, res) {
  const q = (req.query.q || "").trim();
  if (!q) {
    return res.status(400).json({ error: "検索キーワードを入力してください。" });
  }

  try {
    const response = await fetch("https://html.duckduckgo.com/html/", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
      },
      body: new URLSearchParams({ q }).toString()
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: `検索サーバー応答エラー (${response.status})` });
    }

    const html = await response.text();
    const items = [];

    // 検索結果のブロックからリンク・タイトル・スニペットを抽出
    const resultRegex = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>)?/g;
    let match;

    while ((match = resultRegex.exec(html)) !== null && items.length < 10) {
      let rawHref = match[1];
      const rawTitle = match[2].replace(/<[^>]+>/g, "").trim();
      const rawSnippet = (match[3] || "").replace(/<[^>]+>/g, "").trim();

      // DuckDuckGoのリダイレクトURLから本来のURLを取り出す
      let cleanUrl = rawHref;
      try {
        const parsed = new URL(rawHref, "https://html.duckduckgo.com");
        const uddg = parsed.searchParams.get("uddg");
        if (uddg) cleanUrl = decodeURIComponent(uddg);
      } catch {}

      if (cleanUrl.startsWith("http") && rawTitle) {
        items.push({
          title: decodeEntities(rawTitle),
          link: cleanUrl,
          snippet: decodeEntities(rawSnippet)
        });
      }
    }

    return res.status(200).json({ items });
  } catch (err) {
    return res.status(500).json({ error: "検索処理中に通信エラーが発生しました。" });
  }
}

function decodeEntities(str) {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}
