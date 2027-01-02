'use strict';
// الاشتراك: كل موبايل ليه مدة بيحددها المدير. الملف ده بيتحمّل قبل app.js وبيستخدم دواله وقت التشغيل بس
const DAY=864e5, FOREVER=4102444800000;
// رقم النسخة: 2.2 تبقى 202 (صفر = متصفح، ما بنلزموش)
const appVer=()=>{try{const [a,b]=String(Native.version()).split('.').map(Number);return a*100+(b||0)||0}catch(e){return 0}};
const lic=()=>{try{return JSON.parse(store.get('lic'))}catch(e){return null}};
const saveLic=x=>store.set('lic',JSON.stringify(x));

function phone(){
  try{if(window.Native&&Native.device)return JSON.parse(Native.device())}catch(e){}
  let id=store.get('devid');
  if(!id){id='web'+Math.random().toString(36).slice(2,12);store.set('devid',id)}
  return {id,name:'متصفح',model:''};
}
// بيعدّل الخانات المكتوبة بس، فالمستخدم ما يقدرش يمس مدة الاشتراك
const patch=(path,data)=>call(DB+path+'?'+Object.keys(data).map(k=>'updateMask.fieldPaths='+k).join('&'),'PATCH',{fields:fields(data)});

// الحالة من المحفوظ على الموبايل، فبتشتغل من غير نت
function state(){
  const x=lic();
  if(!me||me.r>3||!x)return {ok:true};
  if(appVer()&&x.minVer>appVer())return {ok:false,why:'old'};
  if(!x.on)return {ok:true};
  if(Date.now()<x.seen-6e5)return {ok:false,why:'clock'};
  if(Date.now()>x.seen){x.seen=Date.now();saveLic(x)}
  const now=x.srv+Math.max(0,x.seen-x.at);
  if(x.blocked)return {ok:false,why:'blocked'};
  const end=x.until||x.graceUntil||0;
  if(now>=end)return {ok:false,why:x.until?'ended':'pending'};
  if(now-x.srv>x.offlineDays*DAY)return {ok:false,why:'offline'};
  const left=Math.ceil((end-now)/DAY);
  return {ok:true,warn:left<=x.warnDays?left:0};
}
// بيسجّل الموبايل ويجيب مدته وقت ما يكون فيه نت
async function check(user){
  if(!user||!user.uid)return;
  if(user.r>3){migrate();return}
  try{
    const s=await getDoc('settings/access'), d=phone();
    const r=await patch('devices/'+d.id,{id:d.id,name:d.name,model:d.model,user:user.n,uid:user.uid,seen:Date.now()});
    const minVer=s&&s.minVer||0;
    if(!s||!s.on){saveLic({on:0,minVer});return}
    const f=obj(r.fields), srv=Date.parse(r.updateTime)||Date.now();
    saveLic({on:1,minVer,until:f.until||0,blocked:f.blocked||0,graceUntil:s.graceUntil||0,warnDays:s.warnDays||7,offlineDays:Math.min(s.offlineDays||7,7),srv,at:Date.now(),seen:Date.now()});
  }catch(e){return e.status} // من غير نت أو القواعد لسه ما اتنشرتش: نفضل على آخر حالة محفوظة
}

