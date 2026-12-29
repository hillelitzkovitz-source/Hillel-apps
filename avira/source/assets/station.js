'use strict';
/* ===== עמדת הזמנות: טלפון ייעודי, בונים, מדפסות טרמיות, Business API ===== */
let station={orders:[],autoPrint:false,sound:true,
 printers:{kitchen:{kind:'bt',address:'',name:'',width:80},
           pizza:{kind:'bt',address:'',name:'',width:80}}};
let biz={phoneNumberId:'',wabaId:'',token:'',webhookUrl:'',template:'order_update'};
try{const s=JSON.parse(localStorage.getItem('avira_station'));if(s&&typeof s==='object'){
 station.orders=Array.isArray(s.orders)?s.orders.slice(0,100):[];
 station.autoPrint=!!s.autoPrint;station.sound=s.sound!==false;
 if(s.printers)for(const k of['kitchen','pizza'])if(s.printers[k])station.printers[k]=
  Object.assign(station.printers[k],s.printers[k]);}}catch(e){}
try{const b=JSON.parse(localStorage.getItem('avira_biz'));if(b&&typeof b==='object')biz=Object.assign(biz,b);}catch(e){}
function saveStation(){try{localStorage.setItem('avira_station',JSON.stringify(station));}catch(e){}}
function saveBiz(){try{localStorage.setItem('avira_biz',JSON.stringify(biz));}catch(e){}}
const ST_STATUS={new:'חדש',prep:'בהכנה',ready:'מוכן',out:'יצא למשלוח',done:'הושלם'};
function parseBon(text){
 const num=(text.match(/AV-\d{6}-\d{6}/)||[])[0]||'';
 const total=(text.match(/סה״כ לתשלום:\s*₪?([\d,.]+)/)||[])[1]||'';
 const name=(text.match(/^שם:\s*(.+)$/m)||[])[1]||'';
 const phone=((text.match(/^טלפון:\s*([0-9+\-\s]+)$/m)||[])[1]||'').trim();
 const type=(text.match(/סוג הזמנה:\s*([^\n·]+)/)||[])[1]||'';
 return{num,total,name,phone,type:type.trim()};
}
function addStationOrder(text,source,at){
 text=String(text||'').trim();if(!text)return false;
 const info=parseBon(text);
 if(station.orders.some(o=>o.msg===text||(info.num&&o.num===info.num)))return false;
 const order={id:'o'+Date.now()+Math.floor(Math.random()*999),at:at||Date.now(),
  source:source||'ידני',status:'new',msg:text,num:info.num,total:info.total,
  name:info.name,phone:info.phone,type:info.type};
 station.orders.unshift(order);station.orders=station.orders.slice(0,100);saveStation();
 if(station.sound&&window.AndroidBridge&&AndroidBridge.beep)AndroidBridge.beep();
 toast('הזמנה חדשה בעמדה 🍕 '+(info.num||''));
 if(curScr==='station')renderStation();
 if(station.autoPrint){printOrder(order.id,'kitchen');setTimeout(()=>printOrder(order.id,'pizza'),1500);}
 return true;
}
function pollOrderInbox(){
 try{
  if(window.AndroidBridge&&AndroidBridge.consumeSharedText){
   const shared=AndroidBridge.consumeSharedText();
   if(shared)addStationOrder(shared,'שיתוף לאפליקציה');
  }
  if(window.AndroidBridge&&AndroidBridge.getOrderInbox){
   const q=JSON.parse(AndroidBridge.getOrderInbox()||'[]');
   let added=0;
   q.forEach(item=>{if(addStationOrder(item.text,'וואטסאפ · '+(item.title||''),item.at))added++;
    AndroidBridge.clearOrderInboxItem(item.id);});
   if(added&&curScr==='station')renderStation();
  }
 }catch(e){}
}
window.__onSharedText=function(){pollOrderInbox();if(adminUnlocked){if(curScr!=='station')go('station');}else{window.__pendingStation=true;go('more');toast('התקבלה הזמנה — הכניסו קוד מנהל כדי לפתוח את העמדה');}};
setInterval(()=>{if(curScr==='station'&&!document.hidden)pollOrderInbox();},5000);
function setOrderStatus(id,status){
 const o=station.orders.find(x=>x.id===id);if(!o)return;
 o.status=status;o.statusAt=Date.now();
 if(status==='done')o.doneAt=Date.now();
 saveStation();renderStation();
}
function deleteStationOrder(id){
 if(!confirm('למחוק את ההזמנה מהעמדה?'))return;
 station.orders=station.orders.filter(o=>o.id!==id);saveStation();renderStation();
}
function orderAgeMin(o){return Math.max(0,Math.floor((Date.now()-o.at)/60000));}
function stationDaySummary(){
 const today=new Date().toDateString();
 const todays=station.orders.filter(o=>new Date(o.at).toDateString()===today);
 const revenue=todays.reduce((s,o)=>s+(parseFloat(String(o.total||'').replace(/,/g,''))||0),0);
 const done=todays.filter(o=>o.status==='done').length;
 const late=station.orders.filter(o=>o.status!=='done'&&orderAgeMin(o)>=30).length;
 return '<div class="badges"><span class="badge">היום: '+todays.length+' הזמנות</span>'+
  '<span class="badge">הושלמו: '+done+'</span><span class="badge">סך בונים היום: ₪'+revenue.toLocaleString('he-IL')+'</span>'+
  (late?'<span class="badge" style="background:#fdeceb;color:#b03a2e">⏰ '+late+' ממתינות 30+ דקות</span>':'')+'</div>';
}
function stationCounts(){
 const c={new:0,prep:0,ready:0,out:0};
 station.orders.forEach(o=>{if(c[o.status]!=null)c[o.status]++;});
 return c;
}
function printerCard(which,title){
 const p=station.printers[which];
 return '<div class="card"><h3>'+title+'</h3>'+
 '<label class="f">סוג חיבור</label><select id="prKind-'+which+'" onchange="savePrinter(\''+which+'\')">'+
 '<option value="bt"'+(p.kind==='bt'?' selected':'')+'>בלוטות׳ (ESC/POS)</option>'+
 '<option value="net"'+(p.kind==='net'?' selected':'')+'>רשת Wi-Fi/LAN (פורט 9100)</option></select>'+
 (p.kind==='bt'
  ?'<label class="f">מדפסת מזווגת</label><div class="row"><select id="prAddr-'+which+'" onchange="savePrinter(\''+which+'\')">'+
   '<option value="">בחרו מדפסת…</option>'+
   (p.address?'<option value="'+esc(p.address)+'" selected>'+esc(p.name||p.address)+'</option>':'')+
   '</select><button class="btn small ghost" style="flex:0 0 auto" onclick="refreshPrinters(\''+which+'\')">רענן רשימה</button></div>'+
   '<p class="note">קודם זוגו את המדפסת בהגדרות הבלוטות׳ של הטלפון, ואז רעננו כאן.</p>'
  :'<label class="f">כתובת IP של המדפסת</label><input id="prAddr-'+which+'" dir="ltr" placeholder="192.168.1.50" value="'+esc(p.address)+'" onchange="savePrinter(\''+which+'\')">')+
 '<label class="f">רוחב נייר</label><select id="prWidth-'+which+'" onchange="savePrinter(\''+which+'\')">'+
 '<option value="80"'+(p.width===80?' selected':'')+'>80 מ״מ</option>'+
 '<option value="58"'+(p.width===58?' selected':'')+'>58 מ״מ</option></select>'+
 '<div class="row" style="margin-top:10px"><button class="btn small" onclick="testPrint(\''+which+'\')">בדיקת הדפסה</button></div>'+
 '<p class="note" id="prStatus-'+which+'"></p></div>';
}
function savePrinter(which){
 const p=station.printers[which];
 p.kind=$('#prKind-'+which).value;
 const addrEl=$('#prAddr-'+which);
 if(addrEl){p.address=addrEl.value.trim();
  if(p.kind==='bt'&&addrEl.selectedIndex>=0)p.name=addrEl.options[addrEl.selectedIndex].text;}
 p.width=+$('#prWidth-'+which).value||80;
 saveStation();
 if(curScr==='station')renderStation();
}
function refreshPrinters(which){
 if(!window.AndroidBridge||!AndroidBridge.listBluetoothPrinters){toast('זמין באפליקציית האנדרואיד');return;}
 if(AndroidBridge.hasBluetoothPermission&&!AndroidBridge.hasBluetoothPermission()){
  AndroidBridge.requestBluetoothPermission();
  toast('אשרו הרשאת בלוטות׳ ולחצו שוב רענן');return;}
 let list=[];try{list=JSON.parse(AndroidBridge.listBluetoothPrinters()||'[]');}catch(e){}
 const sel=$('#prAddr-'+which);if(!sel)return;
 const cur=station.printers[which].address;
 sel.innerHTML='<option value="">בחרו מדפסת…</option>'+list.map(d=>
  '<option value="'+esc(d.address)+'"'+(d.address===cur?' selected':'')+'>'+esc(d.name)+'</option>').join('');
 toast(list.length?('נמצאו '+list.length+' מכשירים מזווגים'):'לא נמצאו מכשירים מזווגים — זוגו בהגדרות הטלפון');
}
const printCallbacks={};
window.__printResult=function(id,ok,msg){
 const cb=printCallbacks[id];delete printCallbacks[id];
 if(cb)cb(ok,msg);
};
function bonCanvas(msg,widthDots){
 const lines=String(msg).replace(/\*/g,'').split('\n');
 const W=widthDots,pad=18;
 const cv=document.createElement('canvas');const ctx=cv.getContext('2d');
 const wrapped=[];
 lines.forEach((ln,i)=>{
  const bold=i===0||ln.includes('סה״כ')||ln.includes('בון הזמנה');
  ctx.font=(bold?'bold ':'')+(i===0?40:29)+'px sans-serif';
  if(!ln.trim()){wrapped.push({t:'',bold,h:16});return;}
  let cur='';
  ln.split(' ').forEach(word=>{
   const test=cur?cur+' '+word:word;
   if(ctx.measureText(test).width>W-pad*2&&cur){wrapped.push({t:cur,bold,h:38});cur=word;}
   else cur=test;});
  if(cur)wrapped.push({t:cur,bold,h:38});
 });
 const H=210+wrapped.reduce((s,l)=>s+l.h,0)+50;
 cv.width=W;cv.height=H;
 ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);
 return new Promise(resolve=>{
  const draw=()=>{
   ctx.fillStyle='#000';ctx.textAlign='right';ctx.direction='rtl';
   let y=215;
   wrapped.forEach((l,i)=>{
    ctx.font=(l.bold?'bold ':'')+(i===0?40:29)+'px sans-serif';
    if(l.t)ctx.fillText(l.t,W-pad,y);
    y+=l.h;});
   resolve(cv);
  };
  const img=new Image();
  img.onload=()=>{ctx.drawImage(img,W/2-85,10,170,170);draw();};
  img.onerror=draw;
  img.src='img/logo.png';
 });
}
async function printTextBon(msg,which,label){
 const p=station.printers[which];
 const statusEl=$('#prStatus-'+which);
 const setStatus=t=>{if(statusEl)statusEl.textContent=t;};
 if(!p.address){toast('בחרו קודם מדפסת ל'+label);setStatus('לא נבחרה מדפסת');return false;}
 if(!window.AndroidBridge||!AndroidBridge.printSavedBon){toast('הדפסה זמינה באפליקציית האנדרואיד');return false;}
 if(p.kind==='bt'&&AndroidBridge.hasBluetoothPermission&&!AndroidBridge.hasBluetoothPermission()){
  AndroidBridge.requestBluetoothPermission();toast('אשרו בלוטות׳ ונסו שוב');return false;}
 setStatus('מדפיס ל'+label+'…');
 const cv=await bonCanvas(msg,p.width===58?384:576);
 const data=cv.toDataURL('image/png').split(',')[1];
 const fname='bon-'+which+'.png';
 AndroidBridge.beginFile(fname);
 for(let i=0;i<data.length;i+=60000)AndroidBridge.appendFileChunk(fname,data.slice(i,i+60000));
 return new Promise(resolve=>{
  const id='p'+Date.now()+Math.floor(Math.random()*9999);
  printCallbacks[id]=(ok,err)=>{
   setStatus(ok?('הודפס ✓ '+new Date().toLocaleTimeString('he-IL')):('ההדפסה נכשלה: '+err));
   toast(ok?('הבון הודפס ב'+label+' ✓'):('הדפסה נכשלה: '+err));
   resolve(ok);};
  AndroidBridge.printSavedBon(fname,p.kind,p.address,p.width,id);
  setTimeout(()=>{if(printCallbacks[id]){delete printCallbacks[id];
   setStatus('אין תשובה מהמדפסת — בדקו שהיא דולקת ומחוברת');resolve(false);}},20000);
 });
}
function printOrder(id,which){
 const o=station.orders.find(x=>x.id===id);if(!o)return;
 printTextBon(o.msg,which,which==='kitchen'?'מטבח':'עמדת פיצה');
}
async function printOrderBoth(id){
 await printOrder(id,'kitchen');
 setTimeout(()=>printOrder(id,'pizza'),1200);
}
function testPrint(which){
 savePrinterSilent(which);
 printTextBon('🍕 אווירא · צפת\nבדיקת הדפסה — '+(which==='kitchen'?'מטבח':'עמדת פיצה')+
  '\n━━━━━━━━━━━━━━━━\n• 1 × מרגריטה · 30 ס״מ\n  ₪57\nתוספות: פרמזן\n'+
  '━━━━━━━━━━━━━━━━\nסה״כ לתשלום: ₪57\nשם: בדיקה\nטלפון: 050-0000000\nתודה שהזמנתם מאווירא 🍕',
  which,which==='kitchen'?'מטבח':'עמדת פיצה');
}
function savePrinterSilent(which){
 const p=station.printers[which];
 const k=$('#prKind-'+which),a=$('#prAddr-'+which),w=$('#prWidth-'+which);
 if(k)p.kind=k.value;if(a)p.address=a.value.trim();if(w)p.width=+w.value||80;
 saveStation();
}
function pasteOrder(){
 const t=$('#pasteOrder').value.trim();
 if(!t){toast('הדביקו קודם את טקסט ההזמנה');return;}
 if(addStationOrder(t,'הדבקה')){$('#pasteOrder').value='';renderStation();}
 else toast('ההזמנה הזו כבר בעמדה');
}
function openNotifAccess(){
 if(window.AndroidBridge&&AndroidBridge.openNotificationAccessSettings)
  AndroidBridge.openNotificationAccessSettings();
 else toast('זמין באפליקציית האנדרואיד');
}
function saveBizFromForm(){
 biz.phoneNumberId=$('#bizPhoneId').value.trim();
 biz.wabaId=$('#bizWabaId').value.trim();
 biz.token=$('#bizToken').value.trim();
 biz.webhookUrl=$('#bizWebhook').value.trim();
 biz.template=$('#bizTemplate').value.trim()||'order_update';
 saveBiz();toast('הגדרות Business API נשמרו במכשיר זה בלבד ✓');
}
async function testBizConnection(){
 saveBizFromForm();
 const el=$('#bizStatus');
 if(!biz.phoneNumberId||!biz.token){el.textContent='מלאו Phone Number ID וטוקן כדי לבדוק חיבור.';return;}
 el.textContent='בודק חיבור ל־Meta…';
 try{
  const r=await fetchTimeout('https://graph.facebook.com/v22.0/'+encodeURIComponent(biz.phoneNumberId)+
   '?fields=display_phone_number,verified_name',
   {headers:{Authorization:'Bearer '+biz.token}},12000);
  const j=await r.json();
  if(r.ok)el.innerHTML='מחובר ✓ מספר: <b dir="ltr">'+esc(j.display_phone_number||'')+'</b> · שם מאומת: '+esc(j.verified_name||'—');
  else el.textContent='החיבור נכשל: '+((j.error&&j.error.message)||('HTTP '+r.status));
 }catch(e){el.textContent='הבדיקה נכשלה: '+e.message;}
}
function renderStation(){
 const el=$('#scr-station');if(!el)return;
 pollOrderInbox();
 if(window.AndroidBridge&&AndroidBridge.setKeepScreenOn)AndroidBridge.setKeepScreenOn(true);
 const c=stationCounts();
 const notifOk=window.AndroidBridge&&AndroidBridge.isNotificationAccessEnabled
  ?AndroidBridge.isNotificationAccessEnabled():false;
 const active=station.orders.filter(o=>o.status!=='done').slice().sort((a,b)=>a.at-b.at);
 const done=station.orders.filter(o=>o.status==='done').slice(0,5);
 const orderCard=o=>'<div class="card" style="border:2px solid '+(o.status==='new'?'#c0392b':'#e5d9c5')+'">'+
  '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">'+
  '<b style="font-size:19px">'+esc(o.num||'הזמנה')+'</b>'+
  '<span class="badge">'+ST_STATUS[o.status]+'</span></div>'+
  '<p class="note">'+new Date(o.at).toLocaleString('he-IL')+' · לפני '+orderAgeMin(o)+' דקות'+(o.status!=='done'&&orderAgeMin(o)>=30?' ⏰':'')+' · '+esc(o.source)+
  (o.type?' · '+esc(o.type):'')+(o.total?' · ₪'+esc(o.total):'')+'</p>'+
  '<pre style="white-space:pre-wrap;font-family:inherit;font-size:16px;line-height:1.55;background:#fffdf7;border:1px dashed #d8c8a8;border-radius:10px;padding:12px;margin:8px 0">'+esc(o.msg.replace(/\*/g,''))+'</pre>'+
  '<div class="row" style="flex-wrap:wrap">'+
  Object.keys(ST_STATUS).filter(s=>s!==o.status).map(s=>
   '<button class="btn small '+(s==='prep'?'tomato':'ghost')+'" onclick="setOrderStatus(\''+o.id+'\',\''+s+'\')">'+ST_STATUS[s]+'</button>').join('')+
  '</div><div class="row" style="margin-top:10px;flex-wrap:wrap">'+
  '<button class="btn small" onclick="printOrder(\''+o.id+'\',\'kitchen\')">🖨️ מטבח</button>'+
  '<button class="btn small" onclick="printOrder(\''+o.id+'\',\'pizza\')">🖨️ פיצה</button>'+
  '<button class="btn small tomato" onclick="printOrderBoth(\''+o.id+'\')">🖨️ הדפס לשניהם</button>'+
  (o.phone?'<button class="btn small ghost" onclick="openUrl(\'tel:'+esc(o.phone.replace(/[^0-9+]/g,''))+'\')">☎ לקוח</button>'+
   '' :'')+
  '<button class="btn small ghost" onclick="deleteStationOrder(\''+o.id+'\')">מחק</button></div></div>';
 el.innerHTML='<h2 class="sec" style="margin-top:4px">🧾 עמדת הזמנות</h2>'+
 '<p class="note">לטלפון ייעודי במסעדה: ההזמנות מגיעות לכאן, העובדים לא נוגעים בטלפונים שלהם, והבון מודפס במטבח ובעמדת הפיצה.</p>'+
 stationDaySummary()+
 '<div class="badges"><span class="badge">🔴 חדשות: '+c.new+'</span><span class="badge">👨‍🍳 בהכנה: '+c.prep+
 '</span><span class="badge">✅ מוכנות: '+c.ready+'</span><span class="badge">🛵 במשלוח: '+c.out+'</span></div>'+
 '<div class="card"><h3>קליטת הזמנות מוואטסאפ</h3>'+
 '<p class="note">בטלפון הייעודי: אשרו פעם אחת גישה להתראות, והאפליקציה תזהה הודעת בון אווירא בוואטסאפ ותכניס אותה לעמדה עם צליל. בלי הרשאה אין קריאה אוטומטית מוואטסאפ רגיל. אפשר גם לשתף הודעת הזמנה לאפליקציה או להדביק כאן.</p>'+
 '<p class="note"><b>מצב גישה להתראות: '+(notifOk?'פעילה ✓':'לא פעילה')+'</b></p>'+
 '<div class="row"><button class="btn small" onclick="openNotifAccess()">פתח הגדרת גישה להתראות</button>'+
 '<button class="btn small ghost" onclick="pollOrderInbox();renderStation()">בדוק הזמנות חדשות</button></div>'+
 '<label class="f">הדבקת הזמנה ידנית</label><textarea id="pasteOrder" placeholder="הדביקו כאן בון הזמנה מוואטסאפ"></textarea>'+
 '<button class="btn small" style="margin-top:8px" onclick="pasteOrder()">הוסף לעמדה</button>'+
 '<label class="f" style="margin-top:14px"><input type="checkbox" style="width:auto" '+(station.autoPrint?'checked':'')+
 ' onchange="station.autoPrint=this.checked;saveStation()"> הדפסה אוטומטית למטבח ולפיצה כשנכנסת הזמנה</label>'+
 '<label class="f"><input type="checkbox" style="width:auto" '+(station.sound?'checked':'')+
 ' onchange="station.sound=this.checked;saveStation()"> צליל התראה בהזמנה חדשה</label></div>'+
 (active.length?active.map(orderCard).join('')
  :'<div class="empty"><div class="big">🧾</div><p>אין הזמנות פעילות כרגע</p></div>')+
 printerCard('kitchen','🖨️ מדפסת מטבח')+
 printerCard('pizza','🖨️ מדפסת עמדת פיצה')+
 '<div class="card"><h3>💬 WhatsApp Business API — אוטומטי מלא</h3>'+
 '<p class="note">הדרך הרשמית להזמנות אוטומטיות בלי לחיצת שליחה של הלקוח ובלי מאזין התראות. נדרש: חשבון Meta Business ואימות עסק, מספר טלפון עסקי ייעודי שלא פעיל בוואטסאפ רגיל/ביזנס באפליקציה, אמצעי תשלום ל־Meta, תבניות הודעה מאושרות לעדכוני הזמנה, ושרת עם webhook ב־HTTPS שמקבל הזמנות ומעביר לעמדה ולהדפסה. אפשר ישירות מול Cloud API של Meta או דרך ספק ישראלי שנותן תיבת הודעות ותמיכה בתשלום נוסף.</p>'+
 '<p class="note"><b>עלויות Meta לישראל (נבדק 21.12.2026):</b> הודעות נכנסות חינם. תשובות שירות בחלון 24 שעות: 1,000 ראשונות בחודש למספר חינם, אחר כך $0.0053 להודעה. תבנית שירות/עדכון הזמנה $0.0053, תבנית שיווקית $0.0353. ספק/פלטפורמה, אם לוקחים, בתשלום נפרד. לא נרשמתם ולא שולם כלום מהאפליקציה.</p>'+
 '<label class="f">Phone Number ID</label><input id="bizPhoneId" dir="ltr" value="'+esc(biz.phoneNumberId)+'" placeholder="מ־Meta for Developers">'+
 '<label class="f">WhatsApp Business Account ID</label><input id="bizWabaId" dir="ltr" value="'+esc(biz.wabaId)+'">'+
 '<label class="f">טוקן גישה (נשמר במכשיר זה בלבד, עדיף בשרת המסעדה)</label><input id="bizToken" dir="ltr" type="password" value="'+esc(biz.token)+'" placeholder="לא מוטמע באפליקציה">'+
 '<label class="f">כתובת Webhook של שרת המסעדה</label><input id="bizWebhook" dir="ltr" value="'+esc(biz.webhookUrl)+'" placeholder="https://…">'+
 '<label class="f">שם תבנית עדכון הזמנה מאושרת</label><input id="bizTemplate" dir="ltr" value="'+esc(biz.template)+'">'+
 '<div class="row" style="margin-top:10px"><button class="btn small" onclick="saveBizFromForm()">שמור הגדרות</button>'+
 '<button class="btn small ghost" onclick="testBizConnection()">בדיקת חיבור ל־Meta</button></div>'+
 '<p class="note" id="bizStatus"></p>'+
 '<p class="note">צעדים: 1) פותחים Meta Business ומאמתים את העסק. 2) מחברים מספר ייעודי ל־WhatsApp Business Platform ומוסיפים תשלום. 3) מאשרים תבנית עדכון הזמנה בעברית. 4) מרימים שרת webhook קטן שמקבל הזמנה, שולח אישור ללקוח ומעביר בון לעמדה. 5) מזינים כאן את הפרטים ובודקים חיבור.</p></div>'+
 (done.length?'<h2 class="sec">הושלמו לאחרונה</h2>'+done.map(orderCard).join(''):'');
 updateCartFab();
}
pollOrderInbox();

