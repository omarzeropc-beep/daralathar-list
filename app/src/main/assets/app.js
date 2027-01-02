'use strict';
// مفيش أي بيانات أو باسوردات هنا: كل حاجة في Firebase ومحمية بقواعد firestore.rules
const KEY='AIzaSyCg70E-DiDRBrlBHZUNXhg202KoqB8s67g', PROJECT='daralathar-list-85b09';
const OWNER='omar@daralathar.list';
const AUTH='https://identitytoolkit.googleapis.com/v1/accounts:';
const DB=`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/`;
const LS={all:'قائمة كل الكتب',fair:'قائمة معرض الكتاب'};
const LV=[[1,'قطاعي فقط'],[2,'قطاعي وجملة'],[3,'كل الأسعار'],[4,'تحكم كامل']];
const HEAD=['كود الصنف','اسم الصنف','العدد داخل الطرد','سعر جملة','خصم %','سعر قطاعى','آخر سعر شراء','مكان الكتاب على الرف','مكان آخر على الرف','التصنيف','الناشر','المؤلف','المحقق / الشارح','رقم الإيداع','الترقيم الدولي'];
const BASE=[0,1,2,4,5,7,8,9,10,11,12,13,14], CHUNK=1500;
const $=id=>document.getElementById(id);
const {who,mg,up,up2,out,cb,cp,tb,q,cl,mic,n,l,lg,us,pin,pw,see,er,owner,ad,ab,sh,bx,file}=Object.fromEntries(
  'who mg up up2 out cb cp tb q cl mic n l lg us pin pw see er owner ad ab sh bx file'.split(' ').map(i=>[i,$(i)]));

let version, token='', me=null, dir=[], cur='all', D=[], K=[], G=[], shown=0, all=false, session=0;

const clean=s=>String(s).replace(/[٠-٩]/g,c=>c.charCodeAt(0)-1632).replace(/[۰-۹]/g,c=>c.charCodeAt(0)-1776).replace(/[\s\u200e\u200f]/g,'').toLowerCase();
// Firebase بيرفض أقل من 6 حروف، فالقصير بيتكمل
const secret=p=>{const c=clean(p);return c.length<6?c+'#daralathar':c};
const store={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}}};

async function call(url,method,body,auth=true){
  let r,j;
  const stop=new AbortController(), timer=setTimeout(()=>stop.abort(),method==='PATCH'?90000:12000);
  try{
    r=await fetch(url,{method,signal:stop.signal,headers:{'Content-Type':'application/json',...(auth&&token?{Authorization:'Bearer '+token}:{})},body:body&&JSON.stringify(body)});
    j=await r.json().catch(e=>{if(stop.signal.aborted)throw e;return {}});
  }catch(e){const err=new Error('مفيش اتصال بالإنترنت');err.offline=true;throw err}
  finally{clearTimeout(timer)}
  if(!r.ok){const err=new Error((j.error&&j.error.message)||('خطأ '+r.status));err.status=r.status;throw err}
  return j;
}
const enc=v=>Array.isArray(v)?{arrayValue:{values:v.map(enc)}}:typeof v==='number'?{integerValue:String(v)}:typeof v==='object'?{mapValue:{fields:fields(v)}}:{stringValue:String(v)};
const fields=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,enc(v)]));
const dec=v=>'stringValue'in v?v.stringValue:'integerValue'in v?+v.integerValue:'arrayValue'in v?(v.arrayValue.values||[]).map(dec):'mapValue'in v?obj(v.mapValue.fields):null;
const obj=f=>Object.fromEntries(Object.entries(f||{}).map(([k,v])=>[k,dec(v)]));
async function getDoc(path){try{return obj((await call(DB+path,'GET')).fields)}catch(e){if(e.status===404)return null;throw e}}
const setDoc=(path,data)=>call(DB+path,'PATCH',{fields:fields(data)});
const delDoc=path=>call(DB+path,'DELETE');

const signIn=(email,password)=>call(AUTH+'signInWithPassword?key='+KEY,'POST',{email,password,returnSecureToken:true},false);
const signUp=(email,password)=>call(AUTH+'signUp?key='+KEY,'POST',{email,password,returnSecureToken:true},false);
const newEmail=()=>'u'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)+'@daralathar.list';

/* ---------- الدخول من غير نت ---------- */
// بعد أول دخول بالنت بنحفظ على الموبايل بصمة للباسورد (مش الباسورد نفسه) وصلاحية صاحبه
const OFFLINE_DAYS=30;
const saved=()=>{try{return JSON.parse(store.get('offline'))||{}}catch(e){return {}}};
const forget=id=>{const s=saved();delete s[id];store.set('offline',JSON.stringify(s))};
async function print(password,salt){
  const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(clean(password)),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:150000},k,256);
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}
async function remember(p,password){
  const s=saved(), salt=String(Math.random()).slice(2)+Date.now();
  s[p.id]={n:p.n,r:p.r,l:p.l,salt,h:await print(password,salt),at:Date.now()};
  store.set('offline',JSON.stringify(s));
}
const matches=async(id,password)=>{const u=saved()[id];return !!u&&u.h===await print(password,u.salt)};
async function offlineLogin(id,password){
  const u=saved()[id];
  if(!u)throw new Error('أول دخول ليك على الموبايل ده لازم يكون بالنت');
  if(Date.now()-u.at>OFFLINE_DAYS*864e5)throw new Error('بقالك '+OFFLINE_DAYS+' يوم من غير نت، ادخل مرة والنت شغال');
  if(!await matches(id,password))throw new Error('الباسورد غلط');
  return {id,n:u.n,r:u.r,l:u.l,offline:true};
}

