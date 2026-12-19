"use strict";
const D = window.STUDY_DATA;
const AREAS = D.areas;
let tab = (location.hash||"").slice(1) || "overview";
if(tab!=="overview" && !D.areas.some(a=>a.id===tab)) tab="overview";
// One shared filter state, so switching areas keeps what Duy already chose.
const F = { q:"", type:"all", late:false, outlets:false, cleanRR:false, sort:"nearest" };

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const miles = p => p.distanceMiles;
const slug = p => (p.name+"-"+p.city).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-");
const fmtN = n => n == null ? "" : Number(n).toLocaleString("en-US");

function badgeFor(kind, status){
  const M = {
    outlets:{confirmed:["up","Outlets confirmed"],limited:["warn","Few outlets"],unconfirmed:["neutral","Outlets unconfirmed"],none:["down","No outlets"]},
    wifi:{confirmed:["up","Wifi confirmed"],limited:["warn","Wifi with limits"],unconfirmed:["neutral","Wifi unconfirmed"],none:["down","No wifi"]},
    restroom:{"clean-confirmed":["up","Clean restroom ✓"],"has-unrated":["brand","Restroom, cleanliness unrated"],unconfirmed:["neutral","Restroom unconfirmed"],problem:["warn","Restroom issues"],none:["down","No customer restroom"]}
  };
  const [cls,label] = (M[kind] && M[kind][status]) || ["neutral", status || "Unknown"];
  return `<span class="badge ${cls}">${esc(label)}</span>`;
}

function ratingLine(p){
  if(!p.rating || p.rating.value == null) return `<p class="rating"><span class="src">No trustworthy rating found</span></p>`;
  const r = p.rating;
  const count = r.count ? `${fmtN(r.count)} reviews, ` : "";
  const thin = r.count && r.count < 100 ? ` · few reviews, take with care` : "";
  return `<p class="rating">${esc(r.value)} ⭐ <span class="src">(${count}${esc(r.source)})${thin}</span></p>`;
}

function fact(k, main, ev){
  return `<div class="fact"><span class="k">${esc(k)}</span><div class="v"><p>${main}</p>${ev?`<p class="ev">${esc(ev)}</p>`:""}</div></div>`;
}

function card(p){
  const typeLabel = p.type==="boba" ? "Boba" : p.type==="both" ? "Coffee + boba" : "Coffee";
  const maps = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(p.name + " " + p.address);
  const h = p.hours || {};
  let hours = esc(h.weekday || "Hours unconfirmed");
  const evs = [];
  if(h.weekend && h.weekend !== h.weekday) evs.push("Weekend: " + h.weekend);
  if(h.note) evs.push(h.note);
  const signals = (p.studySignals||[]).filter(Boolean);
  const warns = [...(p.warnings||[])];
  if(p.restroom && p.restroom.status==="none" && !warns.some(w=>/restroom/i.test(w))) warns.unshift("No customer restroom, tough for a long session");
  const extra = [];
  if(p.parking) extra.push(fact("Parking", esc(p.parking)));
  if(p.noise) extra.push(fact("Noise", esc(p.noise)));
  if(p.food) extra.push(fact("Food", esc(p.food)));
  const src = (p.sources||[]).filter(s=>s.url).map(s=>`<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label||"Source")}</a>`).join(" · ");
  return `<article class="place-card" id="p-${slug(p)}">
    <div class="place-head">
      <div style="min-width:0">
        <h3>${esc(p.name)}</h3>
        ${ratingLine(p)}
        <p class="addr">${esc(p.city)} · ${esc(typeLabel)}</p>
        <p class="addr">${esc(p.address)}</p>
      </div>
      <div class="dist"><b>${miles(p).toFixed(1)}</b><span>miles</span></div>
    </div>
    ${p.why?`<p class="why">${esc(p.why)}</p>`:""}
    <div class="facts">
      ${fact("Hours", hours + (h.closeLabel?` <span class="badge ${h.closeMinutes>=1260?"brand":"neutral"}">Closes ${esc(h.closeLabel)}</span>`:""), evs.join("\n"))}
      ${fact("Outlets", badgeFor("outlets", p.outlets?.status), p.outlets?.evidence)}
      ${fact("Wifi", badgeFor("wifi", p.wifi?.status), p.wifi?.evidence)}
      ${fact("Restroom", badgeFor("restroom", p.restroom?.status), p.restroom?.evidence)}
      ${extra.join("")}
    </div>
    ${signals.length?`<div class="signals">${signals.map(s=>`<p>${esc(s)}</p>`).join("")}</div>`:""}
    ${warns.length?`<div class="warnbox">${warns.map(w=>`<p>${esc(w)}</p>`).join("")}</div>`:""}
    <div class="row-actions">
      <a class="btn btn-primary" href="${maps}" target="_blank" rel="noopener">Maps</a>
      ${(p.sources||[]).find(s=>/yelp/i.test(s.label||s.url))?`<a class="btn" href="${esc(p.sources.find(s=>/yelp/i.test(s.label||s.url)).url)}" target="_blank" rel="noopener">Yelp</a>`:""}
    </div>
    ${src?`<p class="sources">Checked ${esc(D.checked)} · ${src}</p>`:""}
  </article>`;
}
// evidence newlines -> separate lines
document.addEventListener("DOMContentLoaded",()=>{});

