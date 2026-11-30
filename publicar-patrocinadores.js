const fs = require("fs");
const path = require("path");

const CONFIG_PATH = path.join(__dirname, "data", "patrocinadores.json");
const CLIENTS_DIR = path.join(__dirname, "images", "clients");
const GRAPH_VERSION = "v27.0";

const PAGE_ID = process.env.FACEBOOK_PAGE_ID;
const PAGE_TOKEN = process.env.FACEBOOK_PAGE_ACCESS_TOKEN;
const IG_ID = process.env.INSTAGRAM_ACCOUNT_ID;
const IG_TOKEN = process.env.INSTAGRAM_ACCESS_TOKEN;

function required(value, name) {
  if (!value) throw new Error("Configure o secret " + name + ".");
  return value;
}

async function graphPost(url, params, token) {
  const body = new URLSearchParams({ ...params, access_token: token });
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });
  const data = await response.json();
  if (!response.ok) throw new Error("Meta API: " + JSON.stringify(data));
  return data;
}

async function validateFacebook() {
  const response = await fetch(
    "https://graph.facebook.com/" + GRAPH_VERSION + "/me?fields=id,name&access_token=" + encodeURIComponent(PAGE_TOKEN)
  );
  const data = await response.json();
  if (!response.ok || String(data.id) !== String(PAGE_ID)) {
    throw new Error("Token do Facebook não corresponde à Página configurada: " + JSON.stringify(data));
  }
  console.log("Página validada: " + data.name);
}

async function publishFacebook(imageUrl, caption) {
  const data = await graphPost(
    "https://graph.facebook.com/" + GRAPH_VERSION + "/" + PAGE_ID + "/photos",
    { url: imageUrl, caption },
    PAGE_TOKEN
  );
  if (!data.id && !data.post_id) throw new Error("Facebook não retornou ID da publicação.");
  console.log("Publicado no Facebook: " + (data.post_id || data.id));
}

async function waitForInstagramContainer(containerId) {
  for (let attempt = 0; attempt < 24; attempt++) {
    const url = "https://graph.facebook.com/" + GRAPH_VERSION + "/" + containerId
      + "?fields=status_code&access_token=" + encodeURIComponent(IG_TOKEN);
    const response = await fetch(url);
    const data = await response.json();
    if (!response.ok) throw new Error("Falha ao consultar contêiner do Instagram: " + JSON.stringify(data));
    if (data.status_code === "FINISHED") return;
    if (data.status_code === "ERROR" || data.status_code === "EXPIRED") {
      throw new Error("Instagram não processou a imagem: " + JSON.stringify(data));
    }
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  throw new Error("Tempo esgotado aguardando processamento da imagem pelo Instagram.");
}

async function publishInstagram(imageUrl, caption) {
  const container = await graphPost(
    "https://graph.facebook.com/" + GRAPH_VERSION + "/" + IG_ID + "/media",
    { image_url: imageUrl, caption },
    IG_TOKEN
  );
  if (!container.id) throw new Error("Instagram não criou o contêiner de mídia.");
  await waitForInstagramContainer(container.id);
  const published = await graphPost(
    "https://graph.facebook.com/" + GRAPH_VERSION + "/" + IG_ID + "/media_publish",
    { creation_id: container.id },
    IG_TOKEN
  );
  if (!published.id) throw new Error("Instagram não confirmou a publicação.");
  console.log("Publicado no Instagram: " + published.id);
}

async function publishBoth(filename, caption, label) {
  const filePath = path.join(CLIENTS_DIR, filename);
  if (!fs.existsSync(filePath)) throw new Error("Imagem não encontrada: " + filename);
  const imageUrl = "https://teuespaco.com.br/images/clients/" + encodeURIComponent(filename);
  console.log("Iniciando publicação " + label + ": " + filename);
  await publishFacebook(imageUrl, caption);
  await publishInstagram(imageUrl, caption);
}

async function main() {
  required(PAGE_ID, "FACEBOOK_PAGE_ID");
  required(PAGE_TOKEN, "FACEBOOK_PAGE_ACCESS_TOKEN");
  required(IG_ID, "INSTAGRAM_ACCOUNT_ID");
  required(IG_TOKEN, "INSTAGRAM_ACCESS_TOKEN");

  const config = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
  if (!Array.isArray(config.assets) || config.assets.length !== 13) {
    throw new Error("A lista de patrocinadores deve conter as imagens 1 a 12 e anuncie.png.");
  }

  const now = new Date();
  const local = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric", month: "2-digit", day: "2-digit"
  }).format(now);

  await validateFacebook();

  // Artes de Natal: uma por dia, de 1º a 10 de dezembro de 2026.
  // Como o acionador externo executa a cada 6 horas, a primeira execução do dia publica a arte.
  const christmasStart = new Date("2026-12-01T12:00:00Z");
  const christmasEnd = new Date("2026-12-11T00:00:00Z");
  const localDate = new Date(local + "T12:00:00Z");
  const christmasDay = Math.round((localDate - new Date("2026-12-01T12:00:00Z")) / 86400000) + 1;

  if (localDate >= christmasStart && localDate < christmasEnd && christmasDay >= 1 && christmasDay <= 10) {
    if (!config.christmas_published[local]) {
      const filename = (christmasDay + 12) + ".png";
      await publishBoth(filename, config.christmas_caption, "da arte de Natal");
      config.christmas_published[local] = {
        file: filename,
        published_at: new Date().toISOString(),
        facebook: true,
        instagram: true
      };
      fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2) + "\n", "utf8");
      console.log("Arte de Natal do dia publicada: " + filename);
    } else {
      console.log("A arte de Natal de hoje já foi publicada: " + config.christmas_published[local].file);
    }
  }

  // A rotação normal dos patrocinadores continua independente das artes de Natal.
  const hour = Number(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23"
  }).format(now));
  const minute = Number(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo", minute: "2-digit"
  }).format(now));
  const currentMinutes = hour * 60 + minute;
  const isScheduledRun = process.env.GITHUB_EVENT_NAME === "schedule";
  const scheduledSlots = [10, 14, 19];
  const slot = isScheduledRun
    ? scheduledSlots.filter(h => currentMinutes >= h * 60 && currentMinutes - h * 60 <= 60)
        .sort((a, b) => b - a)[0]
    : null;

  if (isScheduledRun && !slot) {
    console.log("Execução agendada fora da janela dos horários 10h, 14h e 19h. Nenhuma publicação de patrocinador realizada.");
    return;
  }

  const publicationKey = local + "-" + (slot || "manual-" + now.toISOString().slice(11, 16));
  if (config.published[publicationKey]) {
    console.log("Este horário de patrocinador já foi processado: " + publicationKey);
    return;
  }

  const filename = config.assets[(config.last_index + 1) % config.assets.length];
  await publishBoth(filename, config.caption, "de patrocinador");
  config.last_index = (config.last_index + 1) % config.assets.length;
  config.published[publicationKey] = {
    file: filename,
    published_at: new Date().toISOString(),
    facebook: true,
    instagram: true
  };
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2) + "\n", "utf8");
  console.log("Patrocinador publicado: " + filename);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