/* ===== סגירת הזמנות על ידי מנהל + מצב מרוחק ===== */
let closure={closed:false,deliveryClosed:false,pickupClosed:false,
 message:'ההזמנות סגורות כרגע עקב עומס / נגמר המלאי. נשמח לקבל אתכם בהמשך!',
 reopenAt:'',updatedAt:0,githubToken:'',soldOut:[],promo:{active:false,title:'מבצע היום',text:'',button:'להזמנה מהתפריט',from:'',until:'',updatedAt:0}};
try{const c=JSON.parse(localStorage.getItem('avira_closure'));
 if(c&&typeof c==='object')closure=Object.assign(closure,c);}catch(e){}
function saveClosure(){try{localStorage.setItem('avira_closure',JSON.stringify(closure));}catch(e){}}
const STATUS_URL='https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/avira/status.json';
async function fetchRemoteClosure(){
 try{
  const r=await fetchTimeout(STATUS_URL+'?t='+Date.now(),{cache:'no-store'},8000);
  if(!r.ok)return;
  const s=await r.json();
  if(s&&typeof s==='object'&&(+s.updatedAt||0)>(+closure.updatedAt||0)){
   const keepToken=closure.githubToken;
   closure=Object.assign(closure,s);closure.githubToken=keepToken;
   if(!Array.isArray(closure.soldOut))closure.soldOut=[];
   if(!closure.promo||typeof closure.promo!=='object')closure.promo={active:false,title:'',text:'',button:'',from:'',until:'',updatedAt:0};
   applyRemoteMenuState();saveClosure();
   if(curScr==='home')renderHome();if(curScr==='cart')renderCart();if(curScr==='menu')renderMenu();maybeShowPromo();
  }
 }catch(e){}
}

