import crypto from "crypto";

function verifyDevToken(token) {
  const secret = process.env.DEV_PIN || process.env.DEV_MODE_PIN || process.env.ADMIN_PIN;
  if (!secret || !token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [expiresStr, sig] = parts;
  const expires = Number(expiresStr);
  if (!expires || Date.now() > expires) return false;

  const expectedSig = crypto
    .createHmac("sha256", String(secret).trim())
    .update(expiresStr)
    .digest("hex");

  return sig === expectedSig;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const token = req.headers["x-dev-token"];
  if (!verifyDevToken(token)) {
    return res.status(401).json({ error: "認証が無効または期限切れです。再ロック解除してください。" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "サーバー側に GEMINI_API_KEY が設定されていません。" });
  }

  const prompt = (req.body?.prompt || "").trim();
  if (!prompt) {
    return res.status(400).json({ error: "質問内容が空です。" });
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }]
        })
      }
    );

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "Gemini APIでエラーが発生しました。"
      });
    }

    const reply =
      data.candidates?.[0]?.content?.parts?.[0]?.text || "応答を取得できませんでした。";

    return res.status(200).json({ reply });
  } catch (err) {
    return res.status(500).json({ error: "AIサーバーとの通信に失敗しました。" });
  }
}
