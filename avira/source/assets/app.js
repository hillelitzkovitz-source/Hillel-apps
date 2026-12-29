'use strict';
const APP_VERSION='1.4.0',APP_VERSION_CODE=18;
const DEFAULT_VERSION_URL='https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/avira/version.json';
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function fetchTimeout(url,opts,ms){const c=new AbortController();const h=setTimeout(()=>c.abort(),ms||10000);
 return fetch(url,Object.assign({},opts||{},{signal:c.signal})).finally(()=>clearTimeout(h))}
const money=n=>'₪'+(Math.round((+n||0)*100)/100).toLocaleString('he-IL',{maximumFractionDigits:2});
let state;
function defaultState(){return{menuVersion:MENU_VERSION,cart:[],favorites:[],orders:[],stamps:0,menu:JSON.parse(JSON.stringify(DEFAULT_MENU)),
 hours:JSON.parse(JSON.stringify(DEFAULT_HOURS)),
 settings:{deliveryFee:15,minOrder:60,adminPin:'1234',adminTotpSecret:'',adminTotpEnabled:false,versionUrl:DEFAULT_VERSION_URL,coupons:[]},
 customer:{name:'',phone:'',address:''}};}
function normalizeState(raw){
 const d=defaultState();if(!raw||typeof raw!=='object')return d;
 const safeId=x=>/^[A-Za-z0-9_-]{1,60}$/.test(String(x||''))?String(x):null;
 if(Array.isArray(raw.menu)&&raw.menu.length)d.menu=raw.menu.filter(it=>it&&safeId(it.id)).map(it=>({
  id:safeId(it.id),cat:String(it.cat||'פיצות'),name:String(it.name||'פריט'),price:Math.max(0,+it.price||0),
  img:/^img\/[A-Za-z0-9_.-]+$/.test(String(it.img||''))?String(it.img):'',pizza:!!it.pizza,
  desc:String(it.desc||''),pop:!!it.pop,info:!!it.info,available:it.available!==false}));
 if((+raw.menuVersion||0)<MENU_VERSION){d.menu=JSON.parse(JSON.stringify(DEFAULT_MENU));d.menuVersion=MENU_VERSION;}
 if(Array.isArray(raw.hours))d.hours=d.hours.map((h,i)=>{const r=raw.hours[i];
  return r&&typeof r==='object'?{open:/^\d{1,2}:\d{2}$/.test(r.open||'')?r.open:'',close:/^\d{1,2}:\d{2}$/.test(r.close||'')?r.close:'',note:String(r.note||'')}:h;});
 if(Array.isArray(raw.cart))d.cart=raw.cart.filter(l=>l&&safeId(l.itemId)).map(l=>({itemId:safeId(l.itemId),
  size:l.size===32?32:30,halfId:safeId(l.halfId)||'',toppings:Array.isArray(l.toppings)?l.toppings.filter(t=>TOPPINGS.some(x=>x.id===t)):[],
  crust:['רגיל','דק','עבה'].includes(l.crust)?l.crust:'רגיל',qty:Math.min(20,Math.max(1,parseInt(l.qty)||1)),notes:String(l.notes||'')}));
 if(Array.isArray(raw.favorites))d.favorites=raw.favorites.filter(id=>safeId(id));
 if(Array.isArray(raw.orders))d.orders=raw.orders.filter(o=>o&&Array.isArray(o.lines)).slice(0,30)
  .map(o=>({at:+o.at||Date.now(),type:String(o.type||''),lines:o.lines,total:Math.max(0,+o.total||0),msg:String(o.msg||'')}));
 d.stamps=Math.min(10,Math.max(0,parseInt(raw.stamps)||0));
 if(raw.settings&&typeof raw.settings==='object'){const r=raw.settings;
  d.settings.deliveryFee=Math.max(0,+r.deliveryFee||0);d.settings.minOrder=Math.max(0,+r.minOrder||0);
  if(typeof r.adminPin==='string'&&r.adminPin.length>=4)d.settings.adminPin=r.adminPin;
  if(typeof r.adminTotpSecret==='string'&&/^[A-Z2-7]{16,64}$/.test(r.adminTotpSecret)){d.settings.adminTotpSecret=r.adminTotpSecret;d.settings.adminTotpEnabled=r.adminTotpEnabled===true;}
  if(typeof r.versionUrl==='string'&&r.versionUrl)d.settings.versionUrl=r.versionUrl;
  if(Array.isArray(r.coupons))d.settings.coupons=r.coupons.filter(c=>c&&c.code)
   .map(c=>({code:String(c.code).toUpperCase(),percent:Math.min(90,Math.max(0,+c.percent||0))})).filter(c=>c.percent>0);}
 if(raw.customer&&typeof raw.customer==='object')d.customer={name:String(raw.customer.name||''),
  phone:String(raw.customer.phone||''),address:String(raw.customer.address||'')};
 d.favorites=d.favorites.filter(id=>d.menu.some(it=>it.id===id));
 if(Array.isArray(d.cart))d.cart=d.cart.filter(l=>d.menu.some(it=>it.id===l.itemId));
 d.orderType=['delivery','pickup','dinein'].includes(raw.orderType)?raw.orderType:'delivery';
 d.appliedCoupon=typeof raw.appliedCoupon==='string'?raw.appliedCoupon:null;
 return d;
}
function load(){try{state=normalizeState(JSON.parse(localStorage.getItem('avira1')));}catch(e){state=defaultState();}}
function save(){try{localStorage.setItem('avira1',JSON.stringify(state));}catch(e){}}
load();
let curCat='הכל',adminUnlocked=false,appliedCoupon=state.appliedCoupon||null,orderType=state.orderType||'delivery',curScr='home';
let cartForm={};let adminFails=0,adminLockUntil=0,pendingAdminUntil=0,pendingTotpSecret='';
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.remove('hidden');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.add('hidden'),2600);
 if(window.AndroidBridge&&AndroidBridge.vibrate)AndroidBridge.vibrate(25);}
function setManager(on){adminUnlocked=!!on;document.body.classList.toggle('manager',adminUnlocked);
 const tab=document.querySelector('[data-scr="station"]');if(tab)tab.classList.toggle('hidden',!adminUnlocked);}
function go(scr){
 if(scr==='station'&&!adminUnlocked){toast('עמדת ההזמנות והמדפסות למנהל בלבד — הכניסו קוד ניהול');scr='more';}
 if(['home','menu','cart'].includes(scr)&&adminUnlocked)setManager(false);curScr=scr;document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
 $('#scr-'+scr).classList.add('active');
 document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active',t.dataset.scr===scr));
 window.scrollTo(0,0);
 if(scr==='home')renderHome();if(scr==='menu')renderMenu();if(scr==='cart')renderCart();if(scr==='more')renderMore();if(scr==='station'&&window.renderStation)renderStation();
 updateCartFab();}
/* ---------- כפתור חזרה (אנדרואיד) ---------- */
// נקרא מהצד הנייטיבי בכל לחיצת חזרה. מחזיר true אם החזרה טופלה כאן,
// ו־false רק במסך הבית (שורש) — ורק אז האפליקציה נסגרת.
function appBack(){
 // 1. חלון עדכון פתוח — נסגר קודם (אלא אם העדכון חובה)
 if(updatePopupOpen){
  if(pendingUpdate&&pendingUpdate.mandatory)return true;
  closeUpdatePopup();return true;
 }
 // 2. מודאל פריט / בניית פיצה פתוח — נסגר, בלי לגעת בסל
 const modal=$('#modal');
 if(modal&&!modal.classList.contains('hidden')){closeModal();return true;}
 // 3. ניהול מסעדה פתוח במסך ״עוד״ — ננעל לפני יציאה מהמסך
 if(window.__promoOpen){closePromo();return true;}
 if(curScr==='station'){go('more');return true;}
 if(curScr==='more'&&adminUnlocked){setManager(false);renderAdmin();return true;}
 // 4. כל מסך אחר (תפריט / הזמנה וקופה / עוד) — חזרה לבית. תוכן הסל נשמר.
 if(curScr!=='home'){go('home');return true;}
 // 5. שורש (בית) — לא מטופל כאן, האפליקציה נסגרת
 return false;
}
window.appBack=appBack;
function openUrl(u){if(window.AndroidBridge&&AndroidBridge.openUrl)AndroidBridge.openUrl(u);else window.open(u,'_blank');}
function callRestaurant(){openUrl('tel:+'+RESTAURANT.phoneIntl);}
function shareText(t){if(window.AndroidBridge&&AndroidBridge.shareText)AndroidBridge.shareText(t);
 else if(navigator.share)navigator.share({text:t});else copyText(t);}
function copyText(t){if(window.AndroidBridge&&AndroidBridge.copyText)AndroidBridge.copyText(t);
 else if(navigator.clipboard)navigator.clipboard.writeText(t).then(()=>toast('הועתק'));}

/* ---------- שעות פתיחה ---------- */
function parseHM(s){if(!s)return null;const[a,b]=s.split(':').map(Number);return a*60+(b||0);}
function fmtClose(s){const m=parseHM(s);if(m==null)return'';const h=Math.floor(m/60)%24;return String(h).padStart(2,'0')+':'+String(m%60).padStart(2,'0');}
function openStatus(now){
 now=now||new Date();
 const day=now.getDay(),mins=now.getHours()*60+now.getMinutes();
 // בדיקת היום, וגם אתמול אם הסגירה אחרי חצות
 for(const off of[0,-1]){
   const d=(day+off+7)%7,h=state.hours[d];
   if(!h||!h.open)continue;
   const o=parseHM(h.open),c=parseHM(h.close);
   const start=o+off*1440,end=(c<=o?c+1440:c)+off*1440;
   if(mins>=start&&mins<end)return{open:true,until:fmtClose(h.close),day:d};
 }
 // פתיחה הבאה
 for(let i=0;i<8;i++){const d=(day+i)%7,h=state.hours[d];
   if(h&&h.open){const o=parseHM(h.open);
     if(i>0||mins<o)return{open:false,nextDay:d,nextTime:h.open};}}
 return{open:false};
}
const DAY_NAMES=['ראשון','שני','שלישי','רביעי','חמישי','שישי','שבת'];
function renderOpenBadge(){const st=openStatus(),b=$('#openBadge');
 if(st.open){b.textContent='פתוח עכשיו · עד '+st.until;b.classList.remove('closed');}
 else{b.textContent='סגור עכשיו'+(st.nextTime?' · נפתח '+DAY_NAMES[st.nextDay]+' '+st.nextTime:'');b.classList.add('closed');}}

