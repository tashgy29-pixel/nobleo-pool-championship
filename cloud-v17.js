import {config} from './firebase-config.js';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,signInWithEmailAndPassword,signOut,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getDatabase,ref,set,onValue,serverTimestamp,update} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';

const pollApp=initializeApp(config);const pollDb=getDatabase(pollApp);const pollAuth=getAuth(pollApp);const pollRef=ref(pollDb,'poll');
let voter=localStorage.getItem('nobleo-voter');if(!voter){voter=crypto.randomUUID();localStorage.setItem('nobleo-voter',voter)}window.poolVoter=voter;
let pollReady=false;onValue(pollRef,snap=>{window.poolPoll=snap.val()||{};pollReady=true;window.poolRefresh()},e=>alert('Stemgegevens niet beschikbaar: '+e.message));
window.poolVote=async pick=>{try{if(!pollReady||!pick)throw Error('Kies een speler');await set(ref(pollDb,'poll/votes/'+voter),pick);alert('Stem opgeslagen')}catch(e){alert('Stem niet opgeslagen: '+e.message)}};
window.poolControl=async action=>{try{if(!pollAuth.currentUser||!pollReady)throw Error('Log in en wacht op verbinding');if(action==='reset'){if(!confirm('Alle stemmen wissen en stemming sluiten?'))return;await set(pollRef,{control:{open:false}})}else if(action==='close'){await update(ref(pollDb,'poll/control'),{open:false})}else{const candidates=window.poolCandidates();if(!Object.keys(candidates).length)throw Error('Deel eerst spelers in');await set(ref(pollDb,'poll/control'),{open:true,candidates})}}catch(e){alert(e.message)}};
if(location.pathname.endsWith('/admin.html')){const panel=document.createElement('section');panel.id='cloud-bar';
panel.innerHTML='<form id="cloud-login"><input type="email" placeholder="Admin e-mail" required><input type="password" placeholder="Wachtwoord" required><button>Inloggen</button></form><button id="cloud-publish" disabled>Publiceer lokale stand</button><button id="cloud-logout" disabled>Uitloggen</button><a href="tv.html" target="_blank" style="color:#e4c678">TV</a><a href="live.html" target="_blank" style="color:#e4c678">Live</a><span id="cloud-status">Niet verbonden</span>';
document.body.prepend(panel);const q=id=>document.getElementById(id);let user=null,connected=false,armed=false,revision=0;
try{const app=pollApp,auth=pollAuth,db=pollDb,target=ref(db,'live');
const status=t=>q('cloud-status').textContent=t;
async function publish(){if(!user||!connected||!armed)return;const n=++revision;try{const payload=JSON.stringify(window.nobleoSnapshot());if(payload.length>4500000)throw Error('Stand te groot');status('Synchroniseren...');await set(target,{updated:serverTimestamp(),payload});if(n===revision)status('Live gepubliceerd '+new Date().toLocaleTimeString('nl-NL'));}catch(e){if(n===revision)status('Publicatie mislukt: '+e.message);}}
q('cloud-login').onsubmit=async e=>{e.preventDefault();try{await signInWithEmailAndPassword(auth,e.target.elements[0].value,e.target.elements[1].value);e.target.reset()}catch(e){status(e.message)}};
q('cloud-publish').onclick=()=>{if(confirm('De lokale V14/V15-stand wordt de publieke stand. Doorgaan?')){armed=true;publish()}};
q('cloud-logout').onclick=()=>{armed=false;signOut(auth)};
onAuthStateChanged(auth,u=>{user=u;armed=false;q('cloud-login').hidden=!!u;q('cloud-logout').disabled=!u;q('cloud-publish').disabled=!u||!connected;status(u?'Ingelogd. Publiceer eerst de lokale stand.':'Niet ingelogd')});
onValue(ref(db,'.info/connected'),v=>{connected=v.val()===true;q('cloud-publish').disabled=!user||!connected;if(!connected)status('Offline: wijzigingen blijven lokaal');else if(armed)publish();else status(user?'Verbonden. Publiceer lokale stand.':'Verbonden; log in')});
window.addEventListener('nobleo-change',publish);
}catch(e){q('cloud-status').textContent='Configuratiefout: '+e.message}

}else{const panel=document.createElement('section');panel.id='cloud-bar';panel.innerHTML='<strong>NOBLEO LIVE</strong><span id="viewer-status">Verbinden…</span><button id="viewer-full">Fullscreen</button>';document.body.prepend(panel);const status=t=>document.getElementById('viewer-status').textContent=t;document.getElementById('viewer-full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().catch(()=>{});if(!location.pathname.endsWith('/tv.html'))document.getElementById('viewer-full').hidden=true;
try{const db=pollDb;let connected=false,last='';const update=()=>status(connected?(last||'Verbonden · wacht op publicatie'):'Offline · '+(last||'wacht op verbinding'));onValue(ref(db,'.info/connected'),v=>{connected=v.val()===true;update()});onValue(ref(db,'live'),v=>{try{const d=v.val();if(!d){last='Wacht op publicatie';update();return;}if(!window.nobleoReceive(JSON.parse(d.payload))){last='Wacht op eerste V16-publicatie';update();return;}last='LIVE · '+new Date(d.updated).toLocaleTimeString('nl-NL');update();}catch(e){status('Gegevensfout: '+e.message)}},e=>status('Leesfout: '+e.message));}catch(e){status('Configuratiefout: '+e.message)}
}