function applyRemoteMenuState(){
  const sold=new Set(closure.soldOut||[]);
  let changed=false;
  state.menu.forEach(it=>{const av=!sold.has(it.id);if(it.available!==av){it.available=av;changed=true;}});
  const before=state.cart.length;
  state.cart=state.cart.filter(l=>{const it=state.menu.find(i=>i.id===l.itemId);return it&&it.available!==false;});
  if(changed||state.cart.length!==before)save();
}
function syncSoldOut(){closure.soldOut=state.menu.filter(i=>i.available===false).map(i=>i.id);
  closure.soldOut=state.menu.filter(i=>i.available===false).map(i=>i.id);
 if($('#promoTitle')){const prev=closure.promo||{};
  closure.promo={active:$('#promoActive').checked,title:$('#promoTitle').value.trim(),
   text:$('#promoText').value.trim(),button:$('#promoButton').value.trim()||'להזמנה מהתפריט',
   from:$('#promoFrom').value,until:$('#promoUntil').value,
   updatedAt:(prev.title!==$('#promoTitle').value.trim()||prev.text!==$('#promoText').value.trim()||prev.active!==$('#promoActive').checked)?Date.now():(prev.updatedAt||Date.now())};}
 closure.updatedAt=Date.now();saveClosure();}
function toggleSoldOut(id){
  const it=state.menu.find(i=>i.id===id);if(!it)return;
  it.available=it.available===false;save();syncSoldOut();renderAdmin();
  toast(it.available?('״'+it.name+'״ חזר לתפריט הלקוחות ✓'):('״'+it.name+'״ נסגר ונעלם מתפריט הלקוחות במכשיר זה. לכולם: ״פרסם מצב לכל הלקוחות״'));
}
function promoLive(){
  const p=closure.promo||{};if(!p.active||!(p.title||p.text))return false;
  const today=new Date().toISOString().slice(0,10);
  if(p.from&&today<p.from)return false;
  if(p.until&&today>p.until)return false;
  return true;
}
function promoBannerHtml(){
  if(!promoLive())return '';
  const p=closure.promo;
  return '<div class="promo-banner" role="button" tabindex="0" onclick="go(\'menu\')"><div><b>'+esc(p.title||'מבצע היום')+'</b>'+
   (p.text?'<span>'+esc(p.text)+'</span>':'')+'</div><span class="promo-cta">'+esc(p.button||'להזמנה')+' ‹</span></div>';
}
window.__promoOpen=false;
function closePromo(){window.__promoOpen=false;const m=$('#modal');if(m){m.classList.add('hidden');$('#modalCard').innerHTML='';}}
function maybeShowPromo(){
  if(!promoLive()||adminUnlocked||curScr!=='home')return;
  const p=closure.promo, key=String(p.updatedAt||closure.updatedAt||'')+'|'+(p.title||'')+'|'+(p.text||'');
  try{if(localStorage.getItem('avira_promo_seen')===key)return;localStorage.setItem('avira_promo_seen',key);}catch(e){}
  window.__promoOpen=true;
  const m=$('#modal');m.classList.remove('hidden');
  $('#modalCard').innerHTML='<div class="promo-pop"><div class="promo-fire">🔥</div><h2>'+esc(p.title||'מבצע היום')+'</h2>'+
   (p.text?'<p>'+esc(p.text)+'</p>':'')+
   '<div class="row"><button class="btn tomato" onclick="closePromo();go(\'menu\')">'+esc(p.button||'להזמנה מהתפריט')+'</button>'+
   '<button class="btn ghost" onclick="closePromo()">אחר כך</button></div></div>';
}
function promoAdminHtml(){
  const p=closure.promo||{};
  return '<div style="border:2px solid var(--tomato);border-radius:14px;padding:14px;margin:14px 0">'+
  '<h3>🔥 באנר מבצעים ללקוחות</h3><p class="note">קופץ פעם אחת לכל גרסת מבצע בכניסת לקוח, וגם מופיע כבאנר בבית. עריכה כאן; לפרסום לכולם לחצו ״פרסם מצב לכל הלקוחות״ למטה.</p>'+
  '<label class="f"><input type="checkbox" id="promoActive" style="width:auto" '+(p.active?'checked':'')+'> המבצע פעיל ללקוחות</label>'+
  '<label class="f">כותרת</label><input id="promoTitle" value="'+esc(p.title||'')+'" placeholder="מבצע היום">'+
  '<label class="f">טקסט</label><textarea id="promoText" placeholder="מה המבצע, בלי להבטיח מה שלא קיים">'+esc(p.text||'')+'</textarea>'+
  '<label class="f">טקסט כפתור</label><input id="promoButton" value="'+esc(p.button||'להזמנה מהתפריט')+'">'+
  '<div class="row"><div><label class="f">מתאריך</label><input id="promoFrom" type="date" value="'+esc(p.from||'')+'"></div>'+
  '<div><label class="f">עד תאריך</label><input id="promoUntil" type="date" value="'+esc(p.until||'')+'"></div></div></div>'+
  '<div style="border:2px solid var(--blue);border-radius:14px;padding:14px;margin:14px 0">'+
  '<h3>📦 מלאי — מוצר שנגמר סוגרים בלחיצה</h3><p class="note">מוצר סגור נעלם מיד מתפריט הלקוחות במכשיר זה. כדי שייעלם אצל כל הלקוחות, פרסמו את המצב (כפתור הפרסום למטה) — כל אפליקציה קוראת אותו בפתיחה, בלי שרת חדש.</p>'+
  state.menu.map(it=>'<div class="admin-item"><b style="flex:1">'+esc(it.name)+'</b>'+
   '<span class="note">'+(it.available===false?'סגור · לא נראה ללקוחות':'פתוח')+'</span>'+
   '<button class="btn small '+(it.available===false?'green':'tomato')+'" style="flex:0 0 auto" onclick="toggleSoldOut(\''+it.id+'\')">'+(it.available===false?'פתח מוצר':'סגור — נגמר')+'</button></div>').join('')+
  '</div>';
}