/* ---------- בית ---------- */
function itemCard(it){
 const fav=state.favorites.includes(it.id);
 return '<div class="item" role="button" tabindex="0" aria-label="'+esc(it.name)+'" onclick="openItem(\''+it.id+'\')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();openItem(\''+it.id+'\')}"><div class="item-img-wrap">'+
 (it.img?'<img src="'+esc(it.img)+'" alt="'+esc(it.name)+'" loading="lazy" onerror="this.style.display=\'none\'">':'<div class="noimg">🍷</div>')+
 (it.pop?'<span class="pop-tag">אהוב במיוחד</span>':'')+'</div><div class="item-body">'+
 '<div class="item-name">'+esc(it.name)+'</div><div class="item-desc">'+esc(it.desc||'')+'</div>'+
  '<div class="item-foot"><span class="price">'+(it.info?'שאל את המלצר/ית':money(it.price))+'</span>'+
 '<span><button class="fav-btn'+(fav?' on':'')+'" onclick="event.stopPropagation();toggleFav(\''+it.id+'\')" aria-label="מועדף: '+esc(it.name)+'">♥</button>'+
 '<button class="add-btn" onclick="event.stopPropagation();openItem(\''+it.id+'\')" aria-label="הוסף: '+esc(it.name)+'">+</button></span></div></div></div>';
}
function toggleFav(id){const i=state.favorites.indexOf(id);
 if(i>=0)state.favorites.splice(i,1);else state.favorites.push(id);
 save();renderHome();if($('#scr-menu').classList.contains('active'))renderMenu();}
function renderHome(){
 renderOpenBadge();
 const pop=state.menu.filter(i=>i.pop&&i.available!==false);
 const favs=state.menu.filter(i=>state.favorites.includes(i.id)&&i.available!==false);
 $('#scr-home').innerHTML=(window.closureBannerHtml?closureBannerHtml():'')+(window.promoBannerHtml?promoBannerHtml():'')+
 '<div class="hero"><img src="img/hero.jpg" alt="פיצות אווירא"><div class="hero-grad"></div>'+
 '<div class="hero-txt"><h1>אווירא · צפת</h1><p>'+esc(RESTAURANT.tagline)+'</p></div></div>'+
 '<h2 class="sec" style="margin:16px 2px 4px">מה בא לך היום</h2><div class="badges"><span class="badge">🕎 <b>בד״צ צפת</b></span><span class="badge">🍕 טאבון אבן מסורתי</span>'+
 '<span class="badge">⏳ תפיחה 24–48 שעות</span></div>'+
 '<div class="savta"><img src="img/atmosphere.jpg" alt="המרפסת של סבתא"><div><h3>המרפסת של סבתא</h3>'+
 '<p>קפה ותה חינם, להרגיש בבית.<br><span class="quote">״אף אחד לא זר״</span> — סבתא אסתר</p></div></div>'+
 '<div class="row"><button class="btn tomato" onclick="go(\'menu\')">להזמנה מהתפריט</button>'+
 '<button class="btn green" onclick="go(\'cart\')">🧾 שתף הזמנה</button></div>'+
 '<div class="row" style="margin-top:10px"><button class="btn ghost" onclick="callRestaurant()">☎ התקשרו '+RESTAURANT.phone+'</button></div>'+
 (favs.length?'<h2 class="sec">המועדפים שלי ♥</h2><div class="menu-grid">'+favs.map(itemCard).join('')+'</div>':'')+
 '<h2 class="sec">אהובים במיוחד</h2><div class="menu-grid">'+pop.map(itemCard).join('')+'</div>'+
 '<div class="card"><h3>על אווירא</h3>'+
 '<p class="note"><b>כשרות:</b> '+esc(RESTAURANT.kashrut)+'</p>'+
 '<p class="note"><b>כתובת:</b> '+esc(RESTAURANT.address)+'</p>'+
 '<div class="row"><button class="btn small" onclick="navigate(\'waze\')">ניווט ב־Waze</button>'+
 '<button class="btn small ghost" onclick="navigate(\'maps\')">Google Maps</button></div></div>'+
 hoursCard();
 updateCartFab();
}
function navigate(app){const q=encodeURIComponent(RESTAURANT.address);
 openUrl(app==='waze'?'https://waze.com/ul?q='+q+'&navigate=yes':'https://www.google.com/maps/search/?api=1&query='+q);}
function hoursCard(){
 const today=new Date().getDay();
 let rows='';
 for(let i=0;i<7;i++){const h=state.hours[i];
  const txt=h&&h.open?h.open+'–'+fmtClose(h.close):'סגור';
  rows+='<tr class="'+(i===today?'today':'')+'"><td>יום '+DAY_NAMES[i]+'</td><td>'+txt+'</td><td class="note">'+esc(h&&h.note||'')+'</td></tr>';}
 return '<div class="card"><h3>שעות פתיחה</h3><table class="hours-table">'+rows+'</table></div>';
}

/* ---------- תפריט ---------- */
let menuQuery='';
function renderMenu(){
 const cats=['הכל','מועדפים'].concat(CATEGORIES);
 let items=state.menu.filter(i=>i.available!==false);
 if(curCat==='מועדפים')items=items.filter(i=>state.favorites.includes(i.id));
 else if(curCat!=='הכל')items=items.filter(i=>i.cat===curCat);
 if(menuQuery)items=items.filter(i=>(i.name+' '+(i.desc||'')+' '+i.cat).includes(menuQuery));
 $('#scr-menu').innerHTML=(window.closureBannerHtml?closureBannerHtml():'')+'<h2 class="sec" style="margin-top:4px">התפריט</h2>'+
 '<input placeholder="חיפוש מנה בתפריט" value="'+esc(menuQuery)+'" oninput="menuQuery=this.value.trim();renderMenuKeepFocus(this)" style="width:100%;margin:6px 0 10px">'+
 '<div class="chips">'+cats.map(c=>'<button class="chip'+(c===curCat?' active':'')+'" onclick="curCat=\''+c+'\';renderMenu()">'+c+'</button>').join('')+'</div>'+
 (items.length?'<div class="menu-grid">'+items.map(itemCard).join('')+'</div>'
  :'<div class="empty"><div class="big">🍕</div><p>'+(menuQuery?'לא נמצאה מנה בשם הזה':'אין פריטים בקטגוריה הזו עדיין')+'</p></div>')+
 '<p class="note" style="margin-top:14px">'+esc(MENU_NOTES)+'</p><p class="note"><b>⚠️ '+esc(ALLERGEN_WARNING)+'</b></p>';
 updateCartFab();
}

function renderMenuKeepFocus(inp){const pos=inp.selectionStart;renderMenu();
 const n=document.querySelector('#scr-menu input');if(n){n.focus();try{n.setSelectionRange(pos,pos)}catch(e){}}}
/* ---------- פריט / בניית פיצה ---------- */
let draft=null;
function openItem(id){
 const it=state.menu.find(i=>i.id===id);if(!it)return;
 if(it.available===false){toast('המנה אזלה כרגע');return;}
 if(it.info){toast('שאל את המלצר/ית');return;}
 draft={itemId:id,size:30,halfId:'',toppings:[],crust:'רגיל',qty:1,notes:''};
 renderItemModal();
 $('#modal').classList.remove('hidden');
}
function closeModal(){$('#modal').classList.add('hidden');draft=null;}
function draftPrice(){return linePrice(draft);}
function renderItemModal(){
 const it=state.menu.find(i=>i.id===draft.itemId);
 const pizzas=state.menu.filter(i=>i.pizza&&i.id!==it.id&&i.available!==false);
 let h='<div class="row" style="align-items:flex-start"><div style="flex:3"><h3 style="margin:0;font-size:23px">'+esc(it.name)+'</h3>'+
 '<p class="note">'+esc(it.desc||'')+'</p></div><button class="icon-btn" style="flex:0 0 44px" onclick="closeModal()">✕</button></div>';
 if(it.img)h+='<img class="modal-img" src="'+esc(it.img)+'" alt="'+esc(it.name)+'" onerror="this.style.display=\'none\'">';
 if(it.pizza){
  h+='<label class="f">גודל</label><div class="seg">'+
   '<button class="'+(draft.size===30?'active':'')+'" onclick="draft.size=30;renderItemModal()">30 ס״מ</button>'+
   '<button class="'+(draft.size===32?'active':'')+'" onclick="draft.size=32;renderItemModal()">32 ס״מ · +₪6</button></div>';
  h+='<label class="f">חצי־חצי? בחר חצי שני</label><select onchange="draft.halfId=this.value;renderItemModal()">'+
   '<option value="">פיצה שלמה — '+esc(it.name)+'</option>'+
   pizzas.map(p=>'<option value="'+p.id+'"'+(draft.halfId===p.id?' selected':'')+'>חצי '+esc(p.name)+' · '+money(p.price)+'</option>').join('')+'</select>'+
   '<p class="note">בחצי־חצי המחיר לפי החצי היקר מבין השניים.</p>';
  h+='<label class="f">שוליים</label><div class="seg">'+['רגיל','דק','עבה'].map(c=>
   '<button class="'+(draft.crust===c?'active':'')+'" onclick="draft.crust=\''+c+'\';renderItemModal()">'+c+'</button>').join('')+'</div>';
  h+='<label class="f">תוספות</label><div class="check-grid">'+TOPPINGS.filter(t=>t.id!=='pasta-parmesan').map(t=>{
   const on=draft.toppings.includes(t.id);
   return '<label class="check'+(on?' on':'')+'"><input type="checkbox" '+(on?'checked':'')+
    ' onchange="toggleTopping(\''+t.id+'\')">'+esc(t.name)+' · +'+money(t.price)+'</label>';}).join('')+'</div>';
 }
 h+='<label class="f">הערות למטבח</label><input id="draftNotes" placeholder="למשל: בלי בצל, אפוי היטב" value="'+esc(draft.notes)+'" oninput="draft.notes=this.value">';
 h+='<div class="row" style="margin-top:18px;align-items:center"><div class="qty" style="flex:0 0 auto">'+
  '<button onclick="draft.qty=Math.max(1,draft.qty-1);renderItemModal()">−</button><b>'+draft.qty+'</b>'+
  '<button onclick="draft.qty=Math.min(20,draft.qty+1);renderItemModal()">+</button></div>'+
  '<button class="btn tomato" onclick="addToCart()">הוסף להזמנה · '+money(draftPrice())+'</button></div>';
 $('#modalCard').innerHTML=h;
}
function toggleTopping(id){const i=draft.toppings.indexOf(id);
 if(i>=0)draft.toppings.splice(i,1);else draft.toppings.push(id);renderItemModal();}
