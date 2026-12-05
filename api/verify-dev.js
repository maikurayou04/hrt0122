import crypto from "crypto";

export default function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  const { pin } = req.body || {};
  const correctPin = process.env.DEV_MODE_PIN;

  if (!correctPin) {
    return res.status(500).json({ error: "Server PIN not configured" });
  }

  if (pin && pin === correctPin) {
    const token = crypto.createHmac("sha256", correctPin).update("dev-auth-session").digest("hex");
    return res.status(200).json({ success: true, token });
  }

  return res.status(401).json({ success: false, error: "Invalid PIN" });
}