const days=d=>d===1?'يوم واحد':d===2?'يومين':d<11?d+' أيام':d+' يوم';
const WHY={
  old:['⬆️','لازم تحدّث التطبيق','النسخة دي قديمة. اضغط «تحديث التطبيق» وبعدها «حاول تاني».'],
  blocked:['⛔','اشتراكك متوقف','كلّم عمر عشان يشغّله.'],
  ended:['⌛','اشتراكك انتهى','كلّم عمر للتجديد.'],
  pending:['📱','الموبايل ده مستني الموافقة','ابعت لعمر اسم الموبايل عشان يفعّله.'],
  offline:['📶','افتح النت مرة','بقالك كتير من غير نت. شغّل النت واضغط «حاول تاني».'],
  clock:['🕒','تاريخ الموبايل مش مظبوط','ظبط التاريخ وشغّل النت واضغط «حاول تاني».']
};
let locked=false;
async function wipe(){
  Object.keys(mem).forEach(k=>delete mem[k]);
  try{const db=await idb();db.transaction('c','readwrite').objectStore('c').clear()}catch(e){}
}
// بتقفل التطبيق أو تفتحه حسب الحالة، وبتظهر تنبيه قرب الانتهاء
function gate(){
  const s=state(), box=$('lock');
  $('warn').hidden=!me||!s.warn;
  if(s.warn)$('warn').textContent='⏳ فاضل '+days(s.warn)+' على اشتراكك، جدّد اشتراكك';
  if(!me||s.ok){
    box.hidden=true;
    if(locked){locked=false;if(me)openList()}
    return;
  }
  const [icon,title,text]=WHY[s.why];
  locked=true;session++;shownList='';D=[];K=[];G=[];l.innerHTML='';n.textContent='';sh.className='';bx.innerHTML='';ad.hidden=true;
  if(s.why==='blocked'||s.why==='ended')wipe();
  box.innerHTML=`<div class="box"><div class="ic">${icon}</div><h2>${title}</h2><p>${text}</p><p class="dev">اسم الموبايل: <b>${esc(phone().name)}</b></p><button class="gold" data-a="retry">حاول تاني</button><button class="ghost" data-a="up">تحديث التطبيق</button><button class="x" data-a="out">خروج</button></div>`;
  box.hidden=false;
}
async function recheck(){
  const user=me;if(!user||user.r>3)return;
  if(!token||!user.uid)return;
  // الدخول على Firebase بيخلص بعد ساعة: نجدده عشان الإيقاف يوصل
  if(await check(user)===401&&rtoken&&me===user)await resume(user);
  if(me)gate();
}
async function lockClick(e){
  const a=e.target.dataset.a;
  if(a==='out')out.onclick();
  else if(a==='up')update();
  else if(a==='retry'){
    const user=me;e.target.disabled=true;e.target.textContent='جارٍ التأكد...';
    if(rtoken)await resume(user);else if(user.uid&&token)await check(user);else{out.onclick();er.textContent='ادخل تاني والنت شغال';return}
    if(me)gate();
  }
}

