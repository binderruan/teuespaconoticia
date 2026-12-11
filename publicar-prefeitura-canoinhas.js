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
  const match = html.match(new RegExp("\\b" + name + "\\s*=\\s*(?:([\"'])(.*?)\\1|([^\\s>]+))", "i"));
  return match ? decode((match[2] !== undefined ? match[2] : match[3]).trim()) : "";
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
  const bytes = await response.arrayBuffer();
  const contentType = response.headers.get("content-type") || "";
  const charset = (contentType.match(/charset=([^;]+)/i) || [,"utf-8"])[1].replace(/["']/g,"").trim();
  try { return new TextDecoder(charset).decode(bytes); }
  catch (_) { return new TextDecoder("utf-8").decode(bytes); }
}
function extractNewsRecords(html) {
  const consultaTag = (html.match(/<consulta\b[^>]*>/i) || [,""])[0];
  if (!consultaTag) throw new Error("O portal não apresentou o componente de consulta de notícias.");
  const encoded = attr(consultaTag, "dados").replace(/\s+/g, "");
  if (!encoded) throw new Error("O portal apresentou a consulta, mas não trouxe o campo de dados.");
  let payload;
  try { payload = JSON.parse(Buffer.from(encoded, "base64").toString("utf8")); }
  catch (_) { throw new Error("Não foi possível interpretar os registros de notícias enviados pelo portal."); }
  const records = Array.isArray(payload.registros) ? payload.registros : [];
  return records.map(record => {
    const rawUrl = record.url_portal || record.url;
    if (!rawUrl || !record.titulo) return null;
    let url;
    try { url = new URL(rawUrl, BASE_URL).href.split("?")[0].split("#")[0].replace(/\/+$/, ""); }
    catch (_) { return null; }
    return {
      url, title: cleanText(record.titulo),
      image: record.url_midia ? new URL(record.url_midia, BASE_URL).href : "",
      date: record.data || record.data_publicacao || "",
      summary: cleanText(record.chamada || "")
    };
  }).filter(Boolean);
}
function publicationDate(html, listingDate = "") {
  const candidates = [listingDate,meta(html,"article:published_time"),meta(html,"date"),(html.match(/(?:Publicado|Publicada|Data)\s*:?\s*(\d{2}\/\d{2}\/\d{4})(?:\s+(\d{2}:\d{2})(?::\d{2})?)?/i)||[]).slice(1).filter(Boolean).join(" ")];
  for (const value of candidates) {
    const match = String(value||"").match(/(\d{2})\/(\d{2})\/(\d{4})/);
    if (match) return {display:match[0],file:match[3]+"-"+match[2]+"-"+match[1],timestamp:new Date(Number(match[3]),Number(match[2])-1,Number(match[1])).getTime()};
    const timestamp = Date.parse(value);
    if (Number.isFinite(timestamp)) return {...dateParts(new Date(timestamp)),timestamp};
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
  console.log("Consultando os registros incorporados pelo próprio Portal do Cidadão de Canoinhas...");
  const listing = await fetchHtml(LIST_URL);
  const records = extractNewsRecords(listing);
  if (!records.length) { console.log("A consulta do portal não retornou notícias."); return; }
  const knownUrls = existingNews();
  const candidates = records.filter(item => !knownUrls.has(item.url));
  console.log("Registros recebidos: "+records.length+"; ainda não importados: "+candidates.length);
  for (const item of candidates.slice(0,10)) {
    try {
      const html = await fetchHtml(item.url);
      const title = item.title || meta(html,"og:title") || meta(html,"twitter:title")
        || cleanText((html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)||[,""])[1]);
      // O Atende guarda os dados da notícia na própria tag <pagina>, em Base64.
      const pageTag = (html.match(/<pagina\\b[^>]*>/i) || [,""])[0];
      let pageData = {};
      const encodedPageData = attr(pageTag,"dados-pagina").replace(/\\s+/g,"");
      if (encodedPageData) {
        try { pageData = JSON.parse(Buffer.from(encodedPageData,"base64").toString("utf8")); }
        catch (error) { console.log("Não foi possível decodificar dados-pagina: "+error.message); }
      }
      const image = pageData.media_capa || meta(html,"og:image") || meta(html,"twitter:image") || item.image;
      const description = meta(html,"description") || meta(html,"og:description") || item.summary;
      // O Atende monta o artigo no DOM a partir de fragmentos apontados por div.static[origem].
      // Pode haver vários fragmentos (cabeçalho, rodapé etc.); testamos todos até achar a matéria.
      const getArticleBody = source => {
        const article = findBlockByClass(source,"container-pagina-base") || "";
        const contentArea = findBlockByClass(article || source,"area-conteudo-pagina") || "";
        const exactBody = findBlockByClass(contentArea || article || source,"elemento-pagina-noticia")
          || findBlockByClass(source,"elemento-pagina-noticia");
        return exactBody || contentArea || "";
      };
      let contentHtml = html;
      let bodyHtml = getArticleBody(contentHtml);
      let body = htmlToMarkdown(bodyHtml);
      if (body.length < 180) {
        // Nas páginas novas, o conteúdo integral fica no atributo content da tag <pagina>.
        // O Base64 interno usa caracteres Latin-1, conforme o charset declarado pelo portal.
        const encodedPageContent = attr(pageTag,"content").replace(/\\s+/g,"");
        if (encodedPageContent) {
          try {
            const decodedPageContent = Buffer.from(encodedPageContent,"base64").toString("latin1");
            const decodedBodyHtml = getArticleBody(decodedPageContent) || decodedPageContent;
            const decodedBody = htmlToMarkdown(decodedBodyHtml);
            console.log("CONTEÚDO DECODIFICADO DA TAG <pagina>: "+decodedBody.length+" caracteres");
            if (decodedBody.length > body.length) {
              body = decodedBody;
              bodyHtml = decodedBodyHtml;
              contentHtml = decodedPageContent;
            }
          } catch (error) {
            console.log("Falha ao decodificar conteúdo da tag <pagina>: "+error.message);
          }
        }
      }
      console.log("CONTEÚDO DIRETO: "+body.length+" caracteres; seletor .area-conteudo-pagina .elemento-pagina-noticia");
      if (body.length < 180) {
        const staticTags = [...html.matchAll(/<div\b[^>]*class=["'][^"']*\bstatic\b[^"']*["'][^>]*>/gi)]
          .map(match => match[0]);
        const origins = [...new Set(staticTags.map(tag => attr(tag,"origem")).filter(Boolean))];
        console.log("Fragmentos estáticos encontrados: "+origins.length);
        for (const origin of origins.slice(0,15)) {
          try {
            const fragmentUrl = new URL(origin,item.url).href;
            const fragment = await fetchHtml(fragmentUrl);
            const fragmentBodyHtml = getArticleBody(fragment);
            const fragmentBody = htmlToMarkdown(fragmentBodyHtml || fragment);
            console.log("Fragmento consultado: "+fragmentUrl+"; conteúdo="+fragmentBody.length+" caracteres");
            if (fragmentBody.length > body.length) {
              body = fragmentBody;
              bodyHtml = fragmentBodyHtml || fragment;
              contentHtml = fragment;
            }
            if (body.length >= 180) break;
          } catch(error) {
            console.log("Falha ao consultar fragmento "+origin+": "+error.message);
          }
        }
      }
      const imageInArticle = (bodyHtml.match(/<img\b[^>]*>/i)||[,""])[0];
      const imageFromArticle = imageInArticle ? attr(imageInArticle,"src") || attr(imageInArticle,"data-ngsrc") : "";
      const finalImage = image || (imageFromArticle ? new URL(imageFromArticle,item.url).href : "");
      if (!title || !finalImage || !/^https?:\/\//i.test(finalImage)) { console.log("Ignorando matéria sem título ou foto principal: "+item.url); continue; }
      if (body.length < 180) {
        const classNames = [...html.matchAll(/\bclass\s*=\s*["']([^"']+)["']/gi)]
          .map(match => match[1]).filter(value => /notic|conteud|materia|article|body|texto/i.test(value)).slice(0,30);
        const marker = html.search(/elemento-pagina-noticia|conteudo-noticia|container-pagina-base|pagina-outer/i);
        console.log("DIAGNÓSTICO HTML: URL="+item.url+"; bytes="+Buffer.byteLength(html,"utf8")+"; title="+(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||[,""])[1]+"; marker="+marker+"; classes="+JSON.stringify(classNames));
        if (marker >= 0) console.log("TRECHO HTML: "+html.slice(Math.max(0,marker-500),marker+2500).replace(/\s+/g," "));
        else console.log("INÍCIO HTML: "+html.slice(0,1800).replace(/\s+/g," "));
        console.log("Ignorando matéria porque o conteúdo integral não foi localizado (extraídos "+body.length+" caracteres): "+title);
        continue;
      }
      const published = publicationDate(html,item.date);
      const ageDays = (Date.now()-published.timestamp)/86400000;
      if (ageDays > MAX_AGE_DAYS || ageDays < -1) { console.log("Ignorando notícia fora da janela de "+MAX_AGE_DAYS+" dias: "+title); continue; }
      const filename = "prefeitura-canoinhas-"+published.file+"-"+slugify(title)+".md";
      const filepath = path.join(NEWS_DIR,filename);
      if (fs.existsSync(filepath)) continue;
      const articleBody = body;
      const content = ["---","title: "+JSON.stringify(title.trim()),"date: "+published.display,
        'category: "Canoinhas"',"thumbnail: "+finalImage.trim(),'source: "Prefeitura de Canoinhas"',
        "source_url: "+JSON.stringify(item.url),"---","",body,"",
        "Fonte: [Prefeitura de Canoinhas]("+item.url+").",""].join("\n");
      fs.writeFileSync(filepath,content,"utf8");
      console.log("Notícia nova importada: "+filename);
      return;
    } catch(error) { console.log("Falha ao processar "+item.url+": "+error.message); }
  }
  console.log("Nenhuma notícia nova e elegível encontrada nesta execução.");
}
main().catch(error=>{console.error(error);process.exit(1);});