function lineTitle(l){
 const it=state.menu.find(i=>i.id===l.itemId);let t=it?it.name:'פריט שהוסר מהתפריט';
 if(l.halfId){const h=state.menu.find(i=>i.id===l.halfId);t='חצי '+t+' / חצי '+(h?h.name:'');}
 if(it&&it.pizza)t+=' · '+l.size+' ס״מ · שוליים '+l.crust;
 return t;
}
function linePrice(l){
 const it=state.menu.find(i=>i.id===l.itemId);if(!it)return 0;
 let base=it.price;
 if(l.halfId){const h=state.menu.find(i=>i.id===l.halfId);if(h)base=Math.max(base,h.price);}
 if(it.pizza&&l.size===32)base+=6;
 const tops=(l.toppings||[]).reduce((s,tid)=>{const t=TOPPINGS.find(x=>x.id===tid);return s+(t?t.price:0);},0);
 return (base+tops)*l.qty;
}
function addToCart(){
 state.cart.push(JSON.parse(JSON.stringify(draft)));save();closeModal();
 toast('נוסף להזמנה ✓');updateCartFab();
 if($('#scr-cart').classList.contains('active'))renderCart();
}
function cartCount(){return state.cart.reduce((s,l)=>s+l.qty,0);}
function cartSubtotal(){return state.cart.reduce((s,l)=>s+linePrice(l),0);}
function updateCartFab(){
 const n=cartCount(),fab=$('#cartFab'),cc=$('#cartCount');
 cc.textContent=n;cc.classList.toggle('hidden',!n);
 const inCart=$('#scr-cart').classList.contains('active');
 fab.classList.toggle('hidden',!n||inCart);
 if(n)fab.textContent='🛒 '+n+' פריטים · '+money(cartSubtotal())+' — לצפייה בהזמנה';
}

