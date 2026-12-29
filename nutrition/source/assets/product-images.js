'use strict';
/* תמונות מוצר — סדר עדיפויות חוקי ואיכותי:
   1. תמונת יצרן רשמית (packshot) כשהמקור מסומן producer/GDSN.
   2. איור קטגוריה נקי ומעוצב (לא צילום חובבני).
   3. צילום משתמש מ־Open Food Facts — רק בפרטי מוצר, מסומן במפורש.
   אין מאגר packshot ישראלי חופשי חוקי; GS1 Verified דורש חברות/רישיון API,
   ותמונות רשתות/יצרנים שמורות בזכויות — לא מעתיקים אותן. */
(function(root){
const CATS=[
 ['milk',/חלב|יוגורט|לבן|אשל|גיל|שמנת|מעדן|קוטג|גבינ|חמאה|מוצרלה|בולגרית|צפתית|קשקבל/,'M9 3h6v3l2 3v12H7V9l2-3zM7 13h10'],
 ['bread',/לחם|חלה|פיתה|פיתות|לחמני|בגט|בורקס|מלוואח|מאפה|עוגה|קרואסון|בייגל/,'M4 10a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2H4zM6 12v7h12v-7M9 8l2 2M13 8l2 2'],
 ['eggs',/ביצ/,'M12 3c3 0 6 5 6 10a6 6 0 1 1-12 0c0-5 3-10 6-10z'],
 ['meat',/עוף|בשר|שניצל|הודו|כבש|בקר|נקניק|פסטרמה|קבב|המבורגר/,'M7 4h10v6a5 5 0 0 1-10 0zM12 15v3M9 21h6M12 18a3 3 0 1 0 0 .01'],
 ['fish',/דג|סלמון|טונה|סרדין|אמנון|לברק|דניס/,'M3 12c4-5 9-7 14-4l4-3v14l-4-3c-5 3-10 1-14-4zM7 11h.01'],
 ['veg',/עגבני|מלפפון|בצל|גזר|פלפל|חציל|קישוא|חסה|כרוב|תפוחי אדמה|בטטה|ירק|סלט|אבוקדו|לימון|שום/,'M12 21c-5 0-8-3-8-8 0-4 3-7 8-7 5 0 8 3 8 7 0 5-3 8-8 8zM12 6V3M12 3c2-1 4 0 5 2-2 1-4 0-5-2z'],
 ['fruit',/תפוח|בננה|תפוז|אבטיח|מלון|ענב|תות|אגס|אפרסק|שזיף|מנגו|אננס|פרי|תמר|צימוק/,'M12 8c1-3 4-4 6-3 0 3-2 5-5 5M12 8c-4-2-8 1-8 6 0 4 3 7 5 7 1 0 2-.5 3-.5s2 .5 3 .5c2 0 5-3 5-7 0-5-4-8-8-6z'],
 ['snack',/במבה|ביסלי|חטיף|ציפס|קרקר|עוגיות|וופל|פופקורן|בייגלה|גרעינים|בוטנים/,'M7 3h10l2 18H5zM7 8h10M9 13h6'],
 ['sweet',/שוקולד|סוכרי|חלבה|ממתק|גלידה|נוטלה|ממרח|ריבה|דבש|סירופ/,'M5 8h14v8H5zM5 10l-2-2M5 14l-2 2M19 10l2-2M19 14l2 2M9 8v8M15 8v8'],
 ['coffee',/קפה|תה |תה$|קקאו|נסקפה|אספרסו/,'M5 9h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 10h2a3 3 0 0 1 0 6h-2M8 3v3M12 3v3'],
 ['drink',/מיץ|קולה|סודה|מים|בירה|יין|משקה|לימונדה|אייס|אנרגיה/,'M10 3h4v4l2 3v11H8V10l2-3zM8 14h8'],
 ['frozen',/קפוא|גלידה|פיצה קפואה|ירקות קפואים/,'M12 3v18M5 7l14 10M19 7L5 17M12 3l-2 3M12 3l2 3M12 21l-2-3M12 21l2-3'],
 ['clean',/סבון|אבקת כביסה|מרכך|אקונומיקה|ניקוי|כלים|מגבונ|נייר טואלט|שקיות|אשפה/,'M9 3h6v4H9zM8 7h8l1 14H7zM10 12h4M10 16h4'],
 ['care',/שמפו|משחת שיניים|דאודורנט|קרם|סבון גוף|מברשת|פלסטר|אקמול|ויטמין|תחבושת|טמפון/,'M10 3h4v5h-4zM8 8h8v13H8zM12 12v5M9.5 14.5h5'],
 ['baby',/חיתול|תינוק|מטרנה|סימילאק|מוצץ|בקבוק תינוק/,'M5 10a7 7 0 0 1 14 0v4a7 7 0 0 1-14 0zM9 10h.01M15 10h.01M10 15c1 1 3 1 4 0'],
 ['pet',/כלב|חתול|מזון לחיות|חול לחתול/,'M7 8a2 2 0 1 1 0 .01M17 8a2 2 0 1 1 0 .01M12 21c-4 0-7-2-7-5 0-2 2-4 4-4 1 0 2 .5 3 .5s2-.5 3-.5c2 0 4 2 4 4 0 3-3 5-7 5z'],
 ['pantry',/אורז|פסטה|קמח|סוכר|שמן|טחינה|חומוס|קטשופ|מיונז|חרדל|פפריקה|כורכום|מלח|פלפל שחור|קוסקוס|עדשים|שעועית|גרנולה|קורנפלקס|שיבולת/,'M8 3h8v18H8zM8 8h8M10 13h4']
];
const GENERIC='M5 8l7-4 7 4v8l-7 4-7-4zM5 8l7 4 7-4M12 12v8';
function categoryOf(name){
 const n=String(name||'');
 for(const c of CATS)if(c[1].test(n))return c;
 return ['generic',null,GENERIC];
}
function hueOf(s){
 let h=0;const t=String(s||'מוצר');
 for(let i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))%360;
 return h;
}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
/* אריח איור נקי: אייקון קטגוריה + צבע לפי מותג + אות ראשונה של היצרן */
function tileHtml(name,manuf,cls){
 const cat=categoryOf(name);
 const hue=hueOf(manuf||name);
 const initial=String(manuf||name||'').trim().charAt(0);
 return '<span class="prod-tile '+(cls||'')+'" style="--tile-h:'+hue+'" aria-hidden="true">'+
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" '+
  'stroke-linecap="round" stroke-linejoin="round"><path d="'+cat[2]+'"/></svg>'+
  (initial?'<span class="prod-tile-initial">'+esc(initial)+'</span>':'')+'</span>';
}
/* סיווג תמונת OFF: יצרן רשמי מול צילום משתמש */
function kindFromOff(product){
 if(!product||!(product.image_front_url||product.image_url))return null;
 const tags=(product.data_sources_tags||[]).map(t=>String(t).toLowerCase());
 const src=String(product.data_sources||'').toLowerCase();
 if(tags.some(t=>/producer|gdsn|equadis|codeonline|brand-owner/.test(t))||
    /producer|gdsn|equadis/.test(src))return 'producer';
 return 'user';
}
root.ProductImages={categoryOf,tileHtml,kindFromOff};
})(typeof window!=='undefined'?window:globalThis);