/* ---------- البصمة ---------- */
const bioReady=()=>!!(window.Native&&Native.bioAvailable&&Native.bioAvailable());
const bioIndex=()=>bioReady()?dir.findIndex(u=>u.id===Native.bioUser()):-1;
function bioUI(){
  const ok=bioReady(), i=bioIndex();
  $('bio').hidden=i<0;if(i>=0)$('bio').textContent='👆 دخول بالبصمة: '+dir[i].n;
  $('bioRow').hidden=!ok;$('bioOn').checked=ok&&store.get('bioOff')!=='1';
}
const bioDrop=id=>{if(window.Native&&Native.bioClear&&Native.bioUser()===id)Native.bioClear()};
function bioOffer(id,password){
  if(!bioReady())return;
  if(!$('bioOn').checked){store.set('bioOff','1');return}
  store.set('bioOff',null);
  if(Native.bioUser()!==id)Native.bioSave(id,password);
}
window.onBioSaved=ok=>{if(!ok)store.set('bioOff','1')};
window.onBio=async password=>{
  const i=bioIndex();
  if(password===null||i<0||me){if(!me)bioUI();return}
  const id=dir[i].id;us.value=i;pw.value=password;
  await login(dir[i].e,true);
  if(!me&&er.textContent==='الباسورد غلط'){bioDrop(id);bioUI();er.textContent='الباسورد اتغير، اكتب الجديد'}
};
$('bio').onclick=()=>Native.bioLogin();