/* ---------- شاشة الاشتراكات عند المدير ---------- */
let subs=null;
const TERMS=[[1,'شهر'],[2,'شهرين'],[3,'3 شهور'],[12,'سنة']];
const addMonths=(t,m)=>{const d=new Date(t);d.setMonth(d.getMonth()+m);return d.getTime()};
const date=t=>new Date(t).toLocaleDateString('ar-EG',{day:'numeric',month:'long',year:'numeric'});
function devState(d){
  const now=Date.now();
  if(d.blocked)return ['bad','موقوف'];
  if(!d.until)return subs.set.on&&now>=subs.set.graceUntil?['wait','مستني موافقتك']:['wait','جديد'+(subs.set.on?' (في مهلة الأسبوع)':'')];
  if(d.until>=FOREVER)return ['good','شغال دايمًا'];
  if(now>=d.until)return ['bad','انتهى'];
  return ['good','فاضل '+days(Math.ceil((d.until-now)/DAY))+' • لحد '+date(d.until)];
}
async function loadSubs(msg=''){
  const set=await getDoc('settings/access')||{on:0}, r=await call(DB+'devices?pageSize=300','GET');
  const list=(r.documents||[]).map(x=>obj(x.fields)).sort((a,b)=>(!!a.until-!!b.until)||(b.seen||0)-(a.seen||0));
  subs={set:{warnDays:7,offlineDays:7,months:1,graceUntil:0,...set},list};drawSubs(msg);
}
function drawSubs(msg){
  const s=subs.set, num_=(k,t,max)=>`<label>${t}<input class="fi" type="number" min="1" max="${max}" data-s="${k}" value="${s[k]}"></label>`;
  ab.innerHTML=`<h2>الاشتراكات</h2><div class="msg" id="msg">${esc(msg)}</div>
<div class="u">${s.on?'<b>✅ نظام الاشتراك شغال</b>':'<b>نظام الاشتراك مقفول</b><span class="lt">أول ما تشغّله، الموبايلات ليها أسبوع لحد ما توافق عليها.</span><button class="gold" data-sub="on">شغّل نظام الاشتراك</button>'}
${num_('warnDays','التنبيه يبدأ قبل الانتهاء بكام يوم',30)}${num_('offlineDays','أقصى مدة من غير نت (بالأيام، لحد 7)',7)}
<label>مدة الموافقة على موبايل جديد<select data-s="months">${TERMS.map(([m,t])=>`<option value="${m}" ${m===s.months?'selected':''}>${t}</option>`).join('')}</select></label>
<button class="x" data-sub="save">حفظ الإعدادات</button>${s.on?'<button class="ghost" data-sub="off">إيقاف نظام الاشتراك للكل</button>':''}</div>
<h2 style="margin-top:14px">الموبايلات (${subs.list.length})</h2>${subs.list.length?'':'<p class="lt">الموبايل بيظهر هنا أول ما صاحبه يدخل بالنت.</p>'}
${subs.list.map(d=>{const [c,t]=devState(d);return `<div class="u dv" data-id="${esc(d.id)}"><b>📱 ${esc(d.name)}</b><span class="lt">${esc(d.user)}${d.model&&d.model!==d.name?' • '+esc(d.model):''}<br>آخر ظهور: ${date(d.seen)}</span><span class="st ${c}">${t}</span>
${d.until?'':`<button class="gold" data-sub="ok">موافقة (${TERMS.find(x=>x[0]===s.months)[1]})</button>`}
<span class="lt">جدّد:</span><div class="terms">${TERMS.map(([m,t])=>`<button data-sub="add" data-m="${m}">+ ${t}</button>`).join('')}<button data-sub="ever">دايم</button></div>
<label>أو لحد يوم<input class="fi" type="date" data-sub="date"></label>
<button class="ghost" data-sub="${d.blocked?'run':'stop'}">${d.blocked?'▶ تشغيل':'⛔ إيقاف فوري'}</button><button class="ghost" data-sub="del">حذف من القايمة</button></div>`}).join('')}
<button class="x" data-sub="back">رجوع</button>`;
  ad.hidden=false;
}
// أي نسخة أقدم من نسخة المدير الحالية بتتقفل
async function forceUpdate(){
  const v=appVer();
  if(!v){say('الزرار ده بيشتغل من التطبيق بس');return}
  if(!confirm('أي موبايل على نسخة أقدم هيتقفل لحد ما يحدّث. متأكد؟'))return;
  try{await patch('settings/access',{minVer:v});say('✓ أي نسخة أقدم من دي هتتقفل')}
  catch(e){say(e.status===403?'انشر قواعد Firebase الجديدة الأول':e.message)}
}
const readSettings=()=>{
  const v=k=>+ab.querySelector(`[data-s=${k}]`).value, clamp=(x,max,def)=>x>=1?Math.min(Math.round(x),max):def;
  return {minVer:subs.set.minVer||0,on:subs.set.on,graceUntil:subs.set.graceUntil,warnDays:clamp(v('warnDays'),30,7),offlineDays:clamp(v('offlineDays'),7,7),months:v('months')};
};
async function subsClick(e){
  const t=e.target.closest('[data-sub]');if(!t||t.type==='date'&&(e.type!=='change'||!t.value))return;
  const a=t.dataset.sub, card=t.closest('.dv'), d=card&&subs.list.find(x=>x.id===card.dataset.id);
  if(a==='back'){admin();return}
  try{
    if(a==='on'||a==='off'||a==='save'){
      if(a==='off'&&!confirm('كل الموبايلات هتشتغل من غير مدة. متأكد؟'))return;
      const set=readSettings();
      if(a==='on'){set.on=1;set.graceUntil=Date.now()+7*DAY}
      if(a==='off')set.on=0;
      await setDoc('settings/access',set);await loadSubs('✓ اتحفظ');return;
    }
    if(a==='del'){if(!confirm('حذف '+d.name+'؟'))return;await delDoc('devices/'+d.id);await loadSubs('✓ اتحذف');return}
    const from=d.until>Date.now()&&d.until<FOREVER?d.until:Date.now();
    const data=a==='stop'?{blocked:1}:a==='run'?{blocked:0}:{blocked:0,until:
      a==='ever'?FOREVER:a==='date'?new Date(t.value+'T23:59:59').getTime():addMonths(a==='ok'?Date.now():from,a==='ok'?subs.set.months:+t.dataset.m)};
    await patch('devices/'+d.id,data);await loadSubs('✓ '+d.name+': اتحفظ');
  }catch(err){say(err.status===403?'انشر قواعد Firebase الجديدة الأول':err.message)}
}