function applyFilters(list){
  let out = list.filter(p=>{
    if(F.q && !(p.name+" "+p.city+" "+p.address).toLowerCase().includes(F.q.toLowerCase())) return false;
    if(F.type!=="all" && p.type!==F.type && p.type!=="both") return false;
    if(F.late && !((p.hours?.closeMinutes||0) > 1260)) return false; // after 9:00pm
    if(F.outlets && p.outlets?.status!=="confirmed") return false;
    if(F.cleanRR && p.restroom?.status!=="clean-confirmed") return false;
    return true;
  });
  if(F.sort==="latest") out.sort((a,b)=>(b.hours?.closeMinutes||0)-(a.hours?.closeMinutes||0) || miles(a)-miles(b));
  else if(F.sort==="rating") out.sort((a,b)=>{
    const s=p=> p.rating?.value==null ? -1 : p.rating.value - (p.rating.count && p.rating.count<100 ? 0.35 : 0);
    return s(b)-s(a) || miles(a)-miles(b);
  });
  else out.sort((a,b)=>miles(a)-miles(b));
  return out;
}

function controls(){
  const chip=(id,label,on)=>`<button type="button" class="chip ${on?"is-on":""}" data-chip="${id}">${label}</button>`;
  return `<div class="controls">
    <input id="q" type="search" placeholder="Search shop or city" value="${esc(F.q)}" aria-label="Search">
    <div class="chip-row">
      ${chip("type:all","All",F.type==="all")}${chip("type:coffee","Coffee",F.type==="coffee")}${chip("type:boba","Boba",F.type==="boba")}
    </div>
    <div class="chip-row">
      ${chip("late","Open past 9:00pm",F.late)}${chip("outlets","Outlets confirmed",F.outlets)}${chip("cleanRR","Clean restroom ✓",F.cleanRR)}
    </div>
    <div class="sort-row"><label for="sort">Sort</label>
      <select id="sort">
        <option value="nearest" ${F.sort==="nearest"?"selected":""}>Nearest first</option>
        <option value="latest" ${F.sort==="latest"?"selected":""}>Latest closing</option>
        <option value="rating" ${F.sort==="rating"?"selected":""}>Highest rating</option>
      </select>
    </div>
  </div>`;
}

function score(p){
  let s=0;
  if(p.outlets?.status==="confirmed") s+=3; if(p.outlets?.status==="limited") s+=1;
  if(p.wifi?.status==="confirmed") s+=2;
  if(p.restroom?.status==="clean-confirmed") s+=3; if(p.restroom?.status==="has-unrated") s+=1;
  if(p.restroom?.status==="none") s-=4; if(p.restroom?.status==="problem") s-=2;
  const c=p.hours?.closeMinutes||0; if(c>=1380)s+=3; else if(c>1260)s+=2; else if(c>=1200)s+=1;
  if(p.rating?.value) s += (p.rating.value-4) + (p.rating.count>300?0.5:0) - (p.rating.count&&p.rating.count<100?0.5:0);
  s -= miles(p)*0.12;
  s += Math.min((p.studySignals||[]).length,3)*0.3;
  return s;
}

