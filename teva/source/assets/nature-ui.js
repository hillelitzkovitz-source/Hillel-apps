'use strict';
/* קנייה אורגנית UI layer: nature tags, store cards, manual prices.
   Loaded before app.js; everything here runs at call time. */
let offCache={}; /* code -> Open Food Facts labels_tags */
try{offCache=JSON.parse(localStorage.getItem('tevashaveh-off')||'{}');}catch(e){}
function saveOffCache(){try{localStorage.setItem('tevashaveh-off',JSON.stringify(offCache));}catch(e){}}
function tagsFor(code,name,manuf){return natureTags(name,manuf,offCache[code]||[]);}
function natureBadgesHtml(code,name,manuf){
 const tags=tagsFor(code,name,manuf);
 return '<span data-naturebadges="'+esc(code)+'">'+tags.map(x=>'<span class="tag green nature-tag">'+esc(TAG_LABEL[x])+'</span>').join('')+'</span>';
}
function natureFilterChips(){
 const on=S.natureFilters||[];
 return '<div class="chips nature-chips"><span class="note" style="align-self:center">סינון טבע:</span>'+
  '<button class="chip'+(!on.length?' on':'')+'" onclick="setNatureFilters([])">הכל</button>'+
  NATURE_FILTERS.map(f=>'<button class="chip'+(on.includes(f.id)?' on':'')+'" onclick="toggleNatureFilter(\''+f.id+'\')">'+esc(f.label)+'</button>').join('')+
  '</div><p class="note" style="margin:2px 2px 0">תגיות לפי שם ותוויות — לא אישור אורגני.</p>';
}
function setNatureFilters(f){S.natureFilters=f;save();
 document.querySelectorAll('.nature-chips').forEach(el=>{el.outerHTML=natureFilterChips();});
 renderSearchResults();}
