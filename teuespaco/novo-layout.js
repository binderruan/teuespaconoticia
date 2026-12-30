(function(){
const $=s=>document.querySelector(s);
function parse(md){
 const m=md.match(/^---\s*[\r\n]+([\s\S]*?)\s*[\r\n]+---/);
 const d={};
 if(m){let k="";m[1].split(/\r?\n/).forEach(l=>{const x=l.match(/^([^:]+):\s*(.*)$/);if(x){k=x[1].trim();d[k]=x[2].trim().replace(/^["']|["']$/g,"")}else if(/^\s+/.test(l)&&k)d[k]+=" "+l.trim()})}
 return d;
}
function parseDateValue(value){
 if(!value)return 0;
 const v=String(value).trim();
 let m=v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
 if(m)return new Date(Number(m[3]),Number(m[2])-1,Number(m[1]),12).getTime()||0;
 m=v.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
 if(m)return new Date(Number(m[1]),Number(m[2])-1,Number(m[3]),12).getTime()||0;
 m=v.match(/^(\d{1,2})\s+de\s+([a-zç]+)\s+de\s+(\d{4})$/i);
 if(m){
  const months={janeiro:0,fevereiro:1,março:2,marco:2,abril:3,maio:4,junho:5,julho:6,agosto:7,setembro:8,outubro:9,novembro:10,dezembro:11};
  const month=months[m[2].toLocaleLowerCase("pt-BR")];
  if(month!==undefined)return new Date(Number(m[3]),month,Number(m[1]),12).getTime()||0;
 }
 const parsed=Date.parse(v);
 return Number.isNaN(parsed)?0:parsed;
}
function formatDate(value){
 const timestamp=parseDateValue(value);
 if(!timestamp)return value||"";
 return new Date(timestamp).toLocaleDateString("pt-BR",{day:"numeric",month:"long",year:"numeric"});
}
function esc(s){return String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
async function init(){
 const names=await fetch("/noticias/posts.json").then(r=>r.ok?r.json():[]).catch(()=>[]);
 const posts=[];
 // Processa as notícias com limite de concorrência para reduzir o tempo de espera.
 let next=0;
 async function worker(){
  while(next<names.length){
   const n=names[next++];
   const md=await fetch("/noticias/"+encodeURIComponent(n)).then(r=>r.ok?r.text():"").catch(()=> "");
   const d=parse(md);
   const dateValue=d.date||"";
   posts.push({name:n,title:esc(d.title||n.replace(/\\.md$/,"").replace(/-/g," ")),date:dateValue,timestamp:parseDateValue(dateValue),image:d.thumbnail||d.image||"/images/clients/bannernews.png",category:esc((d.category||"Notícias").split("|")[0]),description:esc(d.description||d.excerpt||"")});
  }
 }
 await Promise.all(Array.from({length:Math.min(50,names.length)},worker));
 posts.sort((a,b)=>b.timestamp-a.timestamp||b.name.localeCompare(a.name,"pt-BR"));
 const visible=posts.filter(p=>p.timestamp>0);
 const link=p=>"/noticia.html?post="+encodeURIComponent(p.name);
 if(visible[0]){
  const p=visible[0];
  $("#hero-link").href=link(p);$("#hero-img").src=p.image;$("#hero-tag").textContent=p.category;$("#hero-title").textContent=p.title;$("#hero-date").textContent=formatDate(p.date);$("#hero-desc").textContent=p.description||"Acompanhe os principais acontecimentos da nossa região e do Brasil.";
 }
 $("#side-news").innerHTML=visible.slice(1,4).map(p=>'<a class="side-card" href="'+link(p)+'"><img src="'+p.image+'" alt=""><div><span class="tag">'+p.category+'</span><h3>'+p.title+'</h3><time>'+formatDate(p.date)+'</time></div></a>').join("")||'<p class="empty">Novas notícias em breve.</p>';
 $("#news-list").innerHTML=visible.slice(4,10).map(p=>'<article class="news-row"><a href="'+link(p)+'"><img src="'+p.image+'" alt=""></a><div><span class="tag">'+p.category+'</span><h3><a href="'+link(p)+'">'+p.title+'</a></h3><div class="meta">▦ '+formatDate(p.date)+'</div></div></article>').join("")||'<p class="empty">Nenhuma notícia disponível.</p>';
}
$("#menu-toggle").addEventListener("click",()=>$("#main-nav").classList.toggle("open"));
$("#search-form").addEventListener("submit",e=>{e.preventDefault();const q=$("#search-input").value.trim();if(q)location.href="/noticias?busca="+encodeURIComponent(q)});
init();
})();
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

// Exibe a mensagem de Natal em todas as páginas que usam o layout compartilhado.
(function(){var s=document.createElement("script");s.src="/teuespaco/popup-natal.js";document.head.appendChild(s);})();
