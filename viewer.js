import {config} from './firebase-config.js';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getDatabase,ref,onValue} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tv=document.body.dataset.mode==='tv';let updated=null,online=false;
function status(){ $('status').textContent=(online?'Verbonden':'Offline / opnieuw verbinden')+(updated?' · Laatste update '+new Date(updated).toLocaleTimeString('nl-NL'):''); }
function render(s){const name=id=>esc(s.players.find(p=>p.id===id)?.name||'Nog onbekend'),done=m=>m.aScore!==null&&m.bScore!==null,open=s.matches.filter(m=>!done(m)&&m.a&&m.b),current=open.find(m=>m.started)||open[0];
const match=m=>`<div class="match"><small>${esc(m.phase)} · ${esc(m.start)}</small><div>${name(m.a)} <b>${done(m)?`${esc(m.aScore)} – ${esc(m.bScore)}`:'vs'}</b> ${name(m.b)}</div></div>`;
$('hero').innerHTML=current?`<small>${current.started?'NU AAN TAFEL':'VOLGENDE WEDSTRIJD'}</small><h2>${name(current.a)} <span>vs</span> ${name(current.b)}</h2><p>${esc(current.phase)} · ${esc(current.start)} · Break: ${name(current.breaker)}</p>`:'<h2>Geen open wedstrijd</h2>';
$('progress').textContent=`${s.matches.filter(done).length} / ${s.matches.length} wedstrijden afgerond`;
$('groups').innerHTML=s.groups.map(g=>`<section><h2>Groep ${esc(g.g)}</h2><table><thead><tr><th>#</th><th>Speler</th><th>W</th><th>V</th><th>+/-</th><th>P</th></tr></thead><tbody>${g.rows.map((r,i)=>`<tr><td>${g.unresolved.some(t=>t.ids.includes(r.id))?'=':i+1}</td><td>${name(r.id)}</td><td>${esc(r.w)}</td><td>${esc(r.l)}</td><td>${esc(r.diff)}</td><td>${esc(r.pts)}</td></tr>`).join('')}</tbody></table></section>`).join('');
$('upcoming').innerHTML=open.filter(m=>m!==current).slice(0,tv?3:100).map(match).join('')||'Geen';$('results').innerHTML=s.matches.filter(done).reverse().slice(0,tv?3:100).map(match).join('')||'Nog geen uitslagen';$('podium').innerHTML=s.podium.filter(x=>x[1]).map(([label,id])=>`<p>${esc(label)} · <b>${name(id)}</b></p>`).join('');}
try{const db=getDatabase(initializeApp(config));onValue(ref(db,'.info/connected'),v=>{online=v.val()===true;status()});onValue(ref(db,'live'),v=>{const d=v.val();if(!d){$('hero').textContent='Wachten op wedstrijdleiding';return}try{render(JSON.parse(d.payload));updated=d.updated;status()}catch(e){$('status').textContent='Ongeldige stand ontvangen'}},e=>{$('status').textContent='Geen toegang: '+e.message})}catch(e){$('status').textContent='Configuratiefout: '+e.message}
$('fullscreen').onclick=()=>document.documentElement.requestFullscreen?.().catch(()=>{});