function toggleNatureFilter(id){
 const on=new Set(S.natureFilters||[]);
 if(on.has(id))on.delete(id);else on.add(id);
 S.natureFilters=Array.from(on);save();
 document.querySelectorAll('.nature-chips').forEach(el=>{el.outerHTML=natureFilterChips();});
 renderSearchResults();
}
function openNatureStore(storeId,q){
 const store=natureStoreById(storeId);if(!store||store.status==='excluded')return;
 const url=storeSearchUrl(store,q);
 if(q&&!store.searchTemplate&&navigator.clipboard)navigator.clipboard.writeText(q).catch(()=>{});
 if(Bridge&&Bridge.openExternal)Bridge.openExternal(url);
 else window.open(url,'_blank');
 if(q&&!store.searchTemplate)toast('שם המוצר הועתק — הדבק אותו בחיפוש של '+store.name);
}
function natureStoreButtons(q){
 return NATURE_STORES.filter(s=>s.status!=='excluded').map(s=>
  '<button class="chip" onclick="openNatureStore(\''+s.id+'\',\''+esc(String(q||'').replace(/'/g,''))+'\')">'+esc(s.name)+(s.searchTemplate&&q?' ⌕':' ↗')+'</button>').join('');
}
function manualOffersFor(code){
 return ((S.manualPrices||{})[code]||[]).map(m=>({storeKey:'manual:'+m.storeId+':'+m.date+':'+m.price,
  chainId:m.storeId,storeName:'מחיר שהזנת',city:'',distKm:null,manual:true,date:m.date,
  item:{code,name:(S.manualNames||{})[code]||code,manuf:'',qty:'',unit:'',price:m.price},
  promos:[],best:null,eff1:{unit:m.price,total:m.price}}));
}
function natureStoreCard(s,q){
 const excluded=s.status==='excluded';
 return '<div class="card nature-store'+(excluded?' excluded':'')+'"><div class="row"><div class="grow">'+
  '<div class="item-name">'+(excluded?'🚫 ':'🌿 ')+esc(s.name)+'</div>'+
  '<div class="item-sub" style="margin-top:6px"><span class="tag '+(s.status==='connected'?'green':excluded?'':'grey')+'">'+esc(s.statusLabel)+'</span></div>'+
  '<p class="note" style="margin:8px 0 0">'+esc(s.note)+'</p></div></div>'+
  (excluded?'':'<div class="chips" style="margin-top:10px">'+
   '<button class="btn small" onclick="openNatureStore(\''+s.id+'\',\''+esc(String(q||'').replace(/'/g,''))+'\')">'+(q?'⌕ חפש ״'+esc(q)+'״ ב'+esc(s.name):'↗ פתח את '+esc(s.name))+'</button>'+
   (s.status==='link'?'<button class="btn small ghost" onclick="openManualPriceForm(\'\',\''+esc(String(q||'').replace(/'/g,''))+'\',\''+s.id+'\')">✍️ ראיתי מחיר — הזן מהר</button>':'')+
   '</div>')+'</div>';
}
function naturePreviewCard(){
 return '<div class="card nature-preview"><h2>🌿 חנויות טבע</h2>'+
  NATURE_STORES.map(s=>'<div class="item" onclick="go(\'nature\')"><div class="grow"><div class="item-name">'+esc(s.name)+'</div>'+
   '<div class="item-sub">'+esc(s.statusLabel)+'</div></div><b>›</b></div>').join('')+
  '</div>';
}
function renderNature(){
 const el=$('#scr-nature');
 const manualCodes=Object.keys(S.manualPrices||{}).filter(c=>(S.manualPrices[c]||[]).length);
 el.innerHTML='<div class="card hero"><h1>🌿 חנויות טבע</h1>'+
  '<p>חפש מוצר בחנות, או הזן מחיר שראית.</p></div>'+
  '<div class="card search-card"><h2>⌕ חפש מוצר בכל מקום</h2>'+
  '<div class="row"><input type="search" id="natureQ" class="grow big-search" placeholder="למשל: קינואה אורגנית" value="'+esc(searchQ)+'" autocomplete="off" oninput="searchQ=this.value;renderNatureButtons()">'+
  '<button class="btn gold" onclick="go(\'search\')">חפש במחוברות</button></div>'+
  '<div class="chips" id="natureBtns" style="margin-top:10px">'+natureStoreButtons(searchQ)+'</div>'+
  '</div>'+
  NATURE_STORES.map(s=>natureStoreCard(s,searchQ)).join('')+
  '<div class="card"><h2>✍️ המחירים שהזנת ('+manualCodes.reduce((a,c)=>a+S.manualPrices[c].length,0)+')</h2>'+
  (manualCodes.length?manualCodes.map(code=>S.manualPrices[code].map((m,i)=>
    '<div class="item"><div class="grow" onclick="openProduct(\''+code+'\')"><div class="item-name">'+esc((S.manualNames||{})[code]||code)+'</div>'+
    '<div class="item-sub">'+esc(chainById(m.storeId).name)+' · מחיר שהזנת · '+priceDateLabel(m.date)+'</div></div>'+
    '<div class="price">'+money(m.price)+'</div>'+
    '<button class="chip" onclick="deleteManualPrice(\''+code+'\','+i+')">מחק</button></div>').join('')).join('')
   :'<p class="note">עוד לא הזנת מחירים.</p>')+
  '<div class="row" style="margin-top:10px"><button class="btn" onclick="openManualPriceForm(\'\',\'\',\'nizat\')">＋ הזן מחיר ידני</button></div></div>';
}
function renderNatureButtons(){const b=$('#natureBtns');if(b)b.innerHTML=natureStoreButtons(searchQ);}
function manualPriceFormHtml(code,name,storeId){
 const today=new Date().toISOString().slice(0,10);
 const stores=NATURE_STORES.filter(s=>s.status==='link');
 return '<h3>✍️ הזן מחיר שראית בחנות טבע</h3>'+
  (code?'':'<label class="f">שם המוצר</label><input type="text" id="mpName" placeholder="למשל: קינואה אורגנית 500 גרם" value="'+esc(name||'')+'">'+
        '<label class="f">ברקוד (אם יש — כדי שיתחבר להשוואה)</label><input type="text" id="mpCode" inputmode="numeric" placeholder="7290…" value="">')+
  '<label class="f">חנות</label><select id="mpStore">'+stores.map(s=>'<option value="'+s.id+'"'+(s.id===storeId?' selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select>'+
  '<div class="row"><div class="grow"><label class="f">מחיר (₪)</label><input type="number" id="mpPrice" inputmode="decimal" step="0.01" min="0" placeholder="למשל 24.90"></div>'+
  '<div class="grow"><label class="f">תאריך שראית</label><input type="date" id="mpDate" value="'+today+'"></div></div>'+
  '<div class="row" style="margin-top:12px"><button class="btn gold grow" onclick="saveManualPrice(\''+esc(code||'')+'\',\''+esc(String(name||'').replace(/'/g,''))+'\')">שמור — ייכנס להשוואה</button></div>'+
  '<p class="note">המחיר נשמר במכשיר בלבד ומסומן ״מחיר שהזנת״ עם התאריך. הוא לא מתעדכן לבד.</p>';
}
function openManualPriceForm(code,name,storeId){
 openModal('<h2>מחיר ידני מחנות טבע</h2>'+manualPriceFormHtml(code,name,storeId)+
  '<div class="row" style="margin-top:8px"><button class="btn ghost" onclick="closeModal()">סגור</button></div>');
}
function saveManualPrice(code,name){
 const price=parseFloat(($('#mpPrice')||{}).value);
 const date=($('#mpDate')||{}).value||new Date().toISOString().slice(0,10);
 const storeId=($('#mpStore')||{}).value||'nizat';
 if(!validManualPrice(price,date)){toast('בדוק מחיר ותאריך — המחיר חייב להיות חיובי והתאריך לא בעתיד');return;}
 let finalCode=code;
 if(!finalCode){
  const nm=(($('#mpName')||{}).value||'').trim();
  const bc=(($('#mpCode')||{}).value||'').trim();
  if(!nm&&!bc){toast('רשום שם מוצר או ברקוד');return;}
  finalCode=bc||('manual-'+nm.replace(/\s+/g,'-'));
  S.manualNames[finalCode]=nm||bc;
 }else if(name&&!S.manualNames[finalCode])S.manualNames[finalCode]=name;
 if(!S.manualPrices[finalCode])S.manualPrices[finalCode]=[];
 S.manualPrices[finalCode]=S.manualPrices[finalCode].filter(m=>!(m.storeId===storeId&&m.date===date));
 S.manualPrices[finalCode].push({storeId,price:Math.round(price*100)/100,date});
 S.manualPrices[finalCode].sort((a,b)=>a.price-b.price);
 save();invalidateIndex();
 toast('נשמר ✓ המחיר שהזנת נכנס להשוואה');
 openProduct(finalCode);
}
function deleteManualPrice(code,idx){
 if(S.manualPrices[code]){S.manualPrices[code].splice(idx,1);
  if(!S.manualPrices[code].length)delete S.manualPrices[code];}
 save();invalidateIndex();
 if(modalOpen)openProduct(code);else render();
}
function natureProductSection(code,name){
 const manual=(S.manualPrices||{})[code]||[];
 return '<h3>🌿 חנויות טבע</h3>'+
  ''+
  '<div class="chips">'+natureStoreButtons(name)+'</div>'+
  (manual.length?'<p class="note">המחירים שהזנת למוצר הזה: '+manual.map((m,i)=>esc(chainById(m.storeId).name)+' '+money(m.price)+' ('+fmtPriceDate(m.date)+') <button class="chip" onclick="deleteManualPrice(\''+code+'\','+i+')">מחק</button>').join(' · ')+'</p>':'')+
  manualPriceFormHtml(code,name,'nizat');
}
function openUnknownProduct(code){
 const name=(S.manualNames||{})[code]||'';
 openModal('<h2>המוצר לא נמצא ברשתות המחוברות</h2>'+
  '<p class="note">ברקוד <span dir="ltr">'+esc(code)+'</span> לא נמצא בסניפים שסונכרנו בסביבה. זה קורה הרבה עם מוצרי חנויות טבע. אפשר לחפש אותו באתרי חנויות הטבע, או להזין מחיר שראית — והוא יישמר וייכנס להשוואה בפעם הבאה.</p>'+
  '<div class="chips">'+natureStoreButtons(name||code)+'</div>'+
  manualPriceFormHtml(code,name,'nizat')+
  '<div class="row" style="margin-top:8px"><button class="btn ghost" onclick="closeModal()">סגור</button>'+
  '<button class="btn ghost" onclick="closeModal();discoverAndSync(true)">⟳ סנכרן שוב</button></div>');
 ensureImages([code]);
}