function pickRow(title, p, note){
  if(!p) return "";
  const a=AREAS.find(x=>x.id===p.area);
  return `<div class="pick-row"><div style="min-width:0"><h3>${esc(title)}</h3>
    <p class="note">${esc(p.name)} · ${esc(p.city)} · ${miles(p).toFixed(1)} miles · closes ${esc(p.hours?.closeLabel||"—")}${note?" · "+esc(note):""}</p></div>
    <button type="button" class="btn" data-jump="${slug(p)}" data-area="${p.area}">Go</button></div>`;
}
function overview(){
  const all = D.places;
  const byScore = l => [...l].sort((a,b)=>score(b)-score(a))[0];
  const cleanRR = all.filter(p=>p.restroom?.status==="clean-confirmed");
  const latest = [...all].sort((a,b)=>(b.hours?.closeMinutes||0)-(a.hours?.closeMinutes||0)||miles(a)-miles(b))[0];
  const top = [...all].sort((a,b)=>score(b)-score(a)).slice(0,4);
  return `
  <div class="stat-grid">
    <div class="stat"><b>${all.length}</b><span>shops within 20 miles of 92841</span></div>
    <div class="stat"><b>${all.filter(p=>p.outlets?.status==="confirmed").length}</b><span>outlets confirmed by reviews</span></div>
    <div class="stat"><b>${cleanRR.length}</b><span>clean restroom confirmed</span></div>
    <div class="stat"><b>${all.filter(p=>(p.hours?.closeMinutes||0)>1260).length}</b><span>open past 9:00pm</span></div>
  </div>
  <div class="section-head"><h2>Tonight</h2></div>
  <div class="card">
    ${pickRow("Nearest", [...all].sort((a,b)=>miles(a)-miles(b))[0])}
    ${pickRow("Open latest", latest, latest.restroom?.status==="problem"?"restroom flagged, see card":"")}
    ${pickRow("Late, outlets confirmed", byScore(all.filter(p=>(p.hours?.closeMinutes||0)>1260 && p.outlets?.status==="confirmed")))}
    ${pickRow("Clean restroom confirmed", byScore(cleanRR), cleanRR.length+" shops in all")}
    ${pickRow("Boba for studying", byScore(all.filter(p=>p.type==="boba"||p.type==="both")))}
  </div>
  <div class="section-head"><h2>Areas</h2></div>
  <div class="shortcut-grid">${AREAS.map(a=>{
    const n=all.filter(p=>p.area===a.id);
    return `<button type="button" class="shortcut" data-go="${a.id}"><b>${esc(a.label)}</b><span>${n.length} shops · nearest ${n.length?Math.min(...n.map(miles)).toFixed(1):"—"} miles</span><span>${esc(a.cities)}</span></button>`;
  }).join("")}</div>
  <div class="section-head"><h2>Best bets for a long session</h2></div>
  <div class="card">${top.map((p,i)=>pickRow((i+1)+". "+p.name, p, (AREAS.find(a=>a.id===p.area)||{}).label)).join("")}</div>
  <details class="more card" style="margin-top:16px"><summary>How to read this</summary><div class="kv" style="margin-top:10px">
    <p><b>Distance</b> is straight-line miles from the center of 92841, not driving time.</p>
    <p><b>Confirmed</b> means a review, photo or the shop itself said so. Unconfirmed means we couldn't find proof, not that it's missing.</p>
    <p><b>Ratings</b> show their source and review count. A 5.0 ⭐ from a handful of reviews isn't the same as 4.6 ⭐ from thousands.</p>
    <p><b>Long stay</b> is rarely a written policy, so cards show real signals: laptops in reviews, big tables, late closing, no time limit seen.</p>
    <p class="note">Checked ${esc(D.checked)} from Google and Yelp reviews, shop sites and Places. Hours change, so tap Maps before a late drive.</p>
  </div></details>`;
}

function areaPage(a){
  const list = D.places.filter(p=>p.area===a.id);
  const shown = applyFilters(list);
  return `<p class="count-line">${esc(a.cities)}</p>
  ${controls()}
  <p class="count-line">${shown.length} of ${list.length} shops · ${F.sort==="nearest"?"nearest first, from 92841":F.sort==="latest"?"latest closing first":"highest rating first, review counts on each card"}</p>
  ${shown.length?shown.map(card).join(""):`<div class="empty">Nothing matches these filters here. Try clearing one.</div>`}`;
}

function render(){
  const nav = document.getElementById("nav");
  nav.innerHTML = [{id:"overview",short:"Overview"},...AREAS].map(a=>
    `<button type="button" data-tab="${a.id}" class="nav-btn ${tab===a.id?"is-active":""}"><span>${esc(a.short||a.label)}</span></button>`).join("");
  const a = AREAS.find(x=>x.id===tab);
  document.getElementById("pageTitle").textContent = a ? a.label : "Study Spots";
  document.getElementById("pageSub").textContent = a ? `Within 20 miles of 92841 · checked ${D.checked}` : `Coffee + boba for long study · 20 miles of 92841`;
  const main = document.getElementById("main");
  main.innerHTML = a ? areaPage(a) : overview();
  // evidence lines: keep each cluster on its own line
  main.querySelectorAll(".ev").forEach(el=>{ el.innerHTML = el.textContent.split("\n").map(esc).join("<br>"); });
  nav.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{tab=b.dataset.tab; history.replaceState(null,"","#"+tab); render(); window.scrollTo(0,0);});
  main.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>{tab=b.dataset.go; render(); window.scrollTo(0,0);});
  main.querySelectorAll("[data-jump]").forEach(b=>b.onclick=()=>{
    // Clear filters so the target card is guaranteed to be on the page.
    Object.assign(F,{q:"",type:"all",late:false,outlets:false,cleanRR:false,sort:"nearest"});
    tab=b.dataset.area; history.replaceState(null,"","#"+tab); render();
    const el=document.getElementById("p-"+b.dataset.jump);
    if(el){ el.scrollIntoView({behavior:"smooth",block:"start"}); el.classList.add("is-target"); setTimeout(()=>el.classList.remove("is-target"),2400); }
  });
  const q=document.getElementById("q");
  if(q){ q.oninput=()=>{ F.q=q.value; const pos=q.selectionStart; render(); const n=document.getElementById("q"); n.focus(); n.setSelectionRange(pos,pos); }; }
  const s=document.getElementById("sort"); if(s) s.onchange=()=>{F.sort=s.value; render();};
  main.querySelectorAll("[data-chip]").forEach(b=>b.onclick=()=>{
    const id=b.dataset.chip;
    if(id.startsWith("type:")) F.type=id.slice(5); else F[id]=!F[id];
    render();
  });
}
render();
if("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(()=>{});