/* ---------- סל והזמנה ---------- */
function couponDiscount(sub){
 if(!appliedCoupon)return 0;
 const c=(state.settings.coupons||[]).find(x=>x.code.toUpperCase()===String(appliedCoupon).toUpperCase());
 if(!c)return 0;
 return Math.min(sub,Math.round(sub*(c.percent||0)/100));
}
function orderTotals(){
 const sub=cartSubtotal();
 const fee=orderType==='delivery'&&sub>0?state.settings.deliveryFee:0;
 const disc=couponDiscount(sub);
 return{sub,fee,disc,total:sub+fee-disc};
}
function captureCartForm(){
 if(cartForm===null){cartForm={};return;}
 ['ordName','ordPhone','ordAddress','ordNotes','ordTable','couponInput'].forEach(id=>{
  const e=document.getElementById(id);if(e)cartForm[id]=e.value;});
 state.orderType=orderType;state.appliedCoupon=appliedCoupon;
}
function renderCart(){
 captureCartForm();
 const el=$('#scr-cart');
 if(!state.cart.length){
  el.innerHTML='<div class="empty"><div class="big">🍕</div><h3>ההזמנה ריקה</h3>'+
  '<p>בחרו פיצה מהטאבון ונבנה לכם הזמנה</p><button class="btn tomato" onclick="go(\'menu\')">לתפריט</button></div>'+
  orderHistoryHtml();updateCartFab();return;
 }
 const t=orderTotals(),st=openStatus();
 let h=(window.closureBannerHtml?closureBannerHtml():'')+'<h2 class="sec" style="margin-top:4px">ההזמנה שלי</h2>';
 if(!st.open)h+='<div class="card" style="border-color:#f3c2b8;background:#fff6f3"><b>המסעדה סגורה עכשיו</b><p class="note">אפשר להכין הזמנה; לאישור התקשרו בשעות הפתיחה.</p></div>';
 h+='<div class="card">'+state.cart.map((l,i)=>{
  const it=state.menu.find(x=>x.id===l.itemId);
  const tops=(l.toppings||[]).map(tid=>{const tp=TOPPINGS.find(x=>x.id===tid);return tp?tp.name:'';}).filter(Boolean).join(', ');
  return '<div class="cart-line">'+(it&&it.img?'<img src="'+it.img+'" alt="">':'<img src="img/logo.png" alt="">')+
  '<div class="grow"><b>'+esc(lineTitle(l))+'</b>'+
  (tops?'<div class="note">תוספות: '+esc(tops)+'</div>':'')+
  (l.notes?'<div class="note">הערה: '+esc(l.notes)+'</div>':'')+
  '<div class="row" style="margin-top:8px;align-items:center"><div class="qty" style="flex:0 0 auto">'+
  '<button style="width:36px;height:36px" onclick="cartQty('+i+',-1)">−</button><b>'+l.qty+'</b>'+
  '<button style="width:36px;height:36px" onclick="cartQty('+i+',1)">+</button></div>'+
  '<button class="btn small ghost" style="flex:0 0 auto" onclick="removeLine('+i+')">הסר</button></div></div>'+
  '<b>'+money(linePrice(l))+'</b></div>';}).join('')+'</div>';
 h+='<div class="card"><h3>איך מקבלים?</h3><div class="seg">'+
  [['delivery','🛵 משלוח'],['pickup','🥡 איסוף עצמי'],['dinein','🪑 לשבת במסעדה']].map(([v,l])=>
  '<button class="'+(orderType===v?'active':'')+'" onclick="orderType=\''+v+'\';renderCart()">'+l+'</button>').join('')+'</div>';
 if(orderType==='delivery')h+='<p class="note">דמי משלוח '+money(state.settings.deliveryFee)+' · מינימום הזמנה '+money(state.settings.minOrder)+
  (t.sub<state.settings.minOrder?' · <b style="color:var(--tomato)">חסרים '+money(state.settings.minOrder-t.sub)+' למינימום</b>':'')+'</p>';
 if(orderType==='dinein')h+='<label class="f">מספר שולחן (אם ידוע)</label><input id="ordTable" inputmode="numeric" placeholder="למשל 7" value="'+esc(cartForm.ordTable||'')+'">';
 h+='<label class="f">שם</label><input id="ordName" value="'+esc(cartForm.ordName!=null?cartForm.ordName:state.customer.name)+'" placeholder="השם שלך">'+
  '<label class="f">טלפון</label><input id="ordPhone" inputmode="tel" dir="ltr" style="text-align:right" value="'+esc(cartForm.ordPhone!=null?cartForm.ordPhone:state.customer.phone)+'" placeholder="05X-XXXXXXX">';
 if(orderType==='delivery')h+='<label class="f">כתובת למשלוח</label><input id="ordAddress" value="'+esc(cartForm.ordAddress!=null?cartForm.ordAddress:state.customer.address)+'" placeholder="רחוב, מספר בית, יישוב">';
 h+='<label class="f">הערות להזמנה</label><textarea id="ordNotes" placeholder="למשל: לצלצל בהגעה, בלי חריף">'+esc(cartForm.ordNotes||'')+'</textarea>';
 h+='<label class="f">קוד קופון</label><div class="row"><input id="couponInput" placeholder="יש קופון?" value="'+esc(cartForm.couponInput!=null?cartForm.couponInput:(appliedCoupon||''))+'">'+
  '<button class="btn small ghost" style="flex:0 0 auto" onclick="applyCoupon()">החל</button></div>';
 h+='</div>';
 h+='<div class="card totals"><div>סכום ביניים <span style="float:left">'+money(t.sub)+'</span></div>'+
  (t.fee?'<div>משלוח <span style="float:left">'+money(t.fee)+'</span></div>':'')+
  (t.disc?'<div>הנחת קופון <span style="float:left">−'+money(t.disc)+'</span></div>':'')+
  '<div class="grand">סה״כ לתשלום <span style="float:left">'+money(t.total)+'</span></div>'+
  '<p class="note">התשלום במסעדה או בטלפון — אין תשלום בתוך האפליקציה.</p></div>';
 h+='<button class="btn green block" onclick="sendOrder(\'share\')">🧾 שתף הזמנה</button>'+
  '<div class="row" style="margin-top:10px"><button class="btn ghost" onclick="sendOrder(\'share\')">שתף הזמנה</button>'+
  '<button class="btn ghost" onclick="sendOrder(\'copy\')">העתק סיכום</button>'+
  '<button class="btn ghost" onclick="callRestaurant()">☎ התקשר</button></div>'+
  '<p class="note">אפשר לשתף את הבון או להעתיק אותו. לאישור ההזמנה התקשרו למסעדה '+RESTAURANT.phone+'.</p>';
 h+=orderHistoryHtml();
 el.innerHTML=h;updateCartFab();
}
function cartQty(i,d){state.cart[i].qty+=d;if(state.cart[i].qty<1)state.cart.splice(i,1);save();renderCart();}
function removeLine(i){state.cart.splice(i,1);save();renderCart();}
function applyCoupon(){
 const code=($('#couponInput').value||'').trim().toUpperCase();
 const c=(state.settings.coupons||[]).find(x=>x.code.toUpperCase()===code);
 if(c){appliedCoupon=c.code;toast('הקופון הופעל: '+c.percent+'% הנחה ✓');}
 else{appliedCoupon=null;toast('הקופון לא נמצא');}
 renderCart();
}
let pendingBon=null;
function makeBon(){
 const now=new Date();
 const num='AV-'+String(now.getFullYear()).slice(2)+String(now.getMonth()+1).padStart(2,'0')+String(now.getDate()).padStart(2,'0')+'-'+String(now.getHours()).padStart(2,'0')+String(now.getMinutes()).padStart(2,'0')+String(now.getSeconds()).padStart(2,'0');
 return{num,at:now.getTime(),
  date:now.toLocaleDateString('he-IL',{day:'2-digit',month:'2-digit',year:'numeric'}),
  time:now.toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit'})};
}
function buildOrderMessage(bon){
 bon=bon||makeBon();
 const t=orderTotals();
 const name=($('#ordName')||{}).value||'',phone=($('#ordPhone')||{}).value||'';
 const address=($('#ordAddress')||{}).value||'',notes=($('#ordNotes')||{}).value||'';
 const table=($('#ordTable')||{}).value||'';
 const typeName={delivery:'משלוח',pickup:'איסוף עצמי',dinein:'ישיבה במסעדה'}[orderType];
 const line='━━━━━━━━━━━━━━━━';
 let m='🍕 *אווירא · צפת*\nמגוון טעמים באווירה צפתית\n'+RESTAURANT.address+'\nטלפון: '+RESTAURANT.phone+'\n'+line+'\n';
 m+='*בון הזמנה '+bon.num+'*\nתאריך: '+bon.date+' · שעה: '+bon.time+'\nסוג הזמנה: '+typeName+(table?' · שולחן '+table:'')+'\n'+line+'\n';
 state.cart.forEach(l=>{
  m+='• '+l.qty+' × '+lineTitle(l)+'\n  '+money(linePrice(l))+'\n';
  const tops=(l.toppings||[]).map(tid=>{const tp=TOPPINGS.find(x=>x.id===tid);return tp?tp.name:'';}).filter(Boolean);
  if(tops.length)m+='  תוספות: '+tops.join(', ')+'\n';
  if(l.notes)m+='  הערה: '+l.notes+'\n';
 });
 m+=line+'\nסכום ביניים: '+money(t.sub)+'\n';
 if(t.fee)m+='משלוח: '+money(t.fee)+'\n';
 if(t.disc)m+='הנחת קופון ('+appliedCoupon+'): −'+money(t.disc)+'\n';
 m+='*סה״כ לתשלום: '+money(t.total)+'*\n'+line+'\n';
 if(name)m+='שם: '+name+'\n';
 if(phone)m+='טלפון: '+phone+'\n';
 if(orderType==='delivery'&&address)m+='כתובת למשלוח: '+address+'\n';
 if(notes)m+='הערות: '+notes+'\n';
 m+='תודה שהזמנתם מאווירא 🍕';
 return m;
}
function showBonPreview(how){
 const bon=makeBon(),msg=buildOrderMessage(bon),t=orderTotals();
 pendingBon={bon,msg,how};
 const name=($('#ordName')||{}).value||'',phone=($('#ordPhone')||{}).value||'';
 const address=($('#ordAddress')||{}).value||'',notes=($('#ordNotes')||{}).value||'';
 const table=($('#ordTable')||{}).value||'';
 const typeName={delivery:'משלוח',pickup:'איסוף עצמי',dinein:'ישיבה במסעדה'}[orderType];
 const rows=state.cart.map(l=>{
  const tops=(l.toppings||[]).map(tid=>{const tp=TOPPINGS.find(x=>x.id===tid);return tp?tp.name:'';}).filter(Boolean).join(', ');
  return '<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px dashed #ddd">'+
   '<div><b>'+l.qty+' × '+esc(lineTitle(l))+'</b>'+
   (tops?'<div style="font-size:13px;color:#666">תוספות: '+esc(tops)+'</div>':'')+
   (l.notes?'<div style="font-size:13px;color:#666">הערה: '+esc(l.notes)+'</div>':'')+'</div>'+
   '<b style="white-space:nowrap">'+money(linePrice(l))+'</b></div>';}).join('');
 $('#modalCard').innerHTML=
  '<div style="background:#fffdf7;border:1px solid #e8ddc9;border-radius:6px;padding:18px 16px;box-shadow:0 8px 24px rgba(0,0,0,.12);font-family:inherit">'+
  '<div style="text-align:center"><img src="img/logo.png" alt="אווירא" style="width:110px;height:110px;object-fit:contain">'+
  '<h3 style="margin:4px 0 0;font-size:26px">אווירא · צפת</h3>'+
  '<div style="color:#666;font-size:14px">'+esc(RESTAURANT.address)+' · '+RESTAURANT.phone+'</div></div>'+
  '<div style="border-top:2px solid #333;margin:12px 0"></div>'+
  '<div style="display:flex;justify-content:space-between"><b>בון הזמנה '+bon.num+'</b><span>'+bon.date+' · '+bon.time+'</span></div>'+
  '<div style="color:#444;margin-top:4px">סוג הזמנה: '+typeName+(table?' · שולחן '+esc(table):'')+'</div>'+
  '<div style="border-top:1px dashed #999;margin:10px 0"></div>'+rows+
  '<div style="margin-top:10px;line-height:1.9">'+
  '<div style="display:flex;justify-content:space-between"><span>סכום ביניים</span><span>'+money(t.sub)+'</span></div>'+
  (t.fee?'<div style="display:flex;justify-content:space-between"><span>משלוח</span><span>'+money(t.fee)+'</span></div>':'')+
  (t.disc?'<div style="display:flex;justify-content:space-between"><span>הנחת קופון</span><span>−'+money(t.disc)+'</span></div>':'')+
  '<div style="display:flex;justify-content:space-between;font-size:20px;border-top:2px solid #333;margin-top:6px;padding-top:6px"><b>סה״כ לתשלום</b><b>'+money(t.total)+'</b></div></div>'+
  '<div style="border-top:1px dashed #999;margin:10px 0"></div>'+
  '<div style="line-height:1.7;color:#333">'+
  (name?'<div>שם: '+esc(name)+'</div>':'')+(phone?'<div>טלפון: <span dir="ltr">'+esc(phone)+'</span></div>':'')+
  (orderType==='delivery'&&address?'<div>כתובת: '+esc(address)+'</div>':'')+
  (notes?'<div>הערות: '+esc(notes)+'</div>':'')+'</div>'+
  '<div style="text-align:center;margin-top:12px;color:#666">תודה שהזמנתם מאווירא 🍕</div></div>'+
  '<button class="btn green block" style="margin-top:14px" onclick="confirmSendOrder(\'share\')">🧾 שתף בון</button>'+
  '<div class="row" style="margin-top:10px"><button class="btn ghost" onclick="shareBonImage()">שתף בון כתמונה</button>'+
  '<button class="btn ghost" onclick="confirmSendOrder(\'copy\')">העתק טקסט</button>'+
  '<button class="btn ghost" onclick="closeModal()">חזרה לעריכה</button></div>';
 $('#modal').classList.remove('hidden');
}
function shareBonImage(){
 if(!pendingBon)return;
 const lines=pendingBon.msg.replace(/\*/g,'').split('\n');
 const W=800,lineH=34,H=260+lines.length*lineH+40;
 const cv=document.createElement('canvas');cv.width=W;cv.height=H;
 const ctx=cv.getContext('2d');
 ctx.fillStyle='#fffdf7';ctx.fillRect(0,0,W,H);
 const drawText=()=>{
  ctx.fillStyle='#222';ctx.textAlign='right';ctx.direction='rtl';
  let y=250;
  lines.forEach((ln,i)=>{
   ctx.font=(i===0?'bold 44px':'30px')+' sans-serif';
   ctx.fillText(ln,W-50,y);y+=lineH;});
  const data=cv.toDataURL('image/png').split(',')[1];
  if(window.AndroidBridge&&AndroidBridge.beginFile&&AndroidBridge.shareSavedFile){
   AndroidBridge.beginFile('avira-bon.png');
   for(let i=0;i<data.length;i+=60000)AndroidBridge.appendFileChunk('avira-bon.png',data.slice(i,i+60000));
   AndroidBridge.shareSavedFile('avira-bon.png','image/png');
  }else shareText(pendingBon.msg);
 };
 const img=new Image();
 img.onload=()=>{ctx.drawImage(img,W/2-90,20,180,180);drawText();};
 img.onerror=drawText;
 img.src='img/logo.png';
}
function sendOrder(how){
 if(window.closureBlocks&&closureBlocks(orderType)){toast('ההזמנות סגורות כרגע ⛔ '+(closure.message||''));return;}
 if(!state.cart.length){toast('ההזמנה ריקה');return;}
 const name=($('#ordName')||{}).value||'',phone=($('#ordPhone')||{}).value||'';
 if(!name.trim()||phone.replace(/\D/g,'').length<9){toast('מלאו שם ומספר טלפון תקין כדי שנוכל לחזור אליכם');return;}
 if(orderType==='delivery'&&!(($('#ordAddress')||{}).value||'').trim()){toast('מלאו כתובת למשלוח');return;}
 if(orderType==='delivery'&&cartSubtotal()<state.settings.minOrder){
  toast('מינימום הזמנה למשלוח הוא '+money(state.settings.minOrder));return;}
 state.customer={name:name.trim(),phone:phone.trim(),address:(($('#ordAddress')||{}).value||state.customer.address||'').trim()};
 save();
 if(how==='share'){showBonPreview(how);return;}
 const msg=buildOrderMessage(),t=orderTotals();
 state.orders.unshift({at:Date.now(),type:orderType,lines:JSON.parse(JSON.stringify(state.cart)),total:t.total,msg});
 state.orders=state.orders.slice(0,30);
 // חותמת נאמנות על כל הזמנה עם פיצה
 if(how!=='copy'&&state.cart.some(l=>{const it=state.menu.find(i=>i.id===l.itemId);return it&&it.pizza;}))
  state.stamps=Math.min(10,state.stamps+1);
 state.cart=[];appliedCoupon=null;cartForm=null;state.orderType=orderType;state.appliedCoupon=null;save();
 if(how==='share')shareText(msg);
 else copyText(msg);
 toast('ההזמנה נשמרה בהיסטוריה ✓');
 renderCart();
}
function confirmSendOrder(how){
 if(!pendingBon||!state.cart.length){closeModal();return;}
 const msg=pendingBon.msg,t=orderTotals();
 state.orders.unshift({at:Date.now(),type:orderType,lines:JSON.parse(JSON.stringify(state.cart)),total:t.total,msg});
 state.orders=state.orders.slice(0,30);
 if(how!=='copy'&&state.cart.some(l=>{const it=state.menu.find(i=>i.id===l.itemId);return it&&it.pizza;}))
  state.stamps=Math.min(10,state.stamps+1);
 state.cart=[];appliedCoupon=null;cartForm=null;state.orderType=orderType;state.appliedCoupon=null;save();
 pendingBon=null;closeModal();
 if(how==='share')shareText(msg);
 else copyText(msg);
 toast('הבון נשמר בהיסטוריה ✓');
 renderCart();
}
function orderHistoryHtml(){
 if(!state.orders.length)return '';
 return '<h2 class="sec">הזמנות קודמות</h2>'+state.orders.slice(0,5).map((o,i)=>
  '<div class="card"><b>'+new Date(o.at).toLocaleString('he-IL',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})+'</b> · '+money(o.total)+
  '<div class="note">'+o.lines.map(l=>l.qty+' × '+esc(lineTitle(l))).join(' · ')+'</div>'+
  '<div class="row" style="margin-top:8px"><button class="btn small" onclick="reorder('+i+')">הזמן שוב</button>'+
  '<button class="btn small ghost" onclick="copyText(state.orders['+i+'].msg)">העתק סיכום</button></div></div>').join('');
}
function reorder(i){const lines=JSON.parse(JSON.stringify(state.orders[i].lines))
 .filter(l=>state.menu.some(it=>it.id===l.itemId&&it.available!==false));
 state.cart=lines;save();toast(lines.length?'ההזמנה שוחזרה לסל ✓':'הפריטים כבר לא בתפריט');renderCart();}

