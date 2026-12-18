const REPO = "binderruan/teuespaconoticia";
const BRANCH = "main";
const MAX_FILES = 20;
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_TOTAL_BYTES = 4 * 1024 * 1024;
const ALLOWED = new Set([".jpg", ".jpeg", ".jfif", ".png", ".webp"]);

function response(statusCode, body) {
  return { statusCode, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }, body: JSON.stringify(body) };
}

async function validateUser(event) {
  const auth = event.headers.authorization || event.headers.Authorization || "";
  if (!auth.startsWith("Bearer ")) return null;
  const r = await fetch("https://teuespaco.com.br/.netlify/identity/user", { headers: { Authorization: auth } });
  if (!r.ok) return null;
  const user = await r.json();
  return user && user.email ? user : null;
}

function safeName(name) {
  const ext = (name.match(/\.[^.]+$/) || [""])[0].toLowerCase();
  const base = name.slice(0, name.length - ext.length).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 55) || "foto";
  return { ext, base };
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return response(405, { error: "Método não permitido." });
  try {
    const user = await validateUser(event);
    if (!user) return response(401, { error: "Sessão inválida. Entre novamente no painel." });
    const token = process.env.GITHUB_MEDIA_TOKEN;
    if (!token) return response(503, { error: "Falta configurar GITHUB_MEDIA_TOKEN nas variáveis de ambiente da Netlify. Solicite a configuração ao administrador do site." });

    const input = JSON.parse(event.body || "{}");
    if (!Array.isArray(input.files) || input.files.length < 1 || input.files.length > MAX_FILES) {
      return response(400, { error: "Selecione de 1 a 20 imagens por envio." });
    }

    let totalBytes = 0;
    const files = input.files.map((file, i) => {
      if (!file || typeof file.name !== "string" || typeof file.contentBase64 !== "string") throw new Error("Arquivo inválido na posição " + (i + 1) + ".");
      const { ext, base } = safeName(file.name);
      if (!ALLOWED.has(ext)) throw new Error("Formato não permitido: " + file.name + ". Use JPG, JPEG, JFIF, PNG ou WebP.");
      const buffer = Buffer.from(file.contentBase64, "base64");
      if (!buffer.length || buffer.length > MAX_FILE_BYTES) throw new Error(file.name + " excede o limite de 4 MB ou está vazio.");
      totalBytes += buffer.length;
      if (totalBytes > MAX_TOTAL_BYTES) throw new Error("O tamanho total das fotos não pode ultrapassar 4 MB por envio.");
      return { original: file.name, path: "images/uploads/" + Date.now() + "-" + i + "-" + base + ext, buffer };
    });

    const headers = { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json" };
    async function gh(path, method = "GET", body) {
      const r = await fetch("https://api.github.com/repos/" + REPO + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
      const data = await r.json();
      if (!r.ok) throw new Error(data.message || "Erro ao enviar arquivos ao GitHub.");
      return data;
    }

    const ref = await gh("/git/ref/heads/" + BRANCH);
    const parentSha = ref.object.sha;
    const commit = await gh("/git/commits/" + parentSha);
    const entries = [];
    for (const file of files) {
      const blob = await gh("/git/blobs", "POST", { encoding: "base64", content: file.buffer.toString("base64") });
      entries.push({ path: file.path, mode: "100644", type: "blob", sha: blob.sha });
    }
    const tree = await gh("/git/trees", "POST", { base_tree: commit.tree.sha, tree: entries });
    const newCommit = await gh("/git/commits", "POST", { message: "Adiciona fotos à galeria de notícias", tree: tree.sha, parents: [parentSha] });
    await gh("/git/refs/heads/" + BRANCH, "PATCH", { sha: newCommit.sha, force: false });

    return response(200, { ok: true, uploaded: files.map(f => ({ name: f.original, path: "/" + f.path })) });
  } catch (error) {
    return response(500, { error: error.message || "Não foi possível enviar as imagens." });
  }
};
