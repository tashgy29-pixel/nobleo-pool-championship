import {config} from './firebase-config.js';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,signInWithEmailAndPassword,signOut,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getDatabase,ref,set,onValue,serverTimestamp,update,runTransaction} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';
const app=initializeApp(config),db=getDatabase(app),auth=getAuth(app),target=ref(db,'live'),pollRef=ref(db,'poll');
const q=id=>document.getElementById(id),admin=location.pathname.endsWith('/admin.html'),status=t=>q('cloud-status').textContent=t;
let voter=localStorage.getItem('nobleo-voter');if(!voter){voter=crypto.randomUUID();localStorage.setItem('nobleo-voter',voter)}window.poolVoter=voter;
let pollReady=false;onValue(pollRef,snap=>{window.poolPoll=snap.val()||{};pollReady=true;window.poolRefresh()},e=>{pollReady=false;q('cloud-poll').textContent='Stemgegevens: '+e.message});
window.poolVote=async pick=>{try{if(!pollReady||!pick)throw Error('Kies een speler');if(window.poolGroupDone?.()||window.poolPoll?.control?.open!==true)throw Error('Stemming gesloten');await set(ref(db,'poll/votes/'+voter),pick);alert('Stem opgeslagen')}catch(e){alert('Stem niet opgeslagen: '+e.message)}};
window.poolControl=async action=>{try{if(!admin||!auth.currentUser||!pollReady)throw Error('Log in en wacht op verbinding');if(action!=='reset')return;if(!confirm('Alle stemmen wissen?'))return;await set(ref(db,'poll/votes'),null)}catch(e){alert(e.message)}};
document.querySelectorAll('body *').forEach(e=>{if(e.childNodes.length===1&&e.firstChild.nodeType===3&&/^NOBLEO (ADMIN|LIVE|TV) · V19$/.test(e.textContent.trim()))e.textContent=e.textContent.replace('V19','V20')});
let connected=false,remoteReady=false,remote=null,user=null,busy=false,armed=false,base=null,timer,conflict=false,retry=0,problem='',checking=false;
const key='nobleo-v18-sync-base';
const payload=()=>JSON.stringify(window.nobleoSnapshot());
// Compare tournament content, never server timestamp placeholders or revision metadata.
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const normalized=s=>{try{return JSON.stringify(canonical(JSON.parse(s)))}catch{return s}};
const equalPayload=(a,b)=>a===b||(typeof a==='string'&&typeof b==='string'&&normalized(a)===normalized(b));
const same=(a,b)=>a===b||!!a&&!!b&&equalPayload(a.payload,b.payload);
const revision=d=>Number(d?.revision)||0;
async function fingerprint(s){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')}
async function remember(d){try{localStorage.setItem(key,JSON.stringify({updated:d.updated,hash:await fingerprint(d.payload)}))}catch(e){problem='Lokale herstelmarker niet opgeslagen'}}
function display(){if(admin){q('cloud-login').hidden=!!user;q('cloud-logout').disabled=!user;q('cloud-publish').disabled=!user||!connected||!remoteReady||busy||checking;q('cloud-download').disabled=!remoteReady||!remote;q('cloud-user').textContent=user?'Ingelogd: '+user.email:'Niet ingelogd';q('cloud-auto').textContent='Auto-sync: '+(armed&&!conflict?'actief':'inactief')}
const rev=remote?' · versie '+(remote.revision||0):'';let t=!connected?'Offline · '+(admin?'wijzigingen lokaal':'laatst ontvangen stand'):!remoteReady?'Wacht op cloudstand':!admin?(remote?'LIVE · '+(typeof remote.updated==='number'?new Date(remote.updated).toLocaleTimeString('nl-NL'):'tijdbevestiging onderweg'):'Wacht op publicatie'):!user?'Online · log in':conflict?'Conflict · maak back-ups en kies juiste stand':busy?'Synchroniseren…':problem||(!armed?'Bevestig eerste synchronisatie':equalPayload(remote?.payload,payload())?'Alles opgeslagen · '+(typeof remote.updated==='number'?new Date(remote.updated).toLocaleTimeString('nl-NL'):'tijdbevestiging onderweg'):'Wijzigingen wachten');status(t+rev)}
function schedule(ms=100){clearTimeout(timer);timer=setTimeout(publish,ms)}
async function reconcile(){if(!admin||!user||!connected||!remoteReady||busy||armed||conflict||checking)return;checking=true;const seen=remote;try{const marker=JSON.parse(localStorage.getItem(key)||'null');const match=seen&&marker&&marker.hash===await fingerprint(seen.payload);if(!same(seen,remote)||!user||!connected)return;if(seen&&(equalPayload(seen.payload,payload())||match)){base=seen;armed=true;problem='';schedule()}else if(seen){conflict=true}}catch(e){problem='Synchronisatiecontrole: '+e.message}finally{checking=false;display();if(!same(seen,remote))reconcile()}}
async function publish(){if(!admin||!user||!connected||!remoteReady||!armed||busy||conflict)return;const data=payload();if(equalPayload(remote?.payload,data)&&same(remote,base)){problem='';display();return}if(data.length>4500000){problem='Stand te groot · download lokale back-up';display();return}busy=true;problem='';display();try{const expected=base;
const result=await runTransaction(target,current=>{
  if(!same(current,expected))return undefined;
  return {updated:serverTimestamp(),revision:revision(current)+1,payload:data};
},{applyLocally:false});
const actual=result.snapshot.val();
if(!equalPayload(actual?.payload,data)){
  // An empty transaction cache or a metadata-only change is not a content conflict.
  if(same(actual,expected)||(!actual&&expected&&same(remote,expected))){throw Error('Transactie nog niet bevestigd')}
  conflict=true;armed=false;return;
}
// Acknowledge content before awaiting any asynchronous local bookkeeping.
base=actual;retry=0;problem='';
if(remote&&revision(remote)>revision(actual)&&!same(remote,actual)){conflict=true;armed=false}
else if(!remote||revision(remote)<revision(actual)||!same(remote,actual)||typeof remote.updated!=='number')remote=actual;
await remember(actual);
}catch(e){problem='Opslagfout · opnieuw proberen: '+e.message;retry++;}finally{busy=false;display();if(armed&&!conflict&&(problem||!equalPayload(payload(),data)))schedule(Math.min(30000,500*2**Math.min(retry,6)))}}
function download(d){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(JSON.parse(d.payload).state,null,2)],{type:'application/json'}));a.download='Nobleo-online-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
if(admin){q('cloud-login').onsubmit=async e=>{e.preventDefault();try{await signInWithEmailAndPassword(auth,e.target.elements[0].value,e.target.elements[1].value);e.target.reset()}catch(e){status('Inlogfout: '+e.message)}};q('cloud-logout').onclick=async()=>{armed=false;try{await signOut(auth)}catch(e){status(e.message)}};q('cloud-download').onclick=()=>download(remote);q('cloud-publish').onclick=()=>{if(!armed||conflict){if(remote&&!equalPayload(remote.payload,payload())&&!confirm('Online en lokaal verschillen. Maak eerst beide back-ups. Wil je de lokale stand bewust publiceren?'))return;base=remote;armed=true;conflict=false}problem='';publish()};window.addEventListener('nobleo-change',()=>{problem='';display();schedule()});onAuthStateChanged(auth,u=>{user=u;armed=false;conflict=false;problem='';display();reconcile()})}
else{q('viewer-full').hidden=!location.pathname.endsWith('/tv.html');q('viewer-full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().catch(()=>{})}
onValue(ref(db,'.info/connected'),v=>{connected=v.val()===true;display();if(connected){if(armed)schedule();else reconcile()}});
onValue(target,v=>{const next=v.val();if(next&&remote&&revision(next)<revision(remote))return;remote=next;remoteReady=true;if(admin){if(armed&&!busy&&!same(base,next)){if(equalPayload(next?.payload,payload())){base=next;remember(next)}else{armed=false;conflict=true}}display();reconcile()}else{try{if(next&&!window.nobleoReceive(JSON.parse(next.payload)))throw Error('Onbekend gegevensformaat');display()}catch(e){status('Gegevensfout: '+e.message)}}},e=>{remoteReady=false;display();status('Leesfout: '+e.message)});
// Also detect changes if an existing UI action did not dispatch the save event.
if(admin)setInterval(()=>{if(armed&&!busy&&!conflict&&connected&&remoteReady&&!equalPayload(remote?.payload,payload())&&!retry)schedule()},1000);

let pollClosing=false;
function desiredPoll(state){if(!state||!Array.isArray(state.players)||!Array.isArray(state.matches))return null;const candidates=Object.fromEntries(state.players.map(p=>[p.id,true]));const group=state.matches.filter(m=>m.phase==='G');const race=Number(state.config?.groupRace)||1;const done=group.length>0&&group.every(m=>m.a&&m.b&&Number.isInteger(m.aScore)&&Number.isInteger(m.bScore)&&Math.min(m.aScore,m.bScore)>=0&&Math.min(m.aScore,m.bScore)<race&&Math.max(m.aScore,m.bScore)===race);return {open:!done&&Object.keys(candidates).length>0,candidates}}
async function maybeSyncPoll(){if(!admin||!auth.currentUser||!connected||!pollReady||!remoteReady||pollClosing||!remote)return;let desired;try{desired=desiredPoll(JSON.parse(remote.payload).state)}catch{return}if(!desired)return;const current=window.poolPoll?.control||{};if(current.open===desired.open&&JSON.stringify(canonical(current.candidates||{}))===JSON.stringify(canonical(desired.candidates)))return;pollClosing=true;try{await update(ref(db,'poll/control'),desired);q('cloud-poll').textContent=desired.open?'Stemming automatisch geopend':'Stemming gesloten'}catch(e){q('cloud-poll').textContent='Stemming synchroniseren mislukt: '+e.message}finally{pollClosing=false}}
if(admin)setInterval(maybeSyncPoll,1000);