/* ---------- עוד: נאמנות, שולחן, אירועים, ניהול, עדכונים ---------- */
function renderMore(){
 const el=$('#scr-more');
 const stamps=state.stamps;
 el.innerHTML='<h2 class="sec" style="margin-top:4px">עוד באווירא</h2>'+
 '<div class="card"><h3>🎟️ כרטיסיית נאמנות</h3><p class="note">חותמת על כל הזמנה עם פיצה. 10 חותמות = פיצה מרגריטה במתנה (בהצגת האפליקציה במסעדה).</p>'+
 '<div class="stamps">'+Array.from({length:10},(_,i)=>'<div class="stamp'+(i<stamps?' on':'')+'">🍕</div>').join('')+'</div>'+
 '<p class="note">'+(stamps>=10?'<b style="color:var(--green)">מלא! מגיעה לך פיצה במתנה 🎉</b>':'עוד '+(10-stamps)+' חותמות לפיצה במתנה')+'</p>'+
 (stamps>=10?'<button class="btn small" onclick="state.stamps=0;save();renderMore();toast(\'הכרטיסייה אופסה — בתיאבון!\')">מימשתי את המתנה</button>':'')+'</div>'+
 '<div class="card"><h3>🪑 הזמנת שולחן</h3><p class="note">70 מקומות ישיבה בעיר העתיקה של צפת.</p>'+
 '<label class="f">שם</label><input id="resName" value="'+esc(state.customer.name)+'">'+
 '<div class="row"><div><label class="f">תאריך</label><input id="resDate" type="date"></div>'+
 '<div><label class="f">שעה</label><input id="resTime" type="time" value="19:30"></div>'+
 '<div><label class="f">סועדים</label><input id="resPeople" type="number" inputmode="numeric" value="2" min="1"></div></div>'+
 '<label class="f">טלפון</label><input id="resPhone" inputmode="tel" value="'+esc(state.customer.phone)+'">'+
 '<div class="row" style="margin-top:12px"><button class="btn green" onclick="sendReservation(\'share\')">שתף בקשה</button>'+
 '<button class="btn ghost" onclick="callRestaurant()">☎ התקשר</button></div></div>'+
 '<div class="card"><h3>🎉 אירועים במקום</h3><p class="note">אפשרות לסגירת אירועים במסעדה — ימי הולדת, ערבי צוות ושמחות משפחתיות.</p>'+
 '<label class="f">סוג האירוע ותאריך משוער</label><input id="evWhat" placeholder="למשל: יום הולדת 40, כ־30 איש">'+
 '<label class="f">שם וטלפון</label><input id="evWho" placeholder="שם · 05X-XXXXXXX">'+
 '<div class="row" style="margin-top:12px"><button class="btn" onclick="sendEvent()">שלח פנייה</button></div></div>'+
 '<div class="card"><h3>📍 להגיע אלינו</h3><p class="note">'+esc(RESTAURANT.address)+' · '+RESTAURANT.phone+'</p>'+
 '<div class="row"><button class="btn small" onclick="navigate(\'waze\')">Waze</button>'+
 '<button class="btn small ghost" onclick="navigate(\'maps\')">Google Maps</button>'+
 '<button class="btn small ghost" onclick="shareApp()">שתף את האפליקציה</button></div></div>'+
 hoursCard()+
 '<div class="card" id="aboutCard"></div>'+
 '<div class="card" id="adminCard"></div>';
 renderUpdateCard();renderAdmin();
 updateCartFab();
}
function sendReservation(how){
 const name=$('#resName').value.trim(),date=$('#resDate').value,time=$('#resTime').value,
 people=$('#resPeople').value,phone=$('#resPhone').value.trim();
 if(!name||!date||phone.replace(/\D/g,'').length<9){toast('מלאו שם, תאריך וטלפון תקין');return;}
 if(date<new Date().toISOString().slice(0,10)){toast('התאריך כבר עבר — בחרו תאריך עתידי');return;}
 if(!(+people>=1&&+people<=70)){toast('מספר הסועדים צריך להיות בין 1 ל־70');return;}
 const d=new Date(date+'T00:00').toLocaleDateString('he-IL',{weekday:'long',day:'numeric',month:'numeric'});
 const msg='🪑 בקשת הזמנת שולחן — אווירא צפת\nשם: '+name+'\nתאריך: '+d+'\nשעה: '+time+'\nסועדים: '+people+'\nטלפון: '+phone;
 shareText(msg);
}
function sendEvent(){
 const what=$('#evWhat').value.trim(),who=$('#evWho').value.trim();
 if(!what||!who){toast('מלאו פרטי אירוע ושם וטלפון');return;}
 shareText('🎉 פניית אירוע — אווירא צפת\n'+what+'\n'+who);
}
function shareApp(){
 if(window.AndroidBridge&&AndroidBridge.shareApk)AndroidBridge.shareApk();
 else shareText('אווירא צפת — להתקנה');
}

