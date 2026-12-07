(function(){const $=s=>document.querySelector(s);function parse(md){const m=md.match(/^---\s*[\r\n]+([\s\S]*?)\s*[\r\n]+---/);const d={};if(m){let k="";m[1].split(/\r?\n/).forEach(l=>{const x=l.match(/^([^:]+):\s*(.*)$/);if(x){k=x[1].trim();d[k]=x[2].trim().replace(/^["']|["']$/g,"")}else if(/^\s+/.test(l)&&k)d[k]+=" "+l.trim()})}return d}function date(v){if(!v)return "";const d=new Date(v);return isNaN(d)?v:d.toLocaleDateString("pt-BR",{day:"numeric",month:"long",year:"numeric"})}function esc(s){return String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}async function init(){const names=await fetch("/noticias/posts.json").then(r=>r.ok?r.json():[]).catch(()=>[]);const posts=await Promise.all(names.slice(0,100).map(async n=>{const md=await fetch("/noticias/"+encodeURIComponent(n)).then(r=>r.ok?r.text():"").catch(()=>"");const d=parse(md);return{name:n,title:esc(d.title||n.replace(/\.md$/,"").replace(/-/g," ")),date:d.date||"",image:d.thumbnail||d.image||"/images/clients/bannernews.png",category:esc((d.category||"Notícias").split("|")[0]),description:esc(d.description||d.excerpt||"")}}));posts.sort((a,b)=>new Date(b.date.split("/").reverse().join("-"))-new Date(a.date.split("/").reverse().join("-")));const link=p=>"/noticia.html?post="+encodeURIComponent(p.name);if(posts[0]){const p=posts[0];$("#hero-link").href=link(p);$("#hero-img").src=p.image;$("#hero-tag").textContent=p.category;$("#hero-title").textContent=p.title;$("#hero-date").textContent=date(p.date);$("#hero-desc").textContent=p.description||"Acompanhe os principais acontecimentos da nossa região e do Brasil."}$("#side-news").innerHTML=posts.slice(1,4).map(p=>'<a class="side-card" href="'+link(p)+'"><img src="'+p.image+'" alt=""><div><span class="tag">'+p.category+'</span><h3>'+p.title+'</h3><time>'+date(p.date)+'</time></div></a>').join("")||'<p class="empty">Novas notícias em breve.</p>';$("#news-list").innerHTML=posts.slice(4,10).map(p=>'<article class="news-row"><a href="'+link(p)+'"><img src="'+p.image+'" alt=""></a><div><span class="tag">'+p.category+'</span><h3><a href="'+link(p)+'">'+p.title+'</a></h3><div class="meta">▦ '+date(p.date)+'</div></div></article>').join("")||'<p class="empty">Nenhuma notícia disponível.</p>'}$("#menu-toggle").addEventListener("click",()=>$("#main-nav").classList.toggle("open"));$("#search-form").addEventListener("submit",e=>{e.preventDefault();const q=$("#search-input").value.trim();if(q)location.href="/noticias?busca="+encodeURIComponent(q)});init()})();
/* Player compacto da rádio na página inicial */
(function(){
  const button=document.getElementById("home-radio-toggle");
  const audio=document.getElementById("home-radio-audio");
  const status=document.getElementById("home-radio-status");
  if(!button||!audio||!status)return;
  const icon=button.querySelector(".play-icon");
  function update(playing){
    button.classList.toggle("is-playing",playing);
    button.setAttribute("aria-pressed",String(playing));
    button.setAttribute("aria-label",playing?"Pausar Rádio Teu Espaço":"Reproduzir Rádio Teu Espaço");
    icon.textContent=playing?"Ⅱ":"▶";
    status.textContent=playing?"Rádio ao vivo • Reprodução ativa":"Clique para ouvir ao vivo";
  }
  button.addEventListener("click",async function(){
    if(!audio.paused){audio.pause();return;}
    status.textContent="Conectando à rádio...";
    button.disabled=true;
    try{await audio.play();update(true);}
    catch(error){status.textContent="Não foi possível iniciar. Tente novamente ou abra o player completo.";update(false);}
    finally{button.disabled=false;}
  });
  audio.addEventListener("playing",()=>update(true));
  audio.addEventListener("pause",()=>update(false));
  audio.addEventListener("error",()=>{update(false);status.textContent="Rádio indisponível no momento. Tente novamente.";});
})();
