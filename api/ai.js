import crypto from "crypto";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  // セキュリティ対策：Dev Modeの認証トークンを検証
  const authHeader = req.headers["x-dev-token"];
  const correctPin = process.env.DEV_MODE_PIN || "";
  const expectedToken = crypto.createHmac("sha256", correctPin).update("dev-auth-session").digest("hex");

  if (!authHeader || authHeader !== expectedToken) {
    return res.status(403).json({ error: "開発者モードの認証が必要です。" });
  }

  const { prompt } = req.body || {};
  if (!prompt) {
    return res.status(400).json({ error: "質問を入力してください。" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "Vercelに GEMINI_API_KEY が設定されていません。" });
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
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
      return res.status(response.status).json({ error: data.error?.message || "AI応答エラー" });
    }

    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || "応答がありませんでした。";
    return res.status(200).json({ reply });
  } catch (err) {
    return res.status(500).json({ error: "AIサーバーとの通信に失敗しました。" });
  }
}