/* ---------- ניהול ---------- */
function renderAdmin(){
 const el=$('#adminCard');if(!el)return;
 if(!adminUnlocked){
  if(state.settings.adminTotpEnabled&&Date.now()<pendingAdminUntil){
   el.innerHTML='<h3>🔐 אימות דו־שלבי</h3><p class="note">הזינו את הקוד בן 6 הספרות מאפליקציית המאמת.</p>'+
   '<div class="row"><input id="adminTotp" dir="ltr" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456">'+
   '<button class="btn small" style="flex:0 0 auto" onclick="verifyAdminTotp()">אמת וכניסה</button></div>'+
   '<button class="btn ghost small" style="margin-top:10px" onclick="pendingAdminUntil=0;renderAdmin()">ביטול</button>';
   return;
  }
  el.innerHTML='<h3>🔐 מצב מנהל</h3><p class="note">לקוחות לא רואים את עמדת ההזמנות והמדפסות. כניסה בקוד פותחת ניהול, מלאי, מבצעים ועמדה.</p>'+
  '<div class="row"><input id="adminPin" dir="ltr" type="password" inputmode="numeric" placeholder="קוד ניהול">'+
  '<button class="btn small" style="flex:0 0 auto" onclick="unlockAdmin()">כניסה</button></div>';
  return;
 }
 const s=state.settings;
 el.innerHTML='<h3>🔐 עמדת מנהל</h3><p class="note">הזמנות ומדפסות בלשונית ״עמדה״ · מלאי ומבצעים כאן. מעבר למסך לקוח נועל את הניהול.</p>'+
 (s.adminPin==='1234'?'<div class="card" style="border:2px solid #c0392b;background:#fff6f3"><b>⚠️ קוד הניהול עדיין ברירת המחדל.</b><p class="note">שנו אותו עכשיו למטה — כל מי שמכיר את האפליקציה יכול להיכנס לניהול.</p></div>':'')+
 '<div style="border:2px solid var(--gold,#c9a227);border-radius:14px;padding:14px;margin:12px 0"><h3 style="margin:0 0 8px">שינוי קוד ניהול</h3>'+
 '<label class="f">קוד ניהול חדש</label><input id="newAdminPin" dir="ltr" type="password" inputmode="numeric" autocomplete="new-password" placeholder="לפחות 4 ספרות">'+
 '<label class="f">אישור קוד חדש</label><input id="newAdminPin2" dir="ltr" type="password" inputmode="numeric" autocomplete="new-password" placeholder="הזינו שוב">'+
 '<button class="btn" style="width:100%;margin-top:12px" onclick="changeAdminPin()">שנה קוד ניהול</button></div>'+totpAdminHtml()+
 '<div class="row"><button class="btn small" onclick="go(\'station\')">🧾 לעמדת ההזמנות והמדפסות</button></div>'+(window.closureAdminHtml?closureAdminHtml():'')+
 '<div class="row"><div><label class="f">דמי משלוח ₪</label><input id="admFee" type="number" value="'+s.deliveryFee+'"></div>'+
 '<div><label class="f">מינימום משלוח ₪</label><input id="admMin" type="number" value="'+s.minOrder+'"></div></div>'+
 '<label class="f">קופונים (קוד:אחוז, מופרדים בפסיק)</label><input id="admCoupons" placeholder="AVIRA10:10" value="'+
 esc((s.coupons||[]).map(c=>c.code+':'+c.percent).join(', '))+'">'+
 '<h3 style="margin-top:18px">שעות פתיחה</h3>'+
 state.hours.map((h,i)=>'<div class="admin-item"><b style="flex:0 0 62px">'+DAY_NAMES[i]+'</b>'+
  '<input type="time" id="admOpen'+i+'" value="'+(h.open||'')+'"><span>–</span>'+
  '<input type="time" id="admClose'+i+'" value="'+(h.close?fmtClose(h.close):'')+'">'+
  '<label style="flex:0 0 auto;font-size:13px"><input type="checkbox" id="admClosed'+i+'" style="width:auto" '+(h.open?'':'checked')+'> סגור</label></div>').join('')+
 '<p class="note">סגירה אחרי חצות: בחרו שעה קטנה מהפתיחה (למשל 00:30).</p>'+
 '<h3 style="margin-top:18px">תפריט ומחירים</h3>'+
 state.menu.map((it,i)=>'<div class="admin-item"><input id="admName'+i+'" value="'+esc(it.name)+'" style="flex:2">'+
  '<input id="admPrice'+i+'" type="number" value="'+it.price+'" style="flex:0 0 82px">'+
  '<label style="flex:0 0 auto;font-size:13px"><input type="checkbox" id="admAvail'+i+'" style="width:auto" '+(it.available!==false?'checked':'')+' > במלאי (בטלו = אזלה)</label></div>').join('')+
 '<div class="row" style="margin-top:14px"><button class="btn" onclick="saveAdmin()">שמור שינויים</button>'+
 '<button class="btn ghost" onclick="exportBackup()">ייצוא גיבוי</button>'+
 '<button class="btn ghost" onclick="document.getElementById(\'importInput\').click()">ייבוא גיבוי</button></div>'+
 '<div class="row" style="margin-top:10px"><button class="btn ghost" onclick="if(confirm(\'לאפס תפריט ושעות לברירת המחדל?\')){state.menu=JSON.parse(JSON.stringify(DEFAULT_MENU));state.hours=JSON.parse(JSON.stringify(DEFAULT_HOURS));save();renderAdmin();toast(\'אופס\')}">איפוס תפריט ושעות</button>'+
 '<button class="btn ghost" onclick="setManager(false);renderAdmin()">יציאה מניהול (חזרה למצב לקוח)</button></div>';
}
function adminFail(msg){if(++adminFails>=5){adminFails=0;adminLockUntil=Date.now()+60000;pendingAdminUntil=0;toast('יותר מדי ניסיונות — הניהול ננעל לדקה');renderAdmin();}else toast(msg);}
function finishAdminUnlock(){adminFails=0;pendingAdminUntil=0;setManager(true);renderAdmin();toast('ברוך הבא לניהול ✓ העמדה והמדפסות פתוחות עכשיו');if(window.__pendingStation){window.__pendingStation=false;go('station');}}
function unlockAdmin(){
 if(Date.now()<adminLockUntil){toast('יותר מדי ניסיונות — נסו שוב בעוד דקה');return;}
 if($('#adminPin').value!==state.settings.adminPin){adminFail('קוד שגוי');return;}
 if(state.settings.adminTotpEnabled){pendingAdminUntil=Date.now()+120000;renderAdmin();const i=$('#adminTotp');if(i)i.focus();return;}
 finishAdminUnlock();
}
async function verifyAdminTotp(){
 if(Date.now()<adminLockUntil){toast('יותר מדי ניסיונות — נסו שוב בעוד דקה');return;}
 if(Date.now()>=pendingAdminUntil){toast('האימות פג — הזינו שוב קוד ניהול');renderAdmin();return;}
 if(await totpVerify(state.settings.adminTotpSecret,$('#adminTotp').value))finishAdminUnlock();
 else adminFail('קוד מאמת שגוי');
}
/* TOTP (RFC 6238) — secret stays on this device only */
function base32Encode(bytes){const A='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits=0,val=0,out='';for(const b of bytes){val=(val<<8)|b;bits+=8;while(bits>=5){out+=A[(val>>>(bits-5))&31];bits-=5;}}if(bits>0)out+=A[(val<<(5-bits))&31];return out;}
function base32Decode(str){const A='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits=0,val=0;const out=[];for(const c of String(str).toUpperCase().replace(/[^A-Z2-7]/g,'')){val=(val<<5)|A.indexOf(c);bits+=5;if(bits>=8){out.push((val>>>(bits-8))&255);bits-=8;}}return new Uint8Array(out);}
async function totpCode(secret,counter){
 const key=await crypto.subtle.importKey('raw',base32Decode(secret),{name:'HMAC',hash:'SHA-1'},false,['sign']);
 const msg=new ArrayBuffer(8);new DataView(msg).setUint32(4,counter>>>0);
 const sig=new Uint8Array(await crypto.subtle.sign('HMAC',key,msg));
 const o=sig[19]&15;const code=((sig[o]&127)<<24)|((sig[o+1]&255)<<16)|((sig[o+2]&255)<<8)|(sig[o+3]&255);
 return String(code%1000000).padStart(6,'0');
}
async function totpVerify(secret,code){
 code=String(code||'').replace(/\D/g,'');if(code.length!==6||!secret)return false;
 const counter=Math.floor(Date.now()/30000);
 for(const d of[-1,0,1])if(await totpCode(secret,counter+d)===code)return true;
 return false;
}
function totpAdminHtml(){
 const box='border:2px solid var(--gold,#c9a227);border-radius:14px;padding:14px;margin:12px 0';
 if(state.settings.adminTotpEnabled)return '<div style="'+box+'"><h3 style="margin:0 0 8px">אימות דו־שלבי פעיל ✓</h3>'+
  '<p class="note">בנוסף לקוד הניהול נדרש קוד מאפליקציית מאמת (Google Authenticator וכדומה).</p>'+
  '<label class="f">קוד מאמת נוכחי לכיבוי</label><input id="totpOffCode" dir="ltr" inputmode="numeric" maxlength="6" placeholder="123456">'+
  '<button class="btn ghost" style="width:100%;margin-top:12px" onclick="disableTotp()">כבה אימות דו־שלבי</button></div>';
 if(pendingTotpSecret)return '<div style="'+box+'"><h3 style="margin:0 0 8px">הפעלת אימות דו־שלבי</h3>'+
  '<p class="note">הוסיפו חשבון ידני באפליקציית המאמת עם המפתח הזה, ואז הזינו את הקוד שהיא מציגה. שמרו את המפתח במקום בטוח — בלעדיו לא ניתן להיכנס לניהול.</p>'+
  '<p dir="ltr" style="font-family:monospace;font-size:18px;letter-spacing:2px;text-align:center;word-break:break-all">'+pendingTotpSecret.replace(/(.{4})/g,'$1 ')+'</p>'+
  '<label class="f">קוד מהמאמת</label><input id="totpOnCode" dir="ltr" inputmode="numeric" maxlength="6" placeholder="123456">'+
  '<button class="btn" style="width:100%;margin-top:12px" onclick="enableTotp()">אמת והפעל</button>'+
  '<button class="btn ghost" style="width:100%;margin-top:8px" onclick="pendingTotpSecret=\'\';renderAdmin()">ביטול</button></div>';
 return '<div style="'+box+'"><h3 style="margin:0 0 8px">אימות דו־שלבי</h3>'+
  '<p class="note">שכבת הגנה נוספת: קוד ניהול + קוד משתנה מאפליקציית מאמת.</p>'+
  '<button class="btn" style="width:100%" onclick="startTotpSetup()">הפעל אימות דו־שלבי</button></div>';
}
function startTotpSetup(){const b=new Uint8Array(20);crypto.getRandomValues(b);pendingTotpSecret=base32Encode(b);renderAdmin();}
async function enableTotp(){
 if(!pendingTotpSecret)return;
 if(!(await totpVerify(pendingTotpSecret,$('#totpOnCode').value))){toast('קוד מאמת שגוי — לא הופעל');return;}
 state.settings.adminTotpSecret=pendingTotpSecret;state.settings.adminTotpEnabled=true;pendingTotpSecret='';save();renderAdmin();
 toast('אימות דו־שלבי הופעל ✓');
}
async function disableTotp(){
 if(!(await totpVerify(state.settings.adminTotpSecret,$('#totpOffCode').value))){toast('קוד מאמת שגוי — לא כובה');return;}
 state.settings.adminTotpSecret='';state.settings.adminTotpEnabled=false;save();renderAdmin();
 toast('אימות דו־שלבי כובה');
}
function changeAdminPin(){
 const pin=$('#newAdminPin').value.trim(),pin2=$('#newAdminPin2').value.trim();
 if(pin.length<4){toast('קוד ניהול חייב 4 תווים לפחות');return;}
 if(pin!==pin2){toast('הקודים אינם תואמים');return;}
 state.settings.adminPin=pin;save();$('#newAdminPin').value='';$('#newAdminPin2').value='';
 toast('קוד הניהול שונה ✓ במכשיר זה בלבד');
}
function saveAdmin(){
 const s=state.settings;
 s.deliveryFee=Math.max(0,+$('#admFee').value||0);
 s.minOrder=Math.max(0,+$('#admMin').value||0);
 s.coupons=$('#admCoupons').value.split(',').map(x=>x.trim()).filter(Boolean).map(x=>{
  const[code,p]=x.split(':');return{code:(code||'').trim().toUpperCase(),percent:Math.min(90,Math.max(0,+p||0))};})
  .filter(c=>c.code&&c.percent>0);
 state.hours=state.hours.map((h,i)=>{
  if($('#admClosed'+i).checked)return{open:'',close:'',note:h.note||''};
  let open=$('#admOpen'+i).value,close=$('#admClose'+i).value;
  if(open&&close&&parseHM(close)<=parseHM(open)){const[a,b]=close.split(':');close=(+a+24)+':'+b;}
  return{open,close,note:h.note||''};});
 state.menu.forEach((it,i)=>{
  it.name=$('#admName'+i).value.trim()||it.name;
  it.price=Math.max(0,+$('#admPrice'+i).value||0);
  it.available=$('#admAvail'+i).checked;});
 save();if(window.syncSoldOut)syncSoldOut();renderOpenBadge();toast('השינויים נשמרו ✓ מוצר שנסגר נעלם אצל לקוחות במכשיר זה; לפרסום לכולם לחצו ״פרסם מצב לכל הלקוחות״');
}
function exportBackup(){
 const copy=JSON.parse(JSON.stringify(state));delete copy.settings.adminPin;delete copy.settings.adminTotpSecret;delete copy.settings.adminTotpEnabled;
 const text=JSON.stringify(copy,null,2);
 if(window.AndroidBridge&&AndroidBridge.downloadText){AndroidBridge.downloadText('avira-backup.json',text,'application/json');toast('בחרו לאן לשמור את הגיבוי (בלי קוד הניהול)');return;}
 const blob=new Blob([text],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);
 a.download='avira-backup.json';a.click();toast('הגיבוי הורד');
}
document.addEventListener('change',e=>{
 if(e.target.id!=='importInput'||!e.target.files[0])return;
 const r=new FileReader();
 r.onload=()=>{try{const s=JSON.parse(r.result);
   if(!s||!Array.isArray(s.menu))throw new Error('bad');
   const keepPin=state.settings.adminPin,keepTotp=state.settings.adminTotpSecret,keepTotpOn=state.settings.adminTotpEnabled;state=normalizeState(s);state.settings.adminPin=keepPin;state.settings.adminTotpSecret=keepTotp;state.settings.adminTotpEnabled=keepTotpOn;
   appliedCoupon=state.appliedCoupon;orderType=state.orderType;cartForm=null;
   save();renderMore();renderOpenBadge();toast('הגיבוי יובא ✓');}
  catch(err){toast('קובץ גיבוי לא תקין');}};
 r.readAsText(e.target.files[0]);
});
$('#modal').addEventListener('click',e=>{if(e.target.id==='modal')closeModal();});

/* ---------- עדכוני GitHub ---------- */
let pendingUpdate=null,updatePopupOpen=false;
function renderUpdateCard(){
 const el=$('#aboutCard');if(!el)return;
 el.innerHTML='<h3>אודות ועדכונים</h3>'+
 '<p class="note">אווירא צפת גרסה '+APP_VERSION+' · '+esc(RESTAURANT.kashrut)+'</p>'+
 '<p class="note">עדכונים אוטומטיים. הנתונים נשמרים.</p>'+
 '<div class="row"><button class="btn small" onclick="checkUpdate()">בדוק עדכון</button>'+
 '<button class="btn small ghost" onclick="shareApp()">שתף את האפליקציה</button></div>'+
 '<div id="updateStatus"></div>'+
 '<p class="note" id="updateDiagLine" style="font-size:13px">'+esc(updateDiagText())+'</p>'+
 '<details><summary class="note">מתקדם: כתובת עדכונים</summary>'+
 '<label class="f">כתובת version.json</label>'+
 '<input id="versionUrl" dir="ltr" value="'+esc(state.settings.versionUrl||DEFAULT_VERSION_URL)+'">'+
 '<div class="row" style="margin-top:10px"><button class="btn small ghost" onclick="saveVersionUrl()">שמור כתובת</button>'+
 '<button class="btn small ghost" onclick="state.settings.versionUrl=DEFAULT_VERSION_URL;save();renderUpdateCard();toast(\'אופס לברירת מחדל\')">אפס לברירת מחדל</button></div></details>';
}
const UPDATE_PREFIX='https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/avira/';
function validUpdateUrl(u){return typeof u==='string'&&u.startsWith(UPDATE_PREFIX);}
/* כתובת שמורה ריקה/לא תקפה -> תמיד ברירת המחדל הרשמית, כדי שבדיקה לא תישבר בשקט */
function effectiveVersionUrl(){const u=state&&state.settings?state.settings.versionUrl:'';return validUpdateUrl(u)?u:DEFAULT_VERSION_URL}
const UPDATE_DIAG_KEY='avira_update_diag';
function updateDiag(){try{const d=JSON.parse(localStorage.getItem(UPDATE_DIAG_KEY));return d&&typeof d==='object'?d:null}catch(e){return null}}
function recordUpdateCheck(result,remoteCode,msg){
 const d={at:Date.now(),result:result,remoteVersionCode:(typeof remoteCode==='number'?remoteCode:null),message:msg||''};
 try{localStorage.setItem(UPDATE_DIAG_KEY,JSON.stringify(d))}catch(e){}
 const el=document.getElementById('updateDiagLine');if(el)el.textContent=updateDiagText();
 return d;}
function updateDiagText(){
 const d=updateDiag();
 if(!d||!d.at)return 'בדיקת עדכון אחרונה: טרם בוצעה';
 const when=new Date(d.at).toLocaleString('he-IL');
 const res=d.result==='newer'?'נמצאה גרסה חדשה'+(d.remoteVersionCode?' (קוד גרסה מרוחק '+d.remoteVersionCode+')':'')
  :d.result==='up-to-date'?'הגרסה עדכנית'+(d.remoteVersionCode?' (קוד גרסה מרוחק '+d.remoteVersionCode+')':'')
  :'הבדיקה נכשלה'+(d.message?' ('+d.message+')':'');
 return 'בדיקת עדכון אחרונה: '+when+' · '+res;}
function saveVersionUrl(){
 const u=($('#versionUrl').value||'').trim()||DEFAULT_VERSION_URL;
 if(!validUpdateUrl(u)){toast('מטעמי אבטחה מותרת רק כתובת העדכונים הרשמית של אווירא');return;}
 state.settings.versionUrl=u;save();toast('הכתובת נשמרה — לחץ ״בדוק עדכון״');
}
function updateStatus(html){const s=$('#updateStatus');if(s)s.innerHTML=html;}
function isNewerVersion(v){return !!(v&&typeof v.versionCode==='number'&&v.versionCode>APP_VERSION_CODE);}
async function checkUpdate(){
 const url=effectiveVersionUrl();
 updateStatus('<p class="note">בודק גרסה חדשה…</p>');
 try{
  const r=await fetchTimeout(url+(url.includes('?')?'&':'?')+'t='+Date.now(),{cache:'no-store'},10000);
  if(!r.ok)throw new Error('HTTP '+r.status);
  const v=await r.json();
  recordUpdateCheck(isNewerVersion(v)?'newer':'up-to-date',typeof v.versionCode==='number'?v.versionCode:null);
  if(!isNewerVersion(v)){pendingUpdate=null;
   updateStatus('<p class="note">הגרסה שלך עדכנית ('+APP_VERSION+') ✓</p>');toast('הגרסה עדכנית ✓');return;}
  pendingUpdate=v;
  updateStatus('<p style="line-height:1.6"><b>יש גרסה חדשה: '+esc(v.versionName||'')+'</b>'+
   (v.changelog?'<br>'+esc(v.changelog):'')+'</p>'+
   '<div class="row"><button class="btn small" id="dlUpdateBtn" onclick="downloadUpdate()">הורד והתקן</button></div>'+
   '<div id="updateProgress"></div>');
 }catch(e){
  recordUpdateCheck('error',null,e&&e.message?e.message:String(e));
  updateStatus('<p class="note">בדיקת העדכון נכשלה ('+esc(e.message)+'). בדוק חיבור לאינטרנט ונסה שוב.</p>');
 }
}
/* חלון עדכון אוטומטי: בדיקה שקטה, חלון רק אם יש גרסה חדשה */
function showUpdatePopup(v){
 pendingUpdate=v;updatePopupOpen=true;
 let pop=$('#updatePopup');
 if(!pop){pop=document.createElement('div');pop.id='updatePopup';document.body.appendChild(pop);}
 const mandatory=!!v.mandatory;
 pop.innerHTML='<div class="update-popup-card" role="dialog" aria-modal="true" aria-label="יש עדכון זמין">'+
 '<div class="update-popup-ic">🍕</div>'+
 '<h3>יש עדכון זמין</h3>'+
 '<p class="note">גרסה חדשה <b>'+esc(v.versionName||'')+'</b> מוכנה להתקנה'+(mandatory?' (עדכון חובה)':'')+'.</p>'+
 (v.changelog?'<p class="update-popup-log">'+esc(v.changelog)+'</p>':'')+
 '<div id="updatePopupProgress"></div>'+
 '<div class="row" style="margin-top:16px"><button class="btn tomato" id="updatePopupBtn" onclick="downloadUpdate()">עדכן עכשיו</button>'+
 (mandatory?'':'<button class="btn ghost" onclick="closeUpdatePopup()">אחר כך</button>')+
 '</div></div>';
 pop.classList.remove('hidden');
 pop.onclick=e=>{if(e.target===pop&&!(pendingUpdate&&pendingUpdate.mandatory))closeUpdatePopup();};
}
function closeUpdatePopup(){
 updatePopupOpen=false;
 const pop=$('#updatePopup');if(pop)pop.classList.add('hidden');
}
/* בדיקה אוטומטית: בכל פתיחה קרה, ובחזרה לאפליקציה אם עברה שעה מהבדיקה האחרונה.
   כישלון -> ניסיון חוזר אחד אחרי ~18 שניות או כשחוזר החיבור. בלי דיכוי אחרי ״אחר כך״. */
let autoUpdateInFlight=false,autoUpdateRetried=false,autoUpdateRetryTimer=null;
function scheduleAutoUpdateRetry(){
 if(autoUpdateRetried)return;autoUpdateRetried=true;
 const go=()=>{clearTimeout(autoUpdateRetryTimer);window.removeEventListener('online',go);autoCheckUpdate(true);};
 autoUpdateRetryTimer=setTimeout(go,18000);
 window.addEventListener('online',go);}
async function autoCheckUpdate(isRetry){
 if(autoUpdateInFlight)return;
 if(!isRetry)autoUpdateRetried=false;
 autoUpdateInFlight=true;
 try{
  const url=effectiveVersionUrl();
  const r=await fetchTimeout(url+(url.includes('?')?'&':'?')+'t='+Date.now(),{cache:'no-store'},10000);
  if(!r.ok)throw new Error('HTTP '+r.status);
  const v=await r.json();
  const newer=isNewerVersion(v);
  recordUpdateCheck(newer?'newer':'up-to-date',typeof v.versionCode==='number'?v.versionCode:null);
  if(newer)if(!updatePopupOpen)showUpdatePopup(v);
 }catch(e){
  recordUpdateCheck('error',null,e&&e.message?e.message:String(e));
  scheduleAutoUpdateRetry();
 }finally{autoUpdateInFlight=false;}}
function maybeAutoCheckOnResume(){
 const d=updateDiag(),last=d&&d.at?d.at:0;
 if(Date.now()-last>3600000)autoCheckUpdate();}
window.__onAppResume=function(){maybeAutoCheckOnResume();if(window.pollOrderInbox)pollOrderInbox();};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)maybeAutoCheckOnResume();});
async function sha256Hex(bytes){
 const d=await crypto.subtle.digest('SHA-256',bytes);
 return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
function b64ToBytes(b64){
 const bin=atob(b64.replace(/\s+/g,'')),out=new Uint8Array(bin.length);
 for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);
 return out;
}
function bytesToB64(bytes){
 let bin='';const CH=0x8000;
 for(let i=0;i<bytes.length;i+=CH)bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+CH));
 return btoa(bin);
}
/* ---------- הורדת עדכון: אחוזים אמיתיים לפי bytes, timeout לכל חלק, ניסיון חוזר ---------- */
let updBusy=false;
const updYield=()=>new Promise(r=>setTimeout(r,0));
function updSetBtns(btns,d){btns.forEach(b=>{if(b)b.disabled=d;});}
function updShowError(prog,msg,retryFn){
  if(!prog)return;
  prog.innerHTML='<p style="margin:8px 0;line-height:1.6">העדכון נכשל: '+esc(msg)+'<br>בדוק חיבור לאינטרנט ונסה שוב.</p>'+
   '<div style="display:flex;gap:8px;margin-top:8px"><button class="btn small" onclick="'+retryFn+'()">נסה שוב</button>'+
   '<button class="btn ghost small" onclick="updCloseErr()">סגור</button></div>';
}
async function updFetchPart(url,onBytes){
  /* חלק אחד: streaming reader + content-length. 60 שניות בלי התקדמות = abort, ואז ניסיון חוזר אחד. */
  let lastErr=null;
  for(let attempt=0;attempt<2;attempt++){
    const ctrl=(typeof AbortController!=='undefined')?new AbortController():null;
    let timer=null,received=0;
    const arm=()=>{if(timer)clearTimeout(timer);if(ctrl)timer=setTimeout(()=>{try{ctrl.abort();}catch(e){}},60000);};
    try{
      arm();
      const r=await fetch(url+(url.includes('?')?'&':'?')+'t='+Date.now(),
        {cache:'no-store',signal:ctrl?ctrl.signal:undefined});
      if(!r.ok)throw new Error('הורדה נכשלה (HTTP '+r.status+')');
      const total=parseInt(r.headers.get('content-length')||'',10)||0;
      onBytes(0,total,attempt);
      if(r.body&&r.body.getReader){
        const reader=r.body.getReader(),dec=new TextDecoder(),chunks=[];
        for(;;){
          const res=await reader.read();
          if(res.done)break;
          received+=res.value.length;arm();
          chunks.push(dec.decode(res.value,{stream:true}));
          onBytes(received,total,attempt);
        }
        chunks.push(dec.decode());
        if(timer)clearTimeout(timer);
        return chunks.join('');
      }
      const t=await r.text();
      if(timer)clearTimeout(timer);
      onBytes(t.length,total||t.length,attempt);
      return t;
    }catch(e){
      if(timer)clearTimeout(timer);
      lastErr=(e&&e.name==='AbortError')?new Error('ההורדה נתקעה — לא התקבלו נתונים במשך דקה'):e;
      onBytes(0,0,attempt);
      if(attempt===0)await new Promise(r=>setTimeout(r,800));
    }
  }
  throw lastErr||new Error('ההורדה נכשלה');
}
async function updDownloadParts(urls,setProg){
  /* אחוז אמיתי: bytes שהתקבלו חלקי סך משוער לפי גודל החלקים (content-length של חלק מלא × מספר החלקים,
     מתעדכן ככל שחלקים מסתיימים). לא יורד אחורה, ולא מגיע ל־100 לפני הסוף. */
  const texts=[];let completed=0,knownPart=0,shown=0;
  setProg(0,'מוריד עדכון… 0%');
  for(let i=0;i<urls.length;i++){
    const text=await updFetchPart(urls[i],(received,total,attempt)=>{
      if(total>knownPart)knownPart=total;
      let pct;
      if(knownPart>0){
        const estTotal=completed+Math.max(total,received)+(urls.length-i-1)*knownPart;
        pct=Math.min(99,Math.floor(100*(completed+received)/Math.max(estTotal,1)));
      }else pct=Math.min(99,Math.floor(100*i/urls.length));
      if(pct<shown)pct=shown;shown=pct;
      setProg(pct,'מוריד עדכון… '+pct+'%'+(urls.length>1?' (חלק '+(i+1)+' מתוך '+urls.length+')':'')+(attempt?' — ניסיון חוזר':''));
    });
    texts.push(text);completed+=text.length;
    await updYield();
  }
  setProg(100,'מוריד עדכון… 100%');
  return texts.join('');
}
async function updB64ToBytes(clean,setProg){
  /* פענוח ב־chunks מיושרים ל־4 (199996), עם אחוזים ו־yield כדי לא להקפיא את הממשק */
  const CH=199996;
  const pad=clean.endsWith('==')?2:(clean.endsWith('=')?1:0);
  const out=new Uint8Array(Math.max(0,Math.floor(clean.length/4)*3-pad));
  let off=0;
  for(let i=0;i<clean.length;i+=CH){
    const bin=atob(clean.slice(i,i+CH));
    for(let j=0;j<bin.length;j++)out[off++]=bin.charCodeAt(j);
    const pct=Math.min(100,Math.round(100*Math.min(i+CH,clean.length)/clean.length));
    setProg(pct,'מאמת את הקובץ… '+pct+'%');
    await updYield();
  }
  return out;
}
async function updWriteApk(b,name,clean,setProg){
  /* כתיבה ל־bridge ב־chunks מיושרים ל־4 (199996) מתוך ה־base64 הנקי מרווחים, עם אחוזים ו־yield */
  const CH=199996;
  if(b.beginApk(name)!=='ok')throw new Error('לא ניתן לשמור את הקובץ במכשיר');
  for(let i=0;i<clean.length;i+=CH){
    if(b.appendApkChunk(name,clean.slice(i,i+CH))!=='ok')throw new Error('שמירת הקובץ נכשלה');
    const pct=Math.min(100,Math.round(100*Math.min(i+CH,clean.length)/clean.length));
    setProg(pct,'מכין להתקנה… '+pct+'%');
    await updYield();
  }
}
function updCloseErr(){closeUpdatePopup();const p=document.getElementById('updateProgress');if(p)p.innerHTML='';}