function closureBlocks(type){
 if(closure.closed)return true;
 if(type==='delivery'&&closure.deliveryClosed)return true;
 if((type==='pickup'||type==='dinein')&&closure.pickupClosed)return true;
 return false;
}
function closureBannerHtml(){
 if(!closure.closed&&!closure.deliveryClosed&&!closure.pickupClosed)return '';
 const what=closure.closed?'ההזמנות סגורות כרגע'
  :(closure.deliveryClosed&&closure.pickupClosed)?'משלוח ואיסוף סגורים כרגע'
  :closure.deliveryClosed?'המשלוחים סגורים כרגע':'האיסוף סגור כרגע';
 return '<div class="card" style="border:2px solid #c0392b;background:#fff6f3">'+
  '<h3>⛔ '+what+'</h3><p class="note">'+esc(closure.message||'')+'</p>'+
  (closure.reopenAt?'<p class="note"><b>פתיחה משוערת: '+esc(closure.reopenAt)+'</b></p>':'')+
  '<div class="row"><button class="btn small ghost" onclick="callRestaurant()">☎ התקשרו למסעדה</button></div></div>';
}
function closureAdminHtml(){
 return promoAdminHtml()+'<div style="border:2px solid #c0392b;border-radius:14px;padding:14px;margin:14px 0">'+
 '<h3>⛔ סגירת הזמנות (מנהל)</h3>'+
 '<p class="note">כשנגמר המלאי או עמוס מדי. שימו לב: סגירה במכשיר הזה בלבד לא סוגרת מיד אצל כל הלקוחות. כדי לסגור לכולם, פרסמו את המצב ל־GitHub עם טוקן מנהל, וכל אפליקציה תקרא אותו בפתיחה.</p>'+
 '<label class="f"><input type="checkbox" id="clClosed" style="width:auto" '+(closure.closed?'checked':'')+'> סגור להזמנות לגמרי</label>'+
 '<label class="f"><input type="checkbox" id="clDelivery" style="width:auto" '+(closure.deliveryClosed?'checked':'')+'> סגור משלוחים בלבד</label>'+
 '<label class="f"><input type="checkbox" id="clPickup" style="width:auto" '+(closure.pickupClosed?'checked':'')+'> סגור איסוף / ישיבה בלבד</label>'+
 '<label class="f">הודעה ללקוחות</label><textarea id="clMessage">'+esc(closure.message||'')+'</textarea>'+
 '<label class="f">זמן פתיחה משוער</label><input id="clReopen" placeholder="למשל: מחר ב־18:00" value="'+esc(closure.reopenAt||'')+'">'+
 '<div class="row" style="margin-top:10px"><button class="btn small tomato" onclick="saveClosureFromAdmin()">שמור במכשיר זה</button></div>'+
 '<label class="f">טוקן GitHub של מנהל (נשמר במכשיר זה בלבד, לפרסום סגירה לכולם)</label>'+
 '<input id="clToken" dir="ltr" type="password" value="'+esc(closure.githubToken||'')+'" placeholder="github_pat_…">'+
 '<div class="row" style="margin-top:10px"><button class="btn small" onclick="publishClosureRemote()">פרסם מצב לכל הלקוחות</button></div>'+
 '<p class="note" id="clStatus"></p></div>';
}
function saveClosureFromAdmin(){
 if(window.syncSoldOut)syncSoldOut(); /* מבצע + מוצרים שנגמרו מהטופס, לפני שמירה/פרסום */
 closure.closed=$('#clClosed').checked;
 closure.deliveryClosed=$('#clDelivery').checked;
 closure.pickupClosed=$('#clPickup').checked;
 closure.message=$('#clMessage').value.trim();
 closure.reopenAt=$('#clReopen').value.trim();
 closure.githubToken=($('#clToken')||{}).value?$('#clToken').value.trim():closure.githubToken;
 closure.updatedAt=Date.now();saveClosure();
 toast(closure.closed||closure.deliveryClosed||closure.pickupClosed?'ההזמנות נסגרו במכשיר זה ⛔':'ההזמנות פתוחות ✓');
 renderAdmin();renderOpenBadge();
}
async function publishClosureRemote(){
 saveClosureFromAdmin();
 const el=$('#clStatus');
 if(!closure.githubToken){el.textContent='צריך טוקן GitHub של מנהל כדי לפרסם לכולם. בלי זה הסגירה חלה רק במכשיר זה.';return;}
 el.textContent='מפרסם מצב לכל הלקוחות…';
 const api='https://api.github.com/repos/hillelitzkovitz-source/Hillel-Apps/contents/avira/status.json';
 const headers={Authorization:'Bearer '+closure.githubToken,Accept:'application/vnd.github+json'};
 try{
  let sha=null;
  const g=await fetchTimeout(api,{headers},12000);
  if(g.ok){const j=await g.json();sha=j.sha;}
  const payload={closed:closure.closed,deliveryClosed:closure.deliveryClosed,
   pickupClosed:closure.pickupClosed,message:closure.message,
   reopenAt:closure.reopenAt,updatedAt:closure.updatedAt,soldOut:closure.soldOut||[],promo:closure.promo||{active:false}};
  const body={message:'אווירא מצב הזמנות',branch:'main',
   content:btoa(unescape(encodeURIComponent(JSON.stringify(payload,null,1))))};
  if(sha)body.sha=sha;
  const r=await fetchTimeout(api,{method:'PUT',headers,
   body:JSON.stringify(body)},15000);
  if(r.ok)el.textContent='פורסם ✓ סגירות, מוצרים שנגמרו והמבצע ייקראו בכל אפליקציה שתיפתח.';
  else{const j=await r.json().catch(()=>({}));
   el.textContent='הפרסום נכשל: '+((j&&j.message)||('HTTP '+r.status))+' — בדקו שהטוקן תקף ויש לו הרשאת כתיבה למאגר.';}
 }catch(e){el.textContent='הפרסום נכשל: '+e.message;}
}
setTimeout(fetchRemoteClosure,1500);setTimeout(maybeShowPromo,2200);
setInterval(()=>{if(!document.hidden)fetchRemoteClosure();},5*60*1000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)fetchRemoteClosure();});
