import crypto from "crypto";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const secret = process.env.DEV_PIN || process.env.DEV_MODE_PIN;
  if (!secret) {
    return res.status(500).json({ error: "サーバー側に DEV_PIN が設定されていません。" });
  }

  const pin = String(req.body?.pin || "").trim();
  if (!pin || pin !== String(secret).trim()) {
    return res.status(401).json({ success: false, error: "PINコードが違います。" });
  }

  const expiresStr = String(Date.now() + 15 * 60 * 1000);
  const sig = crypto
    .createHmac("sha256", String(secret).trim())
    .update(expiresStr)
    .digest("hex");

  const token = `${expiresStr}.${sig}`;
  return res.status(200).json({ success: true, token });
}
