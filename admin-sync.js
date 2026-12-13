import {config} from './firebase-config.js';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,signInWithEmailAndPassword,signOut,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getDatabase,ref,set,onValue,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';
const panel=document.createElement('section');panel.style.cssText='position:sticky;top:0;z-index:9999;background:#122338;color:white;padding:12px;display:flex;gap:8px;flex-wrap:wrap;align-items:center';
panel.innerHTML='<form id="cloud-login"><input type="email" placeholder="Admin e-mail" required><input type="password" placeholder="Wachtwoord" required><button>Inloggen</button></form><button id="cloud-publish" disabled>Publiceer lokale stand</button><button id="cloud-logout" disabled>Uitloggen</button><a href="tv.html" target="_blank" style="color:#e4c678">TV</a><a href="live.html" target="_blank" style="color:#e4c678">Live</a><span id="cloud-status">Niet verbonden</span>';
document.body.prepend(panel);const q=id=>document.getElementById(id);let user=null,connected=false,armed=false,revision=0;
try{const app=initializeApp(config),auth=getAuth(app),db=getDatabase(app),target=ref(db,'live');
const status=t=>q('cloud-status').textContent=t;
async function publish(){if(!user||!connected||!armed)return;const n=++revision;try{const payload=JSON.stringify(window.nobleoSnapshot());if(payload.length>500000)throw Error('Stand te groot');status('Synchroniseren...');await set(target,{updated:serverTimestamp(),payload});if(n===revision)status('Live gepubliceerd '+new Date().toLocaleTimeString('nl-NL'));}catch(e){if(n===revision)status('Publicatie mislukt: '+e.message);}}
q('cloud-login').onsubmit=async e=>{e.preventDefault();try{await signInWithEmailAndPassword(auth,e.target.elements[0].value,e.target.elements[1].value);e.target.reset()}catch(e){status(e.message)}};
q('cloud-publish').onclick=()=>{if(confirm('De lokale V14/V15-stand wordt de publieke stand. Doorgaan?')){armed=true;publish()}};
q('cloud-logout').onclick=()=>{armed=false;signOut(auth)};
onAuthStateChanged(auth,u=>{user=u;armed=false;q('cloud-login').hidden=!!u;q('cloud-logout').disabled=!u;q('cloud-publish').disabled=!u||!connected;status(u?'Ingelogd. Publiceer eerst de lokale stand.':'Niet ingelogd')});
onValue(ref(db,'.info/connected'),v=>{connected=v.val()===true;q('cloud-publish').disabled=!user||!connected;if(!connected)status('Offline: wijzigingen blijven lokaal');else if(armed)publish();else status(user?'Verbonden. Publiceer lokale stand.':'Verbonden; log in')});
window.addEventListener('nobleo-change',publish);
}catch(e){q('cloud-status').textContent='Configuratiefout: '+e.message}
