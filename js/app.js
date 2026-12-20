"use strict";
const D = window.STUDY_DATA;
const AREAS = D.areas;
let tab = (location.hash||"").slice(1) || "overview";
if(tab!=="overview" && tab!=="results" && !D.areas.some(a=>a.id===tab)) tab="overview";
// Which stat box the results screen is showing. Every box on Home opens the
// list filtered exactly the way that box reads, the way Fine USA does it.
let view = "by6";
// One shared filter state, so switching areas keeps what Duy already chose.
// This app plans a study day that starts from 6:00am on. It never filters by
// the current time, because Duy is not looking for a shop open right now.
const F = { q:"", type:"all", day:"weekday", openBy:0, late:false, outlets:false, cleanRR:false, maxMiles:0, sort:"rating" };
const DAYS = { weekday:"Weekday", saturday:"Saturday", sunday:"Sunday" };

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const miles = p => p.distanceMiles;
const slug = p => (p.name+"-"+p.city).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-");
const fmtN = n => n == null ? "" : Number(n).toLocaleString("en-US");
// Parsed hours for the selected day. null means the source text didn't split
// cleanly, so the card shows the original wording instead of invented times.
const dayH = p => (p.hours && p.hours.parsed && p.hours.parsed[F.day]) || null;
const isClosed = p => { const h=dayH(p); return !!(h && h.closed); };
const openByCount = (list,t) => list.filter(p=>{ const h=dayH(p); return h && !h.closed && h.open<=t; }).length;

function badgeFor(kind, status){
  const M = {
    outlets:{confirmed:["up","Outlets confirmed"],limited:["warn","Few outlets"],unconfirmed:["neutral","Outlets unconfirmed"],none:["down","No outlets"]},
    wifi:{confirmed:["up","Wifi confirmed"],limited:["warn","Wifi with limits"],unconfirmed:["neutral","Wifi unconfirmed"],none:["down","No wifi"]},
    restroom:{"clean-confirmed":["up","Clean restroom ✓"],"has-unrated":["brand","Restroom, cleanliness unrated"],unconfirmed:["neutral","Restroom unconfirmed"],problem:["warn","Restroom issues"],none:["down","No customer restroom"]}
  };
  const [cls,label] = (M[kind] && M[kind][status]) || ["neutral", status || "Unknown"];
  return `<span class="badge ${cls}">${esc(label)}</span>`;
}