/* ---------- البقاء داخل التطبيق ---------- */
// طالما التطبيق في الخلفية أقل من 5 دقايق يفتح على طول، وبعدها يطلب الباسورد أو البصمة
const GRACE=5*60000;
let rtoken='';
const session_={get:()=>{try{return JSON.parse(store.get('session'))}catch(e){return null}},set:v=>store.set('session',v&&JSON.stringify(v))};
const hiddenSince=()=>{const s=me&&session_.get();return s&&s.id===me.id?s.at:0};
const keepSession=hiddenAt=>{if(me)session_.set({id:me.id,email:me.email,rt:rtoken,at:hiddenAt})};
document.addEventListener('visibilitychange',()=>{
  if(!me)return;
  if(document.visibilityState==='hidden'){keepSession(hiddenSince()||Date.now());return}
  const s=session_.get();
  if(s&&s.at&&Date.now()-s.at>GRACE){asked=false;out.onclick()}else{keepSession(0);gate();recheck()}
});
// الإيقاف بيوصل للتطبيق المفتوح خلال دقايق
setInterval(()=>{if(me&&document.visibilityState!=='hidden'){gate();recheck()}},3*60000);
function restore(){
  const s=session_.get(), u=s&&saved()[s.id];
  if(!u||!s.at||Date.now()-s.at>GRACE){session_.set(null);return}
  asked=true;rtoken=s.rt||'';session_.set({...s,at:0});
  const user={id:s.id,n:u.n,r:u.r,l:u.l,offline:true,email:s.email};
  pin.checked=!!store.get('pin');enter(user);openList();
  if(rtoken)resume(user);
}
// فتح من جديد من غير باسورد: نجدد الدخول على Firebase ونتأكد إن الحساب لسه شغال
async function resume(user){
  try{
    let r,j;
    try{
      r=await fetch('https://securetoken.googleapis.com/v1/token?key='+KEY,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',refresh_token:rtoken}),signal:AbortSignal.timeout?AbortSignal.timeout(12000):undefined});
      j=await r.json();
    }catch(e){const err=new Error('offline');err.offline=true;throw err}
    if(!r.ok){const err=new Error('expired');err.expired=r.status===400;throw err}
    if(me!==user)return;
    token=j.id_token;rtoken=j.refresh_token;
    const p=await getDoc('profiles/'+j.user_id);
    if(me!==user)return;
    if(!p)return kick(user.id,'الحساب ده اتلغى أو الباسورد اتغير');
    const all_=saved();if(all_[p.id]){Object.assign(all_[p.id],{n:p.n,r:p.r,l:p.l,at:Date.now()});store.set('offline',JSON.stringify(all_))}
    await check({...p,uid:j.user_id});
    if(me!==user)return;
    const changed=p.r!==user.r||String(p.l)!==String(user.l);
    if(changed)sh.className='';
    enter({...p,uid:j.user_id,email:user.email});
    await refresh(changed);
  }catch(e){
    if(me!==user)return;
    if(e.expired){out.onclick();er.textContent='ادخل بالباسورد من تاني'}
    else who.textContent='👤 '+me.n+' (من غير نت)';
  }
}

/* ---------- الدخول ---------- */
let asked=false;
// أول ما التطبيق يفتح نطلب البصمة على طول، مرة واحدة
function autoBio(){if(!asked&&!me&&bioIndex()>=0){asked=true;Native.bioLogin()}}
function showNames(){
  const keep=(dir[us.value]||{}).id||store.get('pin');
  us.innerHTML=dir.map((u,i)=>`<option value="${i}">${esc(u.n)}</option>`).join('');
  const i=dir.findIndex(u=>u.id===keep);if(i>=0)us.value=i;
  pin.checked=!!store.get('pin');owner.hidden=dir.length>0;
}
async function loadDir(){
  er.textContent='';
  try{dir=JSON.parse(store.get('names'))||[]}catch(e){dir=[]}
  showNames();owner.hidden=true;bioUI();
  autoBio();
  try{
    const d=await getDoc('public/users'), fresh=((d&&d.users)||[]).map(({id,n,e})=>({id,n,e}));
    if(me)return;
    const keep=(dir[us.value]||{}).id;dir=fresh;store.set('names',JSON.stringify(dir));
    us.innerHTML='';showNames();
    const i=dir.findIndex(u=>u.id===keep);if(i>=0)us.value=i;
    bioUI();autoBio();
  }catch(e){if(!me){showNames();if(!dir.length)er.textContent=e.message}}
}
// الدخول من المحفوظ فوري، وبعدين بنتأكد من النت في الخلفية
function enter(user){
  me=user;store.set('pin',pin.checked?me.id:null);keepSession(hiddenSince());
  pw.value='';er.textContent='';who.textContent='👤 '+me.n;mg.hidden=me.offline||me.r<4;lg.hidden=true;
  const mine=myLists();if(!mine.includes(cur))cur=mine[0];tabs();gate();
}
async function verify(email,password){
  const a=await signIn(email,secret(password));
  token=a.idToken;rtoken=a.refreshToken;
  let p=await getDoc('profiles/'+a.localId);
  if(email===OWNER){
    if(!p){p={id:'owner',n:'عمر سليمان',r:4,l:Object.keys(LS)};await setDoc('profiles/'+a.localId,p)}
    if(!dir.length){dir=[{id:'owner',n:p.n,e:OWNER,uid:a.localId,r:4,l:p.l}];await saveDir()}
  }
  return p&&{...p,uid:a.localId,email};
}
const wrongPassword=e=>/INVALID_LOGIN|INVALID_PASSWORD|EMAIL_NOT_FOUND/.test(e.message);
function kick(id,message){forget(id);bioDrop(id);out.onclick();er.textContent=message}
async function sync(user,email,password){
  try{
    const p=await verify(email,password);
    if(me!==user)return;
    if(!p)return kick(user.id,'الحساب ده اتلغى');
    await remember(p,password);await check(p);
    if(me!==user)return;
    const changed=p.r!==user.r||String(p.l)!==String(user.l);
    if(changed)sh.className='';
    enter(p);
    await refresh(changed);
  }catch(e){
    if(me!==user)return;
    if(wrongPassword(e))kick(user.id,'الباسورد اتغير، ادخل بالجديد');
    else if(e.offline)who.textContent='👤 '+me.n+' (من غير نت)';
  }
}
// بعد التأكد: لو القائمة اتغيرت على السيرفر نعرض الجديد
async function refresh(changed){
  const user=me, shownV=version;
  const snap=await snapshot(cur,level()).catch(()=>null);
  if(me!==user)return;
  if(changed||(snap&&snap.v)!==shownV)await openList();
  prefetch(myLists().filter(x=>x!==cur));
}
async function login(email,byFinger){
  const password=pw.value;
  if(!email){er.textContent='مفيش مستخدمين لسه، المدير يدخل الأول';return}
  if(!clean(password)){er.textContent='اكتب الباسورد';return}
  if($('go').disabled)return;
  $('go').disabled=true;er.textContent='جارٍ الدخول...';rtoken='';
  const chosen=email===OWNER?'owner':(dir.find(u=>u.e===email)||{}).id;
  try{
    const u=saved()[chosen];
    if(u&&Date.now()-u.at<=OFFLINE_DAYS*864e5&&await matches(chosen,password)){
      const user={id:chosen,n:u.n,r:u.r,l:u.l,offline:true,email};
      enter(user);if(!byFinger)bioOffer(user.id,password);await openList();
      sync(user,email,password);
      return;
    }
    let p;
    try{
      p=await verify(email,password);
      if(!p){forget(chosen);bioDrop(chosen);throw new Error('الحساب ده اتلغى')}
      await remember(p,password);await check(p);
    }catch(e){
      if(!e.offline)throw e;
      await offlineLogin(chosen,password);throw e;
    }
    enter(p);if(!byFinger)bioOffer(p.id,password);await openList();
    prefetch(myLists().filter(x=>x!==cur));
  }catch(e){
    token='';me=null;
    er.textContent=wrongPassword(e)?'الباسورد غلط':/TOO_MANY/.test(e.message)?'محاولات كتير، استنى شوية':e.message;
  }finally{$('go').disabled=false}
}
$('go').onclick=()=>login(dir[us.value]&&dir[us.value].e);
pw.onkeydown=e=>{if(e.key==='Enter')$('go').onclick()};
owner.onclick=()=>login(OWNER);
see.onchange=()=>pw.type=see.checked?'text':'password';
out.onclick=()=>{session_.set(null);rtoken='';clearTimeout(typing);shownList='';session++;token='';me=null;D=[];K=[];G=[];q.value='';sh.className='';bx.innerHTML='';l.innerHTML='';ad.hidden=true;lg.hidden=false;gate();loadDir()};
const update=()=>window.Native?Native.update():alert('التحديث بيشتغل من التطبيق بس');
up.onclick=up2.onclick=update;

/* ---------- القوائم ---------- */
const myLists=()=>me.r>3?Object.keys(LS):((me.l&&me.l.length)?me.l:['all']);
function tabs(){tb.innerHTML=myLists().map(i=>`<button data-l="${i}" class="${i===cur?'on':''}">${LS[i]}</button>`).join('')}
tb.onclick=e=>{const b=e.target.closest('[data-l]');if(b){cur=b.dataset.l;q.value='';all=false;tabs();openList()}};

// كاش على الموبايل عشان القائمة ما تتنزلش كل مرة. كل صلاحية بتقرأ الأجزاء المسموحة بس
const idb=()=>new Promise((ok,no)=>{const r=indexedDB.open('list',1);r.onupgradeneeded=()=>r.result.createObjectStore('c');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const mem={};
async function cache(key,val){if(val===undefined){if(mem[key])return mem[key]}else mem[key]=val;try{const db=await idb();return await new Promise(ok=>{const s=db.transaction('c',val===undefined?'readonly':'readwrite').objectStore('c');const r=val===undefined?s.get(key):s.put(val,key);r.onsuccess=()=>{if(val===undefined&&r.result)mem[key]=r.result;ok(r.result)};r.onerror=()=>ok()})}catch(e){}}
// نسخة محفوظة لكل مستوى أسعار، عشان اللي يشوف القطاعي ميتحمّلش له غيره
async function snapshot(list,level){
  const key=list+'@'+level, hit=await cache(key);
  if(me&&me.offline){if(hit)return hit;const e=new Error('القائمة دي لسه متنزلتش على الموبايل، افتحها مرة والنت شغال');throw e}
  let meta;
  // v2: مكان القوائم الجديد اللي النسخ القديمة ما تعرفوش. info القديم لحد ما المدير ينقل
  let pre='v2_';
  try{meta=await getDoc(`lists/${list}/meta/v2`);if(!meta){pre='';meta=await getDoc(`lists/${list}/meta/info`)}}catch(e){if(e.offline&&hit)return hit;throw e}
  if(!meta){await cache(key,null);return null}
  if(hit&&hit.v===meta.v)return hit;
  const part=async name=>(await Promise.all(Array.from({length:meta.chunks},(_,i)=>getDoc(`lists/${list}/${name}/${pre}${i}`)))).flatMap(c=>JSON.parse(c.d));
  try{
    const [base,whole,buy]=await Promise.all([part('base'),level>1?part('whole'):null,level>2?part('buy'):null]);
    const snap={v:meta.v,base,whole,buy};await cache(key,snap);return snap;
  }catch(e){if(e.offline&&hit)return hit;throw e}
}
const level=()=>Math.min(me.r,3);
async function prefetch(lists){for(const x of lists){if(!me||!state().ok)return;await snapshot(x,level()).catch(()=>{})}}
const breathe=()=>new Promise(ok=>setTimeout(ok));
let shownList='';
async function openList(){
  if(!state().ok)return;
  const s=++session, list=cur, same=shownList===list+'@'+level()&&D.length;
  if(!same){D=[];K=[];cb.textContent=cp.textContent='';l.innerHTML='';n.textContent='جارٍ تحميل القائمة...'}
  try{
    const snap=await snapshot(list,level());
    if(s!==session)return;
    version=snap&&snap.v;
    if(!snap){D=[];K=[];shownList='';n.textContent='';l.innerHTML=`<div class="card home"><h2>${LS[list]}</h2><p>القائمة لسه ما اتضافتش.</p></div>`;return}
    const {base:rows,whole,buy}=snap, data=[], keys=[];
    for(let i=0;i<rows.length;i++){
      const r=Array(15).fill('');BASE.forEach((col,k)=>r[col]=rows[i][k]);if(whole)r[3]=whole[i];if(buy)r[6]=buy[i];
      data.push(r);
      keys.push([norm(r[1]),norm([r[1],r[11],r[12],r[10],r[9],r[0]].join(' ')),norm(base(r[1]))]);
      if(i%1000===999){await breathe();if(s!==session)return}
    }
    D=data;K=keys;shownList=list+'@'+level();
    cb.textContent=num(D.length)+' كتاب';cp.textContent=num(new Set(D.map(r=>r[10]).filter(Boolean)).size)+' ناشر';
    go();
  }catch(e){if(s===session){D=[];K=[];shownList='';n.textContent='';l.innerHTML=`<div class="card home"><p>تعذر تحميل القائمة: ${esc(e.message)}</p></div>`}}
}

/* ---------- البحث والعرض ---------- */
const norm=s=>String(s).replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[٠-٩]/g,c=>c.charCodeAt(0)-1632).toLowerCase().replace(/\s+/g,' ').trim();
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const val=x=>x===''||x===undefined?'—':esc(x), num=x=>x.toLocaleString('en');
const base=s=>String(s).replace(/\s+-\s+دار.*$/,'');
const line=(k,v)=>v===''?'':`<div><i>${k}:</i> ${esc(v)}</div>`;
const shelf=r=>[r[7],r[8]].filter(x=>x!=='').map(esc).join(' • ');
const ed=(i,k)=>{const r=D[i],who=line('المؤلف',r[11])+line('المحقق',r[12]),p=val(r[5]);return `<div class="ed" data-i="${i}"><div class="inf">${k||r[10]!==''?`<div class="top">${k?`<span class="no">${k}</span>`:''}${r[10]===''?'':`<div class="pub">🏛 ${esc(r[10])}</div>`}</div>`:''}${who?`<div class="who">${who}</div>`:''}<div class="meta">${shelf(r)?`<div class="rack">📍 الرف <b>${shelf(r)}</b></div>`:''}<div class="code">كود <b>${esc(r[0])}</b></div></div>${r[9]===''?'':`<div class="cat">التصنيف: ${esc(r[9])}</div>`}</div><div class="pr${p.length>4?' long':''}"><span>قطاعي</span><b>${p}</b><small>جنيه</small></div></div>`};
function more(){
  const p=G.slice(shown,shown+30);shown+=p.length;const old=$('mr');if(old)old.remove();
  l.insertAdjacentHTML('beforeend',p.map(g=>`<article class="card"><div class="th"><h3>${esc(base(D[g[0]][1]))}</h3>${g.length>1?`<span class="badge">${g.length===2?'إصداران':g.length+(g.length<11?' إصدارات':' إصدار')}</span>`:''}</div>${g.map((i,k)=>ed(i,g.length>1?k+1:0)).join('')}</article>`).join('')+(shown<G.length?'<button class="gold" id="mr">عرض المزيد</button>':''));
}
function go(){
  const v=norm(q.value),w=v.split(' ');cl.style.display=v?'block':'none';
  if(!D.length)return;
  l.innerHTML='';shown=0;
  if(!v&&!all){n.textContent='';l.innerHTML=`<div class="card home"><h2>${num(D.length)} كتاب في القائمة</h2><p>اكتب أو قول اسم الكتاب وهنطلّعلك سعر القطاعي وكل إصداراته.</p><h4>جرّب تبحث عن:</h4><div class="chips">${['الأدب المفرد','بلوغ المرام','رياض الصالحين','قصص الأنبياء','شرح العقيدة الطحاوية','صحيح البخاري'].map(x=>`<button>${x}</button>`).join('')}</div><button class="gold" id="al">تصفّح كل الكتب</button></div>`;return}
  const h=[];D.forEach((r,i)=>{if(!v||w.every(x=>K[i][1].includes(x)))h.push([!v?0:String(r[0])===v?0:K[i][0].startsWith(v)?1:K[i][0].includes(v)?2:3,i])});h.sort((a,b)=>a[0]-b[0]);
  const m=new Map;for(const [,i] of h){const t=K[i][2];m.has(t)?m.get(t).push(i):m.set(t,[i])}G=[...m.values()];
  n.textContent=h.length?`لقينا ${num(h.length)} كتاب في ${num(G.length)} عنوان`:'مفيش كتاب بالاسم ده';more();
}
const EYE='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>';
let openAt=-1;
function openCard(i){
  openAt=i;const r=D[i], fresh=sh.className!=='on';
  const order=q.value||all?G.flat():[i], at=order.indexOf(i);
  bx.innerHTML=`<div class="grab"></div><div class="hint">${at+1} من ${order.length} • اسحب لفوق للكتاب اللي بعده، ولتحت للإغلاق</div><h2>${esc(r[1])}</h2>${r[10]===''?'':`<div class="pub">🏛 ${esc(r[10])}</div>`}${line('المؤلف',r[11])}<div class="ps"><div>قطاعي<b>${val(r[5])}</b></div>${me.r>1?`<div class="w">جملة<b>${val(r[3])}</b></div>`:''}${me.r>2?`<button class="buy" aria-pressed="false" data-v="${val(r[6])}"><span>شراء ${EYE}</span><b>•••</b></button>`:''}</div><div class="tb">${[0,4,2,7,8,9,12,13,14].filter(j=>r[j]!=='').map(j=>`<div class="f">${HEAD[j]}<b>${val(r[j])}</b></div>`).join('')}</div><button class="x">إغلاق</button>`;
  sh.className='on';bx.scrollTop=0;
  if(fresh)arrive('100%',280);
}
// البطاقة بتتحرك مع الصباع: لتحت تقفل، ولفوق الكتاب اللي بعده
let drag=null, moving=false;
const slide=(y,ms,fade)=>{bx.style.transition=ms?`transform ${ms}ms cubic-bezier(.22,.8,.3,1),opacity ${ms}ms`:'none';bx.style.transform=y?`translate3d(0,${y},0)`:'';bx.style.opacity=fade?'0':''};
const wait=ms=>new Promise(ok=>setTimeout(ok,ms));
// من مكان معين لمكانها الطبيعي بحركة ناعمة
function arrive(from,ms){slide(from,0);void bx.offsetHeight;slide('',ms)}
bx.addEventListener('touchstart',e=>{const p=e.touches[0];drag=e.touches.length===1&&!moving?{y:p.clientY,x:p.clientX,from:null,d:0,trail:[[e.timeStamp,p.clientY]]}:null},{passive:true});
bx.addEventListener('touchmove',e=>{
  if(!drag)return;
  const p=e.touches[0], dy=p.clientY-drag.y;
  drag.trail.push([e.timeStamp,p.clientY]);if(drag.trail.length>5)drag.trail.shift();
  if(drag.from===null){
    if(Math.abs(dy)<4||Math.abs(p.clientX-drag.x)>Math.abs(dy))return;
    const top=bx.scrollTop<=0, end=bx.scrollTop+bx.clientHeight>=bx.scrollHeight-2;
    if(!(dy>0&&top||dy<0&&end))return;
    drag.from=p.clientY-Math.sign(dy)*4;
  }
  drag.d=p.clientY-drag.from;if(e.cancelable)e.preventDefault();slide(drag.d+'px',0);
},{passive:false});
async function release(e){
  if(!drag)return;const {d,trail}=drag, engaged=drag.from!==null;drag=null;
  if(!engaged)return;
  const [t0,y0]=trail[0], speed=(trail[trail.length-1][1]-y0)/Math.max(1,e.timeStamp-t0);
  const cancelled=e.type==='touchcancel';
  if(!cancelled&&(d>110||d>25&&speed>.45)){moving=true;slide('100%',200);await wait(200);sh.className='';slide('',0);moving=false}
  else if(!cancelled&&(d<-80||d<-20&&speed<-.45))nextCard();
  else slide('',220);
}
bx.addEventListener('touchend',release);
bx.addEventListener('touchcancel',release);
async function nextCard(){
  const order=q.value||all?G.flat():[], next=order[order.indexOf(openAt)+1];
  if(next===undefined){const h=bx.querySelector('.hint');if(h)h.textContent='ده آخر كتاب في النتايج';slide('',260);return}
  moving=true;slide('-45%',140,true);await wait(140);
  openCard(next);arrive('35%',260);moving=false;
}

/* ---------- الألوان ---------- */
const THEMES=[['green','#0A4A33','أخضر دار الآثار'],['navy','#14315c','كحلي'],['wine','#5c1a2e','عنابي'],['night','#0c1a17','ليلي'],['teal','#0f5560','فيروزي'],['blue','#0b4f8a','أزرق'],['purple','#43276b','بنفسجي'],['rose','#86204f','وردي غامق'],['brown','#553620','بني'],['black','#161616','أسود وذهبي']];
function setTheme(name){
  const t=THEMES.find(x=>x[0]===name)||THEMES[0];
  document.documentElement.dataset.theme=t[0];store.set('theme',t[0]);
  $('dots').innerHTML=THEMES.map(([k,c,label])=>`<button style="background:${c}" data-t="${k}" class="${k===t[0]?'on':''}" aria-label="${label}"></button>`).join('');
  if(window.Native&&Native.bars)Native.bars(t[1]);
}
$('dots').onclick=e=>{const b=e.target.closest('[data-t]');if(b)setTheme(b.dataset.t)};
$('thm').onclick=()=>{
  const d=document.createElement('div');d.id='pal';
  const draw=()=>d.innerHTML=`<div><h3>اختار لون التطبيق</h3><div class="sws">${THEMES.map(([k,c,n])=>`<button data-t="${k}" class="${k===document.documentElement.dataset.theme?'on':''}"><i style="background:${c}"></i>${n}</button>`).join('')}</div><button class="gold">تم</button></div>`;
  d.onclick=e=>{const b=e.target.closest('[data-t]');if(b){setTheme(b.dataset.t);draw()}else if(e.target===d||e.target.closest('.gold'))d.remove()};
  draw();document.body.appendChild(d);
};
setTheme(store.get('theme'));

const setQ=v=>{clearTimeout(typing);q.value=v;all=false;go()};
let typing;
q.oninput=()=>{all=false;cl.style.display=q.value?'block':'none';clearTimeout(typing);typing=setTimeout(go,220)};
// الكيبورد بيغطي نص الشاشة: نطلّع خانة البحث لفوق عشان النتايج تبان
q.onfocus=()=>setTimeout(()=>q.closest('.s').scrollIntoView({block:'start',behavior:'smooth'}),300);
cl.onclick=()=>{setQ('');q.focus()};
l.onclick=e=>{const t=e.target,c=t.closest('.ed');if(c){q.blur();openCard(+c.dataset.i)}else if(t.id==='mr')more();else if(t.id==='al'){all=true;go()}else if(t.closest('.chips button'))setQ(t.textContent)};
sh.onclick=e=>{
  const y=e.target.closest('.buy');
  if(y){const on=y.getAttribute('aria-pressed')!=='true';y.setAttribute('aria-pressed',on);y.querySelector('b').innerHTML=on?y.dataset.v:'•••';return}
  if(e.target===sh||e.target.className==='x')sh.className='';
};
window.onVoice=t=>setQ(String(t).replace(/[.؟!]+$/,''));
mic.onclick=()=>window.Native?Native.voice():alert('الصوت بيشتغل من التطبيق بس');
window.onBack=()=>{if(!$('lock').hidden)return false;if(sh.className){sh.className='';return true}if(!ad.hidden){ad.hidden=true;return true}return false};

/* ---------- التحكم ---------- */
const saveDir=async()=>{
  await setDoc('private/users',{users:dir.map(({id,n,e,uid,r,l})=>({id,n,e,uid,r,l}))});
  const names=dir.map(({id,n,e})=>({id,n,e}));
  await setDoc('public/users',{users:names});store.set('names',JSON.stringify(names));
};
const row=u=>{const boss=u.id==='owner';return `<div class="u" data-id="${esc(u.id||'')}"><input class="fi" data-k="n" value="${esc(u.n)}" placeholder="الاسم" ${boss?'readonly':''}>
<label>🔑 تغيير الباسورد<input class="fi" data-k="p" dir="ltr" autocomplete="off" autocapitalize="off" placeholder="اكتب الباسورد الجديد"></label>
<select data-k="r" ${boss?'disabled':''}>${LV.filter(([v])=>boss?v===4:v<4).map(([v,t])=>`<option value="${v}" ${v===u.r?'selected':''}>${t}</option>`).join('')}</select>
<span class="lt">القوائم اللي تظهر له:</span>${Object.entries(LS).map(([k,t])=>`<label class="chk"><input type="checkbox" data-c="${k}" ${(u.l||[]).includes(k)?'checked':''} ${boss?'disabled':''}> ${t}</label>`).join('')}
${boss||!u.id?'':'<button class="ghost" data-del>حذف المستخدم</button>'}</div>`};
function admin(msg=''){
  ab.innerHTML=`<h2>التحكم</h2><div class="msg" id="msg">${esc(msg)}</div>
<button class="gold" id="subs">📱 الاشتراكات والموبايلات</button>
<button class="ghost" id="force">⬆️ إلزام الكل بآخر نسخة</button>
<button class="ghost" data-up="all">📤 رفع ملف Excel: قائمة كل الكتب</button>
<button class="ghost" data-up="fair">📤 رفع ملف Excel: قائمة المعرض</button>
<button class="ghost" id="imp">👥 استيراد ملف المستخدمين</button>
<h2 style="margin-top:14px">المستخدمين</h2>${dir.map(row).join('')}
<button class="x" id="add">+ مستخدم جديد</button><button class="gold" id="sv">حفظ</button><button class="x" id="bk">رجوع</button>`;
  ad.hidden=false;
}
const say=t=>{const m=$('msg');if(m){m.textContent=t;m.scrollIntoView({block:'nearest'})}};
mg.onclick=async()=>{try{const d=await getDoc('private/users');dir=(d&&d.users)||[];admin()}catch(e){alert(e.message)}};

// إنشاء أو تعديل مستخدم. تغيير باسورد شخص تاني = حساب جديد وإلغاء القديم
async function saveUser(old,u,password){
  if(old&&old.id==='owner'){
    if(password){const a=await call(AUTH+'update?key='+KEY,'POST',{idToken:token,password:secret(password),returnSecureToken:true},false);token=a.idToken;rtoken=a.refreshToken;keepSession(hiddenSince());forget('owner');bioDrop('owner')}
    return old;
  }
  let {uid,e}=old||{};
  if(password){e=newEmail();uid=(await signUp(e,secret(password))).localId}
  const rec={id:old?old.id:uid,n:u.n,e,uid,r:u.r,l:u.l};
  await setDoc('profiles/'+uid,{id:rec.id,n:rec.n,r:rec.r,l:rec.l});
  if(old&&old.uid!==uid)await delDoc('profiles/'+old.uid);
  return rec;
}
// بيحفظ الدليل بعد كل مستخدم عشان لو النت قطع ما يضيعش حساب
async function saveAll(items){
  for(const {old,u,password} of items){
    const rec=await saveUser(old,u,password);
    const i=dir.findIndex(x=>x.id===rec.id);i<0?dir.push(rec):dir[i]=rec;
    await saveDir();
  }
}
function formItems(){
  return [...ab.querySelectorAll('.u')].map(d=>{
    const f=k=>d.querySelector(`[data-k=${k}]`).value.trim(), old=dir.find(x=>x.id===d.dataset.id);
    const u={n:f('n'),r:+f('r'),l:[...d.querySelectorAll('[data-c]:checked')].map(c=>c.dataset.c)}, password=f('p');
    const same=old&&!password&&old.n===u.n&&old.r===u.r&&String(old.l)===String(u.l);
    return same?null:{old,u,password};
  }).filter(Boolean);
}
let upTarget='';
ab.onchange=e=>{if(e.target.dataset.sub==='date')subsClick(e)};
$('lock').onclick=lockClick;
ab.onclick=async e=>{
  const t=e.target;
  if(t.closest('[data-sub]'))return subsClick(e);
  if(t.id==='force')return forceUpdate();
  if(t.id==='subs'){try{await loadSubs()}catch(err){say(err.status===403?'انشر قواعد Firebase الجديدة الأول':err.message)}return}
  if(t.id==='bk'){ad.hidden=true;return}
  if(t.id==='add'){t.insertAdjacentHTML('beforebegin',row({n:'',r:1,l:['all']}));return}
  if(t.dataset.up){upTarget=t.dataset.up;file.accept='';file.value='';file.click();return}
  if(t.id==='imp'){upTarget='users';file.value='';file.click();return}
  try{
    if(t.dataset.del!==undefined){
      const u=dir.find(x=>x.id===t.closest('.u').dataset.id);
      if(!confirm('حذف '+u.n+'؟'))return;
      await delDoc('profiles/'+u.uid);dir=dir.filter(x=>x!==u);await saveDir();admin('✓ اتحذف');
    }
    if(t.id==='sv'){
      const items=formItems();
      if(items.some(i=>!i.u.n||(!i.old&&!i.password)))return say('اكتب الاسم والباسورد لكل مستخدم جديد');
      if(items.some(i=>!i.u.l.length&&!(i.old&&i.old.id==='owner')))return say('اختار قائمة واحدة على الأقل لكل مستخدم');
      t.disabled=true;say('جارٍ الحفظ...');await saveAll(items);admin('✓ اتحفظ');
    }
  }catch(err){t.disabled=false;say('حصلت مشكلة: '+err.message)}
};

/* ---------- رفع القوائم ---------- */
function readSheet(buf){
  const wb=XLSX.read(buf,{type:'array'});
  const rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:''});
  const hi=rows.findIndex(r=>r.some(c=>norm(c)===norm('كود الصنف')));
  if(hi<0)throw new Error('مش لاقي عمود "كود الصنف" في الملف');
  const head=rows[hi].map(c=>norm(c));
  const names=[...HEAD];names[8]=['مكان اهر','مكان آخر على الرف','مكان اخر'];
  const at=names.map(h=>head.findIndex(c=>[].concat(h).some(x=>c===norm(x))));
  const missing=[0,1,3,5,6].filter(i=>at[i]<0).map(i=>HEAD[i]);
  if(missing.length)throw new Error('أعمدة ناقصة: '+missing.join('، '));
  const cell=v=>typeof v==='number'?Math.round(v*100)/100:String(v).trim();
  return rows.slice(hi+1).filter(r=>String(r[at[0]]).trim()!=='').map(r=>at.map(i=>i<0?'':cell(r[i])));
}
async function upload(list,rows){
  const chunks=Math.ceil(rows.length/CHUNK), v=Date.now();
  const parts={base:r=>BASE.map(c=>r[c]),whole:r=>r[3],buy:r=>r[6]};
  for(const [name,pick] of Object.entries(parts))
    for(let i=0;i<chunks;i++){
      say(`جارٍ الرفع... ${name} ${i+1}/${chunks}`);
      await setDoc(`lists/${list}/${name}/v2_${i}`,{d:JSON.stringify(rows.slice(i*CHUNK,(i+1)*CHUNK).map(pick))});
    }
  await setDoc(`lists/${list}/meta/v2`,{chunks,v,count:rows.length});
  await delDoc(`lists/${list}/meta/info`);
}
// مرة واحدة: ننقل القوائم للمكان الجديد ونمسح القديم، فالنسخ القديمة ما تشوفش القايمة
let migrating=false;
async function migrate(){
  if(migrating)return;migrating=true;
  try{
    let moved=0;
    for(const list of Object.keys(LS)){
      const meta=await getDoc(`lists/${list}/meta/info`);if(!meta)continue;
      const olds=[];for(const name of ['base','whole','buy'])for(let i=0;i<meta.chunks;i++)olds.push([name,i]);
      if(!await getDoc(`lists/${list}/meta/v2`)){
        for(const [name,i] of olds){
          const r=await call(DB+`lists/${list}/${name}/${i}`,'GET');
          await call(DB+`lists/${list}/${name}/v2_${i}`,'PATCH',{fields:r.fields});
        }
        await setDoc(`lists/${list}/meta/v2`,meta);
      }
      await delDoc(`lists/${list}/meta/info`);moved++;
      for(const [name,i] of olds)await delDoc(`lists/${list}/${name}/${i}`).catch(()=>{});
    }
    if(moved)alert('✓ القوائم اتنقلت للمكان الجديد. النسخ القديمة من التطبيق مش هتشوفها.');
  }catch(e){} // لو النت قطع بيكمل المرة الجاية
  finally{migrating=false}
}

file.onchange=async()=>{
  const f=file.files[0];if(!f)return;
  try{
    if(upTarget==='users'){
      const wanted=JSON.parse(await f.text()).users;
      say('جارٍ إنشاء المستخدمين...');
      await saveAll(wanted.filter(w=>!dir.some(d=>d.n===w.n)).map(w=>({old:null,u:{n:w.n,r:w.r,l:w.l},password:w.p})));
      admin('✓ اتضاف المستخدمين');
    }else{
      say('جارٍ قراءة الملف...');
      const rows=readSheet(await f.arrayBuffer());
      if(!confirm(`الملف فيه ${rows.length} صنف. يتحط مكان ${LS[upTarget]}؟`))return say('');
      await upload(upTarget,rows);say(`✓ اترفع ${num(rows.length)} صنف`);
      if(upTarget===cur)openList();
    }
  }catch(err){say('حصلت مشكلة: '+err.message)}
};

if(window.Native&&Native.version)$('ver').textContent='الإصدار '+Native.version();
restore();
loadDir();
