import crypto from "crypto";

export default async function handler(req, res) {
  // セキュリティ対策：Dev Modeの認証トークンを検証
  const authHeader = req.headers["x-dev-token"];
  const correctPin = process.env.DEV_MODE_PIN || "";
  const expectedToken = crypto.createHmac("sha256", correctPin).update("dev-auth-session").digest("hex");

  if (!authHeader || authHeader !== expectedToken) {
    return res.status(403).json({ error: "開発者モードの認証が必要です。" });
  }

  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO || "maikurayou04/hrt0122";

  const headers = {
    "Accept": "application/vnd.github.v3+json",
    "User-Agent": "MyDashBoard-DevMode"
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  try {
    const [repoRes, commitsRes] = await Promise.all([
      fetch(`https://api.github.com/repos/${repo}`, { headers }),
      fetch(`https://api.github.com/repos/${repo}/commits?per_page=5`, { headers })
    ]);

    const repoData = await repoRes.json();
    const commitsData = await commitsRes.json();

    if (!repoRes.ok) {
      return res.status(repoRes.status).json({ error: repoData.message || "GitHub情報の取得に失敗しました。" });
    }

    return res.status(200).json({
      repo: {
        full_name: repoData.full_name,
        default_branch: repoData.default_branch,
        updated_at: repoData.updated_at,
        private: repoData.private
      },
      commits: Array.isArray(commitsData)
        ? commitsData.map(c => ({
            sha: c.sha.substring(0, 7),
            message: c.commit.message,
            author: c.commit.author.name,
            date: c.commit.author.date
          }))
        : []
    });
  } catch (err) {
    return res.status(500).json({ error: "GitHub APIとの通信に失敗しました。" });
  }
}
