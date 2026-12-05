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
  const token = req.headers["x-dev-token"];
  if (!verifyDevToken(token)) {
    return res.status(401).json({ error: "認証が無効または期限切れです。再ロック解除してください。" });
  }

  const ghToken = process.env.GITHUB_TOKEN;
  const owner = process.env.GITHUB_OWNER || "maikurayou04";
  const repo = process.env.GITHUB_REPO || "hrt0122";

  if (!ghToken) {
    return res.status(500).json({ error: "サーバー側に GITHUB_TOKEN が設定されていません。" });
  }

  const headers = {
    Authorization: `Bearer ${ghToken}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "hrt-box-dashboard",
    "X-GitHub-Api-Version": "2022-11-28"
  };

  try {
    if (req.method === "GET") {
      const action = req.query.action || "overview";

      if (action === "overview") {
        const [repoRes, commitsRes] = await Promise.all([
          fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers }),
          fetch(`https://api.github.com/repos/${owner}/${repo}/commits?per_page=5`, { headers })
        ]);

        const repoData = await repoRes.json();
        const commitsData = await commitsRes.json();

        if (!repoRes.ok) {
          return res.status(repoRes.status).json({ error: repoData.message || "リポジトリ取得失敗" });
        }

        const commits = Array.isArray(commitsData)
          ? commitsData.map((c) => ({
              sha: (c.sha || "").slice(0, 7),
              message: c.commit?.message || "",
              author: c.commit?.author?.name || "",
              date: c.commit?.author?.date || ""
            }))
          : [];

        return res.status(200).json({
          repo: {
            full_name: repoData.full_name,
            private: repoData.private,
            default_branch: repoData.default_branch
          },
          commits
        });
      }

      if (action === "tree") {
        const branch = req.query.branch || "main";
        const treeRes = await fetch(
          `https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
          { headers }
        );
        const treeData = await treeRes.json();
        if (!treeRes.ok) {
          return res.status(treeRes.status).json({ error: treeData.message || "ファイル一覧取得失敗" });
        }

        const files = (treeData.tree || [])
          .filter((item) => item.type === "blob")
          .map((item) => ({ path: item.path, sha: item.sha }));

        return res.status(200).json({ files });
      }

      if (action === "file") {
        const filePath = (req.query.path || "").trim();
        if (!filePath) return res.status(400).json({ error: "パスが指定されていません。" });

        const fileRes = await fetch(
          `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`,
          { headers }
        );
        const fileData = await fileRes.json();
        if (!fileRes.ok) {
          return res.status(fileRes.status).json({ error: fileData.message || "ファイル読込失敗" });
        }

        const decoded = Buffer.from(fileData.content || "", "base64").toString("utf8");
        return res.status(200).json({
          path: fileData.path,
          sha: fileData.sha,
          content: decoded
        });
      }

      return res.status(400).json({ error: "不明なアクションです。" });
    }

    if (req.method === "PUT") {
      const { path: filePath, content, message, sha } = req.body || {};
      if (!filePath || typeof content !== "string") {
        return res.status(400).json({ error: "パスと内容は必須です。" });
      }

      const body = {
        message: message || `Update ${filePath} from Dashboard`,
        content: Buffer.from(content, "utf8").toString("base64")
      };
      if (sha) body.sha = sha;

      const putRes = await fetch(
        `https://api.github.com/repos/${owner}/${repo}/contents/${filePath.trim()}`,
        {
          method: "PUT",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify(body)
        }
      );
      const putData = await putRes.json();
      if (!putRes.ok) {
        return res.status(putRes.status).json({ error: putData.message || "コミット失敗" });
      }

      return res.status(200).json({
        sha: putData.content?.sha || null,
        commitSha: (putData.commit?.sha || "").slice(0, 7)
      });
    }

    if (req.method === "DELETE") {
      const { path: filePath, sha, message } = req.body || {};
      if (!filePath || !sha) {
        return res.status(400).json({ error: "削除にはパスとSHAが必要です。" });
      }

      const delRes = await fetch(
        `https://api.github.com/repos/${owner}/${repo}/contents/${filePath.trim()}`,
        {
          method: "DELETE",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            message: message || `Delete ${filePath} from Dashboard`,
            sha
          })
        }
      );
      const delData = await delRes.json();
      if (!delRes.ok) {
        return res.status(delRes.status).json({ error: delData.message || "削除失敗" });
      }

      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    return res.status(500).json({ error: "GitHub API通信中にエラーが発生しました。" });
  }
}