async function downloadUpdate(){
  const v=pendingUpdate;if(!v){toast('קודם לחץ ״בדוק עדכון״');return;}
  if(updBusy)return;updBusy=true;
  const prog=(updatePopupOpen?$('#updatePopupProgress'):null)||$('#updateProgress');
  const btns=[document.getElementById('dlUpdateBtn')].concat([].slice.call(document.querySelectorAll('#updatePopup button'))).filter(Boolean);
  const setProg=(pct,msg)=>{if(prog)prog.innerHTML='<p class=note">'+esc(msg)+'</p>'+
    '<div class="progress"><div style="width:'+pct+'%"></div></div>';};
  try{
    updSetBtns(btns,true);
    const b=window.AndroidBridge||null;
    if(b&&b.canInstallApks&&!b.canInstallApks()){
      setProg(0,'צריך לאשר פעם אחת התקנה מאווירא. נפתח מסך ההגדרות — אשר שם וחזור לכאן.');
      b.openInstallSettings();updSetBtns(btns,false);updBusy=false;return;}
    const urls=v.apkBase64Parts&&v.apkBase64Parts.length?v.apkBase64Parts:(v.apkBase64Url?[v.apkBase64Url]:[]);
    if(urls.length&&!urls.every(validUpdateUrl))throw new Error('כתובת הורדה לא מאושרת — העדכון בוטל');
    if(!urls.length){
      if(v.apkUrl){openUrl(v.apkUrl);setProg(100,'ההורדה נפתחה בדפדפן. פתח את הקובץ שהורד כדי להתקין מעל הקיים.');
        updSetBtns(btns,false);updBusy=false;return;}
      throw new Error('אין קישור הורדה בקובץ הגרסה');}
    if(!v.sha256)throw new Error('חסר SHA-256 בקובץ הגרסה — העדכון בוטל מטעמי אבטחה');
    const text=await updDownloadParts(urls,setProg);
    await updYield();
    const clean=text.replace(/\s+/g,'');
    const bytes=await updB64ToBytes(clean,setProg);
    setProg(100,'מאמת את הקובץ… 100%');
    if(await sha256Hex(bytes)!==String(v.sha256).toLowerCase())
      throw new Error('אימות הקובץ נכשל — ההורדה פגומה. נסה שוב.');
    if(!b||!b.beginApk)throw new Error('התקנה מתוך האפליקציה זמינה רק באפליקציית האנדרואיד');
    const name='avira-pizza-'+(v.versionName||'update')+'.apk';
    await updWriteApk(b,name,clean,setProg);
    setProg(100,'פותח את ההתקנה — אשר כדי לעדכן מעל הקיים. הנתונים נשמרים.');
    if(b.installSavedApk(name)!=='ok')throw new Error('לא ניתן לפתוח את ההתקנה');
    updBusy=false;
  }catch(e){
    updBusy=false;updSetBtns(btns,false);
    updShowError(prog,(e&&e.message)||String(e),'downloadUpdate');
    
  }
}

/* ---------- אתחול ---------- */
renderHome();
setInterval(()=>{if(!document.hidden)renderOpenBadge();},60000);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&adminUnlocked){setManager(false);if(curScr==='more')renderAdmin();if(curScr==='station')go('home');}});
setTimeout(autoCheckUpdate,900); /* בכל פתיחה קרה */
