const fs = require("fs");
const path = require("path");

const LIST_URL = "https://canoinhas.atende.net/cidadao/noticia";
const BASE_URL = "https://canoinhas.atende.net";
const NEWS_DIR = path.join(__dirname, "noticias");
const MAX_AGE_DAYS = 30;

function decode(value = "") {
  return value.replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}
function attr(html, name) {
  const match = html.match(new RegExp("\\b" + name + "\\s*=\\s*([\"'])(.*?)\\1", "i"));
  return match ? decode(match[2].trim()) : "";
}
function cleanText(value = "") {
  return decode(value.replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ").replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ").trim();
}
function meta(html, key) {
  for (const tag of (html.match(/<meta\b[^>]*>/gi) || [])) {
    const property = attr(tag, "property") || attr(tag, "name");
    if (property.toLowerCase() === key.toLowerCase()) return attr(tag, "content");
  }
  return "";
}
function findBlockByClass(html, className) {
  const openTag = /<[a-z][a-z0-9]*\b[^>]*>/ig;
  let match;
  while ((match = openTag.exec(html))) {
    const tagName = (match[0].match(/^<([a-z0-9]+)/i) || [,""])[1].toLowerCase();
    if (!attr(match[0], "class").split(/\s+/).includes(className)) continue;
    let depth = 1;
    const token = new RegExp("<\\/?"+tagName+"\\b[^>]*>", "ig");
    token.lastIndex = openTag.lastIndex;
    let next;
    while ((next = token.exec(html))) {
      if (new RegExp("^</" + tagName, "i").test(next[0])) depth--;
      else if (!/\/>$/.test(next[0])) depth++;
      if (depth === 0) return html.slice(openTag.lastIndex, next.index);
    }
  }
  return "";
}
function htmlToMarkdown(html) {
  let value = html.replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|iframe|svg|form|button|nav)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(img|picture|source)\b[^>]*>/gi, " ").replace(/<br\s*\/?>/gi, "\n")
    .replace(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi, "\n\n## $1\n\n")
    .replace(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi, "\n\n### $1\n\n")
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, "\n* $1")
    .replace(/<\/(p|div|ul|ol|figure|figcaption|section|article)>/gi, "\n\n")
    .replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, label) => {
      const text = cleanText(label); return text ? "[" + text + "](" + decode(href) + ")" : "";
    })
    .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, "$2")
    .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, "*$2*").replace(/<[^>]+>/g, " ");
  return decode(value).replace(/[ \t]+\n/g, "\n").replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim()
    .replace(/(Compartilhe|Compartilhar|Leia também|Veja também)[\s\S]*$/i, "").trim();
}
function slugify(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 90);
}
function dateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("pt-BR", {timeZone:"America/Sao_Paulo",day:"2-digit",month:"2-digit",year:"numeric"}).formatToParts(date);
  const get = type => parts.find(part => part.type === type).value;
  return {display:get("day")+"/"+get("month")+"/"+get("year"),file:get("year")+"-"+get("month")+"-"+get("day")};
}
async function fetchHtml(url) {
  const response = await fetch(url, {headers:{"User-Agent":"Mozilla/5.0 (compatible; TeuEspacoNoticias/1.0)","Accept":"text/html,application/xhtml+xml"},redirect:"follow"});
  if (!response.ok) throw new Error("HTTP " + response.status + " ao acessar " + url);
  return response.text();
}
function extractArticleLinks(html) {
  const links = [];
  const tags = html.match(/<a\b[^>]*>[\s\S]*?<\/a\s*>/gi) || [];
  for (const anchor of tags) {
    const href = attr(anchor, "href") || attr(anchor, "data-href") || attr(anchor, "data-url");
    if (!href) continue;
    let url;
    try { url = new URL(decode(href), BASE_URL).href.split("?")[0].split("#")[0].replace(/\/+$/, ""); }
    catch (_) { continue; }
    if (!url.toLowerCase().includes("/cidadao/noticia/") || url.toLowerCase() === LIST_URL) continue;
    const title = cleanText(anchor) || attr(anchor, "title") || attr(anchor, "aria-label");
    if (title.length > 5) links.push({url,title});
  }
  return [...new Map(links.map(item => [item.url,item])).values()];
}
function publicationDate(html) {
  const candidates = [meta(html,"article:published_time"),meta(html,"date"),(html.match(/(?:Publicado|Publicada|Data)\s*:?\s*(\d{2}\/\d{2}\/\d{4})(?:\s+(\d{2}:\d{2})(?::\d{2})?)?/i)||[]).slice(1).filter(Boolean).join(" ")];
  for (const value of candidates) {
    const match = String(value||"").match(/(\d{2})\/(\d{2})\/(\d{4})/);
    if (match) return {display:match[0],timestamp:new Date(Number(match[3]),Number(match[2])-1,Number(match[1])).getTime()};
    const timestamp = Date.parse(value);
    if (Number.isFinite(timestamp)) return {display:new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo"}).format(new Date(timestamp)),timestamp};
  }
  return {...dateParts(),timestamp:Date.now()};
}
function existingNews() {
  const files = fs.readdirSync(NEWS_DIR).filter(name => /^prefeitura-canoinhas-.*\.md$/i.test(name));
  const urls = new Set();
  for (const name of files) {
    const content = fs.readFileSync(path.join(NEWS_DIR,name),"utf8");
    const source = (content.match(/^source_url:\s*["']?(.+?)["']?\s*$/mi)||[,""])[1];
    if (source) urls.add(source.trim());
  }
  return urls;
}
async function main() {
  fs.mkdirSync(NEWS_DIR,{recursive:true});
  console.log("Buscando notícias novas no Portal do Cidadão de Canoinhas...");
  const listing = await fetchHtml(LIST_URL);
  const links = extractArticleLinks(listing);
  if (!links.length) { console.log("Nenhum link de notícia foi identificado nesta consulta. A execução seguirá sem importar notícias da Prefeitura."); return; }
  const knownUrls = existingNews();
  const candidates = links.filter(item => !knownUrls.has(item.url));
  console.log("Links encontrados: "+links.length+"; ainda não importados: "+candidates.length);
  for (const item of candidates.slice(0,10)) {
    try {
      const html = await fetchHtml(item.url);
      const title = meta(html,"og:title") || meta(html,"twitter:title") || cleanText((html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)||[,""])[1]) || item.title;
      const image = meta(html,"og:image") || meta(html,"twitter:image");
      const description = meta(html,"description") || meta(html,"og:description");
      const bodyHtml = findBlockByClass(html,"elemento-pagina-noticia") || findBlockByClass(html,"container-pagina-base")
        || findBlockByClass(html,"pagina-outer") || findBlockByClass(html,"conteudo-noticia")
        || (html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)||[,""])[1] || "";
      const body = htmlToMarkdown(bodyHtml);
      if (!title || !image || !/^https?:\/\//i.test(image)) { console.log("Ignorando matéria sem título ou foto principal: "+item.url); continue; }
      if (body.length < 180 && !description) { console.log("Ignorando matéria sem conteúdo textual identificável: "+title); continue; }
      const published = publicationDate(html);
      const ageDays = (Date.now()-published.timestamp)/86400000;
      if (ageDays > MAX_AGE_DAYS || ageDays < -1) { console.log("Ignorando notícia fora da janela de "+MAX_AGE_DAYS+" dias: "+title); continue; }
      const date = dateParts();
      const filename = "prefeitura-canoinhas-"+date.file+"-"+slugify(title)+".md";
      const filepath = path.join(NEWS_DIR,filename);
      if (fs.existsSync(filepath)) continue;
      const content = ["---","title: "+JSON.stringify(title.trim()),"date: "+published.display,
        'category: "Canoinhas"',"thumbnail: "+image.trim(),'source: "Prefeitura de Canoinhas"',
        "source_url: "+JSON.stringify(item.url),"","",body.length>=180?body:cleanText(description),"",
        "Fonte: [Prefeitura de Canoinhas]("+item.url+").",""].join("\n");
      fs.writeFileSync(filepath,content,"utf8");
      console.log("Notícia nova importada: "+filename);
      return;
    } catch(error) { console.log("Falha ao processar "+item.url+": "+error.message); }
  }
  console.log("Nenhuma notícia nova e elegível encontrada nesta execução.");
}
main().catch(error=>{console.error(error);process.exit(1);});