function opensBadge(p){
  const h = dayH(p);
  if(h && h.closed) return `<span class="badge down">Closed ${DAYS[F.day]==="Weekday"?"on weekdays":DAYS[F.day]+"s"}</span>`;
  if(!h) return `<span class="badge neutral">Hours: see card</span>`;
  const cls = h.open<=360 ? "up" : h.open<=480 ? "brand" : "neutral";
  return `<span class="badge ${cls}">Opens ${esc(h.openLabel)}</span> <span class="opens-till">until ${esc(h.closeLabel)} · ${h.hoursOpen} hours open</span>`;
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

function parkingFact(p){
  const pk = p.parkingInfo;
  if(!pk || pk.type==="unconfirmed"){
    return fact("Parking", `<span class="badge neutral">Parking unconfirmed</span>`,
      (pk && pk.evidenceNote) || "We couldn't confirm a suggested spot, so there's no Parking button guessing at one.");
  }
  const lines = [];
  if(pk.suggestedName && pk.type!=="onsite") lines.push(pk.suggestedName + (pk.suggestedAddress ? ", " + pk.suggestedAddress : ""));
  if(pk.costDetail) lines.push(pk.costDetail);
  if(pk.timeLimit) lines.push("Time limit: " + pk.timeLimit);
  if(pk.walkMinutes) lines.push("About a " + pk.walkMinutes + " minute walk to the shop");
  (pk.warnings||[]).forEach(w=>{ if(w && !lines.includes(w)) lines.push(w); });
  const badge = pk.longStay==="limited" ? ` <span class="badge warn">Tight for a long session</span>`
    : pk.longStay==="caution" ? ` <span class="badge warn">Check the limit</span>`
    : pk.longStay==="ok" ? ` <span class="badge up">Long stay fine</span>` : "";
  return fact("Parking", esc(pk.summary || "See Parking button") + badge, lines.join("\n"));
}

function card(p){
  const typeLabel = p.type==="boba" ? "Boba" : p.type==="both" ? "Coffee + boba" : "Coffee";
  const maps = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(p.name + " " + p.address);
  const h = p.hours || {};
  const dh = dayH(p);
  const hoursMain = dh && dh.closed ? `Closed · ${DAYS[F.day]}`
    : dh ? `${DAYS[F.day]} ${esc(dh.openLabel)}–${esc(dh.closeLabel)}`
    : esc((F.day==="weekday" ? h.weekday : h.weekend) || "Hours unconfirmed");
  const evs = [];
  if(F.day!=="weekday" && h.weekday) evs.push("Weekday: " + h.weekday);
  if(h.weekend && h.weekend !== h.weekday) evs.push("Weekend: " + h.weekend);
  if(h.note && !(dh && dh.closed && /closed/i.test(h.note) && h.note.length<20)) evs.push(h.note);
  const signals = (p.studySignals||[]).filter(Boolean);
  const warns = [...(p.warnings||[])];
  if(p.restroom && p.restroom.status==="none" && !warns.some(w=>/restroom/i.test(w))) warns.unshift("No customer restroom, tough for a long session");
  const extra = [parkingFact(p)];
  if(p.noise) extra.push(fact("Noise", esc(p.noise)));
  if(p.food) extra.push(fact("Food", esc(p.food)));
  const src = (p.sources||[]).filter(s=>s.url).map(s=>`<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label||"Source")}</a>`).join(" · ");
  const pk = p.parkingInfo;
  return `<article class="place-card" id="p-${slug(p)}">
    <div class="place-head">
      <div style="min-width:0">
        <h3>${esc(p.name)}</h3>
        <p class="opens-line">${opensBadge(p)}</p>
        ${ratingLine(p)}
        <p class="addr">${esc(p.city)} · ${esc(typeLabel)}</p>
        <p class="addr">${esc(p.address)}</p>
      </div>
      <div class="dist"><b>${miles(p).toFixed(1)}</b><span>miles</span></div>
    </div>
    ${p.why?`<p class="why">${esc(p.why)}</p>`:""}
    <div class="facts">
      ${fact("Hours", esc(hoursMain), evs.join("\n"))}
      ${fact("Outlets", badgeFor("outlets", p.outlets?.status), p.outlets?.evidence)}
      ${fact("Wifi", badgeFor("wifi", p.wifi?.status), p.wifi?.evidence)}
      ${fact("Restroom", badgeFor("restroom", p.restroom?.status), p.restroom?.evidence)}
      ${extra.join("")}
    </div>
    ${signals.length?`<div class="signals">${signals.map(s=>`<p>${esc(s)}</p>`).join("")}</div>`:""}
    ${warns.length?`<div class="warnbox">${warns.map(w=>`<p>${esc(w)}</p>`).join("")}</div>`:""}
    <div class="row-actions">
      <a class="btn btn-primary" href="${maps}" target="_blank" rel="noopener">Maps</a>
      ${pk && pk.mapsUrl && pk.type!=="unconfirmed" ? `<a class="btn" href="${esc(pk.mapsUrl)}" target="_blank" rel="noopener">Parking</a>` : ""}
      ${(p.sources||[]).find(s=>/yelp/i.test(s.label||s.url))?`<a class="btn" href="${esc(p.sources.find(s=>/yelp/i.test(s.label||s.url)).url)}" target="_blank" rel="noopener">Yelp</a>`:""}
    </div>
    ${src?`<p class="sources">Checked ${esc(D.checked)} · ${src}</p>`:""}
  </article>`;
}

// Highest rating is the default order everywhere (Duy, 20 Dec 2026).
// Rating first, then the bigger review count, then nearer. A shop with no
// rating always sits at the bottom, never at the top.
const ratingCmp = (a,b) =>
  (b.rating?.value ?? -1) - (a.rating?.value ?? -1)
  || (b.rating?.count ?? 0) - (a.rating?.count ?? 0)
  || miles(a) - miles(b);
const ratedOpen = () => D.places.filter(p=>!isClosed(p) && dayH(p) && p.rating?.value!=null)
  .sort(ratingCmp);

function applyFilters(list){
  let out = list.filter(p=>{
    const h = dayH(p);
    if(F.q && !(p.name+" "+p.city+" "+p.address).toLowerCase().includes(F.q.toLowerCase())) return false;
    if(F.type!=="all" && p.type!==F.type && p.type!=="both") return false;
    if(F.openBy && !(h && !h.closed && h.open<=F.openBy)) return false;
    if(F.late && !(h && !h.closed && h.close>1260)) return false; // still open past 9:00pm
    if(F.outlets && p.outlets?.status!=="confirmed") return false;
    if(F.cleanRR && p.restroom?.status!=="clean-confirmed") return false;
    if(F.maxMiles && miles(p)>F.maxMiles) return false;
    return true;
  });
  const openOf = p => { const h=dayH(p); return h && !h.closed ? h.open : 9999; };
  const closeOf = p => { const h=dayH(p); return h && !h.closed ? h.close : 0; };
  if(F.sort==="earliest") out.sort((a,b)=>openOf(a)-openOf(b) || miles(a)-miles(b));
  else if(F.sort==="latest") out.sort((a,b)=>closeOf(b)-closeOf(a) || miles(a)-miles(b));
  else if(F.sort==="rating") out.sort(ratingCmp);
  else out.sort((a,b)=>miles(a)-miles(b));
  return out;
}

const chip=(id,label,on)=>`<button type="button" class="chip ${on?"is-on":""}" data-chip="${id}">${label}</button>`;
function dayRow(){
  return `<div class="chip-row day-row" role="group" aria-label="Which day">
    ${Object.keys(DAYS).map(d=>chip("day:"+d, DAYS[d], F.day===d)).join("")}
  </div>`;
}

function distanceRow(){
  return `<div class="chip-row">
      <span class="row-label">Within</span>${chip("maxMiles:10","10 miles",F.maxMiles===10)}${chip("maxMiles:20","20 miles",F.maxMiles===20)}${chip("maxMiles:0","All 30",!F.maxMiles)}
    </div>`;
}
function controls(){
  return `<div class="controls">
    <input id="q" type="search" placeholder="Search shop or city" value="${esc(F.q)}" aria-label="Search">
    ${dayRow()}
    <div class="chip-row">
      <span class="row-label">Open by</span>${chip("openBy:0","Any",!F.openBy)}${chip("openBy:360","6:00am",F.openBy===360)}${chip("openBy:420","7:00am",F.openBy===420)}${chip("openBy:480","8:00am",F.openBy===480)}
    </div>
    ${distanceRow()}
    <div class="chip-row">
      ${chip("type:all","All",F.type==="all")}${chip("type:coffee","Coffee",F.type==="coffee")}${chip("type:boba","Boba",F.type==="boba")}
      ${chip("outlets","Outlets confirmed",F.outlets)}${chip("cleanRR","Clean restroom ✓",F.cleanRR)}${chip("late","Past 9:00pm",F.late)}
    </div>
    <div class="sort-row"><label for="sort">Sort</label>
      <select id="sort">
        <option value="rating" ${F.sort==="rating"?"selected":""}>Highest rating</option>
        <option value="nearest" ${F.sort==="nearest"?"selected":""}>Nearest first</option>
        <option value="earliest" ${F.sort==="earliest"?"selected":""}>Earliest opening</option>
        <option value="latest" ${F.sort==="latest"?"selected":""}>Latest closing</option>
      </select>
    </div>
  </div>`;
}

// Morning-first score for the selected day: opening early and staying open
// long enough to work matter most, then outlets, restroom, parking, distance.
// A boba shop that opens at 11:00am can't top a morning list by closing late.
function score(p){
  const h = dayH(p);
  if(!h || h.closed) return -999;
  let s=0;
  if(h.open<=360) s+=3.5; else if(h.open<=420) s+=2.5; else if(h.open<=480) s+=1.5;
  else if(h.open>=600) s-=2.5; else if(h.open>540) s-=1;
  if(h.hoursOpen>=14) s+=2; else if(h.hoursOpen>=12) s+=1.5; else if(h.hoursOpen>=10) s+=1; else if(h.hoursOpen<8) s-=1;
  if(p.outlets?.status==="confirmed") s+=3; if(p.outlets?.status==="limited") s+=1;
  if(p.wifi?.status==="confirmed") s+=2;
  if(p.restroom?.status==="clean-confirmed") s+=3; if(p.restroom?.status==="has-unrated") s+=1;
  if(p.restroom?.status==="none") s-=4; if(p.restroom?.status==="problem") s-=2;
  if(p.parkingInfo?.longStay==="limited") s-=1.5; if(p.parkingInfo?.longStay==="caution") s-=0.5;
  if(p.rating?.value) s += (p.rating.value-4) + (p.rating.count>300?0.5:0) - (p.rating.count&&p.rating.count<100?0.5:0);
  // Distance costs more per mile the farther a shop sits, so a 29 mile shop
  // can't take the morning pick from a near one by opening 15 minutes sooner.
  s -= miles(p)*0.18 + Math.max(0, miles(p)-15)*0.22;
  if(p.parkingInfo?.cost==="paid") s-=0.7;
  s += Math.min((p.studySignals||[]).length,3)*0.3;
  return s;
}

function pickRow(title, p, note, until){
  if(!p) return "";
  const h = dayH(p);
  const when = h && !h.closed ? `opens ${h.openLabel}${until ? ", until "+h.closeLabel : ""}` : h && h.closed ? "closed this day" : "hours on card";
  return `<button type="button" class="pick-row" data-jump="${slug(p)}" data-area="${p.area}"><div style="min-width:0"><h3>${esc(title)}</h3>
    <p class="note">${esc(p.name)} · ${esc(p.city)} · ${miles(p).toFixed(1)} miles · ${esc(when)}${note?" · "+esc(note):""}</p></div>
    <span class="chev" aria-hidden="true">›</span></button>`;
}
function overview(){
  const all = D.places;
  const open = all.filter(p=>!isClosed(p) && dayH(p));
  const byScore = l => [...l].sort((a,b)=>score(b)-score(a))[0];
  const by6 = open.filter(p=>dayH(p).open<=360);
  const by8 = open.filter(p=>dayH(p).open<=480);
  const cleanRR = open.filter(p=>p.restroom?.status==="clean-confirmed");
  const earliest = [...open].sort((a,b)=>dayH(a).open-dayH(b).open || miles(a)-miles(b))[0];
  const top = [...open].sort((a,b)=>score(b)-score(a)).slice(0,3);
  const bestMorning = byScore(by8);
  const day = DAYS[F.day].toLowerCase();
  return `
  <div class="controls home-day">${dayRow()}
    <p class="count-line">Planning a ${day} from 6:00am on.</p>
  </div>
  <div class="stat-grid">
    <button type="button" class="stat" data-view="by6"><b>${by6.length}</b><span>open at 6:00am</span><span class="stat-go">See the ${by6.length} shops ›</span></button>
    <button type="button" class="stat" data-view="by8"><b>${by8.length}</b><span>open by 8:00am · of ${all.length}</span><span class="stat-go">See the ${by8.length} shops ›</span></button>
    <button type="button" class="stat" data-view="outlets"><b>${open.filter(p=>p.outlets?.status==="confirmed").length}</b><span>outlets confirmed</span><span class="stat-go">See these shops ›</span></button>
    <button type="button" class="stat" data-view="cleanRR"><b>${cleanRR.length}</b><span>clean restroom confirmed</span><span class="stat-go">See these shops ›</span></button>
  </div>
  <div class="section-head"><h2>Start early</h2></div>
  <div class="card">
    ${pickRow("Nearest open by 6:00am", [...by6].sort((a,b)=>miles(a)-miles(b))[0])}
    ${pickRow("Earliest opening", earliest)}
    ${pickRow("Best long morning session", bestMorning, "", true)}
    ${pickRow("Earliest boba worth studying at", byScore(open.filter(p=>(p.type==="boba"||p.type==="both") && dayH(p).open<=480)), "most boba opens 9:00am or later")}
  </div>
  <div class="section-head"><h2>Top rated</h2></div>
  <div class="card">
    ${(()=>{ const t=ratedOpen()[0]; const h=t?dayH(t):null; return `<button type="button" class="pick-row" data-view="topRated"><div style="min-width:0">
      <h3>${t?esc(t.name)+" · "+esc(t.rating.value)+" ⭐":"All rated shops, best first"}</h3>
      <p class="note">${ratedOpen().length} rated shops open ${day}, best first · ${open.length-ratedOpen().length} shops have no trustworthy rating</p></div>
      <span class="chev" aria-hidden="true">›</span></button>`; })()}
  </div>
  <div class="section-head"><h2>Areas</h2></div>
  <div class="card area-card">${AREAS.map(a=>{
    const n=all.filter(p=>p.area===a.id);
    return `<button type="button" class="pick-row" data-go="${a.id}"><div style="min-width:0"><h3>${esc(a.label)}</h3>
    <p class="note">${n.length} shops · ${openByCount(n,480)} open by 8:00am</p></div>
    <span class="chev" aria-hidden="true">›</span></button>`;
  }).join("")}</div>
  <div class="section-head"><h2>Best bets for a long session</h2></div>
  <div class="card"><button type="button" class="pick-row" data-view="bestBets"><div style="min-width:0">
    <h3>${esc(top[0].name)}</h3>
    <p class="note">Leads the morning score · then ${esc(top[1].name)} and ${esc(top[2].name)} · all ${open.length} open shops ranked</p></div>
    <span class="chev" aria-hidden="true">›</span></button></div>
  <details class="more card" style="margin-top:16px"><summary>How to read this</summary><div class="kv" style="margin-top:10px">
    <p><b>Hours</b> follow the day you picked at the top. Weekend hours differ at plenty of shops, and a few close entirely, so check the day before you plan around one.</p>
    <p><b>Parking</b> opens the suggested spot itself, not the shop pin. A time limit or a short validation is flagged on the card, because it decides whether a long session works at all.</p>
    <p><b>Distance</b> is straight-line miles from the center of 92841, not driving time. The radius is 30 miles now, and traffic can turn 25 miles into an hour, so use the Within filter when you want somewhere near.</p>
    <p><b>Farther shops</b> had to earn the drive: an early open, a room built for long sessions, a strong rating, or something the neighborhood doesn't have. The card says which.</p>
    <p><b>LA parking</b> isn't automatically $15. It gets expensive in the nearest private garage or past a short validation, so each card names the lot worth using and what it costs.</p>
    <p><b>Confirmed</b> means a review, photo or the shop itself said so. Unconfirmed means we couldn't find proof, not that it's missing.</p>
    <p><b>Ratings</b> show their source and review count. A 5.0 ⭐ from a handful of reviews isn't the same as 4.6 ⭐ from thousands.</p>
    <p><b>Long stay</b> is rarely a written policy, so cards show real signals: laptops in reviews, big tables, hours open, no time limit seen.</p>
    <p class="note">Checked ${esc(D.checked)} from Google and Yelp reviews, shop sites, city parking pages and Places. Hours change, so tap Maps before an early drive.</p>
  </div></details>`;
}

function areaPage(a){
  const list = D.places.filter(p=>p.area===a.id);
  const shown = applyFilters(list);
  const sortLabel = {nearest:"nearest first, from 92841",earliest:"earliest opening first",latest:"latest closing first",rating:"highest rating first, review counts on each card"}[F.sort];
  return `<p class="count-line">${esc(a.cities)}</p>
  ${controls()}
  <p class="count-line">${shown.length} of ${list.length} shops · ${DAYS[F.day]} hours · ${openByCount(list,360)} open by 6:00am, ${openByCount(list,480)} by 8:00am · ${sortLabel}</p>
  ${shown.length?shown.map(card).join(""):`<div class="empty">Nothing matches these filters here. A 6:00am start is thin in most areas, so try 7:00am or 8:00am.</div>`}`;
}

// The list behind a Home stat box. The predicate here is the same one that
// produced the number on the box, so the count and the list can't disagree.
const VIEWS = {
  by6:{title:()=>"Already open at 6:00am", sub:()=>DAYS[F.day]+" · every area · highest rating first",
       pick:p=>{const h=dayH(p); return h && !h.closed && h.open<=360;}},
  by8:{title:()=>"Open by 8:00am", sub:()=>DAYS[F.day]+" · every area · highest rating first",
       pick:p=>{const h=dayH(p); return h && !h.closed && h.open<=480;}},
  outlets:{title:()=>"Outlets confirmed", sub:()=>DAYS[F.day]+" · open that day · reviews confirm outlets",
       pick:p=>!isClosed(p) && dayH(p) && p.outlets?.status==="confirmed"},
  cleanRR:{title:()=>"Clean restroom confirmed", sub:()=>DAYS[F.day]+" · open that day · reviews praise the restroom",
       pick:p=>!isClosed(p) && dayH(p) && p.restroom?.status==="clean-confirmed"},
  topRated:{title:()=>"Top rated", sub:()=>DAYS[F.day]+" · open that day · rating first, thin review counts pushed down",
       pick:p=>!isClosed(p) && dayH(p) && p.rating?.value!=null},
  bestBets:{title:()=>"Best bets for a long session", sub:()=>DAYS[F.day]+" · open that day · ranked by the morning score: early open, long hours, outlets, restroom, parking, distance",
       pick:p=>!isClosed(p) && !!dayH(p)}
};
function resultsPage(){
  const v = VIEWS[view] || VIEWS.by6;
  const list = D.places.filter(v.pick);
  // Best bets keeps its own ranking, the morning score, so the sort select
  // (which cannot express that score) is left off this one view.
  const shown = view==="bestBets"
    ? list.filter(p=>!F.maxMiles || miles(p)<=F.maxMiles).sort((a,b)=>score(b)-score(a) || miles(a)-miles(b))
    : sortedOnly(list);
  return `<button type="button" class="btn back-btn" data-go="overview">‹ Overview</button>
  <div class="controls home-day" style="margin-top:10px">${dayRow()}
    <div class="chip-row" style="margin-top:8px">${Object.keys(VIEWS).map(k=>chip("view:"+k, VIEWS[k].title(), view===k)).join("")}</div>
    ${distanceRow()}
    ${view==="bestBets"?"":`<div class="sort-row"><label for="sort">Sort</label>
      <select id="sort">
        <option value="rating" ${F.sort==="rating"?"selected":""}>Highest rating</option>
        <option value="nearest" ${F.sort==="nearest"?"selected":""}>Nearest first</option>
        <option value="earliest" ${F.sort==="earliest"?"selected":""}>Earliest opening</option>
        <option value="latest" ${F.sort==="latest"?"selected":""}>Latest closing</option>
      </select>
    </div>`}
  </div>
  <p class="count-line">${shown.length} shops${F.maxMiles?` within ${F.maxMiles} miles`:""} · ${esc(v.sub())}</p>
  ${shown.length?shown.map(p=>card(p)).join(""):`<div class="empty">Nothing matches on a ${DAYS[F.day].toLowerCase()}. Try another day at the top.</div>`}`;
}
// The box Duy tapped sets the list, so it opens with exactly that count.
// Only his own distance chips can narrow it after that, and the count follows.
function sortedOnly(list){
  const keep = {...F};
  Object.assign(F,{q:"",type:"all",openBy:0,late:false,outlets:false,cleanRR:false});
  const out = applyFilters(list);
  Object.assign(F,keep);
  return out;
}

/* Owner-only build line. This page is public with no sign-in, so the line
   does not exist on a normal visit: opening the page once with ?owner=1
   turns it on for this browser only, and ?owner=0 turns it back off. The
   flag is a display preference, not a credential. APP_VERSION matches the
   service worker cache name in sw.js. */
const APP_VERSION = "v8";
const DATA_LOADED_AT = new Date();
(function ownerFlag() {
  const q = new URLSearchParams(location.search);
  if (q.get("owner") === "1") { try { localStorage.setItem("ssOwnerMeta", "1"); } catch {} }
  if (q.get("owner") === "0") { try { localStorage.removeItem("ssOwnerMeta"); } catch {} }
})();
const ownerMetaOn = () => { try { return localStorage.getItem("ssOwnerMeta") === "1"; } catch { return false; } };
function fmtOwnerTime(d) {
  return d.toLocaleString("en-US", {
    month: "short", day: "numeric", year: "numeric",
    hour: "numeric", minute: "2-digit", hour12: true,
  }).replace(/\s?(AM|PM)/i, (m) => m.trim().toLowerCase());
}
function renderOwnerMeta() {
  const app = document.getElementById("app");
  const existing = document.getElementById("ownerMeta");
  if (!ownerMetaOn() || !app) { if (existing) existing.remove(); return; }
  let el = existing;
  if (!el) {
    el = document.createElement("footer");
    el.id = "ownerMeta";
    el.className = "owner-meta";
    app.appendChild(el);
  }
  el.textContent = `${APP_VERSION} · Data updated ${fmtOwnerTime(DATA_LOADED_AT)}`;
}

function render(){
  const nav = document.getElementById("nav");
  nav.innerHTML = [{id:"overview",short:"Overview"},...AREAS].map(a=>
    `<button type="button" data-tab="${a.id}" class="nav-btn ${tab===a.id?"is-active":""}"><span>${esc(a.short||a.label)}</span></button>`).join("");
  const a = AREAS.find(x=>x.id===tab);
  document.getElementById("pageTitle").textContent = tab==="results" ? (VIEWS[view]||VIEWS.by6).title() : a ? a.label : "Study Spots";
  document.getElementById("pageSub").textContent = a || tab==="results" ? `From 6:00am on · within 30 miles of 92841` : `Coffee + boba from 6:00am on · 30 miles of 92841`;
  const main = document.getElementById("main");
  main.innerHTML = tab==="results" ? resultsPage() : a ? areaPage(a) : overview();
  // evidence lines: keep each cluster on its own line
  main.querySelectorAll(".ev").forEach(el=>{ el.innerHTML = el.textContent.split("\n").map(esc).join("<br>"); });
  const act=nav.querySelector(".nav-btn.is-active");
  if(act) nav.scrollLeft = Math.max(0, act.offsetLeft - (nav.clientWidth-act.clientWidth)/2);
  nav.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{tab=b.dataset.tab; history.replaceState(null,"","#"+tab); render(); window.scrollTo(0,0);});
  main.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>{tab=b.dataset.go; history.replaceState(null,"","#"+tab); render(); window.scrollTo(0,0);});
  main.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>{view=b.dataset.view; F.maxMiles=0; if(view!=="bestBets")F.sort="rating"; tab="results"; history.replaceState(null,"","#results"); render(); window.scrollTo(0,0);});
  main.querySelectorAll("[data-jump]").forEach(b=>b.onclick=()=>{
    // Clear filters so the target card is guaranteed to be on the page.
    // The chosen day stays, since the pick was made for that day.
    Object.assign(F,{q:"",type:"all",openBy:0,late:false,outlets:false,cleanRR:false,maxMiles:0,sort:"rating"});
    tab=b.dataset.area; history.replaceState(null,"","#"+tab); render();
    const el=document.getElementById("p-"+b.dataset.jump);
    if(el){ el.scrollIntoView({behavior:"smooth",block:"start"}); el.classList.add("is-target"); setTimeout(()=>el.classList.remove("is-target"),2400); }
  });
  const q=document.getElementById("q");
  if(q){ q.oninput=()=>{ F.q=q.value; const pos=q.selectionStart; render(); const n=document.getElementById("q"); n.focus(); n.setSelectionRange(pos,pos); }; }
  const s=document.getElementById("sort"); if(s) s.onchange=()=>{F.sort=s.value; render();};
  main.querySelectorAll("[data-chip]").forEach(b=>b.onclick=()=>{
    const id=b.dataset.chip;
    if(id.startsWith("type:")) F.type=id.slice(5);
    else if(id.startsWith("day:")) F.day=id.slice(4);
    else if(id.startsWith("openBy:")) F.openBy=Number(id.slice(7));
    else if(id.startsWith("maxMiles:")) F.maxMiles=Number(id.slice(9));
    else if(id.startsWith("view:")){ view=id.slice(5); F.maxMiles=0; if(view!=="bestBets")F.sort="rating"; }
    else F[id]=!F[id];
    render();
  });
  renderOwnerMeta();
}
render();
if("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(()=>{});
