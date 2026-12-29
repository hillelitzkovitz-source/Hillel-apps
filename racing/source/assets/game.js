'use strict';
/* מהירות שיא — מרוצי ארקייד בשקיעה מדברית כתום־אדום (אפשרות א׳), גרסה 6.1.0. משחק מקורי, רכבים בלי מותגים. מנוע תלת־ממד: Three.js (MIT). היגוי בהטיה כברירת מחדל. */
const APP_VERSION_CODE=17,APP_VERSION_NAME='6.1.0';
const DEFAULT_UPDATE_URL='https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/racing/version.json';
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const rand=(a,b)=>a+Math.random()*(b-a);
const fmtTime=s=>{if(!isFinite(s)||s==null)return'—';const m=Math.floor(s/60),ss=s-m*60;return m+':'+(ss<10?'0':'')+ss.toFixed(2);};
function toast(msg,ms){const t=$('toast');t.textContent=msg;t.style.display='block';clearTimeout(t._h);t._h=setTimeout(()=>t.style.display='none',ms||2600);}

/* ---------- נתוני מכוניות (דגמים מקוריים) ---------- */
const CARS=[
 {id:'wolf', arch:'drift', name:'זאב עירוני', cls:'קופה דריפט', grade:'ד', price:0, top:62, acc:15, grip:0.92, nitro:1.0, len:4.4, wid:1.95, hgt:0.62, cab:0.42, spoiler:0.5, wedge:0.35, desc:'מכונית פתיחה זריזה, מלכת הדריפטים.'},
 {id:'milano', arch:'supercar', name:'להב מילאנו V12', cls:'סופרקאר איטלקית', grade:'א', price:4500, top:74, acc:18, grip:0.95, nitro:1.1, len:4.7, wid:2.05, hgt:0.55, cab:0.36, spoiler:0.7, wedge:0.85, desc:'טריז חד, מנוע V12 צורח, צורת חץ.'},
 {id:'london', arch:'britgt', name:'אביר לונדון GT', cls:'גראן טוריסמו בריטית', grade:'ג', price:7000, top:72, acc:17, grip:1.02, nitro:1.05, len:4.8, wid:2.0, hgt:0.66, cab:0.46, spoiler:0.25, wedge:0.3, desc:'אלגנטית ויציבה, שולטת בפניות.'},
 {id:'king', arch:'limo', name:'מלך הכביש', cls:'לימוזינת פאר', grade:'ג', price:9000, top:68, acc:16, grip:0.9, nitro:1.15, len:5.4, wid:2.05, hgt:0.85, cab:0.62, spoiler:0, wedge:0.12, desc:'ארמון על גלגלים. כבדה, חזקה, מרשימה.'},
 {id:'hawk', arch:'muscle', name:'נץ המדבר', cls:'קופה שרירים', grade:'ב', price:12000, top:76, acc:19, grip:0.88, nitro:1.2, len:4.8, wid:2.05, hgt:0.7, cab:0.45, spoiler:0.6, wedge:0.25, desc:'כוח גולמי, זנב שמח להחליק.'},
 {id:'paris', arch:'hyper', name:'סילון פריז W16', cls:'הייפרקאר צרפתית', grade:'ס', price:22000, top:88, acc:21, grip:1.0, nitro:1.35, len:4.6, wid:2.05, hgt:0.58, cab:0.38, spoiler:0.9, wedge:0.6, desc:'מפלצת W16. המהירות הגבוהה בעיר.'},
 {id:'bolt', arch:'evhyper', name:'ברק חשמלי', cls:'הייפרקאר חשמלית', grade:'ס', price:26000, top:84, acc:24, grip:1.05, nitro:1.3, len:4.6, wid:2.0, hgt:0.6, cab:0.4, spoiler:0.8, wedge:0.55, desc:'תאוצה מיידית שמדביקה לכיסא.'},
 {id:'north', arch:'roadster', name:'כוכב הצפון', cls:'רודסטר פתוחה', grade:'א', price:16000, top:78, acc:18.5, grip:1.08, nitro:1.1, len:4.5, wid:1.95, hgt:0.6, cab:0.34, spoiler:0.4, wedge:0.45, desc:'קלה וחדה כמו סכין בפניות.'},
 {id:'modena', arch:'gt', name:'רעם מודנה', cls:'GT יוקרה איטלקית', grade:'ב', price:9800, top:73, acc:17.5, grip:1.0, nitro:1.08, desc:'מכסה ארוך, גריל אליפטי וקול של אופרה.'},
 {id:'volt', arch:'ev', name:'חץ חשמלי', cls:'סדאן חשמלית חלקה', grade:'ב', price:13500, top:75, acc:21, grip:1.03, nitro:1.18, desc:'בלי גריל, בלי רעש. רק תאוצה שקטה וקטלנית.'},
 {id:'stuttgart', arch:'german', name:'עקרב שטוטגרט', cls:'קופה ספורט גרמנית', grade:'א', price:18500, top:79, acc:19.5, grip:1.1, nitro:1.15, desc:'פנסים עגולים, ירכיים רחבות, מנוע מאחור.'},
 {id:'police', arch:'police', name:'יחידת מרדף', cls:'ניידת מרדף מיוחדת', grade:'א', price:30000, top:82, acc:20, grip:1.06, nitro:1.4, len:4.9, wid:2.0, hgt:0.72, cab:0.48, spoiler:0.5, wedge:0.3, desc:'המכונית של המשטרה. עכשיו היא שלך.'},
];
const PAINTS=[0xd90429,0xff3d1e,0xff7a1a,0xffb300,0xffd600,0xffffff,0x11131c,0x7a1020,0xc0c8d8,0x00b8a9,0x2979ff,0x69f0ae];
const GLOWS=[0xff7a1a,0xff3d1e,0xffb300,0xff9100,0xd500f9,0x2979ff,0x000000];

/* ---------- שמירה ---------- */
const SAVE_KEY='neonDriftSaveV1';
let save={coins:600,xp:0,owned:['wolf'],car:'wolf',paint:0xd90429,glow:0xff7a1a,
 upg:{engine:0,tires:0,nitro:0},livery:1,wheel:0,bestLap:null,bestSprint:null,wins:0,races:0,
 settings:{quality:'auto',music:55,sfx:80,tilt:true,steerMode:'tilt',tiltSens:5,tiltInvert:false,tiltInvertTouched:false,tiltCal:0,vibrate:true,updateUrl:DEFAULT_UPDATE_URL,env:'canyon',track:'sunset'},
 daily:{date:'',done:false},ach:{},seenTutorial:false,diff:0.93,career:{},damageCar:0};
try{const s=JSON.parse(localStorage.getItem(SAVE_KEY));
 if(s){const defSettings=save.settings;save=Object.assign(save,s);
   save.settings=Object.assign(defSettings,s.settings||{});
   if(!s.settings||s.settings.steerMode===undefined){
     // מעבר מגרסה 1: היגוי בהטיה הופך לברירת המחדל כפי שהשחקן ביקש
     save.settings.steerMode='tilt';save.settings.tilt=true;
     if(save.settings.quality==='med')save.settings.quality='auto';
   }
   save.settings.tilt=save.settings.steerMode==='tilt';
   if(!save.v3TiltFix){
     // מעבר לגרסה 3: סימן ההטיה תוקן במקור (היה הפוך במכשיר אמיתי).
     // מי שהפעיל ״הפוך כיוון״ בגרסה 2 כדי לתקן — התיקון כבר בפנים,
     // לכן מאפסים את ההיפוך כדי שההיגוי יישאר נכון. כיול ישן נמחק
     // כי סימנו התהפך; הכיול האוטומטי בתחילת מרוץ יקבע נקודת אמצע חדשה.
     save.settings.tiltInvert=false;save.settings.tiltCal=0;
     save.v3TiltFix=true;
   }
   if(!save.settings.updateUrl)save.settings.updateUrl=DEFAULT_UPDATE_URL;
 }}catch(e){}
/* חיטוי שמירה: קובץ פגום/חלקי לא ישבור את המשחק (owned לא מערך, NaN וכו') */
(function sanitizeSave(){
 const num=(v,d,lo,hi)=>isFinite(+v)?clamp(+v,lo,hi):d;
 save.coins=Math.max(0,Math.floor(num(save.coins,600,0,1e9)));
 save.xp=Math.max(0,num(save.xp,0,0,1e9));
 if(!Array.isArray(save.owned)||!save.owned.length)save.owned=['wolf'];
 save.owned=save.owned.filter(id=>CARS.some(c=>c.id===id));
 if(!save.owned.includes('wolf'))save.owned.push('wolf');
 if(!save.owned.includes(save.car))save.car='wolf';
 save.upg=Object.assign({engine:0,tires:0,nitro:0},save.upg||{});
 for(const k of ['engine','tires','nitro'])save.upg[k]=clamp(Math.floor(num(save.upg[k],0,0,5)),0,5);
 save.paint=num(save.paint,0xd90429,0,0xffffff);save.glow=num(save.glow,0xff7a1a,0,0xffffff);
 save.livery=clamp(Math.floor(num(save.livery,1,0,3)),0,3);
 save.wheel=clamp(Math.floor(num(save.wheel,0,0,4)),0,4);
 save.diff=num(save.diff,0.93,0.7,1.15);
 save.damageCar=num(save.damageCar,0,0,100);
 save.settings.music=num(save.settings.music,55,0,100);
 save.settings.sfx=num(save.settings.sfx,80,0,100);
 save.settings.tiltSens=num(save.settings.tiltSens,5,1,10);
 save.settings.tiltCal=num(save.settings.tiltCal,0,-60,60);
 if(!['city','coast','canyon'].includes(save.settings.env))save.settings.env='canyon';
 if(!['sunset','hairpin','speedway','coastloop'].includes(save.settings.track))save.settings.track='sunset';
 if(!save.bestByTrack||typeof save.bestByTrack!=='object')save.bestByTrack={};
 if(!save.v6Sunset){save.v6Sunset=true;save.settings.env='canyon';if(save.paint===0xff2ea6||save.paint===0xff3d1e)save.paint=0xd90429;if(save.glow===0x00e5ff||save.glow===0xff9e2c)save.glow=0xff7a1a;}
 if(!['auto','low','med','high'].includes(save.settings.quality))save.settings.quality='auto';
 save.settings.updateUrl=DEFAULT_UPDATE_URL; /* תמיד רק קובץ הגרסה של המשחק עצמו */
 if(!save.daily||typeof save.daily!=='object')save.daily={date:'',done:false};
 if(!save.career||typeof save.career!=='object')save.career={};
})();
function persist(){try{localStorage.setItem(SAVE_KEY,JSON.stringify(save));}catch(e){}}
function carDef(id){return CARS.find(c=>c.id===id)||CARS[0];}
function level(){return 1+Math.floor(save.xp/500);}
function refreshMenu(){
 $('menuCoins').textContent=save.coins.toLocaleString('he-IL');
 $('menuLevel').textContent=level();
 $('menuCar').textContent='🚗 '+carDef(save.car).name;
 const pc=$('profileCar');if(pc)pc.textContent=carDef(save.car).name;
 const pg=$('profileGrade');if(pg)pg.textContent='דרגה '+carDef(save.car).grade;
 const xpFill=$('xpFill');if(xpFill)xpFill.style.width=((save.xp%500)/5)+'%';
 const xpTxt=$('xpTxt');if(xpTxt)xpTxt.textContent=(save.xp%500)+' / 500 לדרגה הבאה';
 document.querySelectorAll('.coinsLbl').forEach(e=>e.textContent=save.coins.toLocaleString('he-IL'));
 const d=dailyChallenge();
 $('dailyNote').textContent='📅 אתגר היום: '+d.label+(save.daily.done&&save.daily.date===todayStr()?' — הושלם ✔':' — פרס כפול!');
 $('dailyDesc').textContent=d.label+'. פרס כפול במטבעות.';
}
function todayStr(){const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();}
function dailyChallenge(){
 const seed=[...todayStr()].reduce((a,c)=>a+c.charCodeAt(0)*7,0);
 const opts=[
  {mode:'circuit',label:'נצח מרוץ מסלול',check:r=>r.mode==='circuit'&&r.position===1},
  {mode:'police',label:'שרד בריחת משטרה עד הסוף',check:r=>r.mode==='police'&&r.finished},
  {mode:'sprint',label:'סיים ספרינט נקודות',check:r=>r.mode==='sprint'&&r.finished},
  {mode:'timetrial',label:'קבע זמן בנגד השעון',check:r=>r.mode==='timetrial'&&r.finished},
  {mode:'free',label:'צבור 300 נקודות דריפט בנהיגה חופשית',check:r=>r.mode==='free'&&r.driftScore>=300},
 ];
 return opts[seed%opts.length];
}

/* ---------- צליל מסונתז ---------- */
const AudioSys={ctx:null,master:null,musicGain:null,sfxGain:null,engineOsc:null,engineOsc2:null,engineGain:null,engineFilter:null,musicTimer:null,step:0,
 init(){if(this.ctx)return;try{
   const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
   this.ctx=new AC();
   this.master=this.ctx.createGain();this.master.connect(this.ctx.destination);
   this.musicGain=this.ctx.createGain();this.musicGain.connect(this.master);
   this.sfxGain=this.ctx.createGain();this.sfxGain.connect(this.master);
   this.applyVolumes();
   this.engineOsc=this.ctx.createOscillator();this.engineOsc.type='sawtooth';
   this.engineOsc2=this.ctx.createOscillator();this.engineOsc2.type='square';
   this.engineFilter=this.ctx.createBiquadFilter();this.engineFilter.type='lowpass';this.engineFilter.frequency.value=900;
   this.engineGain=this.ctx.createGain();this.engineGain.gain.value=0;
   this.engineOsc.connect(this.engineFilter);this.engineOsc2.connect(this.engineFilter);
   this.engineFilter.connect(this.engineGain);this.engineGain.connect(this.sfxGain);
   this.engineOsc.start();this.engineOsc2.start();
   // רוח במהירות גבוהה
   const wn=this.ctx.createBufferSource();
   const wbuf=this.ctx.createBuffer(1,this.ctx.sampleRate*2,this.ctx.sampleRate);
   const wd=wbuf.getChannelData(0);
   for(let i=0;i<wd.length;i++)wd[i]=Math.random()*2-1;
   wn.buffer=wbuf;wn.loop=true;
   const wf=this.ctx.createBiquadFilter();wf.type='bandpass';wf.frequency.value=700;wf.Q.value=0.6;
   this.windGain=this.ctx.createGain();this.windGain.gain.value=0;
   wn.connect(wf);wf.connect(this.windGain);this.windGain.connect(this.sfxGain);wn.start();
   this.windFilter=wf;
 }catch(e){}},
 applyVolumes(){if(!this.ctx)return;this.musicGain.gain.value=save.settings.music/100*0.5;this.sfxGain.gain.value=save.settings.sfx/100;
   if(save.settings.music<=0)this.stopMusic();else if(!document.hidden)this.startMusic();},
 stopMusic(){if(this.musicTimer){clearInterval(this.musicTimer);this.musicTimer=null;}},
 setHidden(hidden){if(!this.ctx)return;
   if(hidden){this.stopMusic();this.sirenOff();this.engine(0,false);
     if(this.ctx.state==='running')this.ctx.suspend();}
   else if(this.ctx.state==='suspended'){this.ctx.resume();
     if(save.settings.music>0)this.startMusic();}},
 resume(){if(this.ctx&&this.ctx.state==='suspended')this.ctx.resume();},
 engine(rpm,on,speedRatio){if(!this.ctx)return;const t=this.ctx.currentTime;
   const f=48+rpm*196;
   if(this.windGain){const sr=speedRatio||0;
     this.windGain.gain.setTargetAtTime(on?sr*sr*0.22:0,t,0.12);
     this.windFilter.frequency.setTargetAtTime(500+sr*1500,t,0.15);}
   this.engineOsc.frequency.setTargetAtTime(f,t,0.05);
   this.engineOsc2.frequency.setTargetAtTime(f*0.5+2,t,0.05);
   this.engineFilter.frequency.setTargetAtTime(500+rpm*2600,t,0.08);
   this.engineGain.gain.setTargetAtTime(on?0.16:0,t,0.09);},
 beep(freq,dur,type,vol){if(!this.ctx)return;const o=this.ctx.createOscillator(),g=this.ctx.createGain();
   o.type=type||'sine';o.frequency.value=freq;g.gain.setValueAtTime(vol||0.25,this.ctx.currentTime);
   g.gain.exponentialRampToValueAtTime(0.001,this.ctx.currentTime+dur);
   o.connect(g);g.connect(this.sfxGain);o.start();o.stop(this.ctx.currentTime+dur);},
 noise(dur,filterFreq,vol,type){if(!this.ctx)return;const n=this.ctx.sampleRate*dur;
   const buf=this.ctx.createBuffer(1,n,this.ctx.sampleRate),d=buf.getChannelData(0);
   for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n);
   const src=this.ctx.createBufferSource();src.buffer=buf;
   const f=this.ctx.createBiquadFilter();f.type=type||'bandpass';f.frequency.value=filterFreq;
   const g=this.ctx.createGain();g.gain.value=vol;
   src.connect(f);f.connect(g);g.connect(this.sfxGain);src.start();},
 thud(){this.noise(0.22,160,0.7,'lowpass');this.beep(58,0.25,'sine',0.5);},
 screech(){this.noise(0.35,2400,0.12);},
 whoosh(){this.noise(0.7,900,0.3,'highpass');},
 coin(){this.beep(1320,0.09,'square',0.12);setTimeout(()=>this.beep(1760,0.14,'square',0.12),70);},
 siren(){if(!this.ctx||this._sirenOn)return;this._sirenOn=true;
   const o=this.ctx.createOscillator(),g=this.ctx.createGain(),lfo=this.ctx.createOscillator(),lg=this.ctx.createGain();
   o.type='triangle';o.frequency.value=820;lfo.frequency.value=0.55;lg.gain.value=190;
   lfo.connect(lg);lg.connect(o.frequency);g.gain.value=0.045;
   o.connect(g);g.connect(this.sfxGain);o.start();lfo.start();
   this._sirenNodes=[o,lfo,g];},
 sirenOff(){if(this._sirenNodes){this._sirenNodes.forEach(n=>{try{n.stop?n.stop():n.disconnect();}catch(e){}});this._sirenNodes=null;}this._sirenOn=false;},
 startMusic(){if(!this.ctx||this.musicTimer||save.settings.music<=0||document.hidden)return;
   const bass=[55,55,65.4,55,49,49,73.4,82.4];
   const lead=[220,261.6,329.6,392,329.6,261.6,293.7,220];
   this.musicTimer=setInterval(()=>{if(save.settings.music<=0)return;
     const i=this.step++%8;
     const o=this.ctx.createOscillator(),g=this.ctx.createGain();
     o.type='sawtooth';o.frequency.value=bass[i];
     const f=this.ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=420;
     g.gain.setValueAtTime(0.16,this.ctx.currentTime);
     g.gain.exponentialRampToValueAtTime(0.001,this.ctx.currentTime+0.24);
     o.connect(f);f.connect(g);g.connect(this.musicGain);o.start();o.stop(this.ctx.currentTime+0.25);
     if(i%2===0){const o2=this.ctx.createOscillator(),g2=this.ctx.createGain();
       o2.type='square';o2.frequency.value=lead[i];
       g2.gain.setValueAtTime(0.045,this.ctx.currentTime);
       g2.gain.exponentialRampToValueAtTime(0.001,this.ctx.currentTime+0.3);
       o2.connect(g2);g2.connect(this.musicGain);o2.start();o2.stop(this.ctx.currentTime+0.31);}
   },250);},
};
function vibrate(ms){if(save.settings.vibrate&&navigator.vibrate)navigator.vibrate(ms);}

/* ---------- היגוי בהטיה (ברירת מחדל, בלי חיצים) ---------- */
const Tilt={
 raw:null,        // זווית גולמית במעלות, חיובי = הטיה שמאלה
 filtered:0,      // אחרי כיול + מסנן
 source:'none',   // native | web | sim | none
 simValue:null,   // לבדיקות: ערך מדומה במעלות
 lastSeen:0,
 available(){return this.raw!==null&&(performance.now()-this.lastSeen<2500||this.source==='sim');},
 poll(){
   if(this.simValue!==null){this.raw=this.simValue;this.source='sim';this.lastSeen=performance.now();return;}
   if(window.AndroidTilt&&AndroidTilt.hasSensor&&AndroidTilt.hasSensor()){
     this.raw=AndroidTilt.getTiltDegrees();this.source='native';this.lastSeen=performance.now();
   }
 },
 onWebOrientation(e){
   if(e.gamma==null&&e.beta==null)return;
   const landscape=innerWidth>innerHeight;
   // בלנדסקייפ ציר ההטיה לרוחב הוא beta; הסימן תלוי בכיוון הסיבוב
   let v=landscape?(e.beta||0):(e.gamma||0);
   const ang=(screen.orientation&&screen.orientation.angle)||window.orientation||0;
   if(landscape&&ang===270)v=-v;
   if(this.source!=='native'){this.raw=v;this.source='web';this.lastSeen=performance.now();} // גרסה 3: סימן מתוקן, כמו בגשר המקומי
 },
 calibrate(silent){
   this.poll();
   if(this.raw===null){if(!silent)toast('לא זוהה חיישן הטיה במכשיר');return false;}
   save.settings.tiltCal=this.raw;persist();
   if(!silent){toast('🎯 ההגה כויל — זו עכשיו נקודת האמצע');vibrate(40);}
   return true;
 },
 // מחזיר היגוי ‎-1..1 (חיובי = שמאלה, כמו input.left בגרסה 1)
 steer(dt){
   this.poll();
   if(this.raw===null)return null;
   let deg=this.raw-(save.settings.tiltCal||0);
   if(save.settings.tiltInvert)deg=-deg;
   const dead=1.6; // מעלות מתות סביב האמצע
   if(Math.abs(deg)<dead)deg=0;else deg-=Math.sign(deg)*dead;
   const full=26/(save.settings.tiltSens/5); // מעלות להיגוי מלא
   let target=clamp(deg/full,-1,1);
   target=Math.sign(target)*Math.pow(Math.abs(target),0.82); // עקומה עדינה במרכז
   const k=1-Math.pow(0.0000001,dt||0.016); // החלקה מהירה אך לא רועדת
   this.filtered=lerp(this.filtered,target,k);
   return this.filtered;
 },
 diagText(){
   this.poll();
   if(this.source==='native'){let rot='';try{if(AndroidTilt.getRotationDegrees)rot=' · סיבוב מסך '+AndroidTilt.getRotationDegrees()+'°';}catch(e){}
     return 'מצב חיישן: חיישן מקומי של הטלפון ✔ זווית נוכחית: '+Math.round(this.raw||0)+'°'+rot;}
   if(this.source==='web')return 'מצב חיישן: חיישן דפדפן ✔ זווית נוכחית: '+Math.round(this.raw||0)+'°';
   if(this.source==='sim')return 'מצב חיישן: הדמיה לבדיקה · זווית: '+Math.round(this.raw||0)+'°';
   return 'מצב חיישן: לא זוהה עדיין — הטה את הטלפון, או עבור להיגוי מגע.';
 }
};
/* מיפוי חיישן טהור (זהה לגשר ה־Java) לבדיקות: gx,gy = ערכי מד־תאוצה,
   rotation = סיבוב תצוגה במעלות. מחזיר מעלות, חיובי = הטיה שמאלה.
   דוגמה: לנדסקייפ 90, הטיה ימינה של 20° => gy חיובי => תוצאה שלילית (ימינה). */
function tiltDegreesFromGravity(gx,gy,rotation){
 let lateral;
 if(rotation===90)lateral=-gy;
 else if(rotation===270)lateral=gy;
 else if(rotation===180)lateral=-gx;
 else lateral=gx;
 return Math.asin(clamp(lateral/9.81,-1,1))*180/Math.PI;
}
window.__tiltTest={setSim(v){Tilt.simValue=v;},steer(dt){return Tilt.steer(dt||0.5);},
 calibrate(){return Tilt.calibrate(true);},raw(){Tilt.poll();return Tilt.raw;},
 fromGravity:tiltDegreesFromGravity};

/* ---------- תלת־ממד: בסיס ---------- */
let renderer,scene,camera,clock;
const WORLD={trackPts:[],trackLen:0,buildings:[],lights:[],signs:[]};
let sunLight,hemiLight,ambLight,envGroup,rainPts,seaMesh,showroom;
const ENVIRONMENTS={
 city:{label:'עיר לילה גשומה',sky:0x000000,fog:0x08030f,fogNear:150,fogFar:760,amb:0xa8c8ff,ambI:0.85,sun:0xbfd4ff,sunI:1.35,hemiSky:0x33103f,hemiGround:0x050208,ground:0x0a0a14,rain:true},
 coast:{label:'חוף בשקיעה',sky:0x2a1440,fog:0x6b2d4d,fogNear:190,fogFar:900,amb:0xffc9a3,ambI:0.95,sun:0xff9a3c,sunI:2.1,hemiSky:0x7a4a7a,hemiGround:0x2a1a2e,ground:0x3d2b3a,rain:false},
 canyon:{label:'שקיעה מדברית',sky:0x3d1226,fog:0xb3502e,fogNear:190,fogFar:980,amb:0xffc39a,ambI:1.05,sun:0xff7a2e,sunI:2.6,hemiSky:0x8a3a4a,hemiGround:0x5a2c16,ground:0x9a5a30,rain:false},
};
function makeEnvTexture(){
 const c=document.createElement('canvas');c.width=1024;c.height=512;const x=c.getContext('2d');
 const gr=x.createLinearGradient(0,0,0,512);
 gr.addColorStop(0,'#2a0e24');gr.addColorStop(0.34,'#6b2233');gr.addColorStop(0.48,'#c2502e');
 gr.addColorStop(0.52,'#ff7a1a');gr.addColorStop(0.55,'#ffc46b');gr.addColorStop(0.62,'#33141e');
 gr.addColorStop(1,'#1c0a10');
 x.fillStyle=gr;x.fillRect(0,0,1024,512);
 // פסי אור ארוכים כמו בסטודיו צילום — נותנים הברקות ארוכות על הצבע
 for(let i=0;i<26;i++){const sx=Math.random()*1024,w=6+Math.random()*46;
   const lg=x.createLinearGradient(sx,0,sx+w,0);
   lg.addColorStop(0,'rgba(255,255,255,0)');
   lg.addColorStop(0.5,'rgba(255,255,255,'+(0.35+Math.random()*0.6)+')');
   lg.addColorStop(1,'rgba(255,255,255,0)');
   x.fillStyle=lg;x.fillRect(sx,40+Math.random()*120,w,190+Math.random()*90);}
 for(let i=0;i<130;i++){x.fillStyle='rgba(255,255,255,'+(0.2+Math.random()*0.65)+')';
   x.fillRect(Math.random()*1024,215+Math.random()*55,2+Math.random()*30,2);}
 const t=new THREE.CanvasTexture(c);
 t.mapping=THREE.EquirectangularReflectionMapping;
 return t;
}
let ENV_TEX=null;
function initGL(){
 renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
 renderer.setSize(innerWidth,innerHeight);
 renderer.toneMapping=THREE.ACESFilmicToneMapping;
 renderer.toneMappingExposure=1.22;
 if('outputEncoding' in renderer)renderer.outputEncoding=THREE.sRGBEncoding;
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 applyQuality();
 $('gl').appendChild(renderer.domElement);
 scene=new THREE.Scene();
 ENV_TEX=makeEnvTexture();
 camera=new THREE.PerspectiveCamera(68,innerWidth/innerHeight,0.1,1600);
 camera.position.set(0,30,60);
 clock=new THREE.Clock();
 ambLight=new THREE.AmbientLight(0xaabbff,0.9);scene.add(ambLight);
 sunLight=new THREE.DirectionalLight(0xbfd4ff,1.4);
 sunLight.position.set(-140,240,90);
 sunLight.castShadow=true;
 sunLight.shadow.mapSize.set(2048,2048);
 sunLight.shadow.camera.left=-95;sunLight.shadow.camera.right=95;
 sunLight.shadow.camera.top=95;sunLight.shadow.camera.bottom=-95;
 sunLight.shadow.camera.near=20;sunLight.shadow.camera.far=620;
 sunLight.shadow.bias=-0.0006;
 scene.add(sunLight);scene.add(sunLight.target);
 hemiLight=new THREE.HemisphereLight(0x2a3566,0x0c0e22,0.75);scene.add(hemiLight);
 buildTrack(save.settings.track||'sunset');buildCity();buildDesert();buildSky();buildShowroom();
 applyEnvironment(save.settings.env||'city',true);
 addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
}
let autoQualityTier=2; // 0 נמוך 1 בינוני 2 גבוה (במצב אוטומטי)
function qualityTier(){
 const q=save.settings.quality;
 return q==='low'?0:q==='med'?1:q==='high'?2:autoQualityTier;
}
function applyQuality(){
 if(!renderer)return;
 const tier=qualityTier();
 const dpr=tier===0?1:tier===1?Math.min(devicePixelRatio,1.6):Math.min(devicePixelRatio,2.2);
 renderer.setPixelRatio(dpr);
 renderer.shadowMap.enabled=tier>0;
 if(sunLight){sunLight.castShadow=tier>0;
   const sz=tier===2?2048:1024;
   if(sunLight.shadow.mapSize.x!==sz){sunLight.shadow.mapSize.set(sz,sz);
     if(sunLight.shadow.map){sunLight.shadow.map.dispose();sunLight.shadow.map=null;}}}
 if(rainPts)rainPts.visible=tier>0&&ENVIRONMENTS[save.settings.env||'city'].rain;
 scene&&scene.traverse(o=>{if(o.material)o.material.needsUpdate=true;});
}
/* מסלולים סגורים — 4 פריסות מקוריות */
const TRACKS={
 sunset:{label:'🌅 מעגל השקיעה',desc:'המסלול הקלאסי בשקיעה המדברית',ctrl:[[0,-260],[150,-240],[235,-140],[205,-30],[265,80],[190,185],[70,225],[-40,175],[-150,215],[-245,120],[-205,0],[-260,-110],[-165,-205],[-70,-175]]},
 hairpin:{label:'🐍 סרפנטינות הקניון',desc:'פניות חדות ודריפטים בלי סוף',ctrl:[[0,-240],[120,-230],[190,-150],[120,-80],[190,-10],[120,60],[190,140],[90,210],[-30,180],[-120,220],[-210,140],[-150,50],[-220,-40],[-160,-140],[-70,-190]]},
 speedway:{label:'🚀 אובל המהירות',desc:'ישורות ארוכות, מהירות שיא אמיתית',ctrl:[[0,-280],[170,-260],[260,-140],[270,0],[260,140],[170,260],[0,280],[-170,260],[-260,140],[-270,0],[-260,-140],[-170,-260]]},
 coastloop:{label:'🌊 לולאת החוף',desc:'עקומות זורמות מול הים',ctrl:[[0,-260],[150,-200],[240,-90],[180,10],[250,110],[150,210],[20,250],[-110,190],[-230,210],[-260,80],[-170,-20],[-240,-130],[-130,-220]]},
};
let curve;
function buildTrack(trackId){
 const def=TRACKS[trackId]||TRACKS.sunset;
 WORLD.trackId=trackId||'sunset';
 WORLD.trackGroup=new THREE.Group();scene.add(WORLD.trackGroup);
 WORLD._instParent=WORLD.trackGroup;
 curve=new THREE.CatmullRomCurve3(def.ctrl.map(p=>new THREE.Vector3(p[0],0,p[1])),true,'catmullrom',0.55);
 WORLD.trackLen=curve.getLength();
 const N=420;WORLD.trackPts=[];
 for(let i=0;i<N;i++){const u=i/N;const p=curve.getPointAt(u),t=curve.getTangentAt(u);
   WORLD.trackPts.push({p,t,u,s:u*WORLD.trackLen});}
 const roadW=17;
 // כביש
 const pos=[],uv=[],idx=[];
 for(let i=0;i<=N;i++){const pt=WORLD.trackPts[i%N];const n=new THREE.Vector3(-pt.t.z,0,pt.t.x);
   const a=pt.p.clone().addScaledVector(n,-roadW/2),b=pt.p.clone().addScaledVector(n,roadW/2);
   pos.push(a.x,0.02,a.z,b.x,0.02,b.z);uv.push(0,pt.s/12,1,pt.s/12);
   if(i<N){const k=i*2;idx.push(k,k+1,k+2,k+1,k+3,k+2);}}
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 g.setIndex(idx);g.computeVertexNormals();
 const roadTex=makeRoadTexture();
 const norTex=new THREE.TextureLoader().load('asphalt_nor.jpg');
 norTex.wrapS=norTex.wrapT=THREE.RepeatWrapping;
 const road=new THREE.Mesh(g,new THREE.MeshStandardMaterial({map:roadTex,normalMap:norTex,
   normalScale:new THREE.Vector2(0.55,0.55),roughness:0.38,metalness:0.3,envMap:ENV_TEX,envMapIntensity:0.65}));
 road.receiveShadow=true;WORLD.roadMesh=road;WORLD.trackGroup.add(road);
 // מדרכות זוהרות בצדדים
 [-1,1].forEach(side=>{
   const p2=[],i2=[];
   for(let i=0;i<=N;i++){const pt=WORLD.trackPts[i%N];const n=new THREE.Vector3(-pt.t.z,0,pt.t.x);
     const a=pt.p.clone().addScaledVector(n,side*roadW/2),b=pt.p.clone().addScaledVector(n,side*(roadW/2+1.1));
     p2.push(a.x,0.06,a.z,b.x,0.06,b.z);
     if(i<N){const k=i*2;i2.push(k,k+1,k+2,k+1,k+3,k+2);}}
   const gg=new THREE.BufferGeometry();
   gg.setAttribute('position',new THREE.Float32BufferAttribute(p2,3));gg.setIndex(i2);gg.computeVertexNormals();
   WORLD.trackGroup.add(new THREE.Mesh(gg,new THREE.MeshBasicMaterial({color:side<0?0xff3d1e:0xff9e2c})));
 });
 // קרקע
 const ground=new THREE.Mesh(new THREE.CircleGeometry(900,48),new THREE.MeshStandardMaterial({color:0x141832,roughness:0.95}));
 ground.rotation.x=-Math.PI/2;ground.position.y=-0.05;ground.receiveShadow=true;
 WORLD.groundMesh=ground;WORLD.trackGroup.add(ground);
 // מדרכות רחבות עם אבני שפה
 [-1,1].forEach(side=>{
   const p3=[],uv3=[],i3=[];
   for(let i=0;i<=N;i++){const pt=WORLD.trackPts[i%N];const n=new THREE.Vector3(-pt.t.z,0,pt.t.x);
     const a=pt.p.clone().addScaledVector(n,side*(roadW/2+1.1));
     const b=pt.p.clone().addScaledVector(n,side*(roadW/2+5.4));
     p3.push(a.x,0.09,a.z,b.x,0.09,b.z);uv3.push(0,pt.s/7,1,pt.s/7);
     if(i<N){const k=i*2;i3.push(k,k+1,k+2,k+1,k+3,k+2);}}
   const gg=new THREE.BufferGeometry();
   gg.setAttribute('position',new THREE.Float32BufferAttribute(p3,3));
   gg.setAttribute('uv',new THREE.Float32BufferAttribute(uv3,2));
   gg.setIndex(i3);gg.computeVertexNormals();
   const walkTex=makeSidewalkTexture();
   const walk=new THREE.Mesh(gg,new THREE.MeshStandardMaterial({map:walkTex,roughness:0.9}));
   walk.receiveShadow=true;WORLD.trackGroup.add(walk);
 });
 buildTrackFurniture(N,roadW);
 // שער התחלה
 const s0=WORLD.trackPts[0],n0=new THREE.Vector3(-s0.t.z,0,s0.t.x);
 const archMat=new THREE.MeshBasicMaterial({color:0xff3d1e});
 [-1,1].forEach(side=>{const post=new THREE.Mesh(new THREE.BoxGeometry(0.7,9,0.7),archMat);
   const pp=s0.p.clone().addScaledVector(n0,side*(roadW/2+1));post.position.set(pp.x,4.5,pp.z);WORLD.trackGroup.add(post);});
 const beam=new THREE.Mesh(new THREE.BoxGeometry(roadW+3,1.1,0.7),new THREE.MeshBasicMaterial({map:makeSignTexture('🏁 מהירות שיא · קו הזינוק','#ff9e2c','#000000')}));
 beam.position.set(s0.p.x,9.2,s0.p.z);beam.rotation.y=Math.atan2(s0.t.x,s0.t.z)+Math.PI/2;WORLD.trackGroup.add(beam);
 // מחסומי צמיגים בפניות
 const tireGeo=new THREE.CylinderGeometry(0.55,0.55,0.8,10);
 const tireMat=new THREE.MeshLambertMaterial({color:0x22242e});
 const tireMat2=new THREE.MeshLambertMaterial({color:0xe8e8f0});
 for(let i=0;i<N;i+=7){const pt=WORLD.trackPts[i];const n=new THREE.Vector3(-pt.t.z,0,pt.t.x);
   [-1,1].forEach(side=>{const pp=pt.p.clone().addScaledVector(n,side*(roadW/2+1.8));
     const tire=new THREE.Mesh(tireGeo,(i/7)%2?tireMat:tireMat2);
     tire.position.set(pp.x,0.4,pp.z);WORLD.trackGroup.add(tire);});}
 // פנסי רחוב
 const poleGeo=new THREE.CylinderGeometry(0.09,0.09,7,6);
 const poleMat=new THREE.MeshLambertMaterial({color:0x39415e});
 const bulbGeo=new THREE.SphereGeometry(0.32,8,8);
 const bulbMat=new THREE.MeshBasicMaterial({color:0xffe9a8});
 for(let i=0;i<N;i+=14){const pt=WORLD.trackPts[i];const n=new THREE.Vector3(-pt.t.z,0,pt.t.x);
   const side=(i/14)%2?1:-1;const pp=pt.p.clone().addScaledVector(n,side*(roadW/2+2.6));
   const pole=new THREE.Mesh(poleGeo,poleMat);pole.position.set(pp.x,3.5,pp.z);WORLD.trackGroup.add(pole);
   const bulb=new THREE.Mesh(bulbGeo,bulbMat);bulb.position.set(pp.x,7.1,pp.z);WORLD.trackGroup.add(bulb);
   const halo=glowSprite(0xffd98a,7.5,0.5);halo.position.copy(bulb.position);WORLD.trackGroup.add(halo);
   const puddle=new THREE.Mesh(new THREE.CircleGeometry(rand(2.4,4.2),18),
     new THREE.MeshBasicMaterial({color:(i/14)%2?0xff9e2c:0xff3d1e,transparent:true,opacity:0.15,
       blending:THREE.AdditiveBlending,depthWrite:false}));
   puddle.rotation.x=-Math.PI/2;puddle.position.set(pp.x*0.985,0.06,pp.z*0.985);
   puddle.scale.y=0.45;WORLD.trackGroup.add(puddle);}
 WORLD._instParent=null;
}
function makeSidewalkTexture(){
 const c=document.createElement('canvas');c.width=128;c.height=128;const x=c.getContext('2d');
 x.fillStyle='#2c3044';x.fillRect(0,0,128,128);
 for(let i=0;i<700;i++){x.fillStyle='rgba(255,255,255,'+(Math.random()*0.07)+')';
   x.fillRect(Math.random()*128,Math.random()*128,2,2);}
 x.strokeStyle='rgba(8,10,20,.85)';x.lineWidth=3;
 x.strokeRect(1,1,126,126);x.beginPath();x.moveTo(0,64);x.lineTo(128,64);x.stroke();
 x.fillStyle='#ffd54f';x.fillRect(0,0,10,128);
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;
}
function instancedMesh(geo,mat,transforms,shadow){
 const im=new THREE.InstancedMesh(geo,mat,transforms.length);
 const m=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),v=new THREE.Vector3(),sc=new THREE.Vector3(1,1,1);
 transforms.forEach((t,i)=>{
   e.set(t.rx||0,t.ry||0,t.rz||0);q.setFromEuler(e);
   v.set(t.x,t.y,t.z);sc.set(t.sx||1,t.sy||1,t.sz||1);
   m.compose(v,q,sc);im.setMatrixAt(i,m);
 });
 im.instanceMatrix.needsUpdate=true;
 if(shadow)im.castShadow=true;
 im.receiveShadow=true;
 (WORLD._instParent||scene).add(im);return im;
}
function buildTrackFurniture(N,roadW){
 const dark=new THREE.MeshStandardMaterial({color:0x232838,roughness:0.7,metalness:0.4});
 const chrome=new THREE.MeshStandardMaterial({color:0xb9c6da,roughness:0.3,metalness:0.9,envMap:ENV_TEX,envMapIntensity:0.8});
 // מעקות בטיחות (instancing)
 const rails=[],posts=[];
 for(let i=0;i<N;i+=6){const pt=WORLD.trackPts[i];const n=new THREE.Vector3(-pt.t.z,0,pt.t.x);
   const heading=Math.atan2(pt.t.x,pt.t.z);
   [-1,1].forEach(side=>{
     const pp=pt.p.clone().addScaledVector(n,side*(roadW/2+2.1));
     rails.push({x:pp.x,y:0.72,z:pp.z,ry:heading});
     posts.push({x:pp.x,y:0.42,z:pp.z});
   });}
 instancedMesh(new THREE.BoxGeometry(0.16,0.5,7.4),chrome,rails);
 instancedMesh(new THREE.BoxGeometry(0.18,0.85,0.18),dark,posts);
 // מעברי חצייה (instancing) + רמזורים
 const stripes=[];
 for(let i=24;i<N;i+=56){const pt=WORLD.trackPts[i];const n=new THREE.Vector3(-pt.t.z,0,pt.t.x);
   const heading=Math.atan2(pt.t.x,pt.t.z);
   for(let k=-3;k<=3;k++){const pp=pt.p.clone().addScaledVector(n,k*2.2);
     stripes.push({x:pp.x,y:0.055,z:pp.z,rx:-Math.PI/2,rz:-heading});}
   [-1,1].forEach(side=>{
     const pp=pt.p.clone().addScaledVector(n,side*(roadW/2+3.1));
     const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.09,5.6,6),dark);
     pole.position.set(pp.x,2.8,pp.z);pole.castShadow=true;WORLD.trackGroup.add(pole);
     const box=new THREE.Mesh(new THREE.BoxGeometry(0.55,1.5,0.4),dark);
     box.position.set(pp.x,5.4,pp.z);box.rotation.y=heading;WORLD.trackGroup.add(box);
     [0xff1744,0xffb300,0x00e676].forEach((col,j)=>{
       const lamp=new THREE.Mesh(new THREE.SphereGeometry(0.17,10,10),
         new THREE.MeshBasicMaterial({color:j===2?col:0x2a2f42}));
       const off=new THREE.Vector3(Math.sin(heading),0,Math.cos(heading)).multiplyScalar(-0.24*side);
       lamp.position.set(pp.x+off.x,5.85-j*0.45,pp.z+off.z);WORLD.trackGroup.add(lamp);
       if(j===2){const gl=glowSprite(col,1.7,0.55);gl.position.copy(lamp.position);WORLD.trackGroup.add(gl);}
     });
   });}
 instancedMesh(new THREE.PlaneGeometry(1.25,4.6),
   new THREE.MeshBasicMaterial({color:0xf4f7ff,transparent:true,opacity:0.82}),stripes);
 // קונוסים (instancing)
 const cones=[],bands=[];
 for(let i=10;i<N;i+=21){const pt=WORLD.trackPts[i];const n=new THREE.Vector3(-pt.t.z,0,pt.t.x);
   const side=(i/21)%2?1:-1;
   const pp=pt.p.clone().addScaledVector(n,side*(roadW/2-0.9));
   cones.push({x:pp.x,y:0.43,z:pp.z});bands.push({x:pp.x,y:0.45,z:pp.z});}
 instancedMesh(new THREE.ConeGeometry(0.34,0.85,10),
   new THREE.MeshStandardMaterial({color:0xff6a00,roughness:0.6,emissive:0xff6a00,emissiveIntensity:0.25}),cones,true);
 instancedMesh(new THREE.CylinderGeometry(0.2,0.25,0.18,10),
   new THREE.MeshBasicMaterial({color:0xffffff}),bands);
 // עצי דקל (instancing)
 const trunks=[],leaves=[];
 for(let i=4;i<N;i+=13){const pt=WORLD.trackPts[i];const n=new THREE.Vector3(-pt.t.z,0,pt.t.x);
   const side=(i/13)%2?1:-1;
   const pp=pt.p.clone().addScaledVector(n,side*(roadW/2+6.4));
   trunks.push({x:pp.x,y:2.7,z:pp.z,rz:rand(-0.07,0.07)});
   for(let k=0;k<6;k++){const a=k/6*Math.PI*2;
     leaves.push({x:pp.x+Math.cos(a)*1.25,y:5.9,z:pp.z+Math.sin(a)*1.25,
       rx:Math.sin(a)*1.15,rz:-Math.cos(a)*1.15});}}
 instancedMesh(new THREE.CylinderGeometry(0.16,0.26,5.4,7),
   new THREE.MeshStandardMaterial({color:0x4a3626,roughness:0.95}),trunks,true);
 instancedMesh(new THREE.ConeGeometry(0.5,3.6,5),
   new THREE.MeshStandardMaterial({color:0x14663c,roughness:0.85,emissive:0x0a3d22,emissiveIntensity:0.35}),leaves);
 // גשר מעל המסלול
 const bp=WORLD.trackPts[Math.floor(N*0.38)];
 const bHeading=Math.atan2(bp.t.x,bp.t.z);
 const deck=new THREE.Mesh(new THREE.BoxGeometry(64,1.6,11),
   new THREE.MeshStandardMaterial({color:0x2a3050,roughness:0.6,metalness:0.35}));
 deck.position.set(bp.p.x,10.5,bp.p.z);deck.rotation.y=bHeading+Math.PI/2;
 deck.castShadow=true;WORLD.trackGroup.add(deck);
 const deckGlow=new THREE.Mesh(new THREE.BoxGeometry(64,0.35,0.35),
   new THREE.MeshBasicMaterial({color:0xff9e2c}));
 deckGlow.position.set(bp.p.x,9.6,bp.p.z);deckGlow.rotation.y=bHeading+Math.PI/2;WORLD.trackGroup.add(deckGlow);
 [-24,24].forEach(off=>{const n=new THREE.Vector3(-bp.t.z,0,bp.t.x);
   const pp=bp.p.clone().addScaledVector(n,off);
   const pillar=new THREE.Mesh(new THREE.CylinderGeometry(1.5,1.9,10.5,10),dark);
   pillar.position.set(pp.x,5.25,pp.z);pillar.castShadow=true;WORLD.trackGroup.add(pillar);});
 const bridgeSign=new THREE.Mesh(new THREE.PlaneGeometry(26,3),
   new THREE.MeshBasicMaterial({map:makeSignTexture('🌅 מהירות שיא','#ff9e2c','rgba(6,8,26,.95)'),transparent:true,side:THREE.DoubleSide}));
 bridgeSign.position.set(bp.p.x,12.6,bp.p.z);bridgeSign.rotation.y=bHeading;WORLD.trackGroup.add(bridgeSign);
}
function buildShowroom(){
 showroom=new THREE.Group();
 const platform=new THREE.Mesh(new THREE.CylinderGeometry(6.4,6.9,0.5,40),
   new THREE.MeshStandardMaterial({color:0x050508,roughness:0.22,metalness:0.75,envMap:ENV_TEX,envMapIntensity:0.9}));
 platform.position.y=0.25;platform.receiveShadow=true;showroom.add(platform);
 const ring=new THREE.Mesh(new THREE.TorusGeometry(6.4,0.09,8,60),
   new THREE.MeshBasicMaterial({color:0xff3d1e}));
 ring.rotation.x=Math.PI/2;ring.position.y=0.52;showroom.add(ring);
 const ring2=new THREE.Mesh(new THREE.TorusGeometry(5.1,0.05,8,60),
   new THREE.MeshBasicMaterial({color:0xff9e2c}));
 ring2.rotation.x=Math.PI/2;ring2.position.y=0.52;showroom.add(ring2);
 [[-7,9,-5,0xff9e2c],[7,9,-5,0xff3d1e],[0,11,8,0xffffff]].forEach(([x,y,z,col])=>{
   const sp=new THREE.SpotLight(col,210,46,0.6,0.55,1.5);
   sp.position.set(x,y,z);showroom.add(sp);showroom.add(sp.target);
   const gl=glowSprite(col,5.5,0.65);gl.position.set(x,y,z);showroom.add(gl);});
 showroom.visible=false;scene.add(showroom);
}
function applyEnvironment(envId,silent){
 const env=ENVIRONMENTS[envId]||ENVIRONMENTS.city;
 save.settings.env=envId;if(!silent)persist();
 scene.background=new THREE.Color(env.sky);
 if(WORLD.skyDome&&SKY_TEX[envId])WORLD.skyDome.material.map=SKY_TEX[envId];
 if(WORLD.starPts)WORLD.starPts.visible=envId==='city';
 scene.fog=new THREE.Fog(env.fog,env.fogNear,env.fogFar);
 ambLight.color.setHex(env.amb);ambLight.intensity=env.ambI;
 sunLight.color.setHex(env.sun);sunLight.intensity=env.sunI;
 sunLight.position.set(envId==='city'?-140:260,envId==='city'?240:150,envId==='canyon'?-180:120);
 hemiLight.color.setHex(env.hemiSky);hemiLight.groundColor.setHex(env.hemiGround);
 if(WORLD.groundMesh)WORLD.groundMesh.material.color.setHex(env.ground);
 if(seaMesh)seaMesh.visible=envId==='coast';
 if(WORLD.sunSprite){WORLD.sunSprite.visible=envId!=='city';
   WORLD.sunSprite.material.color.setHex(envId==='coast'?0xff8a3c:0xffd9a0);}
 if(WORLD.moonMesh)WORLD.moonMesh.visible=envId==='city';
 if(WORLD.cityGroup)WORLD.cityGroup.visible=envId!=='canyon';
 if(WORLD.desertGroup)WORLD.desertGroup.visible=envId==='canyon';
 if(WORLD.sunSprite&&envId==='canyon'){WORLD.sunSprite.material.color.setHex(0xff6a1a);WORLD.sunSprite.scale.set(520,520,1);WORLD.sunSprite.position.set(760,120,-420);}
 else if(WORLD.sunSprite){WORLD.sunSprite.scale.set(340,340,1);WORLD.sunSprite.position.set(760,150,-420);}
 if(rainPts)rainPts.visible=env.rain&&qualityTier()>0;
 document.querySelectorAll('[data-env]').forEach(x=>x.style.outline=
   x.dataset.env===envId?'3px solid #ffd54f':'');
 if(!silent)toast('🌍 סביבה: '+env.label);
}
function makeRoadTexture(){
 const c=document.createElement('canvas');c.width=512;c.height=512;const x=c.getContext('2d');
 x.fillStyle='#1d2029';x.fillRect(0,0,512,512);
 for(let i=0;i<5200;i++){const g=28+Math.random()*46;
   x.fillStyle='rgb('+g+','+(g+3)+','+(g+10)+')';
   x.fillRect(Math.random()*512,Math.random()*512,2,2);}
 // כתמי רטיבות וסדקים
 for(let i=0;i<26;i++){const gx=Math.random()*512,gy=Math.random()*512,r=26+Math.random()*90;
   const gr=x.createRadialGradient(gx,gy,2,gx,gy,r);
   gr.addColorStop(0,'rgba(8,10,18,.55)');gr.addColorStop(1,'rgba(8,10,18,0)');
   x.fillStyle=gr;x.beginPath();x.arc(gx,gy,r,0,7);x.fill();}
 x.strokeStyle='rgba(5,6,10,.8)';x.lineWidth=1.6;
 for(let i=0;i<12;i++){x.beginPath();let px=Math.random()*512,py=Math.random()*512;x.moveTo(px,py);
   for(let k=0;k<6;k++){px+=rand(-42,42);py+=rand(-42,42);x.lineTo(px,py);}x.stroke();}
 // השתקפויות ניאון מרוחות על כביש רטוב
 ['rgba(255,61,30,.18)','rgba(255,158,44,.18)','rgba(255,122,26,.14)'].forEach((col,i)=>{
   for(let k=0;k<16;k++){x.fillStyle=col;
     x.fillRect(30+i*170+rand(-24,24),Math.random()*512,3+Math.random()*5,40+Math.random()*130);}});
 const drawMarkings=()=>{
 x.fillStyle='#eef2ff';x.fillRect(10,0,7,512);x.fillRect(495,0,7,512);
 x.fillStyle='#ffd54f';x.fillRect(250,16,11,150);
 x.fillStyle='rgba(240,246,255,.85)';x.fillRect(124,16,7,110);x.fillRect(381,16,7,110);
 // חריצי צמיגים כהים
 x.fillStyle='rgba(0,0,0,.28)';x.fillRect(70,0,26,512);x.fillRect(416,0,26,512);
 };
 drawMarkings();
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;
 t.anisotropy=4;
 // אספלט צילומי CC0 (Poly Haven asphalt_02, מוקטן) מתחת לסימונים
 const img=new Image();
 img.onload=()=>{x.globalAlpha=1;x.drawImage(img,0,0,512,512);
   x.fillStyle='rgba(6,8,20,.42)';x.fillRect(0,0,512,512);
   ['rgba(255,61,30,.16)','rgba(255,158,44,.16)','rgba(255,122,26,.12)'].forEach((col,i)=>{
     for(let k=0;k<14;k++){x.fillStyle=col;
       x.fillRect(30+i*170+rand(-24,24),Math.random()*512,3+Math.random()*5,40+Math.random()*130);}});
   drawMarkings();t.needsUpdate=true;};
 img.src='asphalt.jpg';
 return t;
}
function makeGlowTexture(){
 const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');
 const gr=x.createRadialGradient(64,64,2,64,64,62);
 gr.addColorStop(0,'rgba(255,255,255,.95)');gr.addColorStop(0.35,'rgba(255,255,255,.4)');
 gr.addColorStop(1,'rgba(255,255,255,0)');
 x.fillStyle=gr;x.fillRect(0,0,128,128);
 return new THREE.CanvasTexture(c);
}
let GLOW_TEX=null;
function glowSprite(color,size,opacity){
 if(!GLOW_TEX)GLOW_TEX=makeGlowTexture();
 const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:GLOW_TEX,color,transparent:true,
   opacity:opacity==null?0.75:opacity,blending:THREE.AdditiveBlending,depthWrite:false}));
 sp.scale.set(size,size,1);return sp;
}
function makeSignTexture(text,fg,bg){
 const c=document.createElement('canvas');c.width=512;c.height=96;const x=c.getContext('2d');
 x.fillStyle=bg;x.fillRect(0,0,512,96);
 x.font='900 52px Arial';x.textAlign='center';x.textBaseline='middle';
 x.shadowColor=fg;x.shadowBlur=18;x.fillStyle=fg;x.fillText(text,256,50);
 return new THREE.CanvasTexture(c);
}
function makeBuildingTexture(hue){
 const c=document.createElement('canvas');c.width=256;c.height=512;const x=c.getContext('2d');
 const base=x.createLinearGradient(0,0,256,0);
 base.addColorStop(0,'hsl('+hue+',34%,'+(9+Math.random()*6)+'%)');
 base.addColorStop(0.5,'hsl('+hue+',30%,'+(15+Math.random()*7)+'%)');
 base.addColorStop(1,'hsl('+hue+',36%,'+(8+Math.random()*5)+'%)');
 x.fillStyle=base;x.fillRect(0,0,256,512);
 // קווי קומות ומרפסות
 for(let r=0;r<20;r++){
   x.fillStyle='rgba(0,0,0,.4)';x.fillRect(0,12+r*25,256,2);
   for(let col=0;col<7;col++){
     const wx=12+col*35,wy=16+r*25;
     if(Math.random()<0.62){
       const warm=Math.random()<0.78;
       x.fillStyle=warm?'rgba(255,222,150,.96)':'rgba(165,228,255,.96)';
       x.fillRect(wx,wy,20,14);
       x.fillStyle='rgba(255,255,255,.5)';x.fillRect(wx,wy,20,3);
       if(Math.random()<0.3){x.fillStyle='rgba(10,12,24,.75)';x.fillRect(wx+9,wy,2,14);}
     } else {x.fillStyle='rgba(16,22,44,.9)';x.fillRect(wx,wy,20,14);}
     if(Math.random()<0.22){ // מזגן / מרפסת
       x.fillStyle='rgba(190,200,220,.85)';x.fillRect(wx+3,wy+15,14,6);}
   }
 }
 // חזית מסחרית מוארת בתחתית
 x.fillStyle=hue%2?'rgba(255,61,30,.88)':'rgba(255,158,44,.85)';x.fillRect(0,478,256,34);
 x.fillStyle='rgba(20,14,8,.9)';
 for(let i=0;i<6;i++)x.fillRect(10+i*42,484,28,24);
 const t=new THREE.CanvasTexture(c);t.anisotropy=4;return t;
}
const SIGNS=['מהירות שיא','שקיעה מדברית','קפה 24','מוסך','פיצה','מלון כוכב','ניטרו','מועדון','שוק לילה','תחנת דלק','קולנוע','בית קפה'];
const SIGN_COLORS=['#ff6a1a','#ffb347','#ff3d1e','#ffd9a0','#ff9e2c','#ffffff'];
function distToTrack(x,z){
 let best=1e9;for(let i=0;i<WORLD.trackPts.length;i+=4){const p=WORLD.trackPts[i].p;
  const d=(p.x-x)*(p.x-x)+(p.z-z)*(p.z-z);if(d<best)best=d;}
 return Math.sqrt(best);
}
function buildCity(){
 WORLD.cityGroup=new THREE.Group();scene.add(WORLD.cityGroup);
 const textures=[0,1,2,3,4,5].map(()=>makeBuildingTexture(rand(215,275)));
 const buildingTransforms=textures.map(()=>[]),roofTransforms=[];
 let placed=0,tries=0;
 while(placed<150&&tries<2600){tries++;
   const ang=rand(0,Math.PI*2),rad=rand(40,560);
   const x=Math.cos(ang)*rad,z=Math.sin(ang)*rad;
   if(distToTrack(x,z)<30)continue;
   const w=rand(16,34),d=rand(16,34),h=rand(22,105);
   const rotY=rand(0,Math.PI);
   buildingTransforms[placed%textures.length].push({x,y:h/2,z,ry:rotY,sx:w,sy:h,sz:d});
   if(placed%3===0){ // גג: חדר מדרגות, אנטנה
     roofTransforms.push({x,y:h+1.6,z,ry:rotY,sx:w*0.4,sy:3.2,sz:d*0.4});
     const ant=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.07,9,5),
       new THREE.MeshStandardMaterial({color:0x8fa3c8,metalness:0.8,roughness:0.4}));
     ant.position.set(x+rand(-4,4),h+4.5,z+rand(-4,4));WORLD.cityGroup.add(ant);
     const antLight=glowSprite(0xff1744,2.6,0.8);
     antLight.position.set(ant.position.x,h+9.1,ant.position.z);WORLD.cityGroup.add(antLight);
   }
   if(placed%11===0){ // שלט חוצות גדול
     const bb=new THREE.Mesh(new THREE.PlaneGeometry(24,6),
       new THREE.MeshBasicMaterial({map:makeSignTexture(SIGNS[(placed*3)%SIGNS.length],
         SIGN_COLORS[(placed*2)%SIGN_COLORS.length],'rgba(8,8,28,.96)'),transparent:true,side:THREE.DoubleSide}));
     bb.position.set(x,h+5.5,z);bb.rotation.y=rand(0,Math.PI*2);WORLD.cityGroup.add(bb);
     const bbGlow=glowSprite(placed%22?0xff3d1e:0xff9e2c,16,0.18);bbGlow.position.copy(bb.position);WORLD.cityGroup.add(bbGlow);
   }
   WORLD.buildings.push({x,z,r:Math.max(w,d)*0.62});
   if(placed%9===0){ // שלט ניאון בעברית
     const sign=new THREE.Mesh(new THREE.PlaneGeometry(rand(12,20),2.6),
       new THREE.MeshBasicMaterial({map:makeSignTexture(SIGNS[placed%SIGNS.length],SIGN_COLORS[placed%SIGN_COLORS.length],'rgba(8,8,24,0.92)'),transparent:true,side:THREE.DoubleSide}));
     sign.position.set(x,h*rand(0.45,0.8),z);sign.rotation.y=rand(0,Math.PI*2);
     WORLD.cityGroup.add(sign);
   }
   placed++;
 }
 // בניינים ב־instancing לפי טקסטורה (6 קריאות ציור במקום 150)
 WORLD._instParent=WORLD.cityGroup;
 buildingTransforms.forEach((list,i)=>{
   if(!list.length)return;
   const tex=textures[i];
   instancedMesh(new THREE.BoxGeometry(1,1,1),
     new THREE.MeshLambertMaterial({map:tex,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:0.5}),
     list,true);
 });
 instancedMesh(new THREE.BoxGeometry(1,1,1),
   new THREE.MeshStandardMaterial({color:0x3a2430,roughness:0.85}),roofTransforms);
 WORLD._instParent=null;
 // מגדל מרכזי
 const tower=new THREE.Mesh(new THREE.CylinderGeometry(7,11,190,10),
   new THREE.MeshLambertMaterial({map:makeBuildingTexture(265)}));
 tower.position.set(0,95,0);WORLD.cityGroup.add(tower);WORLD.buildings.push({x:0,z:0,r:14});
 const beacon=new THREE.Mesh(new THREE.SphereGeometry(2.4,10,10),new THREE.MeshBasicMaterial({color:0xff3d1e}));
 beacon.position.set(0,193,0);WORLD.cityGroup.add(beacon);WORLD.beacon=beacon;
}
function makeSkyTexture(top,mid,low){
 const c=document.createElement('canvas');c.width=64;c.height=512;const x=c.getContext('2d');
 const gr=x.createLinearGradient(0,0,0,512);
 gr.addColorStop(0,top);gr.addColorStop(0.52,mid);gr.addColorStop(0.72,low);gr.addColorStop(1,low);
 x.fillStyle=gr;x.fillRect(0,0,64,512);
 const t=new THREE.CanvasTexture(c);return t;
}
const SKY_TEX={};
function buildSky(){
 // כיפת שמיים מדורגת — שקיעה אמיתית, לא רקע שטוח
 SKY_TEX.city=makeSkyTexture('#05030f','#150a2e','#2a1038');
 SKY_TEX.coast=makeSkyTexture('#2a1440','#8a2d4d','#ff8a3c');
 SKY_TEX.canyon=makeSkyTexture('#2a0e24','#7a2436','#ff7a1a');
 const dome=new THREE.Mesh(new THREE.SphereGeometry(1100,24,16),
   new THREE.MeshBasicMaterial({map:SKY_TEX.canyon,side:THREE.BackSide,fog:false,depthWrite:false}));
 dome.renderOrder=-10;scene.add(dome);WORLD.skyDome=dome;
 const starGeo=new THREE.BufferGeometry();const sp=[];
 for(let i=0;i<700;i++){const a=rand(0,Math.PI*2),e=rand(0.12,1.4),r=900;
   sp.push(Math.cos(a)*Math.cos(e)*r,Math.sin(e)*r,Math.sin(a)*Math.cos(e)*r);}
 starGeo.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));
 WORLD.starPts=new THREE.Points(starGeo,new THREE.PointsMaterial({color:0xcfe4ff,size:2.2,sizeAttenuation:false,fog:false}));scene.add(WORLD.starPts);
 const moon=new THREE.Mesh(new THREE.CircleGeometry(34,24),new THREE.MeshBasicMaterial({color:0xf4f7ff}));
 moon.position.set(-520,430,-700);moon.lookAt(0,0,0);scene.add(moon);WORLD.moonMesh=moon;
 const moonGlow=glowSprite(0xcfe4ff,190,0.4);moonGlow.position.copy(moon.position);scene.add(moonGlow);
 WORLD.moonGlow=moonGlow;
 const sunSpr=glowSprite(0xff8a3c,340,0.95);
 sunSpr.position.set(760,150,-420);scene.add(sunSpr);WORLD.sunSprite=sunSpr;
 // עננים רכים
 for(let i=0;i<16;i++){
   const cloud=glowSprite(0x8fa8d8,rand(180,340),0.1);
   cloud.position.set(rand(-800,800),rand(230,420),rand(-800,800));
   cloud.scale.y*=0.32;scene.add(cloud);
 }
 // ים לסביבת החוף
 seaMesh=new THREE.Mesh(new THREE.PlaneGeometry(1500,620),
   new THREE.MeshStandardMaterial({color:0x14406e,roughness:0.18,metalness:0.55,envMap:ENV_TEX,envMapIntensity:1.1,transparent:true,opacity:0.94}));
 seaMesh.rotation.x=-Math.PI/2;seaMesh.position.set(0,-0.02,-760);
 seaMesh.visible=false;scene.add(seaMesh);
 // גשם (נקודות נופלות סביב המצלמה)
 const rainCount=1400,rainPos=new Float32Array(rainCount*3);
 for(let i=0;i<rainCount;i++){
   rainPos[i*3]=rand(-70,70);rainPos[i*3+1]=rand(0,55);rainPos[i*3+2]=rand(-70,70);}
 const rainGeo=new THREE.BufferGeometry();
 rainGeo.setAttribute('position',new THREE.BufferAttribute(rainPos,3));
 rainPts=new THREE.Points(rainGeo,new THREE.PointsMaterial({color:0xaed6ff,size:0.55,
   transparent:true,opacity:0.55}));
 scene.add(rainPts);
}
function updateRain(dt){
 if(!rainPts||!rainPts.visible)return;
 const pos=rainPts.geometry.attributes.position;
 const cx=camera.position.x,cz=camera.position.z;
 for(let i=0;i<pos.count;i++){
   let y=pos.getY(i)-58*dt;
   if(y<0)y=55;
   pos.setY(i,y);
   let x=pos.getX(i),z=pos.getZ(i);
   if(Math.abs(x-cx)>75)x=cx+rand(-70,70);
   if(Math.abs(z-cz)>75)z=cz+rand(-70,70);
   pos.setX(i,x);pos.setZ(i,z);
 }
 pos.needsUpdate=true;
}
function trackPointAt(s,lane){
 const u=((s%WORLD.trackLen)+WORLD.trackLen)%WORLD.trackLen/WORLD.trackLen;
 const p=curve.getPointAt(u),t=curve.getTangentAt(u);
 const n=new THREE.Vector3(-t.z,0,t.x);
 return {pos:p.clone().addScaledVector(n,lane||0),tan:t,heading:Math.atan2(t.x,t.z)};
}
function nearestTrackS(pos,lastS){
 // חיפוש מקומי סביב המיקום האחרון + גיבוי גלובלי מדולל
 const N=WORLD.trackPts.length;let best=1e18,bestI=0;
 const center=Math.floor(((lastS%WORLD.trackLen)+WORLD.trackLen)%WORLD.trackLen/WORLD.trackLen*N);
 for(let k=-40;k<=40;k++){const i=(center+k+N)%N;const p=WORLD.trackPts[i].p;
   const d=(p.x-pos.x)**2+(p.z-pos.z)**2;if(d<best){best=d;bestI=i;}}
 if(best>3600){for(let i=0;i<N;i+=2){const p=WORLD.trackPts[i].p;
   const d=(p.x-pos.x)**2+(p.z-pos.z)**2;if(d<best){best=d;bestI=i;}}}
 return {s:WORLD.trackPts[bestI].s,dist:Math.sqrt(best),idx:bestI};
}

/* ---------- בניית מכונית תלת־ממדית (גרסה 4: גוף lofted) ----------
   הגוף נבנה מלופטינג של חתכי־רוחב לאורך המכונית: תחנות (stations)
   עם רוחב/גובה/כתף משתנים, ופרופיל חתך חלק (Catmull-Rom). כך מתקבלות
   צלליות ריאליסטיות — חרטום נמוך, כנפיים תפוחות, תא דמעה — בלי קופסאות.
   כל הדגמים מקוריים; אין שמות/לוגואים/סמלי מותגים. */
const LIVERY_NAMES=['בלי פסים','פס מרכזי כפול','פס צד ספורטיבי','מספר מרוץ'];
const WHEEL_COLORS=[0xe3ebf7,0x15171f,0xffd600,0xff3d1e,0xff9e2c];
const WHEEL_NAMES=['כסף','שחור מט','זהב','מג׳נטה','ציאן'];
let CAR_STYLE={livery:1,wheel:0};

/* ארכיטיפים: keys = תחנות גוף [t(-.5 אחורה.. .5 קדימה), חצי־רוחב יחסי,
   גובה עליון, גובה תחתון, גובה כתף, רוחב עליון יחסי, כיפת מרכז]
   cab = תא נוסעים; cabKeys=[t, חצי־רוחב יחסי, גובה יחסי חגורה->גג] */
const ARCH={
 gt:{len:5.02,wid:1.98,wb:3.02,wr:[0.365,0.385],rim:'twin5',spoiler:'lip',grille:'oval',lights:'swept',
  keys:[[-.5,.84,.90,.32,.64,.70,.02],[-.46,.96,.97,.24,.69,.78,.03],[-.32,1.0,1.0,.20,.71,.82,.03],
   [-.16,.965,.94,.18,.69,.80,.02],[0,.95,.92,.18,.68,.78,.02],[.16,.955,.90,.18,.67,.76,.025],
   [.30,.99,.855,.18,.65,.74,.03],[.42,.955,.77,.20,.59,.66,.02],[.485,.80,.65,.27,.51,.52,.01],[.5,.52,.54,.36,.45,.38,0]],
  cab:{z:-0.42,len:2.25,wid:1.60,belt:0.90,roof:1.37,roofMat:'body',
   keys:[[-.5,.52,.10],[-.38,.84,.62],[-.18,.97,.94],[.05,1,.99],[.28,.94,.88],[.44,.78,.48],[.5,.5,.12]]}},
 ev:{len:4.92,wid:1.96,wb:2.96,wr:[0.37,0.37],rim:'turbine',spoiler:'lip',grille:'none',lights:'bar',
  keys:[[-.5,.86,.94,.32,.68,.72,.02],[-.45,.97,1.0,.24,.71,.80,.03],[-.30,1.0,1.01,.20,.72,.83,.03],
   [-.12,.97,.96,.18,.70,.81,.02],[.05,.955,.92,.18,.68,.79,.02],[.20,.96,.87,.18,.66,.76,.025],
   [.31,.99,.83,.18,.64,.73,.03],[.43,.95,.72,.21,.57,.62,.015],[.49,.78,.60,.29,.50,.48,.005],[.5,.5,.52,.37,.44,.36,0]],
  cab:{z:-0.18,len:2.95,wid:1.62,belt:0.92,roof:1.43,roofMat:'glass',
   keys:[[-.5,.48,.06],[-.40,.80,.42],[-.22,.95,.80],[0,1,.99],[.22,.95,.90],[.40,.80,.52],[.5,.46,.10]]}},
 german:{len:4.56,wid:1.99,wb:2.72,wr:[0.36,0.39],rim:'twin5',spoiler:'ducktail',grille:'intakes',lights:'round',
  keys:[[-.5,.88,.86,.34,.62,.68,.02],[-.45,1.0,.94,.25,.68,.76,.03],[-.30,1.02,1.0,.20,.71,.80,.035],
   [-.14,.98,.96,.18,.69,.79,.02],[.02,.955,.90,.18,.67,.77,.02],[.18,.95,.85,.18,.65,.74,.025],
   [.30,.965,.82,.18,.63,.72,.03],[.42,.93,.72,.21,.56,.62,.015],[.49,.76,.60,.29,.49,.47,.005],[.5,.48,.52,.37,.43,.34,0]],
  cab:{z:0.02,len:2.05,wid:1.58,belt:0.90,roof:1.31,roofMat:'body',
   keys:[[-.5,.50,.08],[-.36,.82,.58],[-.14,.97,.93],[.10,1,.99],[.30,.93,.84],[.45,.74,.42],[.5,.46,.10]]}},
 supercar:{len:4.72,wid:2.05,wb:2.78,wr:[0.365,0.40],rim:'mesh',spoiler:'wing',grille:'intakes',lights:'slim',
  keys:[[-.5,.90,.88,.34,.60,.72,.015],[-.45,1.0,.93,.26,.64,.80,.025],[-.30,1.02,.95,.21,.66,.84,.03],
   [-.12,.97,.86,.18,.62,.80,.02],[.05,.94,.78,.17,.58,.74,.02],[.20,.955,.72,.17,.55,.70,.02],
   [.31,.99,.70,.17,.54,.68,.025],[.43,.95,.60,.20,.48,.56,.01],[.49,.76,.50,.28,.42,.42,.005],[.5,.46,.44,.34,.38,.30,0]],
  cab:{z:0.34,len:1.95,wid:1.56,belt:0.80,roof:1.13,roofMat:'body',
   keys:[[-.5,.46,.06],[-.34,.80,.55],[-.10,.96,.92],[.14,1,.99],[.32,.92,.82],[.46,.70,.38],[.5,.42,.08]]}},
 britgt:{len:4.82,wid:2.0,wb:2.92,wr:[0.37,0.39],rim:'classic5',spoiler:'lip',grille:'mesh',lights:'round2',
  keys:[[-.5,.85,.92,.32,.66,.72,.02],[-.45,.97,.99,.24,.70,.79,.03],[-.30,1.0,1.01,.20,.72,.82,.03],
   [-.14,.965,.95,.18,.70,.80,.02],[.03,.95,.92,.18,.68,.78,.02],[.18,.955,.89,.18,.67,.76,.025],
   [.31,.99,.85,.18,.65,.74,.03],[.43,.95,.75,.21,.58,.64,.015],[.49,.79,.62,.29,.50,.49,.005],[.5,.5,.53,.37,.44,.36,0]],
  cab:{z:-0.30,len:2.2,wid:1.60,belt:0.91,roof:1.36,roofMat:'body',
   keys:[[-.5,.52,.10],[-.37,.84,.60],[-.16,.97,.93],[.06,1,.99],[.28,.94,.87],[.44,.77,.46],[.5,.5,.12]]}},
 limo:{len:5.42,wid:2.04,wb:3.36,wr:[0.38,0.38],rim:'mesh',spoiler:'none',grille:'slats',lights:'swept',
  keys:[[-.5,.86,1.0,.34,.74,.74,.02],[-.46,.97,1.05,.26,.77,.81,.03],[-.31,1.0,1.06,.22,.78,.84,.03],
   [-.12,.98,1.02,.20,.76,.82,.02],[.08,.965,1.0,.20,.75,.80,.02],[.24,.97,.97,.20,.73,.78,.025],
   [.32,.99,.94,.20,.72,.76,.03],[.44,.95,.84,.23,.65,.66,.015],[.49,.80,.70,.31,.56,.50,.005],[.5,.52,.60,.39,.50,.38,0]],
  cab:{z:-0.25,len:3.1,wid:1.72,belt:1.0,roof:1.52,roofMat:'body',
   keys:[[-.5,.55,.14],[-.40,.86,.68],[-.18,.98,.96],[.08,1,.99],[.30,.95,.90],[.45,.80,.52],[.5,.52,.14]]}},
 muscle:{len:4.84,wid:2.04,wb:2.90,wr:[0.37,0.40],rim:'classic5',spoiler:'ducktail',grille:'wide',lights:'round2',
  keys:[[-.5,.88,.94,.34,.68,.74,.015],[-.45,.98,1.0,.26,.72,.82,.02],[-.30,1.01,1.02,.21,.73,.85,.025],
   [-.12,.97,.96,.19,.70,.82,.015],[.05,.955,.95,.19,.69,.80,.02],[.20,.96,.95,.19,.69,.79,.025],
   [.31,.99,.94,.19,.68,.77,.03],[.43,.96,.86,.22,.62,.66,.015],[.49,.80,.72,.30,.54,.50,.005],[.5,.52,.62,.38,.48,.38,0]],
  cab:{z:-0.38,len:2.05,wid:1.62,belt:0.94,roof:1.36,roofMat:'body',
   keys:[[-.5,.52,.12],[-.36,.84,.64],[-.14,.97,.95],[.08,1,.99],[.30,.93,.85],[.45,.75,.44],[.5,.48,.12]]}},
 drift:{len:4.48,wid:1.96,wb:2.68,wr:[0.36,0.38],rim:'mesh',spoiler:'wing',grille:'intakes',lights:'slim',
  keys:[[-.5,.86,.88,.33,.63,.70,.015],[-.45,.97,.94,.25,.67,.78,.025],[-.30,1.0,.96,.20,.69,.81,.03],
   [-.12,.96,.90,.18,.66,.78,.02],[.05,.94,.86,.18,.64,.76,.02],[.20,.95,.82,.18,.62,.73,.025],
   [.31,.98,.79,.18,.61,.71,.03],[.43,.94,.69,.21,.55,.60,.01],[.49,.77,.58,.29,.48,.46,.005],[.5,.49,.51,.36,.42,.34,0]],
  cab:{z:-0.22,len:2.0,wid:1.56,belt:0.87,roof:1.29,roofMat:'body',
   keys:[[-.5,.50,.09],[-.36,.83,.60],[-.14,.97,.93],[.08,1,.99],[.30,.93,.84],[.45,.74,.42],[.5,.47,.10]]}},
 hyper:{len:4.66,wid:2.06,wb:2.80,wr:[0.37,0.40],rim:'turbine',spoiler:'wing',grille:'intakes',lights:'slim',fin:true,
  keys:[[-.5,.90,.86,.34,.59,.72,.015],[-.45,1.0,.91,.26,.63,.80,.025],[-.30,1.02,.93,.21,.65,.83,.03],
   [-.12,.97,.84,.18,.61,.79,.02],[.05,.94,.77,.17,.57,.73,.02],[.20,.955,.71,.17,.54,.69,.02],
   [.31,.99,.69,.17,.53,.67,.025],[.43,.95,.59,.20,.47,.55,.01],[.49,.76,.49,.28,.41,.41,.005],[.5,.46,.43,.34,.37,.29,0]],
  cab:{z:0.28,len:1.95,wid:1.54,belt:0.79,roof:1.11,roofMat:'body',
   keys:[[-.5,.46,.06],[-.34,.80,.55],[-.10,.96,.92],[.14,1,.99],[.32,.92,.82],[.46,.70,.38],[.5,.42,.08]]}},
 evhyper:{len:4.62,wid:2.02,wb:2.80,wr:[0.37,0.39],rim:'turbine',spoiler:'lip',grille:'none',lights:'bar',
  keys:[[-.5,.88,.88,.33,.61,.72,.015],[-.45,.99,.92,.25,.65,.80,.025],[-.30,1.01,.94,.20,.67,.83,.03],
   [-.12,.97,.86,.18,.63,.80,.02],[.05,.945,.79,.17,.59,.74,.02],[.20,.955,.73,.17,.56,.70,.02],
   [.31,.99,.70,.17,.55,.68,.025],[.43,.95,.60,.20,.48,.56,.01],[.49,.77,.50,.28,.42,.42,.005],[.5,.47,.44,.34,.38,.30,0]],
  cab:{z:0.18,len:2.2,wid:1.56,belt:0.80,roof:1.16,roofMat:'glass',
   keys:[[-.5,.47,.06],[-.36,.81,.52],[-.12,.96,.90],[.12,1,.99],[.32,.92,.80],[.46,.70,.36],[.5,.43,.08]]}},
 roadster:{len:4.52,wid:1.98,wb:2.70,wr:[0.36,0.39],rim:'twin5',spoiler:'lip',grille:'mesh',lights:'swept',open:true,
  keys:[[-.5,.87,.86,.33,.62,.71,.015],[-.45,.98,.92,.25,.66,.79,.025],[-.30,1.01,.94,.20,.68,.82,.03],
   [-.12,.965,.87,.18,.64,.79,.02],[.05,.945,.82,.18,.61,.76,.02],[.20,.955,.78,.18,.59,.72,.025],
   [.31,.99,.75,.18,.58,.70,.03],[.43,.95,.65,.21,.52,.58,.01],[.49,.77,.54,.29,.45,.44,.005],[.5,.48,.47,.35,.40,.32,0]],
  cab:{z:-0.28,len:1.85,wid:1.54,belt:0.84,roof:1.22,roofMat:'open',
   keys:[[-.5,.50,.08],[-.34,.82,.52],[-.10,.96,.88],[.14,1,.97],[.34,.90,.74],[.47,.66,.30],[.5,.42,.07]]}},
 police:{len:4.96,wid:1.99,wb:2.98,wr:[0.37,0.38],rim:'classic5',spoiler:'lip',grille:'wide',lights:'swept',
  keys:[[-.5,.86,.96,.33,.70,.73,.02],[-.45,.97,1.01,.25,.73,.80,.03],[-.30,1.0,1.02,.21,.74,.83,.03],
   [-.12,.97,.96,.19,.71,.81,.02],[.05,.955,.93,.19,.70,.79,.02],[.20,.96,.90,.19,.68,.77,.025],
   [.31,.99,.87,.19,.66,.74,.03],[.43,.95,.77,.22,.60,.63,.015],[.49,.79,.64,.30,.52,.48,.005],[.5,.51,.55,.38,.46,.36,0]],
  cab:{z:-0.15,len:2.55,wid:1.64,belt:0.93,roof:1.42,roofMat:'body',
   keys:[[-.5,.53,.12],[-.39,.85,.66],[-.17,.98,.95],[.07,1,.99],[.29,.95,.89],[.45,.79,.50],[.5,.51,.13]]}},
};
function archOf(def){return ARCH[def.arch]||ARCH.drift;}

/* אינטרפולציית Catmull-Rom סקלרית על מפתחות ממוינים לפי t */
function keyInterp(keys,t,col){
 if(t<=keys[0][0])return keys[0][col];
 const n=keys.length;
 if(t>=keys[n-1][0])return keys[n-1][col];
 let i=0;while(i<n-2&&keys[i+1][0]<t)i++;
 const p0=keys[Math.max(0,i-1)],p1=keys[i],p2=keys[i+1],p3=keys[Math.min(n-1,i+2)];
 const u=(t-p1[0])/(p2[0]-p1[0]),u2=u*u,u3=u2*u;
 return 0.5*((2*p1[col])+(-p0[col]+p2[col])*u+(2*p0[col]-5*p1[col]+4*p2[col]-p3[col])*u2+
   (-p0[col]+3*p1[col]-3*p2[col]+p3[col])*u3);
}
/* פרופיל חצי־חתך חלק: נקודות בקרה -> דגימות Catmull-Rom */
function profilePoints(hw,top,bot,sh,th,cr,samples){
 const ctrl=[[0,bot],[hw*0.52,bot],[hw*0.86,bot+0.055],[hw*0.995,bot+(sh-bot)*0.42],
  [hw,sh],[hw*0.972,sh+(top-sh)*0.52],[hw*th,top-0.015],[hw*th*0.48,top+cr*0.72],[0,top+cr]];
 const pts=[];
 for(let s=0;s<samples;s++){
   const u=s/(samples-1)*(ctrl.length-1),i=Math.min(ctrl.length-2,Math.floor(u)),f=u-i;
   const p0=ctrl[Math.max(0,i-1)],p1=ctrl[i],p2=ctrl[i+1],p3=ctrl[Math.min(ctrl.length-1,i+2)];
   const f2=f*f,f3=f2*f,cr2=(a,b,c,d)=>0.5*((2*b)+(-a+c)*f+(2*a-5*b+4*c-d)*f2+(-a+3*b-3*c+d)*f3);
   pts.push([Math.max(0,cr2(p0[0],p1[0],p2[0],p3[0])),cr2(p0[1],p1[1],p2[1],p3[1])]);
 }
 return pts;
}
/* לופטינג: תחנות {z, ring:[[x,y]...]} -> BufferGeometry חלקה עם כיפות קצה */
function loftGeometry(stations){
 const ringN=stations[0].ring.length,pos=[],uv=[],idx=[];
 stations.forEach((st,si)=>{
   st.ring.forEach((p,pi)=>{pos.push(p[0],p[1],st.z);uv.push(pi/ringN,si/(stations.length-1));});
 });
 for(let si=0;si<stations.length-1;si++)for(let pi=0;pi<ringN;pi++){
   const a=si*ringN+pi,b=si*ringN+(pi+1)%ringN,c=a+ringN,d=b+ringN;
   idx.push(a,b,c,b,d,c);
 }
 // כיפות: מרכז כל קצה
 [0,stations.length-1].forEach((si,ci)=>{
   const st=stations[si];let cx=0,cy=0;
   st.ring.forEach(p=>{cx+=p[0];cy+=p[1];});
   const center=pos.length/3;
   pos.push(cx/ringN,cy/ringN,st.z);uv.push(0.5,ci);
   for(let pi=0;pi<ringN;pi++){
     const a=si*ringN+pi,b=si*ringN+(pi+1)%ringN;
     if(ci===0)idx.push(center,a,b);else idx.push(center,b,a);
   }
 });
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
 geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 geo.setIndex(idx);geo.computeVertexNormals();
 return geo;
}
function bodyStations(arch,nSt,nProf){
 const out=[];
 for(let i=0;i<nSt;i++){
   const t=-0.5+i/(nSt-1);
   const hw=keyInterp(arch.keys,t,1)*arch.wid/2;
   const top=keyInterp(arch.keys,t,2),bot=keyInterp(arch.keys,t,3);
   const sh=keyInterp(arch.keys,t,4),th=keyInterp(arch.keys,t,5),cr=keyInterp(arch.keys,t,6);
   const half=profilePoints(hw,top,bot,sh,th,cr,nProf);
   const ring=half.concat(half.slice(1,-1).reverse().map(p=>[-p[0],p[1]]));
   out.push({z:t*arch.len,ring});
 }
 return out;
}
function cabinStations(arch,nSt,nProf,t0,t1,lift,cap){
 const cab=arch.cab,out=[];
 t0=(t0===undefined?-0.5:t0);t1=(t1===undefined?0.5:t1);lift=lift||0;
 for(let i=0;i<nSt;i++){
   const t=t0+(t1-t0)*i/(nSt-1);
   const hw=keyInterp(cab.keys,t,1)*cab.wid/2;
   const top=cab.belt+keyInterp(cab.keys,t,2)*(cab.roof-cab.belt)+lift;
   const botY=cap?top-cap:cab.belt-0.06;
   const half=profilePoints(hw*(cap?0.985:1),top,botY,botY+(top-botY)*0.4,0.58,0.035,nProf);
   const ring=half.concat(half.slice(1,-1).reverse().map(p=>[-p[0],p[1]]));
   out.push({z:cab.z+t*cab.len,ring});
 }
 return out;
}
const GEO_CACHE={};
function cachedGeo(key,make){if(!GEO_CACHE[key])GEO_CACHE[key]=make();return GEO_CACHE[key];}
/* טקסטורות פרוצדורליות משותפות */
let CAR_TEX=null;
function carTextures(){
 if(CAR_TEX)return CAR_TEX;
 const mk=(w,h,fn)=>{const c=document.createElement('canvas');c.width=w;c.height=h;
   fn(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);
   t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;};
 const carbon=mk(128,128,x=>{x.fillStyle='#10131c';x.fillRect(0,0,128,128);
   for(let i=0;i<8;i++)for(let j=0;j<8;j++){
     x.fillStyle=(i+j)%2?'#1c2233':'#141927';x.fillRect(i*16,j*16,16,16);
     x.fillStyle='rgba(255,255,255,.10)';x.fillRect(i*16,j*16,16,3);}});
 carbon.repeat.set(6,2);
 const tread=mk(128,64,x=>{x.fillStyle='#0a0a0e';x.fillRect(0,0,128,64);
   x.strokeStyle='#23242c';x.lineWidth=7;
   for(let i=-2;i<8;i++){x.beginPath();x.moveTo(i*20,66);x.lineTo(i*20+26,-2);x.stroke();
     x.beginPath();x.moveTo(i*20,-2);x.lineTo(i*20+26,66);x.stroke();}});
 tread.repeat.set(10,1);
 const disc=mk(128,128,x=>{x.fillStyle='#8f9bb0';x.fillRect(0,0,128,128);
   x.fillStyle='#5d687c';
   for(let r=18;r<62;r+=13)for(let a=0;a<14;a++){
     const th=a/14*Math.PI*2+r;x.beginPath();
     x.arc(64+Math.cos(th)*r,64+Math.sin(th)*r,3.2,0,7);x.fill();}});
 CAR_TEX={carbon,tread,disc};return CAR_TEX;
}
let SHARED_MATS=null;
function sharedMats(){
 if(SHARED_MATS)return SHARED_MATS;
 const tex=carTextures();
 SHARED_MATS={
  dark:new THREE.MeshStandardMaterial({color:0x0b0d15,metalness:0.55,roughness:0.45,envMap:ENV_TEX,envMapIntensity:0.6}),
  carbon:new THREE.MeshStandardMaterial({map:tex.carbon,color:0xbfc8dd,metalness:0.65,roughness:0.34,envMap:ENV_TEX,envMapIntensity:0.85}),
  chrome:new THREE.MeshStandardMaterial({color:0xd9e4f2,metalness:1,roughness:0.15,envMap:ENV_TEX,envMapIntensity:1.45}),
  glass:new THREE.MeshPhysicalMaterial({color:0x1d4066,metalness:0.85,roughness:0.06,clearcoat:1,
    envMap:ENV_TEX,envMapIntensity:2.1,transparent:true,opacity:0.86}),
  tire:new THREE.MeshStandardMaterial({map:tex.tread,color:0x8a8f9c,roughness:0.94}),
  tirePlain:new THREE.MeshStandardMaterial({color:0x0a0a0e,roughness:0.94}),
  disc:new THREE.MeshStandardMaterial({map:tex.disc,color:0xd6dde9,metalness:0.9,roughness:0.38}),
  seat:new THREE.MeshStandardMaterial({color:0x1d1522,roughness:0.92}),
  dash:new THREE.MeshStandardMaterial({color:0x12141f,roughness:0.85}),
  head:new THREE.MeshBasicMaterial({color:0xe8f7ff}),
  drl:new THREE.MeshBasicMaterial({color:0x9fe8ff}),
  tail:new THREE.MeshBasicMaterial({color:0xff3d1e}),
  caliper:new THREE.MeshBasicMaterial({color:0xffd600}),
 };
 return SHARED_MATS;
}


/* ---------- גרסה 5: דגמי רכב אמיתיים (CC0) ----------
   מודלים תלת־ממדיים ריאליסטיים מספריית Mint, רישיון CC0 1.0
   (public domain, מותר מסחרית בלי ייחוס; ייחוס ניתן במסך העזרה וב־README).
   הומרו לפורמט קומפקטי (.car) עם גלגלים מופרדים שמסתובבים ונפנים.
   שמות המכוניות מקוריים; אין שמות/לוגואים/סמלי מותגים. */
const CAR_MODELS={};let carModelsReady=false;
function parseCarFile(buf){
 const dv=new DataView(buf);
 const hlen=dv.getUint32(0,true);
 const header=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,hlen)));
 let off=4+hlen;const sec={};
 for(const k of ['pos','nor','uv','body','wheel0','wheel1','wheel2','wheel3','diffuse','orm','normal']){
   sec[k]=new Uint8Array(buf,off,header.sections[k]);off+=header.sections[k];}
 const qpos=new Int16Array(sec.pos.slice().buffer,0,header.verts*3);
 const qnor=new Int8Array(sec.nor.slice().buffer,0,header.verts*3);
 const quv=new Uint16Array(sec.uv.slice().buffer,0,header.verts*2);
 const pos=new Float32Array(header.verts*3),nor=new Float32Array(header.verts*3),
       uv=new Float32Array(header.verts*2);
 for(let i=0;i<header.verts;i++)for(let a=0;a<3;a++){
   pos[i*3+a]=header.min[a]+(qpos[i*3+a]+32767)/65534*header.size[a];
   nor[i*3+a]=qnor[i*3+a]/127;}
 for(let i=0;i<header.verts*2;i++)uv[i]=quv[i]/65535;
 const texOf=b=>{const t=new THREE.TextureLoader().load(
   URL.createObjectURL(new Blob([b],{type:'image/jpeg'})));
   t.anisotropy=4;t.flipY=false;return t;};
 const diffuse=texOf(sec.diffuse);diffuse.encoding=THREE.sRGBEncoding;
 return {header,pos,nor,uv,diffuse,orm:texOf(sec.orm),normal:texOf(sec.normal),
   bodyIdx:new Uint16Array(sec.body.slice().buffer,0,header.sections.body/2),
   wheelIdx:[0,1,2,3].map(i=>new Uint16Array(sec['wheel'+i].slice().buffer,
     0,header.sections['wheel'+i]/2))};
}
function preloadCarModels(){
 return Promise.all(CARS.map(def=>
   fetch('cars/'+def.id+'.car').then(r=>{if(!r.ok)throw new Error(r.status);
     return r.arrayBuffer();})
   .then(buf=>{CAR_MODELS[def.id]=parseCarFile(buf);})
   .catch(e=>{console.warn('car model failed',def.id,e);})))
 .then(()=>{carModelsReady=true;
   if(G.state!=='racing'&&G.state!=='countdown')updateShowcase();});
}
/* שיידר צביעה: מסיט את גוון צבע הגוף (רווי) לצבע שנבחר במוסך,
   תוך שמירת בהירות/צללים; חלונות וגלגלים כהים לא נצבעים. */
function paintMaterial(model,paint,opts){
 opts=opts||{};
 const mat=new THREE.MeshStandardMaterial({map:model.diffuse,
   roughnessMap:model.orm,metalnessMap:model.orm,normalMap:model.normal,
   normalScale:new THREE.Vector2(0.7,0.7),metalness:0.22,roughness:0.88,
   envMap:ENV_TEX,envMapIntensity:1.2,emissive:0xffffff,emissiveMap:model.diffuse,emissiveIntensity:0.035});
 const pc=new THREE.Color(paint);
 mat.onBeforeCompile=sh=>{
   sh.uniforms.uPaint={value:new THREE.Vector3(pc.r,pc.g,pc.b)};
   sh.uniforms.uPaintOn={value:opts.paintOn===false?0:1};
   sh.uniforms.uPaintBright={value:opts.bright?1:0};
   sh.uniforms.uLivery={value:opts.livery||0};
   sh.vertexShader=sh.vertexShader
     .replace('#include <common>','#include <common>\nvarying vec3 vObjPos;varying vec3 vObjNor;')
     .replace('#include <begin_vertex>','#include <begin_vertex>\nvObjPos=position;vObjNor=normal;');
   sh.fragmentShader=sh.fragmentShader
     .replace('#include <common>',`#include <common>
       varying vec3 vObjPos;varying vec3 vObjNor;
       uniform vec3 uPaint;uniform float uPaintOn;uniform float uPaintBright;uniform float uLivery;
       vec3 rgb2hsv(vec3 c){vec4 K=vec4(0.,-1./3.,2./3.,-1.);
         vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));
         vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r));
         float d=q.x-min(q.w,q.y);float e=1e-10;
         return vec3(abs(q.z+(q.w-q.y)/(6.*d+e)),d/(q.x+e),q.x);}
       vec3 hsv2rgb(vec3 c){vec3 p=abs(fract(c.xxx+vec3(0.,2./3.,1./3.))*6.-3.);
         return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y);}`)
     .replace('#include <map_fragment>',`#include <map_fragment>
       if(uPaintOn>0.5){
         vec3 hsv=rgb2hsv(diffuseColor.rgb);
         vec3 phsv=rgb2hsv(uPaint);
         float paintMask=smoothstep(0.16,0.34,hsv.y)*smoothstep(0.04,0.12,hsv.z);
         float brightMask=uPaintBright*smoothstep(0.70,0.88,hsv.z)*(1.-smoothstep(0.10,0.24,hsv.y));
         float m=max(paintMask,brightMask);
         vec3 recolored=hsv2rgb(vec3(phsv.x,clamp(max(hsv.y,phsv.y)*1.08,0.,1.),hsv.z*0.80));
         diffuseColor.rgb=mix(diffuseColor.rgb,recolored,m);
       }
       if(uLivery>0.5){
         float up=smoothstep(0.55,0.85,normalize(vObjNor).y);
         if(uLivery<1.5){ // פס מרכזי כפול על משטחים עליונים
           float band=step(abs(abs(vObjPos.x)-0.155),0.058)*up;
           diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.92,0.94,0.97),band*0.92);
         }else if(uLivery<2.5){ // פס צד
           float side=smoothstep(0.75,0.95,abs(normalize(vObjNor).x));
           float band=step(abs(vObjPos.y-0.52),0.075)*side;
           diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.92,0.94,0.97),band*0.9);
         }else{ // מספר מרוץ: עיגול לבן בצד
           float side=smoothstep(0.75,0.95,abs(normalize(vObjNor).x));
           float d=length(vec2(vObjPos.z,vObjPos.y-0.68));
           float band=step(d,0.34)*side;
           diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.94,0.95,0.97),band*0.92);
         }
       }`);
 };
 mat.customProgramCacheKey=()=>'carpaint5';
 return mat;
}
function buildCarMeshModel(def,paint,glow,isPolice,detail){
 const model=CAR_MODELS[def.id],arch=archOf(def),M=sharedMats();
 const FULL=detail==='full',LOW=detail==='low';
 const g=new THREE.Group();
 const sz=model.header.size,mn=model.header.min;
 const scaleZ=arch.len/sz[2];
 const scaleX=clamp(arch.wid/sz[0],scaleZ*0.80,scaleZ*1.45);
 const scaleY=clamp(arch.cab.roof/sz[1],scaleZ*0.76,scaleZ*1.06);
 const W=sz[0]*scaleX,L=sz[2]*scaleZ,H=sz[1]*scaleY;
 // אפיית קנה־מידה לתוך הגאומטריה (גלגלים מסתובבים בלי עיוות)
 const cacheKey=def.id+'_'+detail;
 if(!model._geoCache)model._geoCache={};
 let geoSet=model._geoCache[cacheKey];
 if(!geoSet){
   const pos=new Float32Array(model.pos.length),nor=new Float32Array(model.nor.length);
   for(let i=0;i<model.header.verts;i++){
     pos[i*3]=model.pos[i*3]*scaleX;
     pos[i*3+1]=(model.pos[i*3+1]-mn[1])*scaleY;
     pos[i*3+2]=model.pos[i*3+2]*scaleZ;
     let nx=model.nor[i*3]/scaleX,ny=model.nor[i*3+1]/scaleY,nz=model.nor[i*3+2]/scaleZ;
     const nl=Math.hypot(nx,ny,nz)||1;
     nor[i*3]=nx/nl;nor[i*3+1]=ny/nl;nor[i*3+2]=nz/nl;}
   const mkGeo=idx=>{
     const geo=new THREE.BufferGeometry();
     geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
     geo.setAttribute('normal',new THREE.BufferAttribute(nor,3));
     geo.setAttribute('uv',new THREE.BufferAttribute(model.uv,2));
     geo.setIndex(new THREE.BufferAttribute(idx,1));
     return geo;};
   geoSet={body:mkGeo(model.bodyIdx),wheels:model.wheelIdx.map(mkGeo)};
   model._geoCache[cacheKey]=geoSet;
 }
 const liv=isPolice?0:(FULL?CAR_STYLE.livery:1);
 const bodyMat=paintMaterial(model,paint,{
   paintOn:!isPolice,bright:def.id==='king',livery:liv});
 const body=new THREE.Mesh(geoSet.body,bodyMat);
 body.castShadow=true;body.receiveShadow=true;g.add(body);
 // גלגלים: צירים מהמודל, מסתובבים ונפנים
 const wheelMat=paintMaterial(model,
   FULL?WHEEL_COLORS[CAR_STYLE.wheel||0]:0xdfe7f2,{paintOn:false});
 const wheels=[];
 model.header.wheels.forEach((w,i)=>{
   const cx=w[0]*scaleX,cy=(w[1]-mn[1])*scaleY,cz=w[2]*scaleZ,r=w[3]*scaleZ;
   const wg=new THREE.Group(),spin=new THREE.Group();
   wg.position.set(cx,cy,cz);wg.add(spin);
   const wm=new THREE.Mesh(geoSet.wheels[i],wheelMat);
   wm.position.set(-cx,-cy,-cz);wm.castShadow=true;spin.add(wm);
   g.add(wg);
   wheels.push({group:wg,spin,front:!!w[4],radius:r});
 });
 const add=(mesh,x,y,z,rx,ry,rz)=>{mesh.position.set(x,y,z);
   if(rx)mesh.rotation.x=rx;if(ry)mesh.rotation.y=ry;if(rz)mesh.rotation.z=rz;
   mesh.castShadow=true;g.add(mesh);return mesh;};
 const noseZ=L/2;
 // הילות פנסים + חרוטי אור + זוהר אחורי
 if(!LOW)[-1,1].forEach(sx=>{
   const lx=sx*(W/2-0.42);
   if(FULL){const halo=glowSprite(0xbfe6ff,1.8,0.55);
     halo.position.set(lx,0.68,noseZ-0.05);g.add(halo);
     const th=glowSprite(0xff3d1e,1.5,0.5);
     th.position.set(lx,0.78,-noseZ+0.02);g.add(th);}
   const cone=new THREE.Mesh(new THREE.ConeGeometry(1.4,13,14,1,true),
     new THREE.MeshBasicMaterial({color:0xbfe6ff,transparent:true,opacity:0.026,
       blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
   cone.rotation.x=-Math.PI/2-0.045;
   cone.position.set(lx,0.58,noseZ+6.4);g.add(cone);
 });
 // להבות ניטרו
 const flames=[];
 [-0.42,0.42].forEach(x=>{
   const flameCol=x<0?0xff3d1e:0xff9e2c;
   const flame=new THREE.Mesh(new THREE.ConeGeometry(0.23,1.7,12),
     new THREE.MeshBasicMaterial({color:flameCol,transparent:true,opacity:0.85,
       blending:THREE.AdditiveBlending,depthWrite:false}));
   flame.rotation.x=Math.PI/2;flame.position.set(x,0.34,-noseZ-0.95);
   flame.visible=false;g.add(flame);flames.push(flame);
   const fg=glowSprite(flameCol,1.6,0.7);
   fg.position.set(x,0.34,-noseZ-0.4);fg.visible=false;g.add(fg);flames.push(fg);
 });
 // צל מגע + זוהר תחתון
 const contact=new THREE.Mesh(new THREE.PlaneGeometry(W+0.9,L+0.9),
   new THREE.MeshBasicMaterial({map:GLOW_TEX||(GLOW_TEX=makeGlowTexture()),color:0x000000,
     transparent:true,opacity:0.55,depthWrite:false}));
 contact.rotation.x=-Math.PI/2;contact.position.y=0.03;g.add(contact);
 let glowMesh=null;
 if(glow){
   glowMesh=new THREE.Mesh(new THREE.PlaneGeometry(W+1.7,L+1.7),
     new THREE.MeshBasicMaterial({map:GLOW_TEX||(GLOW_TEX=makeGlowTexture()),color:glow,
       transparent:true,opacity:0.5,blending:THREE.AdditiveBlending,depthWrite:false}));
   glowMesh.rotation.x=-Math.PI/2;glowMesh.position.y=0.06;g.add(glowMesh);
 }
 // משטרה: כיתוב עברי + הילות צ'קלקה (המודל כבר כולל פס אור)
 let sirenL=null,sirenR=null,sirenGlowL=null,sirenGlowR=null;
 if(isPolice){
   [-1,1].forEach(sx=>{
     const txt=new THREE.Mesh(new THREE.PlaneGeometry(2.0,0.4),
       new THREE.MeshBasicMaterial({map:makeSignTexture('משטרה','#123a8f','rgba(242,245,250,1)'),transparent:true}));
     txt.position.set(sx*(W/2+0.03),0.72,-0.1);
     txt.rotation.y=sx>0?Math.PI/2:-Math.PI/2;g.add(txt);
   });
   sirenL=new THREE.Object3D();sirenR=new THREE.Object3D();g.add(sirenL);g.add(sirenR);
   sirenGlowL=glowSprite(0xff1744,7,0.5);sirenGlowL.position.set(-1.2,H+0.25,0);g.add(sirenGlowL);
   sirenGlowR=glowSprite(0x2979ff,7,0.5);sirenGlowR.position.set(1.2,H+0.25,0);g.add(sirenGlowR);
 }
 g.userData={wheels,bodyMat,glowMesh,sirenL,sirenR,sirenGlowL,sirenGlowR,flames,def,model5:true};
 return g;
}
function buildCarMesh(def,paint,glow,isPolice,detail){
 detail=detail||'full';
 if(CAR_MODELS[def.id]){
   try{return buildCarMeshModel(def,paint,glow,isPolice,detail);}
   catch(e){console.warn('model build failed, procedural fallback',e);}
 }
 return buildCarMeshProcedural(def,paint,glow,isPolice,detail);
}

function buildCarMeshProcedural(def,paint,glow,isPolice,detail){
 detail=detail||'full';const FULL=detail==='full',LOW=detail==='low';
 const arch=archOf(def),M=sharedMats();
 const g=new THREE.Group();
 const bodyMat=FULL?new THREE.MeshPhysicalMaterial({color:paint,metalness:0.62,roughness:0.24,
   clearcoat:1,clearcoatRoughness:0.12,envMap:ENV_TEX,envMapIntensity:1.25,
   emissive:paint,emissiveIntensity:0.03})
  :new THREE.MeshStandardMaterial({color:paint,metalness:0.6,roughness:0.3,
   envMap:ENV_TEX,envMapIntensity:1.1,emissive:paint,emissiveIntensity:0.03});
 const L=arch.len,W=arch.wid;
 const add=(mesh,x,y,z,rx,ry,rz)=>{mesh.position.set(x,y,z);
   if(rx)mesh.rotation.x=rx;if(ry)mesh.rotation.y=ry;if(rz)mesh.rotation.z=rz;
   mesh.castShadow=true;g.add(mesh);return mesh;};
 const box=(w,h,d,mat)=>new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);

 /* --- גוף lofted --- */
 const nSt=FULL?30:(LOW?16:22),nProf=FULL?15:(LOW?10:12);
 const bodyGeo=cachedGeo('body_'+def.arch+'_'+detail,()=>loftGeometry(bodyStations(arch,nSt,nProf)));
 const body=new THREE.Mesh(bodyGeo,bodyMat);
 body.castShadow=true;body.receiveShadow=true;g.add(body);
 const beltY=arch.cab.belt,roofY=arch.cab.roof;

 /* --- תא נוסעים: זכוכית + גג --- */
 const cabGeo=cachedGeo('cab_'+def.arch+'_'+detail,()=>loftGeometry(cabinStations(arch,FULL?22:14,nProf)));
 const cab=new THREE.Mesh(cabGeo,M.glass);cab.castShadow=true;g.add(cab);
 if(arch.cab.roofMat==='body'){
   const roofGeo=cachedGeo('roof_'+def.arch+'_'+detail,
     ()=>loftGeometry(cabinStations(arch,12,nProf,-0.32,0.28,0.014,0.17)));
   // גג: רק החלק העליון של הלופט — מצמצמים גובה על ידי הזזה וקנה־מידה
   const roof=new THREE.Mesh(roofGeo,bodyMat);
   roof.scale.set(0.99,1,1);roof.position.y=0.004;roof.castShadow=true;g.add(roof);
 }
 if(arch.open){ // רודסטר: אמבט פתוח + משענות מתגלגלות
   add(box(arch.cab.wid-0.24,0.30,arch.cab.len*0.52,M.dash),0,beltY+0.02,arch.cab.z-0.18);
   [-0.42,0.42].forEach(x=>{
     const hoop=new THREE.Mesh(new THREE.TorusGeometry(0.30,0.055,8,16,Math.PI),M.carbon);
     add(hoop,x,beltY+0.28,arch.cab.z-0.62);
   });
 }
 /* פנים תא */
 if(!LOW){
   const accent=new THREE.MeshStandardMaterial({color:paint,roughness:0.7,emissive:paint,emissiveIntensity:0.3});
   const seatZ=arch.cab.z-arch.cab.len*0.10,dashZ=arch.cab.z+arch.cab.len*0.34;
   [-0.42,0.42].forEach(x=>{
     add(box(0.60,0.15,0.60,M.seat),x,beltY-0.16,seatZ);
     add(box(0.60,0.62,0.15,M.seat),x,beltY+0.10,seatZ-0.33,0.26);
     add(box(0.32,0.34,0.05,accent),x,beltY+0.08,seatZ-0.23,0.26);
     add(box(0.32,0.16,0.13,M.seat),x,beltY+0.42,seatZ-0.45,0.26);
   });
   if(arch.len>5.1||def.arch==='ev'||def.arch==='police') // מושב אחורי בסדאן/לימו
     add(box(arch.cab.wid-0.5,0.44,0.55,M.seat),0,beltY-0.02,arch.cab.z-arch.cab.len*0.36);
   add(box(arch.cab.wid-0.42,0.24,0.46,M.dash),0,beltY+0.02,dashZ);
   const screenW=def.arch==='ev'||def.arch==='evhyper'?0.62:0.5;
   add(box(screenW,def.arch==='ev'?0.42:0.28,0.05,
     new THREE.MeshBasicMaterial({color:0x0a2f45})),0,beltY+0.14,dashZ-0.10,-0.3);
   const sw=new THREE.Mesh(new THREE.TorusGeometry(0.20,0.032,8,20),M.dark);
   add(sw,-0.42,beltY+0.16,dashZ-0.28,0.55);
   add(box(0.32,0.36,1.0,M.dash),0,beltY-0.10,arch.cab.z+arch.cab.len*0.08);
 }
 /* עמודי חלון + מסגרת זכוכית */
 if(FULL){
   // מגבים
   [-0.35,0.3].forEach(x=>add(box(0.035,0.02,0.62,M.dark),x,beltY+0.10,
     arch.cab.z+arch.cab.len*0.44,-0.7,0.25));
   // סנפיר כריש
   if(arch.cab.roofMat==='body')
     add(box(0.05,0.20,0.42,bodyMat),0,roofY+0.06,arch.cab.z-arch.cab.len*0.30,-0.3);
 }

 /* --- קשתות גלגלים: דיסק כהה + שפת כנף --- */
 const wheelZ=[arch.wb/2,-arch.wb/2];
 if(!LOW)[-1,1].forEach(sx=>wheelZ.forEach((wz,wi)=>{
   const r=arch.wr[wi]+0.115;
   const discArch=new THREE.Mesh(new THREE.CircleGeometry(r,26),
     new THREE.MeshBasicMaterial({color:0x05060a}));
   discArch.position.set(sx*(W/2-0.055),arch.wr[wi]+0.01,wz);
   discArch.rotation.y=sx>0?Math.PI/2:-Math.PI/2;g.add(discArch);
   const lip=new THREE.Mesh(new THREE.TorusGeometry(r,0.05,8,26,Math.PI),bodyMat);
   lip.position.set(sx*(W/2-0.02),arch.wr[wi]+0.01,wz);
   lip.rotation.y=Math.PI/2;lip.castShadow=true;g.add(lip);
 }));

 /* --- פרטי צד: דלתות, ידיות, מראות, כונסים --- */
 if(!LOW)[-1,1].forEach(sx=>{
   const sxp=sx*(W/2+0.008);
   // קו חלוקת דלת + קו כתף
   add(box(0.02,beltY-0.42,0.035,M.dark),sxp,(beltY+0.34)/2,arch.cab.z+arch.cab.len*0.30);
   add(box(0.02,beltY-0.46,0.035,M.dark),sxp,(beltY+0.36)/2,arch.cab.z-arch.cab.len*0.34);
   add(box(0.02,0.03,arch.cab.len*0.72,M.dark),sxp,0.36,arch.cab.z);
   // ידית (חשמלית: שטוחה)
   if(def.arch==='ev'||def.arch==='evhyper')
     add(box(0.03,0.035,0.30,M.chrome),sxp,beltY-0.14,arch.cab.z-arch.cab.len*0.18);
   else add(box(0.05,0.055,0.32,M.chrome),sx*(W/2+0.03),beltY-0.13,arch.cab.z-arch.cab.len*0.18);
   // מראה על זרוע
   add(box(0.26,0.045,0.055,M.dark),sx*(W/2+0.10),beltY+0.16,arch.cab.z+arch.cab.len*0.34);
   const mir=add(box(0.08,0.16,0.27,bodyMat),sx*(W/2+0.24),beltY+0.18,arch.cab.z+arch.cab.len*0.34);
   add(box(0.02,0.13,0.23,M.chrome),sx*(W/2+0.20),beltY+0.18,arch.cab.z+arch.cab.len*0.34);
   // חצאית צד קרבון
   add(box(0.10,0.20,arch.wb-0.75,M.carbon),sx*(W/2-0.06),0.26,0);
   // כונס אוויר צידי (סופרקאר/הייפר/גרמנית)
   if(def.arch==='supercar'||def.arch==='hyper'||def.arch==='evhyper'){
     const intake=add(box(0.09,0.42,0.95,M.dark),sx*(W/2-0.01),0.58,-arch.wb/2+0.78,0,0,sx*0.10);
     add(box(0.05,0.08,1.0,bodyMat),sx*(W/2+0.03),0.82,-arch.wb/2+0.78,0,0,sx*0.10);
   }else if(def.arch==='german'){
     add(box(0.08,0.26,0.62,M.dark),sx*(W/2-0.01),0.52,-arch.wb/2+0.72,0,0,sx*0.08);
   }else if(def.arch==='gt'&&FULL){
     // שלושה חריצי כנף כרום (מחווה גנרית ל־GT איטלקית, בלי סמל)
     for(let k=0;k<3;k++)
       add(box(0.04,0.045,0.30,M.chrome),sx*(W/2+0.015),0.72-k*0.11,arch.wb/2-0.72);
   }
 });

 /* --- חזית: גריל ופנסים לפי סגנון --- */
 const noseZ=L/2,frontTop=keyInterp(arch.keys,0.44,2);
 const grilleY=def.arch==='gt'?0.52:0.46;
 if(arch.grille==='oval'){
   const oval=new THREE.Mesh(new THREE.CircleGeometry(0.5,28),M.dark);
   oval.scale.set(1.18,0.62,1);add(oval,0,grilleY,noseZ-0.10,-0.12);
   const rim=new THREE.Mesh(new THREE.TorusGeometry(0.5,0.045,8,32),M.chrome);
   rim.scale.set(1.18,0.62,1);add(rim,0,grilleY,noseZ-0.085,-0.12);
   if(FULL)for(let i=-5;i<=5;i++){
     const h=0.56*Math.sqrt(Math.max(0.05,1-(i/6.2)**2));
     add(box(0.045,h,0.04,M.chrome),i*0.105,grilleY,noseZ-0.07,-0.12);
   }
 }else if(arch.grille==='slats'||arch.grille==='wide'||arch.grille==='mesh'){
   add(box(W*0.62,0.40,0.10,M.dark),0,grilleY,noseZ-0.12,-0.10);
   const n=arch.grille==='slats'?9:5;
   if(FULL)for(let i=0;i<n;i++)
     add(box(0.05,0.38,0.05,M.chrome),(i-(n-1)/2)*(W*0.62/n),grilleY,noseZ-0.06,-0.10);
   add(box(W*0.66,0.06,0.06,M.chrome),0,grilleY+0.22,noseZ-0.08,-0.10);
 }else if(arch.grille==='none'){
   // חרטום חלק חשמלי: פאנל סגור + פס אור מלא
   add(box(W*0.72,0.07,0.06,M.drl),0,0.66,noseZ-0.16,-0.18);
   add(box(W*0.6,0.16,0.08,M.dark),0,0.34,noseZ-0.14,-0.08);
 }else{ // intakes: כונסים תחתונים גדולים
   [-1,1].forEach(sx=>add(box(0.66,0.34,0.12,M.dark),sx*(W/2-0.52),0.36,noseZ-0.16,-0.08,sx*-0.12));
   add(box(0.72,0.26,0.10,M.dark),0,0.34,noseZ-0.12,-0.08);
 }
 // מפצל קדמי
 add(box(W-0.24,0.09,0.55,M.carbon),0,0.17,noseZ-0.28,0.06);
 /* פנסים */
 const lampY=def.arch==='german'?0.76:(def.arch==='supercar'||def.arch==='hyper'?0.62:0.70);
 [-1,1].forEach(sx=>{
   const lx=sx*(W/2-0.42);
   if(arch.lights==='round'||arch.lights==='round2'){
     const bucket=new THREE.Mesh(new THREE.CylinderGeometry(0.165,0.185,0.16,20),M.dark);
     add(bucket,lx,lampY,noseZ-0.34,Math.PI/2-0.25);
     const lens=new THREE.Mesh(new THREE.SphereGeometry(0.145,16,12),
       new THREE.MeshPhysicalMaterial({color:0xd8f2ff,metalness:0.2,roughness:0.05,clearcoat:1,envMap:ENV_TEX,envMapIntensity:2}));
     lens.scale.z=0.55;add(lens,lx,lampY+0.02,noseZ-0.27);
     const ring=new THREE.Mesh(new THREE.TorusGeometry(0.155,0.028,8,22),M.chrome);
     add(ring,lx,lampY+0.02,noseZ-0.25,-0.2);
     add(box(0.30,0.045,0.05,M.drl),lx,lampY-0.22,noseZ-0.30,-0.15,sx*-0.15);
   }else if(arch.lights==='bar'){
     add(box(0.52,0.09,0.07,M.head),lx,0.66,noseZ-0.20,-0.16,sx*-0.22);
   }else{ // swept / slim
     const slim=arch.lights==='slim';
     add(box(0.58,slim?0.09:0.13,0.09,M.dark),lx,lampY,noseZ-0.26,-0.10,sx*-0.28);
     add(box(0.54,slim?0.045:0.07,0.06,M.head),lx,lampY+0.01,noseZ-0.22,-0.10,sx*-0.28);
     add(box(0.56,0.035,0.05,M.drl),lx,lampY-0.09,noseZ-0.23,-0.10,sx*-0.28);
     if(FULL)[-0.14,0.14].forEach(off=>{
       const lens=new THREE.Mesh(new THREE.SphereGeometry(0.07,12,10),
         new THREE.MeshPhysicalMaterial({color:0xcfeaff,metalness:0.2,roughness:0.05,clearcoat:1,envMap:ENV_TEX,envMapIntensity:2}));
       add(lens,lx+off,lampY+0.01,noseZ-0.19);
     });
   }
   if(FULL){const halo=glowSprite(0xbfe6ff,1.7,0.6);
     halo.position.set(lx,lampY,noseZ-0.05);g.add(halo);}
   if(!LOW){
     const cone=new THREE.Mesh(new THREE.ConeGeometry(1.35,13,14,1,true),
       new THREE.MeshBasicMaterial({color:0xbfe6ff,transparent:true,opacity:0.026,
         blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
     cone.rotation.x=-Math.PI/2-0.045;
     cone.position.set(lx,0.58,noseZ+6.4);g.add(cone);
   }
 });

 /* --- אחור: פס אור, דיפיוזר, אגזוזים, לוחית --- */
 const tailY=def.arch==='supercar'||def.arch==='hyper'?0.74:0.80;
 add(box(W*0.78,0.09,0.07,M.tail),0,tailY,-noseZ+0.10,0.06);
 [-1,1].forEach(sx=>{
   add(box(0.34,0.11,0.07,M.tail),sx*(W/2-0.30),tailY,-noseZ+0.16,0.06,sx*0.35);
   if(FULL){const th=glowSprite(0xff3d1e,1.4,0.55);
     th.position.set(sx*(W/2-0.42),tailY,-noseZ-0.02);g.add(th);}
 });
 add(box(W-0.36,0.30,0.18,M.carbon),0,0.34,-noseZ+0.10);
 if(FULL)for(let i=-2;i<=2;i++)
   add(box(0.05,0.26,0.30,M.dark),i*0.32,0.30,-noseZ-0.02,0.22);
 add(box(0.62,0.20,0.04,new THREE.MeshBasicMaterial(
   {map:makeSignTexture('מהירות שיא','#1c0a10','#ff9e2c')})),0,0.56,-noseZ+0.02,0,Math.PI);
 const flames=[];
 const exhaustXs=(def.arch==='ev'||def.arch==='evhyper')?[]:
   (def.arch==='supercar'||def.arch==='hyper'?[-0.30,0.30]:[-0.58,-0.38,0.38,0.58]);
 exhaustXs.forEach(x=>{
   const pipe=new THREE.Mesh(new THREE.CylinderGeometry(0.075,0.085,0.30,12),M.chrome);
   add(pipe,x,0.32,-noseZ-0.02,Math.PI/2);
   const hole=new THREE.Mesh(new THREE.CircleGeometry(0.058,12),
     new THREE.MeshBasicMaterial({color:0x05060a}));
   add(hole,x,0.32,-noseZ-0.175,0,Math.PI);
 });
 [-0.42,0.42].forEach(x=>{
   const flameCol=x<0?0xff3d1e:0xff9e2c;
   const flame=new THREE.Mesh(new THREE.ConeGeometry(0.23,1.7,12),
     new THREE.MeshBasicMaterial({color:flameCol,transparent:true,opacity:0.85,
       blending:THREE.AdditiveBlending,depthWrite:false}));
   flame.rotation.x=Math.PI/2;flame.position.set(x,0.32,-noseZ-1.0);
   flame.visible=false;g.add(flame);flames.push(flame);
   const fg=glowSprite(flameCol,1.6,0.7);
   fg.position.set(x,0.32,-noseZ-0.45);fg.visible=false;g.add(fg);flames.push(fg);
 });

 /* --- ספוילר לפי סגנון --- */
 const deckY=keyInterp(arch.keys,-0.44,2);
 if(arch.spoiler==='wing'){
   const wingY=deckY+0.42;
   add(box(W-0.02,0.07,0.58,M.carbon),0,wingY,-noseZ+0.42,0.14);
   [-1,1].forEach(sx=>{
     add(box(0.08,0.42,0.12,M.carbon),sx*(W/2-0.44),deckY+0.20,-noseZ+0.42);
     add(box(0.045,0.30,0.62,M.carbon),sx*(W/2-0.04),wingY,-noseZ+0.42,0.14);
   });
 }else if(arch.spoiler==='ducktail'){
   add(box(W*0.82,0.09,0.42,bodyMat),0,deckY+0.05,-noseZ+0.30,0.38);
 }else if(arch.spoiler==='lip'){
   add(box(W*0.80,0.055,0.30,M.carbon),0,deckY+0.03,-noseZ+0.26,0.30);
 }
 if(arch.fin)add(box(0.06,0.52,L*0.30,M.carbon),0,deckY+0.28,-L*0.30,-0.08);
 if(def.arch==='supercar'||def.arch==='hyper'){ // מכסה מנוע אחורי עם חריצים
   for(let i=0;i<4;i++)
     add(box(W*0.52,0.035,0.16,M.dark),0,deckY+0.045,-noseZ+0.85+i*0.30,-0.10);
 }

 /* --- מדבקות --- */
 const liv=isPolice?0:(FULL?CAR_STYLE.livery:1);
 const stripeMat=new THREE.MeshStandardMaterial({color:0xf2f5fa,metalness:0.4,roughness:0.35});
 const stripeMat2=new THREE.MeshStandardMaterial({color:0x11131c,metalness:0.5,roughness:0.4});
 if(liv===1&&def.arch!=='limo'){
   const hoodY=keyInterp(arch.keys,0.30,2)+0.035,deckY2=keyInterp(arch.keys,-0.36,2)+0.035;
   [-0.17,0.17].forEach(x=>{
     add(box(0.19,0.016,L*0.27),x,hoodY-0.018,L*0.30,-0.13).material=stripeMat;
     add(box(0.19,0.016,L*0.22),x,deckY2-0.018,-L*0.36,0.04).material=stripeMat;
     if(arch.cab.roofMat==='body')add(box(0.19,0.016,arch.cab.len*0.58),x,roofY+0.028,arch.cab.z).material=stripeMat;
   });
 }else if(liv===2&&!isPolice){[-1,1].forEach(sx=>{
   add(box(0.035,0.17,L*0.66),sx*(W/2+0.01),0.50,0).material=stripeMat;
   add(box(0.035,0.06,L*0.66),sx*(W/2+0.01),0.65,0).material=stripeMat2;});
 }else if(liv===3&&!isPolice){[-1,1].forEach(sx=>{
   const roundel=new THREE.Mesh(new THREE.CircleGeometry(0.40,24),
     new THREE.MeshBasicMaterial({map:makeSignTexture('7','#10131f','#f2f5fa')}));
   roundel.position.set(sx*(W/2+0.02),0.66,arch.cab.z);
   roundel.rotation.y=sx>0?Math.PI/2:-Math.PI/2;g.add(roundel);});
 }

 /* --- גלגלים --- */
 const rimMat=new THREE.MeshStandardMaterial({
   color:FULL?WHEEL_COLORS[CAR_STYLE.wheel||0]:0xdfe7f2,metalness:1,roughness:0.17,
   envMap:ENV_TEX,envMapIntensity:1.55});
 const wheels=[];
 [[-1,0],[1,0],[-1,1],[1,1]].forEach(([sx,wi])=>{
   const R=arch.wr[wi],wide=wi===1?0.34:0.30;
   const wg=new THREE.Group(),spin=new THREE.Group();wg.add(spin);
   const tireGeo=cachedGeo('tire_'+R+'_'+wide,()=>{
     const geo=new THREE.CylinderGeometry(R,R,wide,30);geo.rotateZ(Math.PI/2);return geo;});
   const tire=new THREE.Mesh(tireGeo,LOW?M.tirePlain:M.tire);
   tire.castShadow=true;spin.add(tire);
   [-1,1].forEach(side=>{
     const sw=new THREE.Mesh(new THREE.TorusGeometry(R-0.085,0.085,10,30),M.tirePlain);
     sw.rotation.y=Math.PI/2;sw.position.x=side*(wide/2-0.055);spin.add(sw);
   });
   const discGeo=cachedGeo('disc_'+R,()=>{
     const geo=new THREE.CylinderGeometry(R*0.60,R*0.60,wide*0.55,24);geo.rotateZ(Math.PI/2);return geo;});
   spin.add(new THREE.Mesh(discGeo,M.disc));
   const outX=sx*(wide/2-0.02);
   const lipRing=new THREE.Mesh(new THREE.TorusGeometry(R*0.66,0.035,8,30),rimMat);
   lipRing.rotation.y=Math.PI/2;lipRing.position.x=outX;spin.add(lipRing);
   const spokeCount=arch.rim==='mesh'?12:(arch.rim==='turbine'?7:(arch.rim==='twin5'?10:5));
   for(let k=0;k<spokeCount;k++){
     const holder=new THREE.Group();holder.rotation.x=k/spokeCount*Math.PI*2;
     const spoke=new THREE.Mesh(new THREE.BoxGeometry(0.055,R*0.62,arch.rim==='mesh'?0.045:0.085),rimMat);
     spoke.position.set(outX,R*0.34,0);
     if(arch.rim==='turbine')spoke.rotation.y=0.5;
     if(arch.rim==='twin5')spoke.rotation.z=sx*0.06;
     holder.add(spoke);spin.add(holder);
   }
   const hub=new THREE.Mesh(new THREE.CylinderGeometry(0.085,0.085,wide*0.8,12),rimMat);
   hub.rotation.z=Math.PI/2;hub.position.x=sx*wide*0.18;spin.add(hub);
   if(FULL){
     const caliper=box(0.10,0.20,0.13,M.caliper);
     caliper.position.set(sx*wide*0.30,0.06,wi===0?-R*0.42:R*0.42);wg.add(caliper);
   }
   wg.position.set(sx*(W/2-wide/2+0.015),R,wheelZ[wi]);
   g.add(wg);wheels.push({group:wg,spin,front:wi===0,radius:R});
 });

 /* צל מגע + זוהר תחתון */
 const contact=new THREE.Mesh(new THREE.PlaneGeometry(W+0.9,L+0.9),
   new THREE.MeshBasicMaterial({map:GLOW_TEX||(GLOW_TEX=makeGlowTexture()),color:0x000000,
     transparent:true,opacity:0.55,depthWrite:false}));
 contact.rotation.x=-Math.PI/2;contact.position.y=0.03;g.add(contact);
 let glowMesh=null;
 if(glow){
   glowMesh=new THREE.Mesh(new THREE.PlaneGeometry(W+1.7,L+1.7),
     new THREE.MeshBasicMaterial({map:GLOW_TEX||(GLOW_TEX=makeGlowTexture()),color:glow,
       transparent:true,opacity:0.5,blending:THREE.AdditiveBlending,depthWrite:false}));
   glowMesh.rotation.x=-Math.PI/2;glowMesh.position.y=0.06;g.add(glowMesh);
 }
 /* משטרה */
 let sirenL=null,sirenR=null,sirenGlowL=null,sirenGlowR=null;
 if(isPolice){
   [-1,1].forEach(sx=>{
     add(box(0.05,0.36,L*0.70),sx*(W/2+0.005),0.66,0).material=
       new THREE.MeshStandardMaterial({color:0xf2f5fa,metalness:0.35,roughness:0.45});
     const txt=new THREE.Mesh(new THREE.PlaneGeometry(2.2,0.42),
       new THREE.MeshBasicMaterial({map:makeSignTexture('משטרה','#123a8f','rgba(242,245,250,1)'),transparent:true}));
     txt.position.set(sx*(W/2+0.045),0.66,0);txt.rotation.y=sx>0?Math.PI/2:-Math.PI/2;g.add(txt);
   });
   // פגוש דחיפה קדמי
   add(box(W*0.66,0.34,0.10,M.dark),0,0.48,noseZ+0.02);
   sirenL=box(0.58,0.22,0.44,new THREE.MeshBasicMaterial({color:0xff1744}));
   sirenL.position.set(-0.44,roofY+0.13,arch.cab.z);g.add(sirenL);
   sirenR=box(0.58,0.22,0.44,new THREE.MeshBasicMaterial({color:0x2979ff}));
   sirenR.position.set(0.44,roofY+0.13,arch.cab.z);g.add(sirenR);
   add(box(1.5,0.07,0.5,M.dark),0,roofY+0.02,arch.cab.z);
   sirenGlowL=glowSprite(0xff1744,7,0.5);sirenGlowL.position.set(-1.6,1.4,0);g.add(sirenGlowL);
   sirenGlowR=glowSprite(0x2979ff,7,0.5);sirenGlowR.position.set(1.6,1.4,0);g.add(sirenGlowR);
 }
 g.userData={wheels,bodyMat,glowMesh,sirenL,sirenR,sirenGlowL,sirenGlowR,flames,def};
 return g;
}

/* ---------- מצב משחק ---------- */
const G={state:'menu',mode:null,paused:false,time:0,countdown:0,
 player:null,rivals:[],traffic:[],police:[],ghost:null,ghostData:null,remote:null,
 checkpoints:[],lap:1,lapsTotal:3,position:1,finished:false,
 driftScore:0,driftChain:0,coinsEarned:0,nearMissCd:0,wanted:0,bustMeter:0,
 record:[],recordT:0,camMode:0,shake:0,raceStart:0,lastLapTime:0,bestLapRace:null,
 ghostChallenge:null,isDaily:false,opponentName:'',remoteFinished:false};
const input={gas:false,brake:false,left:false,right:false,drift:false,nitro:false,steer:0};
function clearInputs(){input.gas=input.brake=input.left=input.right=input.drift=input.nitro=false;
 input.steer=0;Tilt.filtered=0;
 document.querySelectorAll('.ctrl.held').forEach(e=>e.classList.remove('held'));}
function makeRacer(def,paint,glow,isPolice,detail){
 const mesh=buildCarMesh(def,paint,glow,isPolice,detail);scene.add(mesh);
 return {def,mesh,pos:new THREE.Vector3(),heading:0,vel:new THREE.Vector3(),speed:0,
   s:0,progress:0,lap:1,finished:false,finishTime:0,isPolice:!!isPolice,
   aiSpeed:0,lane:0,skill:1,steerVis:0,wheelSpin:0,damage:0};
}
function placeOnTrack(r,s,lane){
 const tp=trackPointAt(s,lane);
 r.pos.copy(tp.pos);r.heading=tp.heading;r.s=((s%WORLD.trackLen)+WORLD.trackLen)%WORLD.trackLen;
 r.vel.set(0,0,0);r.speed=0;syncMesh(r,0);
}
function syncMesh(r,dt){
 r.mesh.position.copy(r.pos);
 r.mesh.rotation.y=r.heading;
 // העברת משקל: גלגול בפניות, צלילה בבלימה, הרמת חרטום בהאצה
 const rollT=clamp(-r.steerVis*0.085*clamp(Math.abs(r.speed)/55,0,1.2),-0.13,0.13);
 const pitchT=clamp(-(r.accelVis||0)*0.006,-0.07,0.09);
 const k=dt>0?1-Math.pow(0.001,dt):1;
 r.mesh.rotation.z=lerp(r.mesh.rotation.z||0,rollT,k);
 r.mesh.rotation.x=lerp(r.mesh.rotation.x||0,pitchT,k);
 r.wheelSpin+=r.speed*dt/0.39;
 const u=r.mesh.userData;
 u.wheels.forEach(w=>{w.spin.rotation.x=r.wheelSpin;
   if(w.front)w.group.rotation.y=r.steerVis*0.45;});
 if(u.flames){const on=!!r.usingNitro;
   u.flames.forEach((f,i)=>{f.visible=on;
     if(on&&f.isMesh)f.scale.set(1,rand(0.75,1.45),1);});}
 if(u.sirenL){const on=Math.floor(performance.now()/160)%2===0;
   if(u.sirenL.material)u.sirenL.material.color.setHex(on?0xff1744:0x550011);
   if(u.sirenR.material)u.sirenR.material.color.setHex(on?0x0a1e55:0x2979ff);
   if(u.sirenGlowL){u.sirenGlowL.material.opacity=on?0.55:0.05;
     u.sirenGlowR.material.opacity=on?0.05:0.55;}}
}
function disposeMesh(mesh){
 if(!mesh)return;
 const sharedGeos=new Set(Object.values(GEO_CACHE));
 Object.values(CAR_MODELS).forEach(m=>{if(m._geoCache)
   Object.values(m._geoCache).forEach(gs=>{sharedGeos.add(gs.body);
     gs.wheels.forEach(g=>sharedGeos.add(g));});});
 const sharedMats=SHARED_MATS?new Set(Object.values(SHARED_MATS)):new Set();
 mesh.traverse(o=>{
   if(o.geometry&&!o.isSprite&&!sharedGeos.has(o.geometry))o.geometry.dispose();
   const mats=Array.isArray(o.material)?o.material:o.material?[o.material]:[];
   mats.forEach(m=>{if(!sharedMats.has(m))m.dispose();});
 });
}
function clearRacers(){
 [G.player,...G.rivals,...G.traffic,...G.police,G.ghost,G.remote].forEach(r=>{
   if(r&&r.mesh){scene.remove(r.mesh);disposeMesh(r.mesh);}});
 G.player=null;G.rivals=[];G.traffic=[];G.police=[];G.ghost=null;G.remote=null;
 G.checkpoints.forEach(c=>{scene.remove(c.mesh);disposeMesh(c.mesh);
   if(c.beam){scene.remove(c.beam);disposeMesh(c.beam);}});G.checkpoints=[];
 particles.forEach(p=>{scene.remove(p.mesh);disposeMesh(p.mesh);});particles.length=0;
 skidMarks.forEach(m=>{scene.remove(m);disposeMesh(m);});skidMarks.length=0;
 AudioSys.sirenOff();
}
/* חלקיקים ועקבות צמיגים */
const particles=[],skidMarks=[];
const smokeTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');
 const gr=x.createRadialGradient(32,32,2,32,32,30);gr.addColorStop(0,'rgba(255,255,255,.85)');gr.addColorStop(1,'rgba(255,255,255,0)');
 x.fillStyle=gr;x.fillRect(0,0,64,64);return new THREE.CanvasTexture(c);})();
function spawnParticle(pos,color,size,life,vel,opacity){
 if(particles.length>220)return;
 const m=new THREE.Sprite(new THREE.SpriteMaterial({map:smokeTex,color,transparent:true,opacity:opacity||0.5,depthWrite:false}));
 m.position.copy(pos);m.scale.set(size,size,1);scene.add(m);
 particles.push({mesh:m,life,maxLife:life,vel:vel||new THREE.Vector3(),size});
}
function updateParticles(dt){
 for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;
   if(p.life<=0){scene.remove(p.mesh);disposeMesh(p.mesh);particles.splice(i,1);continue;}
   p.mesh.position.addScaledVector(p.vel,dt);
   const t=p.life/p.maxLife;p.mesh.material.opacity=0.5*t;
   const sc=p.size*(1.6-t);p.mesh.scale.set(sc,sc,1);}
}
let skidTimer=0;
function addSkid(pos,heading){
 if(skidMarks.length>260){const old=skidMarks.shift();scene.remove(old);disposeMesh(old);}
 const m=new THREE.Mesh(new THREE.PlaneGeometry(0.34,1.6),
   new THREE.MeshBasicMaterial({color:0x05050a,transparent:true,opacity:0.55,depthWrite:false}));
 m.rotation.x=-Math.PI/2;m.rotation.z=-heading;
 m.position.set(pos.x,0.045,pos.z);scene.add(m);skidMarks.push(m);
}

/* ---------- פיזיקת שחקן ---------- */
function playerStats(){
 const d=carDef(save.car);
 return {top:d.top*(1+save.upg.engine*0.045),acc:d.acc*(1+save.upg.engine*0.07),
   grip:d.grip*(1+save.upg.tires*0.06),nitroPow:d.nitro*(1+save.upg.nitro*0.12),
   nitroCap:100+save.upg.nitro*18};
}
let nitroLevel=55,damageLevel=0;
function updatePlayer(dt){
 const p=G.player,st=playerStats();
 const fwd=new THREE.Vector3(Math.sin(p.heading),0,Math.cos(p.heading));
 const right=new THREE.Vector3(fwd.z,0,-fwd.x);
 let vF=p.vel.dot(fwd),vR=p.vel.dot(right);
 const steerTarget=(input.left?1:0)-(input.right?1:0)+input.steer;
 p.steerVis=lerp(p.steerVis,clamp(steerTarget,-1,1),1-Math.pow(0.0001,dt));
 const speedRatio=clamp(Math.abs(vF)/st.top,0,1);
 const steerAuthority=(input.drift?1.55:1.0)*st.grip;
 const turnRate=p.steerVis*1.85*steerAuthority*clamp(Math.abs(vF)/9,0,1)*(1-speedRatio*0.42)*Math.sign(vF||1);
 p.heading+=turnRate*dt;
 const nf=new THREE.Vector3(Math.sin(p.heading),0,Math.cos(p.heading));
 const nr=new THREE.Vector3(nf.z,0,-nf.x);
 // האצה / בלימה
 const usingNitro=input.nitro&&nitroLevel>0&&input.gas;
 if(input.gas){
   let a=st.acc*(1-clamp(vF/st.top,0,1)*0.82);
   if(usingNitro){a+=26*st.nitroPow;nitroLevel=Math.max(0,nitroLevel-34*dt);
     if(Math.random()<0.75){const back=p.pos.clone().addScaledVector(nf,-p.def.len/2);
       spawnParticle(back,Math.random()<0.5?0xff3d1e:0xff9e2c,rand(0.8,1.5),0.4,nf.clone().multiplyScalar(-9),0.8);}}
   vF+=a*dt;
 } else if(input.brake){
   if(vF>1)vF-=34*dt;else vF=Math.max(vF-13*dt,-15);
 }
 // גרר והתנגדות
 vF-=vF*0.22*dt*(input.gas?0.35:1);
 if(input.drift)vF-=vF*0.55*dt;
 const topNow=st.top*(usingNitro?1.32:1);
 vF=clamp(vF,-16,topNow);
 // אחיזה צידית (דריפט = פחות אחיזה)
 const grip=input.drift?2.1:8.5*st.grip;
 vR*=Math.exp(-grip*dt);
 const drifting=Math.abs(vR)>4.2&&Math.abs(vF)>14;
 if(drifting){
   G.driftMult=clamp(1+(G.driftChain/260),1,4);
   G.driftChain+=Math.abs(vR)*dt*9*G.driftMult;
   nitroLevel=Math.min(st.nitroCap,nitroLevel+7*dt);
   if(Math.random()<0.8){const back=p.pos.clone().addScaledVector(nf,-p.def.len/2.4);
     spawnParticle(back,[0xff3d1e,0xff9e2c,0xdfe6f5][Math.floor(Math.random()*3)],rand(1,2),0.65,new THREE.Vector3(rand(-1,1),rand(0.5,1.6),rand(-1,1)),0.4);}
   if(Math.random()<0.25)AudioSys.screech();
   skidTimer-=dt;
   if(skidTimer<=0){skidTimer=0.05;
     [-0.8,0.8].forEach(off=>{const wp=p.pos.clone().addScaledVector(nf,-p.def.len/2.6).addScaledVector(nr,off);
       addSkid(wp,p.heading);});}
 } else if(G.driftChain>25){
   const pts=Math.round(G.driftChain);
   G.driftScore+=pts;popup('דריפט +'+pts+' 🔥'+(G.driftMult>1.4?' ×'+G.driftMult.toFixed(1):''));
   const coins=Math.floor(pts/14);G.coinsEarned+=coins;
   G.driftChain=0;
 } else G.driftChain=Math.max(0,G.driftChain-30*dt);
 p.vel.copy(nf).multiplyScalar(vF).addScaledVector(nr,vR);
 p.speed=vF;
 p.pos.addScaledVector(p.vel,dt);
 // מחוץ לכביש = האטה
 const near=nearestTrackS(p.pos,p.s);
 const prevS=p.s;p.s=near.s;
 if(near.dist>10.5){p.vel.multiplyScalar(Math.exp(-0.9*dt));p.speed*=Math.exp(-0.9*dt);}
 // התקדמות/הקפות
 let ds=p.s-prevS;
 if(ds<-WORLD.trackLen/2)ds+=WORLD.trackLen;
 if(ds>WORLD.trackLen/2)ds-=WORLD.trackLen;
 /* חיתוך דרך האינפילד לא מקפיץ התקדמות: ds מוגבל למרחק הפיזי בפריים */
 ds=clamp(ds,-(Math.abs(p.speed)*dt+3),Math.abs(p.speed)*dt+3);
 p.progress+=ds;
 // התנגשות בניינים (רק כשהעיר נראית; במדבר אין בניינים)
 for(const b of (save.settings.env==='canyon'?[]:WORLD.buildings)){
   const dx=p.pos.x-b.x,dz=p.pos.z-b.z,d2=dx*dx+dz*dz,rr=b.r+1.4;
   if(d2<rr*rr&&d2>0.01){const d=Math.sqrt(d2);
     p.pos.x=b.x+dx/d*rr;p.pos.z=b.z+dz/d*rr;
     crash(Math.abs(p.speed));p.vel.multiplyScalar(0.35);p.speed*=0.35;}
 }
 p.usingNitro=usingNitro;p.drifting=drifting;
 p.accelVis=lerp(p.accelVis||0,(vF-(p.prevVF||0))/Math.max(dt,0.001),0.25);p.prevVF=vF;
 // זרם־אוויר (סליפסטרים) מאחורי יריב
 let inSlip=false;
 for(const o of G.rivals){const gap=o.progress-p.progress;
   if(gap>4&&gap<26&&Math.abs((o.lane||0))<7&&p.pos.distanceTo(o.pos)<30){inSlip=true;break;}}
 if(inSlip&&input.gas&&vF>20){p.vel.addScaledVector(nf,7.5*dt);p.speed+=7.5*dt;
   nitroLevel=Math.min(st.nitroCap,nitroLevel+5*dt);
   if(!G.slipShown||performance.now()-G.slipShown>9000){G.slipShown=performance.now();
     popup('💨 סליפסטרים!');}}
 p.inSlip=inSlip;
 if(damageLevel>58&&Math.random()<0.35){ // עשן נזק מהמנוע
   const front=p.pos.clone().addScaledVector(nf,p.def.len/2.4);
   spawnParticle(front,0x555c6e,rand(0.9,1.7),0.9,new THREE.Vector3(rand(-0.6,0.6),rand(1.6,2.8),rand(-0.6,0.6)),0.5);}
 syncMesh(p,dt);
 return {vF,usingNitro};
}
let crashCd=0;
function crash(impact){
 if(crashCd>0||impact<7)return;crashCd=0.45;
 damageLevel=Math.min(100,damageLevel+impact*0.55);
 G.shake=Math.min(1,impact/42);
 AudioSys.thud();vibrate(70);
 const p=G.player;
 for(let i=0;i<10;i++)spawnParticle(p.pos.clone().add(new THREE.Vector3(rand(-1,1),0.7,rand(-1,1))),
   0xffb300,rand(0.4,0.9),0.4,new THREE.Vector3(rand(-5,5),rand(1,5),rand(-5,5)),0.9);
 if(impact>26)popup('💥 תאונה!');
}

/* ---------- AI: יריבים, תנועה, משטרה ---------- */
const RIVAL_NAMES=['עומר','נועה','איתי','מאיה','דניאל','תמר'];
function curvatureAt(s){
 const a=trackPointAt(s,0).heading,b=trackPointAt(s+34,0).heading;
 let d=Math.abs(b-a);while(d>Math.PI)d=Math.abs(d-2*Math.PI);return d;
}
function updateAI(r,dt,isTraffic){
 const topSpeed=isTraffic?(r.aiSpeed||18):r.def.top*r.skill*save.diff;
 const curveSlow=clamp(1-curvatureAt(r.s+18)*1.15,0.42,1);
 let target=topSpeed*curveSlow;
 if(!isTraffic&&G.player){ // גומי־מתיחה עדין
   const gap=r.progress-G.player.progress;
   if(gap>130)target*=0.93;else if(gap<-130)target*=1.06;
 }
 // הימנעות מרכב שלפנים
 const ahead=[G.player,...G.rivals,...G.traffic].filter(o=>o&&o!==r);
 for(const o of ahead){const d=o.progress-r.progress;
   if(d>0&&d<15&&Math.abs((o.lane||0)-r.lane)<2.4){target=Math.min(target,Math.abs(o.speed)+2);
     r.lane=clamp(r.lane+(r.lane<0?2.6:-2.6)*dt*1.4,-5.4,5.4);}}
 r.speed=lerp(r.speed,target,1-Math.pow(0.25,dt));
 const prevS=r.s;
 r.s=(r.s+r.speed*dt)%WORLD.trackLen;
 let ds=r.s-prevS;if(ds<-WORLD.trackLen/2)ds+=WORLD.trackLen;
 r.progress+=ds;
 r.lane=lerp(r.lane,r.homeLane,dt*0.25);
 const tp=trackPointAt(r.s,r.lane);
 r.pos.copy(tp.pos);r.heading=tp.heading;
 r.steerVis=clamp((trackPointAt(r.s+16,r.lane).heading-r.heading)*2.2,-1,1);
 syncMesh(r,dt);
}
function updatePolice(r,dt){
 const p=G.player;if(!p)return;
 const lead=p.pos.clone().addScaledVector(p.vel,clamp(r.pos.distanceTo(p.pos)/46,0,0.85));
 const toP=lead.sub(r.pos);const dist=r.pos.distanceTo(p.pos);
 const desired=Math.atan2(toP.x,toP.z);
 let dh=desired-r.heading;
 while(dh>Math.PI)dh-=2*Math.PI;while(dh<-Math.PI)dh+=2*Math.PI;
 const top=clamp(Math.abs(p.speed)*1.06+7,30,86)*(0.92+G.wanted*0.035);
 r.speed=lerp(r.speed,dist<7?Math.abs(p.speed)*0.92:top,1-Math.pow(0.3,dt));
 r.heading+=clamp(dh,-1.7*dt,1.7*dt)*clamp(r.speed/22,0.25,1);
 const fwd=new THREE.Vector3(Math.sin(r.heading),0,Math.cos(r.heading));
 r.pos.addScaledVector(fwd,r.speed*dt);
 r.vel.copy(fwd).multiplyScalar(r.speed);
 const near=nearestTrackS(r.pos,r.s);r.s=near.s;
 r.progress=p.progress-dist; // לצורך מיני־מפה בלבד
 r.steerVis=clamp(dh*1.6,-1,1);
 syncMesh(r,dt);
 // דחיפת שחקן במגע
 if(dist<4.4){
   const push=p.pos.clone().sub(r.pos).normalize();
   p.pos.addScaledVector(push,(4.4-dist)*0.55);
   p.vel.addScaledVector(push,7*dt*8);
   crash(15);
 }
 return dist;
}
function checkCarCollisions(dt){
 const p=G.player;if(!p)return;
 G.nearMissCd-=dt;
 const others=[...G.rivals,...G.traffic];
 for(const o of others){
   const d=p.pos.distanceTo(o.pos);
   if(d<4.1){
     const push=p.pos.clone().sub(o.pos).normalize();
     p.pos.addScaledVector(push,(4.1-d)*0.7);
     crash(Math.abs(p.speed-o.speed)+9);
     p.vel.multiplyScalar(0.72);p.speed*=0.72;
     o.lane=clamp(o.lane+(Math.random()<0.5?-2.4:2.4),-5.6,5.6);
   } else if(d<6.4&&Math.abs(p.speed)>30&&G.nearMissCd<=0&&o.isTraffic){
     G.nearMissCd=1.4;
     nitroLevel=Math.min(playerStats().nitroCap,nitroLevel+16);
     G.coinsEarned+=6;popup('כמעט־תאונה! +ניטרו ⚡');AudioSys.whoosh();
   }
 }
}

/* ---------- נקודות בקרה ---------- */
function makeCheckpoints(count,fromS,toS){
 G.checkpoints.forEach(c=>scene.remove(c.mesh));G.checkpoints=[];
 for(let i=1;i<=count;i++){
   const s=fromS+(toS-fromS)*i/count;
   const tp=trackPointAt(s,0);
   const ring=new THREE.Mesh(new THREE.TorusGeometry(7.6,0.42,10,36),
     new THREE.MeshBasicMaterial({color:0x39415e,transparent:true,opacity:0.9}));
   ring.position.set(tp.pos.x,7.4,tp.pos.z);
   ring.rotation.y=tp.heading;
   scene.add(ring);
   const beam=new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.5,60,8),
     new THREE.MeshBasicMaterial({color:0xff9e2c,transparent:true,opacity:0.16,blending:THREE.AdditiveBlending,depthWrite:false}));
   beam.position.set(tp.pos.x,30,tp.pos.z);scene.add(beam);
   G.checkpoints.push({s:((s%WORLD.trackLen)+WORLD.trackLen)%WORLD.trackLen,mesh:ring,beam,done:false,pos:tp.pos});
 }
 G.cpIndex=0;highlightCheckpoint();
}
function highlightCheckpoint(){
 G.checkpoints.forEach((c,i)=>{
   c.mesh.material.color.setHex(i===G.cpIndex?0xff9e2c:c.done?0xff3d1e:0x39415e);
   c.beam.material.opacity=i===G.cpIndex?0.4:0.07;
 });
}
function updateCheckpoints(){
 const cp=G.checkpoints[G.cpIndex];if(!cp||!G.player)return false;
 if(G.player.pos.distanceTo(cp.pos)<13){
   cp.done=true;G.cpIndex++;highlightCheckpoint();
   AudioSys.beep(1046,0.16,'sine',0.25);AudioSys.coin();
   G.coinsEarned+=25;nitroLevel=Math.min(playerStats().nitroCap,nitroLevel+22);
   popup('נקודת בקרה ✔ '+G.cpIndex+'/'+G.checkpoints.length);
   return G.cpIndex>=G.checkpoints.length;
 }
 return false;
}

/* ---------- התחלת מרוץ ---------- */
function startRace(mode,opts){
 opts=opts||{};
 ensureTrack(opts.track||save.settings.track||'sunset');
 AudioSys.init();AudioSys.resume();AudioSys.startMusic();
 clearRacers();
 if(showcase){scene.remove(showcase.mesh);disposeMesh(showcase.mesh);showcase=null;}
 clearInputs();
 G.mode=mode;G.state='countdown';G.paused=false;G.time=0;G.finished=false;
 G.driftScore=0;G.driftChain=0;G.coinsEarned=0;G.wanted=0;G.bustMeter=0;
 G.record=[];G.recordT=0;G.recordInterval=0.15;G.lap=1;G.lastLapTime=0;G.bestLapRace=null;
 G.isDaily=!!opts.daily;G.ghostChallenge=opts.ghost||null;G.remoteFinished=false;G.careerEvent=opts.career||null;
 nitroLevel=55;damageLevel=0;crashCd=0;
 const def=carDef(save.car);
 CAR_STYLE={livery:save.livery,wheel:save.wheel};
 G.player=makeRacer(def,save.paint,save.glow,def.id==='police');
 G.player.lane=0;G.player.homeLane=0;
 const startS=30;
 placeOnTrack(G.player,startS,0);
 G.player.progress=0;
 const wantRivals=['circuit','sprint','daily','elimination'].includes(mode)||opts.live;
 if(wantRivals&&!opts.live){
   const rivalCars=CARS.filter(c=>c.id!==save.car&&c.id!=='police');
   for(let i=0;i<5;i++){
     const rd=rivalCars[(i*2+1)%rivalCars.length];
     const r=makeRacer(rd,PAINTS[(i*3+2)%PAINTS.length],GLOWS[i%GLOWS.length],rd.id==='police','med');
     r.name=RIVAL_NAMES[i];r.skill=rand(0.86,0.985);
     r.lane=(i%2?3.4:-3.4);r.homeLane=r.lane;
     placeOnTrack(r,startS+14+i*11,r.lane);
     r.progress=14+i*11;r.speed=0;
     G.rivals.push(r);
   }
 }
 // תנועה
 const trafficCount=mode==='free'?9:6;
 for(let i=0;i<trafficCount;i++){
   const td=CARS[i%CARS.length];
   const t=makeRacer(td,PAINTS[(i*5+1)%PAINTS.length],0,td.id==='police','low');
   t.isTraffic=true;t.lane=(i%2?4.6:-4.6);t.homeLane=t.lane;t.skill=0.4;t.aiSpeed=rand(16.5,20.5);
   const ts=startS+rand(180,WORLD.trackLen-80);
   placeOnTrack(t,ts,t.lane);t.progress=ts-startS;t.speed=16;
   G.traffic.push(t);
 }
 if(mode==='police'){
   G.wanted=2;
   for(let i=0;i<2;i++)spawnPolice(startS-26-i*16);
   makeCheckpoints(6,startS,startS+WORLD.trackLen*1.6);
   G.timeLimit=150;
 } else if(mode==='sprint'||mode==='daily'){
   G.lapsTotal=1;
   makeCheckpoints(8,startS,startS+WORLD.trackLen*0.92);
 } else if(mode==='circuit'||mode==='elimination'){
   G.lapsTotal=3;G.checkpoints=[];
   G.elimTimer=45;G.elimCount=0;
 } else if(mode==='drift'){
   G.lapsTotal=999;G.checkpoints=[];G.timeLimit=90;
 } else if(mode==='timetrial'||opts.ghost||opts.live){
   G.lapsTotal=1;G.checkpoints=[];
   if(opts.ghost)setupGhost(opts.ghost);
   if(opts.live)setupRemote();
 } else {G.lapsTotal=999;G.checkpoints=[];}
 showScreen(null);
 $('hud').classList.add('on');
 $('rotateHint').classList.add('show');
 if(showroom)showroom.visible=false;
 applySteerModeUI();
 G.calibrated=false;
 G.countdown=3.6;G.countShown=4;
 updateHUD(0);
 toast(modeLabel(mode)+' — בהצלחה!',2200);
}
function modeLabel(m){return {circuit:'🏆 מרוץ מסלול',sprint:'⚡ ספרינט נקודות',police:'🚓 בריחה מהמשטרה',
 timetrial:'⏱️ נגד השעון',free:'🌃 נהיגה חופשית',daily:'📅 אתגר יומי',ghost:'👻 אתגר רוח',live:'🔴 מרוץ חי',elimination:'💥 הדחה',drift:'🔥 דריפט נגד השעון'}[m]||'מרוץ';}
function spawnPolice(s){
 const pd=carDef('police');
 const r=makeRacer(pd,0x14161f,0x2979ff,true,'med');
 r.lane=rand(-3,3);r.homeLane=r.lane;r.skill=1;
 placeOnTrack(r,s,r.lane);r.speed=20;
 G.police.push(r);
}
function setupGhost(data){
 const def=carDef(data.car||'wolf');
 G.ghost=makeRacer(def,0x9fd8ff,0xff9e2c,def.id==='police','med');
 G.ghost.mesh.traverse(o=>{if(o.material){o.material=o.material.clone();o.material.transparent=true;o.material.opacity=0.42;}});
 G.ghostData=data;G.ghost.progress=0;
 placeOnTrack(G.ghost,30,2.8);
 G.opponentName=data.name||'החבר';
}
function setupRemote(){
 const def=carDef(RTC.peerCar||'milano');
 G.remote=makeRacer(def,RTC.peerPaint||0x00b0ff,0xff3d1e,def.id==='police','med');
 placeOnTrack(G.remote,30,-3.2);G.remote.progress=0;
 G.opponentName=RTC.peerName||'החבר';
}
function applySteerModeUI(){
 const touch=save.settings.steerMode==='touch';
 $('touchSteerL').style.display=touch?'block':'none';
 $('touchSteerR').style.display=touch?'block':'none';
 $('tiltState').textContent=touch?'היגוי מגע: החזק צד שמאל/ימין של המסך':'📱 הטה את הטלפון להיגוי';
 $('btnCalib').style.display=touch?'none':'block';
}
function popup(txt){
 const el=$('popup');el.textContent=txt;el.style.opacity=1;
 clearTimeout(el._h);el._h=setTimeout(()=>el.style.opacity=0,1500);
}

/* ---------- מצלמה ו־HUD ---------- */
let camPos=new THREE.Vector3(0,26,60),fovCur=68,playerLight=null;
function updateCamera(dt){
 const p=G.player;
 if(!p){ // מצלמת תפריט סיבובית סביב העיר
   const t=performance.now()/1000*0.05;
   camera.position.set(Math.cos(t)*235,72,Math.sin(t)*235);
   camera.lookAt(0,18,0);return;
 }
 const fwd=new THREE.Vector3(Math.sin(p.heading),0,Math.cos(p.heading));
 if(!playerLight){playerLight=new THREE.PointLight(0xcfe6ff,420,80,1.9);scene.add(playerLight);}
 playerLight.position.copy(p.pos).add(new THREE.Vector3(0,7,0)).addScaledVector(fwd,7);
 let target,look;
 if(G.camMode===1){ // גג
   target=p.pos.clone().add(new THREE.Vector3(0,2.1,0)).addScaledVector(fwd,-0.4);
   look=p.pos.clone().addScaledVector(fwd,42).add(new THREE.Vector3(0,1.2,0));
   camPos.copy(target);
 } else if(G.camMode===2){ // רחוקה
   target=p.pos.clone().addScaledVector(fwd,-19).add(new THREE.Vector3(0,8.5,0));
   look=p.pos.clone().addScaledVector(fwd,14);
   camPos.lerp(target,1-Math.pow(0.001,dt));
 } else { // רדיפה
   const dist=9.2+Math.abs(p.speed)*0.06;
   target=p.pos.clone().addScaledVector(fwd,-dist).add(new THREE.Vector3(0,3.3+Math.abs(p.speed)*0.011,0));
   look=p.pos.clone().addScaledVector(fwd,15).add(new THREE.Vector3(0,1.25,0));
   camPos.lerp(target,1-Math.pow(0.0005,dt));
 }
 camera.position.copy(camPos);
 if(G.shake>0.01){
   camera.position.x+=rand(-1,1)*G.shake*0.55;
   camera.position.y+=rand(-1,1)*G.shake*0.4;
   G.shake*=Math.exp(-5*dt);
 }
 camera.lookAt(look);
 const targetFov=66+(p.usingNitro?16:0)+clamp(Math.abs(p.speed)/88,0,1)*10;
 fovCur=lerp(fovCur,targetFov,1-Math.pow(0.01,dt));
 if(Math.abs(camera.fov-fovCur)>0.05){camera.fov=fovCur;camera.updateProjectionMatrix();}
}
function drawMinimap(){
 const c=$('minimap'),x=c.getContext('2d');
 x.clearRect(0,0,264,264);
 const scale=264/620,cx=132,cy=132;
 x.beginPath();
 WORLD.trackPts.forEach((pt,i)=>{const px=cx+pt.p.x*scale,py=cy+pt.p.z*scale;
   i?x.lineTo(px,py):x.moveTo(px,py);});
 x.closePath();x.strokeStyle='rgba(255,158,44,.85)';x.lineWidth=7;x.stroke();
 x.strokeStyle='rgba(255,255,255,.25)';x.lineWidth=2;x.stroke();
 const dot=(r,color,size)=>{if(!r)return;x.beginPath();
   x.arc(cx+r.pos.x*scale,cy+r.pos.z*scale,size,0,7);x.fillStyle=color;x.fill();
   x.strokeStyle='#fff';x.lineWidth=2;x.stroke();};
 G.traffic.forEach(r=>dot(r,'#8fa3c8',5));
 G.rivals.forEach(r=>dot(r,'#ffb300',7));
 G.police.forEach(r=>dot(r,Math.floor(performance.now()/220)%2?'#ff1744':'#2979ff',8));
 dot(G.ghost,'#aee9ff',8);dot(G.remote,'#ff3d1e',8);
 const cp=G.checkpoints[G.cpIndex];
 if(cp){x.beginPath();x.arc(cx+cp.pos.x*scale,cy+cp.pos.z*scale,9+Math.sin(performance.now()/180)*3,0,7);
   x.strokeStyle='#ff9e2c';x.lineWidth=4;x.stroke();}
 dot(G.player,'#ff3d1e',9);
}
function updateHUD(){
 const p=G.player;if(!p)return;
 const kmh=Math.round(Math.abs(p.speed)*3.6);
 $('speed').textContent=kmh;
 const st=playerStats();
 const ratio=clamp(Math.abs(p.speed)/st.top,0,1);
 const gear=p.speed<-0.5?'R':ratio<0.03?'N':Math.min(7,1+Math.floor(ratio*7));
 $('gear').textContent=gear;
 const rpmInGear=(ratio*7)%1;
 $('rpmfill').style.width=(18+rpmInGear*82)+'%';
 $('nitrofill').style.width=clamp(nitroLevel/st.nitroCap*100,0,100)+'%';
 const arc=$('speedArcFill');
 if(arc){arc.style.strokeDashoffset=233*(1-clamp(kmh/330,0,1));
   arc.style.stroke=p.usingNitro?'#ff3d1e':kmh>220?'#ff7a1a':'#ff9e2c';}
 const sl=$('speedlines');
 if(sl){const so=clamp((kmh-150)/190,0,0.85)+(p.usingNitro?0.35:0);
   sl.style.opacity=clamp(so,0,1);
   sl.style.transform='rotate('+(performance.now()/90%360)+'deg) scale('+(1+clamp(kmh/900,0,0.35))+')';}
 const wheel=$('wheelSvg');
 if(wheel)wheel.style.transform='rotate('+(-p.steerVis*105)+'deg)';
 if(save.settings.steerMode==='tilt'&&!Tilt.available())
   $('tiltState').textContent='⚠️ אין חיישן — כיול/מגע בהגדרות';
 else if(save.settings.steerMode==='tilt')
   $('tiltState').textContent='📱 הטה את הטלפון להיגוי';
 $('wanted').textContent=G.mode==='police'?'★'.repeat(G.wanted):'';
 let html='';
 if(G.mode==='elimination')
   html='<span class="big">💥 מקום '+G.position+'/'+(1+G.rivals.filter(r=>!r.eliminated).length)+'</span><br>הדחה בעוד '+Math.ceil(Math.max(0,G.elimTimer||0))+' שנ׳ · הקפה '+Math.min(G.lap,G.lapsTotal)+'/'+G.lapsTotal;
 else if(G.mode==='drift')
   html='<span class="big">🔥 דריפט '+G.driftScore+'</span><br>נשאר '+fmtTime(Math.max(0,(G.timeLimit||90)-G.time))+' · יעד זהב 2,500';
 else if(G.mode==='circuit'||G.mode==='daily'&&G.rivals.length)
   html='<span class="big">מקום '+G.position+'/6</span><br>הקפה '+Math.min(G.lap,G.lapsTotal)+'/'+G.lapsTotal;
 else if(G.mode==='police')
   html='<span class="big">🚓 ברח!</span><br>נקודות '+G.cpIndex+'/'+G.checkpoints.length+' · נשאר '+fmtTime(Math.max(0,G.timeLimit-G.time));
 else if(G.checkpoints.length)
   html='<span class="big">נקודה '+(G.cpIndex+1)+'/'+G.checkpoints.length+'</span>';
 else if(G.ghost||G.remote){
   const opp=G.ghost||G.remote;
   const gap=p.progress-(opp.progress||0);
   html='<span class="big">'+(gap>=0?'אתה מוביל':'החבר מוביל')+'</span><br>פער '+Math.abs(Math.round(gap))+' מ׳';
 }
 else if(G.mode==='free')html='<span class="big">🌃 חופשי</span><br>דריפט: '+G.driftScore;
 else html='<span class="big">⏱️ נגד השעון</span>';
 html+='<br>זמן '+fmtTime(G.time);
 if(G.bestLapRace)html+='<br>הקפה טובה: '+fmtTime(G.bestLapRace);
 html+='<br>🪙 +'+G.coinsEarned+(damageLevel>55?' · ⚠️ נזק '+Math.round(damageLevel)+'%':'');
 if(updateHUD._lastHtml!==html){updateHUD._lastHtml=html;$('raceinfo').innerHTML=html;}
 if((updateHUD._frame=(updateHUD._frame||0)+1)%2===0)drawMinimap();
}

/* ---------- לולאת מרוץ ---------- */
function racePosition(){
 if(!G.rivals.length)return 1;
 const sorted=[G.player,...G.rivals.filter(r=>!r.eliminated)].sort((a,b)=>b.progress-a.progress);
 return sorted.indexOf(G.player)+1;
}
function updateRace(dt){
 if(G.state==='countdown'){
   G.countdown-=dt;
   const n=Math.ceil(G.countdown-0.6);
   const cd=$('countdown');
   if(G.countdown>0.6){
     cd.style.display='flex';
     if(n!==G.countShown&&n>=1&&n<=3){G.countShown=n;cd.textContent=n;AudioSys.beep(440,0.22,'square',0.3);}
   } else if(G.countdown>0){
     cd.textContent='סע! 🏁';cd.style.color='#00e676';
     if(G.countShown!==0){G.countShown=0;AudioSys.beep(880,0.5,'square',0.35);vibrate(60);}
   } else {cd.style.display='none';cd.style.color='#fff';G.state='racing';}
   // כיול אוטומטי של ההגה לפי האחיזה הנוכחית, ממש בזינוק
   if(!G.calibrated&&G.countdown<3.45){
     G.calibrated=true;
     if(save.settings.steerMode==='tilt'){
       if(Tilt.calibrate(true))toast('🎯 ההגה כויל לאחיזה שלך — הטה כדי לפנות',2400);
       else toast('⚠️ לא זוהה חיישן הטיה — אפשר לעבור להיגוי מגע בהגדרות',3400);
     }
   }
   AudioSys.engine(input.gas?0.75:0.18,true);
   // מצלמת פתיחה קולנועית: סיבוב מהחרטום אל מאחורי המכונית
   const p=G.player;
   if(p){const f=clamp(1-(G.countdown-0.6)/3,0,1);
     const ang=p.heading+Math.PI+(1-f)*2.35;
     const dist=13.5-f*3;
     camera.position.set(p.pos.x+Math.sin(ang)*dist,3.1+f*1.5,p.pos.z+Math.cos(ang)*dist);
     camera.lookAt(p.pos.x,1.1,p.pos.z);
     camPos.copy(camera.position);
   } else updateCamera(dt);
   updateHUD();
   return;
 }
 if(G.state!=='racing')return;
 G.time+=dt;crashCd=Math.max(0,crashCd-dt);
 const res=updatePlayer(dt);
 G.rivals.forEach(r=>{if(!r.finished)updateAI(r,dt,false);
   if(!r.finished&&r.progress>=G.lapsTotal*WORLD.trackLen){r.finished=true;r.finishTime=G.time;}});
 G.traffic.forEach(r=>updateAI(r,dt,true));
 checkCarCollisions(dt);
 // משטרה
 if(G.mode==='police'){
   AudioSys.siren();
   let closest=1e9;
   G.police.forEach(r=>{const d=updatePolice(r,dt);if(d<closest)closest=d;});
   const wantTarget=clamp(2+Math.floor(G.time/38),2,5);
   if(wantTarget>G.wanted){G.wanted=wantTarget;popup('⭐ רמת מבוקש עלתה ל־'+G.wanted);
     if(G.police.length<G.wanted)spawnPolice(G.player.s-40);}
   if(closest<9&&Math.abs(G.player.speed)<7){G.bustMeter+=dt;
     if(G.bustMeter>0.4)popup('🚓 הם תופסים אותך! סע!');
     if(G.bustMeter>2.6)return finishRace(false,'נתפסת! 🚓');
   } else G.bustMeter=Math.max(0,G.bustMeter-dt*1.5);
   if(G.time>G.timeLimit)return finishRace(false,'נגמר הזמן ⏰');
 } else if(G.police.length){G.police.forEach(r=>updatePolice(r,dt));}
 // הדחה: כל 45 שניות האחרון מודח
 if(G.mode==='elimination'){
   G.elimTimer-=dt;
   const active=[G.player,...G.rivals.filter(r=>!r.eliminated&&!r.finished)];
   if(G.elimTimer<=10&&G.elimTimer+dt>10)popup('💥 הדחה בעוד 10 שניות — אל תהיה אחרון!');
   if(G.elimTimer<=0&&active.length>1){
     G.elimTimer=45;
     const last=active.slice().sort((a,b)=>a.progress-b.progress)[0];
     if(last===G.player)return finishRace(false,'הודחת! 💥');
     last.eliminated=true;last.finished=true;G.elimCount++;
     if(last.mesh)last.mesh.visible=false;
     popup('💥 '+(last.name||'יריב')+' הודח! נשארו '+(active.length-1));
     AudioSys.beep(220,0.3,'square',0.3);vibrate(80);
     if(G.rivals.every(r=>r.eliminated))return finishRace(true,'נשארת האחרון! 👑');
   }
 }
 if(G.mode==='drift'&&G.time>=(G.timeLimit||90)){
   const medal=G.driftScore>=2500?'🥇 זהב!':G.driftScore>=1500?'🥈 כסף!':G.driftScore>=800?'🥉 ארד!':'';
   return finishRace(G.driftScore>=800,'דריפט '+G.driftScore+' '+medal);
 }
 // נקודות בקרה
 if(G.checkpoints.length&&updateCheckpoints()){
   if(G.mode==='police')return finishRace(true,'ברחת מהמשטרה! 🎉');
   return finishRace(true,'סיימת את הספרינט! ⚡');
 }
 // הקפות
 const lapNow=1+Math.floor(G.player.progress/WORLD.trackLen);
 if(lapNow>G.lap){
   const lapTime=G.time-G.lastLapTime;G.lastLapTime=G.time;
   if(!G.bestLapRace||lapTime<G.bestLapRace)G.bestLapRace=lapTime;
   G.lap=lapNow;
   if(G.lap>G.lapsTotal&&['circuit','timetrial','elimination'].includes(G.mode)||
      G.lap>G.lapsTotal&&(G.ghostChallenge||RTC.live)){
     return finishRace(true,'סיימת! 🏁');
   }
   if(G.mode==='circuit')popup('הקפה '+G.lap+'/'+G.lapsTotal+' · '+fmtTime(lapTime));
   AudioSys.beep(784,0.2,'sine',0.25);
 }
 G.position=racePosition();
 // רוח
 if(G.ghost&&G.ghostData)updateGhost(dt);
 if(G.remote)updateRemote(dt);
 // הקלטת טלמטריה לאתגר
 G.recordT+=dt;
 if(G.recordT>=(G.recordInterval||0.15)){G.recordT=0;
   G.record.push([Math.round(G.time*10),Math.round(G.player.pos.x*2),Math.round(G.player.pos.z*2),
     Math.round(((G.player.heading%(2*Math.PI))+2*Math.PI)%(2*Math.PI)/(2*Math.PI)*255),
     Math.round(clamp(G.player.progress,0,65000))]);
   if(G.record.length>1400){ /* מדללים במקום למחוק התחלה — רוח של מרוץ ארוך נשארת תקינה */
     G.record=G.record.filter((_,i)=>i%2===0);
     G.recordInterval=(G.recordInterval||0.15)*2;}
 }
 // צליל מנוע
 const st=playerStats();
 const ratio=clamp(Math.abs(G.player.speed)/st.top,0,1);
 AudioSys.engine(0.14+((ratio*7)%1)*0.8+(input.gas?0.08:0),true,ratio);
 const gearNow=Math.min(7,1+Math.floor(ratio*7));
 if(G.lastGear&&gearNow>G.lastGear)AudioSys.noise(0.09,1800,0.16,'bandpass');
 G.lastGear=gearNow;
 if(G.player.usingNitro&&!G.wasNitro)AudioSys.whoosh();
 G.wasNitro=G.player.usingNitro;
 updateParticles(dt);
 if(WORLD.beacon)WORLD.beacon.material.color.setHex(Math.floor(performance.now()/500)%2?0xff3d1e:0x551133);
 updateCamera(dt);
 if(!G.headlessTest)updateHUD();
}
function updateGhost(dt){
 const samples=G.ghostData.samples;if(!samples||!samples.length)return;
 const t=G.time*10;
 let i=G.ghostIdx||0;
 while(i<samples.length-2&&samples[i+1][0]<t)i++;
 G.ghostIdx=i;
 const a=samples[i],b=samples[Math.min(i+1,samples.length-1)];
 const span=Math.max(1,b[0]-a[0]),f=clamp((t-a[0])/span,0,1);
 G.ghost.pos.set(lerp(a[1],b[1],f)/2,0,lerp(a[2],b[2],f)/2);
 let dh=b[3]-a[3];if(dh>127)dh-=255;if(dh<-127)dh+=255;
 G.ghost.heading=(a[3]+dh*f)/255*2*Math.PI;
 G.ghost.progress=lerp(a[4],b[4],f);
 G.ghost.speed=G.ghostData.time?WORLD.trackLen/G.ghostData.time:40;
 syncMesh(G.ghost,dt);
}
function updateRemote(dt){
 const r=G.remote;
 if(r.targetPos){
   r.pos.lerp(r.targetPos,1-Math.pow(0.0001,dt));
   let dh=r.targetHeading-r.heading;
   while(dh>Math.PI)dh-=2*Math.PI;while(dh<-Math.PI)dh+=2*Math.PI;
   r.heading+=dh*(1-Math.pow(0.0001,dt));
 }
 syncMesh(r,dt);
 RTC.sendTimer-=dt;
 if(RTC.live&&RTC.sendTimer<=0){RTC.sendTimer=0.08;
   RTC.send({t:'pos',x:+G.player.pos.x.toFixed(1),z:+G.player.pos.z.toFixed(1),
     h:+G.player.heading.toFixed(3),p:Math.round(G.player.progress),s:Math.round(G.player.speed)});}
}
function finishRace(finished,title){
 if(G.state==='finished')return;
 clearInputs();
 G.state='finished';G.finished=finished;save.damageCar=Math.round(damageLevel);
 AudioSys.engine(0,false);AudioSys.sirenOff();
 let position=G.position;
 if(G.ghost)position=G.time<(G.ghostData.time||1e9)?1:2;
 if(G.remote)position=G.remoteFinished?2:1;
 let coins=G.coinsEarned,xp=40;
 if(finished){
   if(G.mode==='circuit')coins+=[0,900,650,480,340,240,170][position]||170;
   else if(G.mode==='police')coins+=800+G.wanted*120;
   else if(G.mode==='sprint')coins+=520;
   else if(G.mode==='timetrial')coins+=300;
   else if(G.mode==='elimination')coins+=[0,1200,800,550,380,260,180][position]||180;
   else if(G.mode==='drift')coins+=Math.floor(G.driftScore/4);
   else if(G.ghost||G.remote)coins+=position===1?700:300;
   else coins+=250;
   xp+=position===1?160:80;
 }
 if(G.mode==='free'){coins+=Math.floor(G.driftScore/6);xp+=50;}
 coins=Math.max(0,Math.round(coins*(G.isDaily?2:1)));
 // שיאים
 let recordNote='';
 if(G.bestLapRace&&(!save.bestLap||G.bestLapRace<save.bestLap)){
   save.bestLap=G.bestLapRace;recordNote='🏅 שיא הקפה חדש! ';}
 if(G.bestLapRace&&WORLD.trackId){
   save.bestByTrack=save.bestByTrack||{};
   if(!save.bestByTrack[WORLD.trackId]||G.bestLapRace<save.bestByTrack[WORLD.trackId])
     save.bestByTrack[WORLD.trackId]=G.bestLapRace;}
 if(G.mode==='drift'&&(!save.bestDrift||G.driftScore>save.bestDrift)){
   save.bestDrift=G.driftScore;recordNote+='🏅 שיא דריפט חדש! ';}
 if(G.mode==='sprint'&&finished&&(!save.bestSprint||G.time<save.bestSprint)){
   save.bestSprint=G.time;recordNote+='🏅 שיא ספרינט חדש! ';}
 // אתגר יומי
 const dc=dailyChallenge();
 let dailyNote='';
 if(save.daily.date!==todayStr()){save.daily={date:todayStr(),done:false};}
 if(!save.daily.done&&dc.check({mode:G.isDaily?dc.mode:G.mode,position,finished,driftScore:G.driftScore})){
   save.daily.done=true;coins+=600;dailyNote='📅 אתגר יומי הושלם: +600 מטבעות!<br>';
 }
 if(G.careerEvent&&finished&&!(save.career&&save.career[G.careerEvent.id])){
   save.career=save.career||{};save.career[G.careerEvent.id]=true;
   coins+=G.careerEvent.reward;
   dailyNote+='🏆 אירוע קריירה הושלם: +'+G.careerEvent.reward.toLocaleString('he-IL')+' מטבעות!<br>';
 }
 save.coins+=coins;save.xp+=xp;save.races++;
 if(position===1&&finished)save.wins++;
 persist();refreshMenu();
 // קוד אתגר מהמרוץ הזה
 G.lastGhostCode=encodeGhost();
 if(G.ghostChallenge||G.mode==='timetrial'){
   $('ghostCode').value=G.lastGhostCode;
   $('ghostInfo').textContent='הקוד שלך מוכן במסך ״מרוץ מול חבר״ — שלח אותו לחבר!';
 }
 if(RTC.live)RTC.send({t:'finish',time:G.time});
 const rows=[
   ['מצב',modeLabel(G.ghost?'ghost':RTC.live?'live':G.mode)],
   ['זמן',fmtTime(G.time)],
   G.rivals.length?['מיקום',position+' מתוך '+(G.mode==='elimination'?6:6)]:null,
   (G.ghost||G.remote)?['מול החבר',position===1?'ניצחת! 🏆':'החבר ניצח']:null,
   G.bestLapRace?['הקפה הכי טובה',fmtTime(G.bestLapRace)]:null,
   ['נקודות דריפט',G.driftScore],
   ['מטבעות שהרווחת','🪙 +'+coins],
   ['ניסיון','⭐ +'+xp+' (רמה '+level()+')'],
 ].filter(Boolean);
 $('resTitle').textContent=title;
 const starsEl=$('resStars');
 if(starsEl){const n=!finished?0:position===1?3:position<=3?2:1;
   starsEl.innerHTML=[1,2,3].map(i=>'<span class="resStar'+(i<=n?' lit':'')+
     '" style="animation-delay:'+(0.25+i*0.35)+'s">★</span>').join('');}
 const coinEl=$('resCoins');
 if(coinEl){coinEl.textContent='🪙 +0';const t0=performance.now();
   const tick=()=>{const k=clamp((performance.now()-t0)/1100,0,1);
     coinEl.textContent='🪙 +'+Math.round(coins*(1-Math.pow(1-k,3))).toLocaleString('he-IL');
     if(k<1&&G.state==='finished')requestAnimationFrame(tick);};
   requestAnimationFrame(tick);}
 $('resBody').innerHTML=recordNote+dailyNote+'<table>'+
   rows.map(r=>'<tr><td>'+r[0]+'</td><td><b>'+r[1]+'</b></td></tr>').join('')+'</table>'+
   (G.lastGhostCode?'<p class="small-note">👻 נוצר קוד אתגר מהמרוץ הזה — במסך ״מרוץ מול חבר״ אפשר להעתיק ולשלוח לחבר.</p>':'');
 $('hud').classList.remove('on');
 showScreen('scrResults');
 if(finished){AudioSys.coin();setTimeout(()=>AudioSys.coin(),180);vibrate([60,40,120]);}
}

/* ---------- קוד אתגר רוח ---------- */
function bytesToB64(bytes){let s='';bytes.forEach(b=>s+=String.fromCharCode(b));return btoa(s);}
function b64ToBytes(str){const s=atob(str);const a=new Uint8Array(s.length);
 for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return a;}
function encodeGhost(){
 if(!G.record.length)return '';
 const header=JSON.stringify({v:1,name:'השחקן',car:save.car,time:+G.time.toFixed(2),mode:G.mode,track:WORLD.trackId||save.settings.track});
 const hb=new TextEncoder().encode(header);
 const bytes=new Uint8Array(2+hb.length+G.record.length*9);
 bytes[0]=hb.length>>8;bytes[1]=hb.length&255;bytes.set(hb,2);
 let o=2+hb.length;
 const dv=new DataView(bytes.buffer);
 G.record.forEach(s=>{
   dv.setUint16(o,clamp(s[0],0,65535));dv.setInt16(o+2,s[1]);dv.setInt16(o+4,s[2]);
   bytes[o+6]=s[3]&255;dv.setUint16(o+7,clamp(s[4],0,65535));o+=9;});
 return 'ND1.'+bytesToB64(bytes);
}
function decodeGhost(code){
 code=(code||'').trim();
 if(!code.startsWith('ND1.'))throw new Error('קוד לא תקין');
 const bytes=b64ToBytes(code.slice(4));
 const hlen=(bytes[0]<<8)|bytes[1];
 const header=JSON.parse(new TextDecoder().decode(bytes.slice(2,2+hlen)));
 const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const samples=[];let o=2+hlen;
 while(o+9<=bytes.length){
   samples.push([dv.getUint16(o),dv.getInt16(o+2),dv.getInt16(o+4),bytes[o+6],dv.getUint16(o+7)]);
   o+=9;}
 if(samples.length<10)throw new Error('קוד קצר מדי');
 header.samples=samples;return header;
}

/* ---------- מרוץ חי WebRTC (קודים ידניים, בלי שרת) ---------- */
const RTC={pc:null,dc:null,live:false,isHost:false,peerCar:null,peerPaint:null,peerName:'',sendTimer:0,started:false};
function rtcStatus(t){$('rtcStatus').textContent='מצב: '+t;}
function rtcEncode(obj){return 'NDLIVE.'+btoa(unescape(encodeURIComponent(JSON.stringify(obj))));}
function rtcDecode(code){code=(code||'').trim();
 if(!code.startsWith('NDLIVE.'))throw new Error('קוד חיבור לא תקין');
 return JSON.parse(decodeURIComponent(escape(atob(code.slice(7)))));}
function waitIce(pc){return new Promise(res=>{
 if(pc.iceGatheringState==='complete')return res();
 const to=setTimeout(res,4500);
 pc.addEventListener('icegatheringstatechange',()=>{
   if(pc.iceGatheringState==='complete'){clearTimeout(to);res();}});});}
function rtcCloseOld(){if(RTC.pc){try{RTC.pc.close();}catch(e){}RTC.pc=null;}
 RTC.live=false;RTC.started=false;}
function rtcSanitizePeer(d){RTC.peerCar=CARS.some(c=>c.id===d.car)?d.car:'milano';
 RTC.peerPaint=isFinite(+d.paint)?clamp(+d.paint,0,0xffffff):0x00b0ff;
 RTC.peerName=String(d.name||'החבר').slice(0,24);}
function rtcSetupChannel(dc){
 RTC.dc=dc;
 dc.onopen=()=>{RTC.live=true;rtcStatus('מחובר! המרוץ מתחיל...');
   RTC.send({t:'hello',car:save.car,paint:save.paint,name:'השחקן',track:save.settings.track});
   if(RTC.isHost)setTimeout(()=>{RTC.send({t:'start',track:save.settings.track});rtcBeginRace();},900);};
 dc.onclose=()=>{RTC.live=false;rtcStatus('החיבור נסגר');toast('החיבור לחבר נסגר');};
 dc.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch(err){return;}
   if(m.t==='hello'){rtcSanitizePeer(m);
     if(G.remote){scene.remove(G.remote.mesh);setupRemote();}}
   else if(m.t==='start'){if(m.track&&TRACKS[m.track]){save.settings.track=m.track;persist();}rtcBeginRace();}
   else if(m.t==='pos'&&G.remote){
     G.remote.targetPos=new THREE.Vector3(m.x,0,m.z);
     G.remote.targetHeading=m.h;G.remote.progress=m.p;G.remote.speed=m.s;}
   else if(m.t==='finish'){G.remoteFinished=true;
     if(G.state==='racing')popup('החבר סיים! מהר!');}
 };
}
function rtcBeginRace(){
 if(RTC.started)return;RTC.started=true;
 toast('🔴 מרוץ חי מול החבר — בהצלחה!');
 startRace('timetrial',{live:true});
}
RTC.send=function(obj){if(RTC.dc&&RTC.dc.readyState==='open'){
 try{RTC.dc.send(JSON.stringify(obj));}catch(e){}}};
async function rtcHost(){
 try{
  rtcCloseOld();
  RTC.isHost=true;RTC.started=false;
  RTC.pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
  rtcSetupChannel(RTC.pc.createDataChannel('race'));
  const offer=await RTC.pc.createOffer();
  await RTC.pc.setLocalDescription(offer);
  rtcStatus('יוצר קוד הזמנה...');
  await waitIce(RTC.pc);
  $('rtcCode').value=rtcEncode({type:'offer',sdp:RTC.pc.localDescription.sdp,car:save.car,paint:save.paint,name:'השחקן',track:save.settings.track});
  rtcStatus('שלח את הקוד לחבר, ואז הדבק כאן את קוד התשובה שלו ולחץ ״אשר״');
 }catch(e){rtcStatus('שגיאה ביצירת הזמנה: '+e.message);}
}
async function rtcJoin(){
 try{
  const data=rtcDecode($('rtcCode').value);
  if(data.type!=='offer')throw new Error('זה לא קוד הזמנה');
  rtcCloseOld();
  RTC.isHost=false;RTC.started=false;
  rtcSanitizePeer(data);
  RTC.pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
  RTC.pc.ondatachannel=e=>rtcSetupChannel(e.channel);
  await RTC.pc.setRemoteDescription({type:'offer',sdp:data.sdp});
  const answer=await RTC.pc.createAnswer();
  await RTC.pc.setLocalDescription(answer);
  rtcStatus('יוצר קוד תשובה...');
  await waitIce(RTC.pc);
  $('rtcCode').value=rtcEncode({type:'answer',sdp:RTC.pc.localDescription.sdp,car:save.car,paint:save.paint,name:'השחקן',track:save.settings.track});
  rtcStatus('שלח את קוד התשובה הזה למארח. המרוץ יתחיל כשהוא יאשר');
 }catch(e){rtcStatus('שגיאה: '+e.message);}
}
async function rtcApply(){
 try{
  const data=rtcDecode($('rtcCode').value);
  if(data.type!=='answer')throw new Error('זה לא קוד תשובה');
  if(!RTC.pc)throw new Error('קודם לחץ ״צור הזמנה״');
  rtcSanitizePeer(data);
  await RTC.pc.setRemoteDescription({type:'answer',sdp:data.sdp});
  rtcStatus('מתחבר לחבר...');
 }catch(e){rtcStatus('שגיאה: '+e.message);}
}

/* ---------- מסכים ---------- */
let currentScreen='scrMenu',tiltTestReturn='scrMenu';
function showScreen(id){
 currentScreen=id;
 document.querySelectorAll('.screen').forEach(s=>{
   const on=s.id===id;
   if(on&&!s.classList.contains('on')){s.classList.remove('enter');void s.offsetWidth;s.classList.add('enter');}
   s.classList.toggle('on',on);
 });
 if(id){refreshMenu();if(id==='scrModes'){renderCareer();renderMissions();renderRecordsCard();}}
 if(id==='scrMenu')setTimeout(maybeShowAutoUpdatePopup,350);
}
/* כפתור חזרה (אנדרואיד): ההחלטה טהורה וניתנת לבדיקה; appBack מבצע.
   מחזיר true כשהאירוע נצרך, ו־false רק בתפריט הראשי (שורש) — אז יוצאים. */
function backAction(ctx){
 if(ctx.popupVisible)return ctx.popupMandatory?'consume':'dismiss-popup';
 if(ctx.state==='racing'||ctx.state==='countdown')return 'pause';
 if(ctx.state==='paused')return 'resume';
 if(ctx.state==='finished'||ctx.screen==='scrResults')return 'results-to-menu';
 if(ctx.screen==='scrTiltTest')return 'tilt-back';
 if(ctx.screen&&ctx.screen!=='scrMenu')return 'to-menu';
 if(ctx.screen==='scrMenu')return 'exit';
 return 'to-menu';
}
window.appBack=function(){
 const popup=$('updatePopup');
 const action=backAction({state:G.state,screen:currentScreen,
   popupVisible:!!(popup&&popup.classList.contains('on')),
   popupMandatory:!!((pendingUpdate&&pendingUpdate.mandatory)||updateDownloading)});
 switch(action){
  case 'exit':return false;
  case 'consume':return true;
  case 'dismiss-popup':dismissAutoUpdatePopup();return true;
  case 'pause':pauseGame();return true;
  case 'resume':resumeGame();return true;
  case 'results-to-menu':quitToMenu();return true;
  case 'tilt-back':
    showScreen(tiltTestReturn);
    if(tiltTestReturn==='scrSettings')syncSettingsUI();else updateShowcase();
    return true;
  default:showScreen('scrMenu');updateShowcase();return true;
 }
};
let showcase=null,garageIdx=0;
function updateShowcase(){
 if(G.state==='racing'||G.state==='countdown')return;
 if(showcase){scene.remove(showcase.mesh);disposeMesh(showcase.mesh);showcase=null;}
 const def=carDef(save.car);
 CAR_STYLE={livery:save.livery,wheel:save.wheel};
 showcase=makeRacer(def,save.paint,save.glow,def.id==='police');
 const tp=trackPointAt(30,0);
 showcase.pos.copy(tp.pos);showcase.pos.y=0.5;showcase.heading=tp.heading;
 syncMesh(showcase,0);
 if(showroom){showroom.position.set(tp.pos.x,0,tp.pos.z);showroom.visible=true;}
}
function garageCar(){return CARS[garageIdx];}
function renderGarage(){
 const def=garageCar(),owned=save.owned.includes(def.id),selected=save.car===def.id;
 $('carName').innerHTML=def.name+' <span class="gradeBadge grade-'+def.grade+'">'+def.grade+'</span>';
 $('carClass').textContent=def.cls+' · '+def.desc;
 const lockEl=$('carLock');
 if(lockEl)lockEl.style.display=owned?'none':'flex';
 const lockTxt=$('carLockTxt');
 if(lockTxt&&!owned)lockTxt.textContent='🔒 נעולה · 🪙 '+def.price.toLocaleString('he-IL');
 document.querySelectorAll('.carDot').forEach((d,i)=>d.classList.toggle('on',i===garageIdx));
 const st={top:def.top*(1+save.upg.engine*0.045),acc:def.acc*(1+save.upg.engine*0.07),
   grip:def.grip*(1+save.upg.tires*0.06),nitro:def.nitro*(1+save.upg.nitro*0.12)};
 const bar=(lbl,val,max,txt)=>'<div class="statlbl"><span>'+lbl+'</span><span>'+txt+'</span></div>'+
   '<div class="bar"><i style="width:'+clamp(val/max*100,4,100)+'%"></i></div>';
 $('carStats').innerHTML=
   bar('מהירות מרבית',st.top,95,Math.round(st.top*3.6)+' קמ״ש')+
   bar('תאוצה',st.acc,27,Math.round(st.acc/27*100)+'%')+
   bar('אחיזה ופניות',st.grip,1.25,Math.round(st.grip/1.25*100)+'%')+
   bar('ניטרו',st.nitro,1.8,Math.round(st.nitro/1.8*100)+'%');
 $('paints').innerHTML=PAINTS.map(c=>'<span class="swatch'+(save.paint===c?' sel':'')+
   '" data-paint="'+c+'" style="background:#'+c.toString(16).padStart(6,'0')+'"></span>').join('');
 $('glows').innerHTML=GLOWS.map(c=>'<span class="swatch'+(save.glow===c?' sel':'')+
   '" data-glow="'+c+'" style="background:#'+c.toString(16).padStart(6,'0')+';width:34px;height:34px"></span>').join('')+
   '<span class="small-note"> שורת הזוהר התחתון</span>';
 document.querySelectorAll('[data-paint]').forEach(el=>el.onclick=()=>{
   save.paint=+el.dataset.paint;persist();renderGarage();previewGarageCar();});
 document.querySelectorAll('[data-glow]').forEach(el=>el.onclick=()=>{
   save.glow=+el.dataset.glow;persist();renderGarage();previewGarageCar();});
 const livEl=$('liveries');
 if(livEl){livEl.innerHTML=LIVERY_NAMES.map((n,i)=>'<button class="btn alt small'+
   (save.livery===i?' selBtn':'')+'" data-livery="'+i+'">'+n+'</button>').join('');
  livEl.querySelectorAll('[data-livery]').forEach(el=>el.onclick=()=>{
   save.livery=+el.dataset.livery;persist();renderGarage();});}
 const whEl=$('wheelColors');
 if(whEl){whEl.innerHTML=WHEEL_COLORS.map((c,i)=>'<span class="swatch'+(save.wheel===i?' sel':'')+
   '" data-wheel="'+i+'" title="'+WHEEL_NAMES[i]+'" style="background:#'+
   c.toString(16).padStart(6,'0')+';width:34px;height:34px"></span>').join('')+
   '<span class="small-note"> חישוקים: '+WHEEL_NAMES[save.wheel]+'</span>';
  whEl.querySelectorAll('[data-wheel]').forEach(el=>el.onclick=()=>{
   save.wheel=+el.dataset.wheel;persist();renderGarage();});}
 const repairCost=Math.round((save.damageCar||0)*6);
 $('upgrades').innerHTML='';
 const upgDef=[['engine','🔧 מנוע'],['tires','🛞 צמיגים'],['nitro','🔥 ניטרו']];
 $('upgrades').innerHTML=upgDef.map(([k,lbl])=>{
   const lvl=save.upg[k],cost=lvl>=5?null:400*(lvl+1);
   return '<div class="row" style="margin:8px 0"><div><b>'+lbl+'</b> · דרגה '+lvl+'/5 '+
     '●'.repeat(lvl)+'○'.repeat(5-lvl)+'</div>'+
     '<button class="btn alt small" data-upg="'+k+'" style="flex:none" '+(cost?'':'disabled')+'>'+
     (cost?'שדרג · 🪙'+cost:'מקסימום')+'</button></div>';}).join('');
 if(repairCost>0){
   const rb=document.createElement('button');
   rb.className='btn alt small';rb.style.cssText='width:100%;margin-bottom:10px';
   rb.textContent='🛠️ תקן נזק ('+Math.round(save.damageCar)+'%) · 🪙 '+repairCost;
   rb.onclick=()=>{if(save.coins<repairCost)return toast('אין מספיק מטבעות לתיקון');
     save.coins-=repairCost;save.damageCar=0;damageLevel=0;persist();
     renderGarage();refreshMenu();toast('המכונית תוקנה כמו חדשה ✨');};
   $('upgrades').prepend(rb);
 }
 document.querySelectorAll('[data-upg]').forEach(el=>el.onclick=()=>{
   const k=el.dataset.upg,cost=400*(save.upg[k]+1);
   if(save.coins<cost)return toast('אין מספיק מטבעות 🪙');
   save.coins-=cost;save.upg[k]++;persist();renderGarage();refreshMenu();
   AudioSys.init();AudioSys.coin();toast('שודרג! 🎉');});
 const act=$('carAction');
 if(selected){act.textContent='✔ המכונית הנבחרת';act.disabled=true;}
 else if(owned){act.textContent='בחר את '+def.name;act.disabled=false;}
 else{act.textContent='קנה ב־🪙 '+def.price.toLocaleString('he-IL');act.disabled=save.coins<def.price;}
 act.onclick=()=>{
   if(!owned){if(save.coins<def.price)return toast('אין מספיק מטבעות');
     save.coins-=def.price;save.owned.push(def.id);toast('קנית את '+def.name+'! 🎉');}
   save.car=def.id;persist();renderGarage();refreshMenu();updateShowcase();
   AudioSys.init();AudioSys.coin();};
 previewGarageCar();
}
function previewGarageCar(){
 if(G.state==='racing'||G.state==='countdown')return;
 if(showcase){scene.remove(showcase.mesh);disposeMesh(showcase.mesh);showcase=null;}
 const def=garageCar();
 CAR_STYLE={livery:save.livery,wheel:save.wheel};
 showcase=makeRacer(def,save.paint,save.glow,def.id==='police');
 const tp=trackPointAt(30,0);
 showcase.pos.copy(tp.pos);showcase.pos.y=0.5;showcase.heading=tp.heading;
 syncMesh(showcase,0);
 if(showroom){showroom.position.set(tp.pos.x,0,tp.pos.z);showroom.visible=true;}
}
const CAREER=[
 {id:'c1',mode:'sprint',env:'city',track:'sunset',lvl:1,reward:500,label:'אירוע 1 · ספרינט לילה',desc:'ספרינט נקודות בעיר הגשומה. פרס: 500 מטבעות.'},
 {id:'c2',mode:'circuit',env:'coast',track:'coastloop',lvl:2,reward:1200,label:'אירוע 2 · גביע השקיעה',desc:'מרוץ מסלול בחוף בשקיעה. נפתח ברמה 2. פרס: 1,200.'},
 {id:'c3',mode:'police',env:'canyon',track:'hairpin',lvl:3,reward:2500,label:'אירוע 3 · מרדף בשקיעה',desc:'בריחה מהמשטרה בשקיעה המדברית. נפתח ברמה 3. פרס: 2,500.'},
 {id:'c4',mode:'circuit',env:'city',track:'speedway',lvl:5,reward:5000,label:'אירוע 4 · אליפות הלילה',desc:'מרוץ מסלול בעיר מול היריבים החזקים. נפתח ברמה 5. פרס: 5,000.'},
 {id:'c5',mode:'elimination',env:'canyon',track:'hairpin',lvl:6,reward:6500,label:'אירוע 5 · הדחה בסרפנטינות',desc:'אל תהיה אחרון כשהשעון נגמר. נפתח ברמה 6. פרס: 6,500.'},
 {id:'c6',mode:'drift',env:'coast',track:'coastloop',lvl:7,reward:8000,label:'אירוע 6 · מלך הדריפט',desc:'2,500 נקודות דריפט ב־90 שניות לזהב. נפתח ברמה 7. פרס: 8,000.'},
];
function renderCareer(){
 const el=$('careerList');if(!el)return;
 el.innerHTML='<div class="careerPath">'+CAREER.map((ev,i)=>{
   const locked=level()<ev.lvl,done=save.career&&save.career[ev.id];
   const stars=done?'★★★':locked?'☆☆☆':'★☆☆';
   return (i?'<div class="careerLink'+(done||level()>=ev.lvl?' open':'')+'"></div>':'')+
   '<button class="careerNode'+(done?' done':locked?' locked':' open')+'" data-career="'+ev.id+'" '+
   (locked?'disabled':'')+'>'+
   '<span class="careerNum">'+(locked?'🔒':i+1)+'</span>'+
   '<span class="careerLbl">'+ev.label+'</span>'+
   '<span class="careerStars">'+stars+'</span>'+
   '<span class="careerReward">🪙 '+ev.reward.toLocaleString('he-IL')+(locked?' · רמה '+ev.lvl:'')+'</span>'+
   '<span class="careerDesc">'+ev.desc+'</span></button>';
 }).join('')+'</div>';
 el.querySelectorAll('[data-career]').forEach(b=>b.onclick=()=>{
   const ev=CAREER.find(e=>e.id===b.dataset.career);
   applyEnvironment(ev.env,true);
   startRace(ev.mode,{career:ev,track:ev.track});
 });
}
function renderRecords(){
 $('records').innerHTML='<table>'+
  '<tr><td>רמה</td><td><b>'+level()+'</b> (⭐ '+save.xp+')</td></tr>'+
  '<tr><td>מרוצים</td><td><b>'+save.races+'</b></td></tr>'+
  '<tr><td>ניצחונות</td><td><b>'+save.wins+'</b></td></tr>'+
  '<tr><td>הקפה הכי טובה</td><td><b>'+fmtTime(save.bestLap)+'</b></td></tr>'+
  '<tr><td>ספרינט הכי טוב</td><td><b>'+fmtTime(save.bestSprint)+'</b></td></tr></table>';
}

/* ---------- מסך בדיקת הטיה ---------- */
function updateTiltTest(){
 const scr=$('scrTiltTest');
 if(!scr||!scr.classList.contains('on'))return;
 const st=Tilt.steer(0.05);
 const wheel=$('tiltTestWheel'),bar=$('tiltTestBar'),lbl=$('tiltTestLbl'),diag=$('tiltTestDiag');
 if(st===null||!Tilt.available()){
   if(lbl)lbl.textContent='לא זוהה חיישן — הטה את הטלפון או בדוק בהגדרות';
   if(wheel)wheel.style.transform='rotate(0deg)';
   if(bar){bar.style.left='50%';bar.style.width='0%';}
 }else{
   // st חיובי = שמאלה; ההגה מסתובב שמאלה (נגד כיוון השעון במסך)
   if(wheel)wheel.style.transform='rotate('+(-st*110)+'deg)';
   if(bar){const w=Math.abs(st)*50;bar.style.width=w+'%';bar.style.left=(st>0?50-w:50)+'%';}
   if(lbl)lbl.textContent=Math.abs(st)<0.12?'ישר ✔':st>0?'◀ פונה שמאלה':'פונה ימינה ▶';
 }
 if(diag)diag.textContent=Tilt.diagText()+
   ' · כיול: '+Math.round(save.settings.tiltCal||0)+'°'+
   (save.settings.tiltInvert?' · כיוון הפוך מופעל':' · כיוון רגיל (מתוקן)');
 const inv=$('tiltTestInvert');
 if(inv)inv.style.outline=save.settings.tiltInvert?'3px solid #ffd54f':'';
}


/* ===== מהירות שיא 6.0.0 — משימות, שיאים וסביבת שקיעה מדברית ===== */
const MISSIONS=[
 {id:'m_race1',icon:'🏁',label:'מרוץ ראשון',desc:'סיים מרוץ אחד',goal:1,val:()=>save.races},
 {id:'m_win1',icon:'🏆',label:'ניצחון ראשון',desc:'סיים במקום הראשון',goal:1,val:()=>save.wins},
 {id:'m_race10',icon:'🔥',label:'נהג ארקייד',desc:'סיים 10 מרוצים',goal:10,val:()=>save.races},
 {id:'m_win5',icon:'👑',label:'אלוף השקיעה',desc:'נצח 5 מרוצים',goal:5,val:()=>save.wins},
 {id:'m_cars3',icon:'🚗',label:'אספן רכבים',desc:'החזק 3 רכבים במוסך',goal:3,val:()=>save.owned.length},
 {id:'m_cars6',icon:'🏎️',label:'מוסך חלומות',desc:'החזק 6 רכבים במוסך',goal:6,val:()=>save.owned.length},
 {id:'m_lvl5',icon:'⭐',label:'עולה רמה',desc:'הגע לרמה 5',goal:5,val:()=>level()},
 {id:'m_coins',icon:'🪙',label:'קופה מלאה',desc:'צבור 10,000 מטבעות',goal:10000,val:()=>save.coins},
 {id:'m_lap',icon:'⏱️',label:'שיא הקפה',desc:'קבע זמן הקפה רשום',goal:1,val:()=>save.bestLap?1:0},
 {id:'m_sprint',icon:'⚡',label:'שיא ספרינט',desc:'סיים ספרינט נקודות',goal:1,val:()=>save.bestSprint?1:0},
 {id:'m_tracks',icon:'🗺️',label:'כל המסלולים',desc:'קבע שיא הקפה בכל 4 המסלולים',goal:4,val:()=>Object.keys(save.bestByTrack||{}).length},
 {id:'m_drift',icon:'🔥',label:'מלך הדריפט',desc:'צבור 2,500 נקודות במצב דריפט',goal:2500,val:()=>save.bestDrift||0},
 {id:'m_cars12',icon:'👑',label:'אוסף מלא',desc:'החזק את כל 12 הרכבים',goal:12,val:()=>save.owned.length}];
function renderMissions(){const el=$('missionsList');if(!el)return;
 el.innerHTML=MISSIONS.map(m=>{const v=Math.min(m.val(),m.goal),done=v>=m.goal;
  const pct=Math.round(v/m.goal*100);
  return '<div class="card" style="margin:8px 0;padding:12px 15px"><div class="row" style="align-items:center">'+
   '<div style="font-size:28px;flex:none">'+m.icon+'</div>'+
   '<div style="flex:2.2"><h3 style="margin:0">'+m.label+(done?' ✔':'')+'</h3><p>'+m.desc+'</p>'+
   '<div class="bar"><i style="width:'+pct+'%"></i></div></div>'+
   '<div style="flex:none;font-weight:900">'+v.toLocaleString('he-IL')+' / '+m.goal.toLocaleString('he-IL')+'</div></div></div>'}).join('');}
function renderRecordsCard(){const el=$('recordsCard');if(!el)return;
 const done=MISSIONS.filter(m=>m.val()>=m.goal).length;
 el.innerHTML='<table>'+
  '<tr><td>רמה</td><td><b>'+level()+'</b> (⭐ '+save.xp+')</td></tr>'+
  '<tr><td>מרוצים</td><td><b>'+save.races+'</b></td></tr>'+
  '<tr><td>ניצחונות</td><td><b>'+save.wins+'</b></td></tr>'+
  '<tr><td>הקפה הכי טובה</td><td><b>'+fmtTime(save.bestLap)+'</b></td></tr>'+
  '<tr><td>ספרינט הכי טוב</td><td><b>'+fmtTime(save.bestSprint)+'</b></td></tr>'+
  '<tr><td>משימות שהושלמו</td><td><b>'+done+' / '+MISSIONS.length+'</b></td></tr>'+
  '<tr><td>רכבים במוסך</td><td><b>'+save.owned.length+' / '+CARS.length+'</b></td></tr>'+
  Object.keys(TRACKS).map(id=>'<tr><td>שיא · '+TRACKS[id].label+'</td><td><b>'+fmtTime(save.bestByTrack&&save.bestByTrack[id])+'</b></td></tr>').join('')+
  '<tr><td>שיא דריפט</td><td><b>'+(save.bestDrift||0).toLocaleString('he-IL')+'</b></td></tr></table>';}
/* מדבר שקיעה: הרי שולחן, סלעים וקקטוסים סביב המסלול (נראים בסביבת canyon) */
function buildDesert(){
 const grp=new THREE.Group();WORLD.desertGroup=grp;
 let seed=1234567;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648};
 const mesaMat=new THREE.MeshStandardMaterial({color:0x8a3b26,roughness:0.95,flatShading:true});
 const mesaMat2=new THREE.MeshStandardMaterial({color:0xa34a28,roughness:0.95,flatShading:true});
 const rockMat=new THREE.MeshStandardMaterial({color:0x7a4030,roughness:1,flatShading:true});
 const cactusMat=new THREE.MeshStandardMaterial({color:0x2e6b3e,roughness:0.85});
 const bushMat=new THREE.MeshStandardMaterial({color:0x6b5a2e,roughness:1,flatShading:true});
 // הרי שולחן רחוקים — צללית שקיעה כמו באפשרות א׳
 for(let i=0;i<16;i++){
   const ang=i/16*Math.PI*2+rnd()*0.25,rad=520+rnd()*260;
   const x=Math.cos(ang)*rad,z=Math.sin(ang)*rad;
   const w=120+rnd()*180,h=46+rnd()*80;
   const mesa=new THREE.Mesh(new THREE.CylinderGeometry(w*0.62,w,h,7),i%2?mesaMat:mesaMat2);
   mesa.position.set(x,h/2-4,z);mesa.rotation.y=rnd()*Math.PI;grp.add(mesa);
 }
 // סלעים, קקטוסים ושיחים יבשים קרוב למסלול
 let placed=0,tries=0;
 while(placed<130&&tries<1600){tries++;
   const ang=rnd()*Math.PI*2,rad=60+rnd()*430;
   const x=Math.cos(ang)*rad,z=Math.sin(ang)*rad;
   if(distToTrack(x,z)<26)continue;
   const kind=rnd();
   if(kind<0.42){ // סלע
     const s=1.2+rnd()*3.6;
     const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(s,0),rockMat);
     rock.position.set(x,s*0.45,z);rock.rotation.set(rnd()*3,rnd()*3,rnd()*3);
     rock.castShadow=true;grp.add(rock);
   }else if(kind<0.75){ // קקטוס עם זרועות
     const c=new THREE.Group();const h=2.6+rnd()*2.4;
     const trunk=new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.42,h,8),cactusMat);
     trunk.position.y=h/2;trunk.castShadow=true;c.add(trunk);
     [-1,1].forEach(s=>{if(rnd()<0.25)return;
       const armH=h*(0.45+rnd()*0.25);
       const horiz=new THREE.Mesh(new THREE.CylinderGeometry(0.2,0.2,0.9,7),cactusMat);
       horiz.rotation.z=Math.PI/2;horiz.position.set(s*0.62,armH,0);c.add(horiz);
       const vert=new THREE.Mesh(new THREE.CylinderGeometry(0.2,0.24,1.15,7),cactusMat);
       vert.position.set(s*1.02,armH+0.55,0);vert.castShadow=true;c.add(vert);});
     c.position.set(x,0,z);c.rotation.y=rnd()*Math.PI;grp.add(c);
   }else{ // שיח יבש
     const s=0.8+rnd()*1.4;
     const bush=new THREE.Mesh(new THREE.IcosahedronGeometry(s,0),bushMat);
     bush.position.set(x,s*0.55,z);bush.scale.y=0.65;grp.add(bush);
   }
   placed++;
 }
 grp.visible=false;scene.add(grp);
}

/* החלפת מסלול: בונה מחדש מסלול+עיר+מדבר בלי לדלוף גאומטריה */
function disposeGroup(grp){
 if(!grp)return;scene.remove(grp);
 grp.traverse(o=>{
   if(o.geometry&&!o.isSprite)o.geometry.dispose();
   const mats=Array.isArray(o.material)?o.material:o.material?[o.material]:[];
   mats.forEach(m=>{if(m.map&&m.map.isCanvasTexture)m.map.dispose();m.dispose();});
 });
}
function ensureTrack(trackId){
 if(!TRACKS[trackId])trackId='sunset';
 if(WORLD.trackId===trackId&&WORLD.trackGroup)return;
 disposeGroup(WORLD.trackGroup);
 disposeGroup(WORLD.cityGroup);
 disposeGroup(WORLD.desertGroup);
 WORLD.buildings=[];WORLD.beacon=null;
 buildTrack(trackId);buildCity();buildDesert();
 applyEnvironment(save.settings.env||'canyon',true);
 if(typeof renderTracks==='function')renderTracks();
}
function trackLengthLabel(id){
 const def=TRACKS[id];if(!def)return'';
 const c=new THREE.CatmullRomCurve3(def.ctrl.map(p=>new THREE.Vector3(p[0],0,p[1])),true,'catmullrom',0.55);
 return (c.getLength()/1000).toFixed(1)+' ק״מ';
}
function renderTracks(){
 const el=document.getElementById('trackRow');if(!el)return;
 el.innerHTML=Object.keys(TRACKS).map(id=>{
   const t=TRACKS[id],best=save.bestByTrack&&save.bestByTrack[id];
   return '<button class="btn alt small trackBtn" data-track="'+id+'" style="'+
    (save.settings.track===id?'outline:3px solid #ffd54f;':'')+'">'+t.label+
    '<br><span style="font-weight:600;opacity:.85">'+t.desc+' · '+trackLengthLabel(id)+
    (best?' · שיא '+fmtTime(best):'')+'</span></button>';
 }).join('');
 el.querySelectorAll('[data-track]').forEach(b=>b.onclick=()=>{
   save.settings.track=b.dataset.track;persist();
   ensureTrack(b.dataset.track);
   toast('🏁 מסלול: '+TRACKS[b.dataset.track].label);
   if(typeof updateShowcase==='function')updateShowcase();
 });
}

/* ---------- חיווט ממשק ---------- */
function bindUI(){
 document.querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>{
   showScreen('scrMenu');updateShowcase();});
 $('mRace').onclick=()=>{AudioSys.init();AudioSys.resume();renderTracks();renderCareer();renderMissions();renderRecordsCard();showScreen('scrModes');};
 const mMis=$('mMissions');if(mMis)mMis.onclick=()=>{AudioSys.init();AudioSys.resume();showScreen('scrModes');
   setTimeout(()=>{const e=$('missionsList');if(e&&e.scrollIntoView)e.scrollIntoView({behavior:'smooth'})},120);};
 const mCh=$('mChase');if(mCh)mCh.onclick=()=>{AudioSys.init();AudioSys.resume();applyEnvironment('canyon',true);startRace('police');};
 $('mGarage').onclick=()=>{garageIdx=CARS.findIndex(c=>c.id===save.car);
   showScreen('scrGarage');renderGarage();};
 $('mMulti').onclick=()=>showScreen('scrMulti');
 $('mSettings').onclick=()=>{showScreen('scrSettings');renderRecords();syncSettingsUI();};
 $('mHelp').onclick=()=>showScreen('scrHelp');
 document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{
   const m=b.dataset.mode;
   if(m==='daily'){const dc=dailyChallenge();startRace(dc.mode,{daily:true});}
   else startRace(m);
 });
 document.querySelectorAll('[data-diff]').forEach(b=>b.onclick=()=>{
   save.diff=+b.dataset.diff;persist();
   document.querySelectorAll('[data-diff]').forEach(x=>x.style.outline=
     +x.dataset.diff===save.diff?'3px solid #ffd54f':'');
   toast('קושי עודכן');});
 document.querySelectorAll('[data-diff]').forEach(x=>x.style.outline=
   +x.dataset.diff===save.diff?'3px solid #ffd54f':'');
 document.querySelectorAll('[data-env]').forEach(b=>b.onclick=()=>{
   applyEnvironment(b.dataset.env);updateShowcase();});
 renderCareer();
 $('carPrev').onclick=()=>{garageIdx=(garageIdx-1+CARS.length)%CARS.length;renderGarage();};
 $('carNext').onclick=()=>{garageIdx=(garageIdx+1)%CARS.length;renderGarage();};
 // השהיה ותוצאות
 $('btnPause').onclick=pauseGame;
 $('pauseResume').onclick=resumeGame;
 $('pauseRestart').onclick=()=>{const m=G.mode;showScreen(null);
   if(RTC.live){rtcCloseOld();toast('המרוץ החי נסגר — מתחיל מרוץ יחיד');}
   startRace(m,{daily:G.isDaily,ghost:G.ghostChallenge||undefined,career:G.careerEvent||undefined});};
 $('pauseQuit').onclick=quitToMenu;
 $('resAgain').onclick=()=>{if(RTC.live)rtcCloseOld();
   startRace(G.mode,{daily:G.isDaily,ghost:G.ghostChallenge||undefined,career:G.careerEvent||undefined});};
 $('resGarage').onclick=()=>{quitToMenu(true);garageIdx=CARS.findIndex(c=>c.id===save.car);
   showScreen('scrGarage');renderGarage();};
 $('resMenu').onclick=()=>quitToMenu();
 $('btnCam').onclick=()=>{G.camMode=(G.camMode+1)%3;
   toast(['מצלמת רדיפה','מצלמת גג','מצלמה רחוקה'][G.camMode]);};
 // רוח
 $('ghostStart').onclick=()=>{toast('סע הקפה אחת — בסוף ייווצר קוד אתגר');startRace('timetrial');};
 $('ghostPaste').onclick=async()=>{
   try{const t=await navigator.clipboard.readText();$('ghostCode').value=t;toast('הודבק ✔');}
   catch(e){toast('הדבק ידנית בתיבה');$('ghostCode').focus();}};
 $('ghostCopy').onclick=()=>copyText($('ghostCode').value);
 $('ghostShare').onclick=()=>shareText('👻 אתגר מרוץ במהירות שיא! הדבק את הקוד במסך ״מרוץ מול חבר״:\n'+$('ghostCode').value);
 $('ghostRace').onclick=()=>{
   try{const data=decodeGhost($('ghostCode').value);
     $('ghostInfo').textContent='מתחרה מול '+(data.name||'החבר')+' · זמן שלו: '+fmtTime(data.time);
     startRace('timetrial',{ghost:data,track:data.track});
   }catch(e){toast('הקוד לא תקין — בדוק שהעתקת את כולו');}};
 // חי
 $('rtcHost').onclick=rtcHost;
 $('rtcJoin').onclick=rtcJoin;
 $('rtcApply').onclick=rtcApply;
 $('rtcCopy').onclick=()=>copyText($('rtcCode').value);
 $('rtcShare').onclick=()=>shareText('🔴 מרוץ חי במהירות שיא! הדבק את הקוד במסך ״מרוץ מול חבר״:\n'+$('rtcCode').value);
 // הגדרות
 document.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{
   save.settings.quality=b.dataset.q;persist();applyQuality();syncSettingsUI();toast('איכות עודכנה');});
 $('volMusic').oninput=e=>{save.settings.music=+e.target.value;persist();AudioSys.applyVolumes();};
 $('volSfx').oninput=e=>{save.settings.sfx=+e.target.value;persist();AudioSys.applyVolumes();};
 $('tiltSens').oninput=e=>{save.settings.tiltSens=+e.target.value;persist();};
 $('tiltOn').onclick=async()=>{
   if(typeof DeviceOrientationEvent!=='undefined'&&DeviceOrientationEvent.requestPermission){
     try{await DeviceOrientationEvent.requestPermission();}catch(e){}}
   save.settings.steerMode='tilt';save.settings.tilt=true;persist();syncSettingsUI();
   applySteerModeUI();toast('📱 היגוי בהטיית הטלפון הופעל');};
 $('tiltOff').onclick=()=>{save.settings.steerMode='touch';save.settings.tilt=false;
   input.steer=0;Tilt.filtered=0;persist();syncSettingsUI();applySteerModeUI();
   toast('👆 היגוי מגע: החזק את צדדי המסך');};
 $('tiltCalibBtn').onclick=()=>{Tilt.calibrate(false);syncSettingsUI();};
 const toggleInvert=()=>{save.settings.tiltInvert=!save.settings.tiltInvert;
   save.settings.tiltInvertTouched=true;persist();syncSettingsUI();
   toast(save.settings.tiltInvert?'כיוון ההטיה הופך':'כיוון ההטיה רגיל (מתוקן)');};
 $('tiltInvertBtn').onclick=toggleInvert;
 const ttInv=$('tiltTestInvert');if(ttInv)ttInv.onclick=toggleInvert;
 const ttCal=$('tiltTestCalib');if(ttCal)ttCal.onclick=()=>{Tilt.calibrate(false);};
 const ttOpen=$('tiltTestOpen');if(ttOpen)ttOpen.onclick=()=>{tiltTestReturn='scrSettings';showScreen('scrTiltTest');};
 const ttBack=$('tiltTestBack');if(ttBack)ttBack.onclick=()=>{showScreen(tiltTestReturn);if(tiltTestReturn==='scrSettings')syncSettingsUI();else updateShowcase();};
 const mTilt=$('mTiltTest');if(mTilt)mTilt.onclick=()=>{tiltTestReturn='scrMenu';showScreen('scrTiltTest');};
 $('vibOn').onclick=()=>{save.settings.vibrate=true;persist();syncSettingsUI();vibrate(40);};
 $('vibOff').onclick=()=>{save.settings.vibrate=false;persist();syncSettingsUI();};
 $('updateUrl').onchange=e=>{save.settings.updateUrl=e.target.value.trim();persist();};
 $('checkUpdate').onclick=checkUpdate;
 $('dlUpdate').onclick=()=>downloadUpdate();
 const upNow=$('updatePopupNow');
 if(upNow)upNow.onclick=()=>downloadUpdate({prog:$('updatePopupProgress'),btn:upNow});
 const upLater=$('updatePopupLater');
 if(upLater)upLater.onclick=dismissAutoUpdatePopup;
 const ru=$('resetUpdateUrl');if(ru)ru.onclick=()=>{save.settings.updateUrl=DEFAULT_UPDATE_URL;persist();syncSettingsUI();toast('הכתובת אופסה לברירת המחדל');};
 const av=$('appVersion');if(av)av.textContent=APP_VERSION_NAME;
 $('shareApp').onclick=()=>shareApkFile();
 $('resetSave').onclick=()=>{if(confirm('לאפס את כל ההתקדמות?')){
   localStorage.removeItem(SAVE_KEY);location.reload();}};
 document.addEventListener('visibilitychange',()=>{
   AudioSys.setHidden(document.hidden);
   if(document.hidden&&(G.state==='racing'||G.state==='countdown'))pauseGame();});
}
function syncSettingsUI(){
 $('volMusic').value=save.settings.music;
 $('volSfx').value=save.settings.sfx;
 $('tiltSens').value=save.settings.tiltSens;
 $('updateUrl').value=save.settings.updateUrl||DEFAULT_UPDATE_URL;
 document.querySelectorAll('[data-q]').forEach(x=>x.style.outline=
   x.dataset.q===save.settings.quality?'3px solid #ffd54f':'');
 $('tiltOn').style.outline=save.settings.steerMode==='tilt'?'3px solid #ffd54f':'';
 $('tiltOff').style.outline=save.settings.steerMode==='touch'?'3px solid #ffd54f':'';
 $('tiltInvertBtn').style.outline=save.settings.tiltInvert?'3px solid #ffd54f':'';
 const diag=$('tiltDiag');if(diag)diag.textContent=Tilt.diagText();
 refreshUpdateDiagLine();
 $('vibOn').style.outline=save.settings.vibrate?'3px solid #ffd54f':'';
 $('vibOff').style.outline=!save.settings.vibrate?'3px solid #ffd54f':'';
}
/* ---------- עדכונים מ־GitHub: בדיקה, הורדה, אימות והתקנה (כמו בשף־בית) ---------- */
let pendingUpdate=null;
function escHtml(t){return String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function isNewerVersion(v){
 if(v&&typeof v.versionCode==='number')return v.versionCode>APP_VERSION_CODE;
 return !!(v&&v.versionName&&v.versionName!==APP_VERSION_NAME);
}
/* בדיקה שקטה בפתיחה: פעם אחת, רק בתפריט הראשי (לא באמצע מרוץ).
   עדכני/אין רשת = שום חלונית. חדש = חלונית ״יש עדכון זמין״.
   אם המשתמש כבר נכנס למרוץ לפני שהתשובה חזרה — החלונית נדחית
   לחזרה הבאה לתפריט הראשי. mandatory = בלי ״אחר כך״ ובלי סגירה בחזרה. */
let autoUpdateShown=false,autoUpdateDismissed=false,pendingAutoUpdate=null;
/* אבחון בדיקת עדכון: נשמר במכשיר ומוצג בהגדרות. */
const UPDATE_DIAG_KEY='neonDriftUpdateDiag';
const UPDATE_RECHECK_MS=60*60*1000; /* בדיקה חוזרת בחזרה למשחק אחרי שעה */
let updateCheckInFlight=false,updateRetryTimer=null,updateRetryPending=false;
const appLaunchAt=Date.now();
function readUpdateDiag(){try{return JSON.parse(localStorage.getItem(UPDATE_DIAG_KEY))||null;}catch(e){return null;}}
function recordUpdateDiag(result,remoteVersionCode,error){
 const diag={at:Date.now(),result:result,
  remoteVersionCode:(remoteVersionCode==null||isNaN(remoteVersionCode)?null:Number(remoteVersionCode)),
  error:error||''};
 try{localStorage.setItem(UPDATE_DIAG_KEY,JSON.stringify(diag));}catch(e){}
 refreshUpdateDiagLine();return diag;}
function updateDiagText(){const d=readUpdateDiag();
 if(!d||!d.at)return 'בדיקת עדכון אחרונה: טרם בוצעה';
 const when=new Date(d.at).toLocaleString('he-IL',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
 const res=d.result==='newer'?('יש גרסה חדשה'+(d.remoteVersionCode!=null?' (קוד '+d.remoteVersionCode+')':''))
  :d.result==='error'?('שגיאה'+(d.error?': '+d.error:'')):'הגרסה עדכנית';
 return 'בדיקת עדכון אחרונה: '+when+' · '+res;}
function refreshUpdateDiagLine(){const el=$('updateDiag');if(el)el.textContent=updateDiagText();}
function shouldRecheckUpdate(now){const d=readUpdateDiag();
 return !d||!d.at||((now||Date.now())-d.at>UPDATE_RECHECK_MS);}
function clearUpdateRetry(){updateRetryPending=false;
 if(updateRetryTimer){clearTimeout(updateRetryTimer);updateRetryTimer=null;}}
function scheduleUpdateRetry(){clearUpdateRetry();updateRetryPending=true;
 updateRetryTimer=setTimeout(()=>{updateRetryTimer=null;
  if(updateRetryPending){updateRetryPending=false;autoCheckUpdateOnLaunch(true);}},18000);}
async function fetchVersionJson(){
 const sep=DEFAULT_UPDATE_URL.includes('?')?'&':'?';
 const c=new AbortController();const t=setTimeout(()=>c.abort(),10000);
 try{
  const r=await fetch(DEFAULT_UPDATE_URL+sep+'t='+Date.now(),{cache:'no-store',signal:c.signal});
  if(!r.ok)throw new Error('HTTP '+r.status);
  return await r.json();
 }finally{clearTimeout(t);}}
function updatePopupDecision(v,ctx){
 if(!isNewerVersion(v))return 'none';
 if(ctx.dismissed||ctx.shown)return 'none';
 if(ctx.state!=='menu'||ctx.screen!=='scrMenu')return 'defer';
 return 'show';
}
/* בדיקה שקטה בכל הפעלה קרה, ושוב בחזרה למשחק אם הבדיקה האחרונה הייתה
   לפני יותר משעה. כשלון = ניסיון חוזר אחד אחרי ~18 שניות (או ב-'online'). */
async function autoCheckUpdateOnLaunch(isRetry){
 if(updateCheckInFlight||updateDownloading)return;
 updateCheckInFlight=true;
 try{
  const v=await fetchVersionJson();
  const newer=isNewerVersion(v);
  recordUpdateDiag(newer?'newer':'up-to-date',v?v.versionCode:null,'');
  clearUpdateRetry();
  if(!newer){pendingAutoUpdate=null;return;}
  pendingAutoUpdate=v;
  maybeShowAutoUpdatePopup();
 }catch(e){/* אין רשת — בשקט, בלי חלונית, עם ניסיון חוזר אחד */
  recordUpdateDiag('error',null,e&&e.message?e.message:String(e));
  if(!isRetry)scheduleUpdateRetry();
 }finally{updateCheckInFlight=false;}
}
function onAppResumeUpdateCheck(){
 if(Date.now()-appLaunchAt<4000)return; /* onResume מיד אחרי הפעלה קרה */
 if(!shouldRecheckUpdate())return;
 /* מאפסים דחייה/הצגה מהמפגש הקודם כדי שהחלונית תוכל לקפוץ שוב בתפריט */
 autoUpdateDismissed=false;autoUpdateShown=false;
 autoCheckUpdateOnLaunch();
}
window.__onAppResume=onAppResumeUpdateCheck;
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='visible')onAppResumeUpdateCheck();});
window.addEventListener('online',()=>{
 if(updateRetryPending){clearUpdateRetry();autoCheckUpdateOnLaunch(true);}});
function maybeShowAutoUpdatePopup(){
 const popupEl=$('updatePopup');
 if(popupEl&&popupEl.classList.contains('on'))return; /* כבר פתוחה — לא דורסים התקדמות */
 const v=pendingAutoUpdate;
 const decision=updatePopupDecision(v,{state:G.state,screen:currentScreen,
   dismissed:autoUpdateDismissed,shown:autoUpdateShown});
 if(decision!=='show')return;
 autoUpdateShown=true;pendingUpdate=v;
 $('updatePopupVersion').textContent='גרסה '+(v.versionName||'');
 $('updatePopupChangelog').textContent=v.changelog||'';
 $('updatePopupNote').textContent=v.mandatory
   ?'זהו עדכון חובה — יש לעדכן כדי להמשיך לשחק. ההתקדמות נשמרת.'
   :'ההורדה תאומת בחתימת SHA-256, ואנדרואיד יבקש את אישורך להתקנה מעל הקיים. ההתקדמות נשמרת.';
 $('updatePopupProgress').innerHTML='';
 const later=$('updatePopupLater');
 if(later)later.style.display=v.mandatory?'none':'';
 const now=$('updatePopupNow');if(now)now.disabled=false;
 $('updatePopup').classList.add('on');
}
function dismissAutoUpdatePopup(){
 if(updateDownloading)return;
 if(pendingUpdate&&pendingUpdate.mandatory)return;
 autoUpdateDismissed=true;pendingAutoUpdate=null;
 const popup=$('updatePopup');if(popup)popup.classList.remove('on');
}
async function checkUpdate(){
 $('updateInfo').textContent='בודק גרסה חדשה…';
 $('dlUpdate').style.display='none';$('updateProgress').innerHTML='';
 try{
  const v=await fetchVersionJson();
  clearUpdateRetry();
  recordUpdateDiag(isNewerVersion(v)?'newer':'up-to-date',v?v.versionCode:null,'');
  if(!isNewerVersion(v)){
   pendingUpdate=null;
   $('updateInfo').innerHTML='הגרסה שלך עדכנית ('+APP_VERSION_NAME+') ✔';
   toast('הגרסה עדכנית ✔');return;
  }
  pendingUpdate=v;
  $('updateInfo').innerHTML='<b>יש גרסה חדשה: '+escHtml(v.versionName||'')+'</b>'+
   (v.changelog?'<br>'+escHtml(v.changelog):'')+
   '<br>ההורדה תאומת בחתימת SHA-256, ואנדרואיד יבקש את אישורך להתקנה מעל הקיים. ההתקדמות נשמרת.';
  $('dlUpdate').style.display='';
 }catch(e){
  recordUpdateDiag('error',null,e&&e.message?e.message:String(e));
  $('updateInfo').textContent='בדיקת העדכון נכשלה ('+e.message+'). בדוק חיבור לאינטרנט ונסה שוב.';
  toast('בדיקת עדכון נכשלה');
 }
}
async function sha256Hex(bytes){
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
function b64ToBytes(b64){
 const clean=b64.replace(/\s+/g,'');
 const bin=atob(clean);const out=new Uint8Array(bin.length);
 for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);
 return out;
}
function bytesToB64(bytes){
 let bin='';const CH=0x8000;
 for(let i=0;i<bytes.length;i+=CH)bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+CH));
 return btoa(bin);
}
/* --- מעדכן: אחוזים אמיתיים, timeout בלי התקדמות, ניסיון חוזר --- */
let updBusy=false;
const updYield=()=>new Promise(r=>setTimeout(r,0));
function updBarHTML(pct){const p=Math.max(0,Math.min(100,pct));return '<div style="height:8px;border-radius:99px;background:rgba(127,127,127,.28);overflow:hidden;margin:10px 0"><div style="height:100%;width:'+p+'%;background:linear-gradient(90deg,#ffb35c,#ff7a1a);transition:width .2s"></div></div>';}
async function updFetchPart(url,onProgress){
 let lastErr=null;
 for(let attempt=0;attempt<2;attempt++){
  const ctrl=(typeof AbortController!=='undefined')?new AbortController():null;
  let timedOut=false,timer=null;
  const arm=()=>{if(timer)clearTimeout(timer);timer=setTimeout(()=>{timedOut=true;if(ctrl)try{ctrl.abort();}catch(e){}},60000);};
  try{
   arm();
   const r=await fetch(url+(url.includes('?')?'&':'?')+'t='+Date.now(),{cache:'no-store',signal:ctrl?ctrl.signal:undefined});
   if(!r.ok)throw new Error('HTTP '+r.status);
   const total=+r.headers.get('content-length')||0;
   if(onProgress)onProgress(0,total,false);
   let text='';
   if(r.body&&r.body.getReader){
    const reader=r.body.getReader(),dec=new TextDecoder(),chunks=[];let got=0;
    for(;;){const res=await reader.read();if(res.done)break;arm();got+=res.value.length;chunks.push(dec.decode(res.value,{stream:true}));if(onProgress)onProgress(got,total,false);}
    chunks.push(dec.decode());text=chunks.join('');
   }else{text=await r.text();if(onProgress)onProgress(total||text.length,total||text.length,false);}
   if(timer)clearTimeout(timer);
   return {text:text.replace(/\s/g,''),size:total};
  }catch(e){
   if(timer)clearTimeout(timer);
   lastErr=timedOut?new Error('ההורדה נתקעה — אין התקדמות כבר דקה'):e;
   if(attempt===0){if(onProgress)onProgress(0,0,true);await updYield();}
  }
 }
 throw lastErr||new Error('ההורדה נכשלה');
}
async function updDownloadParts(parts,setProg,expectedTotal){
 const sizes=new Array(parts.length).fill(0),doneBytes=new Array(parts.length).fill(0),texts=[];let maxPct=0;
 const report=(i,suffix)=>{
  const known=sizes.filter(x=>x>0),assumed=known.length?Math.max.apply(null,known):0;
  const totalEst=expectedTotal>0?expectedTotal:sizes.reduce((s,x)=>s+(x||assumed),0);
  const gotEst=expectedTotal>0?doneBytes.reduce((s,x)=>s+x,0):doneBytes.reduce((s,x,j)=>s+Math.min(x,sizes[j]||assumed||x),0);
  let pct=totalEst>0?Math.round(100*gotEst/totalEst):Math.round(100*i/parts.length);
  pct=Math.max(maxPct,Math.max(0,Math.min(99,pct)));maxPct=pct;
  const partLabel=parts.length>1?' (חלק '+(i+1)+' מתוך '+parts.length+')':'';
  setProg(pct,'מוריד עדכון… '+pct+'%'+partLabel+(suffix||''));
 };
 for(let i=0;i<parts.length;i++){
  report(i,'');
  const part=await updFetchPart(parts[i],(got,total,retry)=>{
   if(retry){doneBytes[i]=0;report(i,' — מנסה שוב');return;}
   if(total)sizes[i]=total;doneBytes[i]=got;report(i,'');
  });
  if(!sizes[i])sizes[i]=part.text.length;
  doneBytes[i]=Math.max(doneBytes[i],sizes[i]);
  texts.push(part.text);report(i,'');await updYield();
 }
 setProg(100,'מוריד עדכון… 100%');
 return texts.join('');
}
async function updVerifyAndWrite(b64,shaHex,bridge,name,setProg,shaFn){
 const pad=b64.endsWith('==')?2:(b64.endsWith('=')?1:0);
 const bytes=new Uint8Array(Math.max(0,Math.floor(b64.length/4)*3-pad));
 let off=0;const CH=399992;
 for(let i=0;i<b64.length;i+=CH){
  const bin=atob(b64.slice(i,i+CH));
  for(let j=0;j<bin.length&&off<bytes.length;j++)bytes[off++]=bin.charCodeAt(j);
  const pct=Math.min(99,Math.round(100*Math.min(b64.length,i+CH)/b64.length));
  setProg(pct,'מאמת… '+pct+'%');await updYield();
 }
 if(shaHex){
  setProg(100,'מאמת… 100%');
  const hex=await shaFn(off===bytes.length?bytes:bytes.subarray(0,off));
  if(String(hex).toLowerCase()!==String(shaHex).toLowerCase())throw new Error('אימות הקובץ נכשל — ההורדה פגומה');
 }
 if(!bridge||!bridge.beginApk)throw new Error('התקנה מתוך האפליקציה אינה זמינה כאן');
 const bres=bridge.beginApk(name);if(bres&&bres!=='ok')throw new Error('לא ניתן לשמור את הקובץ במכשיר');
 for(let i=0;i<b64.length;i+=199996){
  const res=bridge.appendApkChunk(name,b64.slice(i,i+199996));
  if(res&&res!=='ok')throw new Error('שמירת הקובץ נכשלה');
  const pct=Math.round(100*Math.min(b64.length,i+199996)/b64.length);
  setProg(pct,'מכין התקנה… '+pct+'%');await updYield();
 }
}
function updExpectedTotal(v){return (v&&(+v.apkBase64Size||(v.apkSize?Math.ceil(v.apkSize/3)*4:0)||+v.size))||0;}
let updateDownloading=false;
function setUpdateButtonsDisabled(dis){
 ['updatePopupNow','updatePopupLater','dlUpdate','checkUpdate'].forEach(id=>{const b=$(id);if(b)b.disabled=dis;});
}
async function downloadUpdate(opts){
 if(updateDownloading)return;
 const v=pendingUpdate;if(!v){toast('קודם לחץ ״בדוק עדכון״');return;}
 updateDownloading=true;updBusy=true;setUpdateButtonsDisabled(true);
 try{await downloadUpdateInner(opts);}
 finally{updateDownloading=false;updBusy=false;setUpdateButtonsDisabled(false);}
}
async function downloadUpdateInner(opts){
 const v=pendingUpdate;
 const prog=(opts&&opts.prog)||$('updateProgress');
 const setProg=(pct,msg)=>{prog.innerHTML='<p class="small-note">'+escHtml(msg)+'</p><div style="height:8px;border-radius:99px;background:rgba(255,255,255,.12);overflow:hidden"><div style="height:100%;width:'+Math.max(0,Math.min(100,pct))+'%;background:linear-gradient(90deg,#ff9e2c,#ff3d1e);transition:width .2s"></div></div>';};
 try{
  if(window.AndroidBridge&&AndroidBridge.canInstallApks&&!AndroidBridge.canInstallApks()){
   setProg(0,'צריך לאשר פעם אחת התקנה ממהירות שיא. נפתח מסך ההגדרות — אשר שם וחזור לכאן.');
   AndroidBridge.openInstallSettings();
   return;
  }
  const partUrls=(Array.isArray(v.apkBase64Parts)&&v.apkBase64Parts.length)
   ? v.apkBase64Parts.filter(u=>typeof u==='string'&&u.trim())
   : (v.apkBase64Url?[v.apkBase64Url]:[]);
  if(partUrls.some(u=>!u.startsWith('https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/racing/')))
   throw new Error('קישור העדכון אינו מהמקור הרשמי של המשחק');
  let b64='';
  if(partUrls.length){
   if(Array.isArray(v.apkBase64Parts)&&partUrls.length!==v.apkBase64Parts.length)
    throw new Error('רשימת חלקי העדכון פגומה. נסה שוב מאוחר יותר.');
   b64=await updDownloadParts(partUrls,setProg,updExpectedTotal(v));
  }else if(v.apkUrl){
   setProg(10,'פותח קישור הורדה…');
   window.open(v.apkUrl,'_blank');
   setProg(100,'ההורדה נפתחה בדפדפן. פתח את הקובץ שהורד כדי להתקין מעל הקיים.');
   return;
  }else{
   throw new Error('אין קישור הורדה בקובץ הגרסה');
  }
  if(!window.AndroidBridge||!AndroidBridge.beginApk)
   throw new Error('התקנה מתוך המשחק זמינה רק באפליקציית האנדרואיד');
  const name='neon-drift-'+(v.versionName||'update')+'.apk';
  await updVerifyAndWrite(b64,v.sha256,AndroidBridge,name,setProg,buf=>sha256Hex(buf));
  setProg(100,'פותח התקנה… 100% — אשר כדי לעדכן מעל הקיים. ההתקדמות נשמרת.');
  const res=AndroidBridge.installSavedApk(name);
  if(res&&res!=='ok')throw new Error('לא ניתן לפתוח את ההתקנה');
 }catch(e){
  prog.innerHTML='<p class="small-note">העדכון נכשל: '+escHtml((e&&e.message)||e)+'. בדוק חיבור ונסה שוב.</p>'+updBarHTML(0)+
   '<div class="row" style="margin-top:8px"><button class="btn gold small" id="updRetryBtn">נסה שוב</button><button class="btn alt small" id="updCloseBtn">סגור</button></div>';
  toast('העדכון נכשל');
  const rb=$('updRetryBtn');if(rb)rb.onclick=()=>downloadUpdate(opts);
  const cb=$('updCloseBtn');if(cb)cb.onclick=()=>{
   const popup=$('updatePopup');
   if(popup&&popup.classList.contains('on')&&!(pendingUpdate&&pendingUpdate.mandatory))dismissAutoUpdatePopup();
   else prog.innerHTML='';
  };
 }
}
async function copyText(t){
 if(!t)return toast('אין מה להעתיק עדיין');
 try{await navigator.clipboard.writeText(t);toast('הועתק ✔');}
 catch(e){toast('העתק ידנית מהתיבה');}
}
function shareText(t){
 if(window.AndroidShare){AndroidShare.share(t);return;}
 if(navigator.share){navigator.share({text:t}).catch(()=>{});}
 else{copyText(t);toast('הועתק — הדבק בוואטסאפ');}
}
function pauseGame(){
 if(G.state!=='racing'&&G.state!=='countdown')return;
 G.paused=true;G.prevState=G.state;G.state='paused';
 clearInputs();
 AudioSys.engine(0,false);AudioSys.sirenOff();
 showScreen('scrPause');
}
function resumeGame(){
 if(G.state!=='paused')return;
 G.paused=false;G.state=G.prevState||'racing';
 showScreen(null);
}
function quitToMenu(silent){
 const wasFree=G.mode==='free'&&G.state!=='finished';
 if(wasFree&&(G.driftScore>0||G.coinsEarned>0)){
   const coins=G.coinsEarned+Math.floor(G.driftScore/6);
   save.coins+=coins;save.xp+=40;persist();
   if(!silent)toast('הרווחת 🪙 '+coins+' מהנהיגה החופשית');
 }
 clearInputs();
 G.state='menu';G.mode=null;RTC.live=false;RTC.started=false;
 if(RTC.pc){try{RTC.pc.close();}catch(e){}RTC.pc=null;}
 clearRacers();
 $('hud').classList.remove('on');
 AudioSys.engine(0,false);AudioSys.sirenOff();
 updateShowcase();refreshMenu();
 if(!silent)showScreen('scrMenu');
}

/* ---------- שליטה ---------- */
function bindControls(){
 const bind=(id,key)=>{
   const el=$(id);
   const on=e=>{e.preventDefault();input[key]=true;el.classList.add('held');
     AudioSys.init();AudioSys.resume();};
   const off=e=>{e.preventDefault();input[key]=false;el.classList.remove('held');};
   el.addEventListener('pointerdown',on);
   el.addEventListener('pointerup',off);
   el.addEventListener('pointerleave',off);
   el.addEventListener('pointercancel',off);
   el.addEventListener('contextmenu',e=>e.preventDefault());
 };
 bind('btnGas','gas');bind('btnBrake','brake');
 bind('btnDrift','drift');bind('btnNitro','nitro');
 $('btnCalib').addEventListener('pointerdown',e=>{e.preventDefault();Tilt.calibrate(false);});
 // גיבוי מגע: אזורים בלתי־נראים בצדדי המסך (בלי חיצים)
 const zone=(id,key)=>{const el=$(id);
   const on=e=>{e.preventDefault();input[key]=true;AudioSys.init();AudioSys.resume();};
   const off=e=>{e.preventDefault();input[key]=false;};
   el.addEventListener('pointerdown',on);el.addEventListener('pointerup',off);
   el.addEventListener('pointerleave',off);el.addEventListener('pointercancel',off);};
 zone('touchSteerL','left');zone('touchSteerR','right');
 const keyMap={ArrowUp:'gas',KeyW:'gas',ArrowDown:'brake',KeyS:'brake',
   ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',
   Space:'drift',ShiftLeft:'nitro',ShiftRight:'nitro'};
 addEventListener('keydown',e=>{
   if(keyMap[e.code]){input[keyMap[e.code]]=true;e.preventDefault();}
   if(e.code==='KeyC')$('btnCam').click();
   if(e.code==='Escape'||e.code==='KeyP'){
     if(G.state==='paused')resumeGame();else pauseGame();}
 });
 addEventListener('keyup',e=>{if(keyMap[e.code])input[keyMap[e.code]]=false;});
 addEventListener('deviceorientation',e=>Tilt.onWebOrientation(e));
 document.addEventListener('touchmove',e=>{if(G.state==='racing')e.preventDefault();},{passive:false});
}

/* ---------- לולאה ראשית ---------- */
let fpsAcc=0,fpsN=0,fpsTimer=0,menuFrameAcc=0;
function loop(){
 if(G.freeze){renderer.render(scene,camera);return;}
 requestAnimationFrame(loop);
 let dt=Math.min(clock.getDelta(),0.05);
 /* בתפריט/השהיה/תוצאות מספיק 30fps — חצי מהעומס על GPU וסוללה */
 if(G.state!=='racing'&&G.state!=='countdown'){
   menuFrameAcc+=dt;
   if(menuFrameAcc<1/30)return;
   dt=Math.min(menuFrameAcc,0.05);menuFrameAcc=0;
 }
 if(save.settings.steerMode==='tilt'){
   const st=Tilt.steer(dt);
   input.steer=st!==null?st:input.steer*Math.exp(-6*dt); /* חיישן נעלם = הגה חוזר למרכז */
 }
 updateTiltTest();
 if(G.state==='racing'||G.state==='countdown')updateRace(dt);
 else{
   updateParticles(dt);
   if(showcase){showcase.mesh.rotation.y=(window.__shotT!==undefined?window.__shotT*0.32:showcase.mesh.rotation.y+dt*0.32);
     const t=(window.__shotT!==undefined?window.__shotT:performance.now()/1000);
     const inGarage=$('scrGarage').classList.contains('on');
     const dist=inGarage?6.1:8.2,hh=inGarage?1.65:2.4;
     camera.position.set(showcase.pos.x+Math.cos(t*0.22)*dist,hh,showcase.pos.z+Math.sin(t*0.22)*dist);
     if(inGarage){ // מזיז את המכונית לצד הבמה החופשי (שמאל המסך)
       const fwd=new THREE.Vector3(showcase.pos.x-camera.position.x,0,showcase.pos.z-camera.position.z).normalize();
       const right=new THREE.Vector3(-fwd.z,0,fwd.x);
       camera.lookAt(showcase.pos.x+right.x*2.6,1,showcase.pos.z+right.z*2.6);
     }else camera.lookAt(showcase.pos.x,1,showcase.pos.z);}
   else updateCamera(dt);
   if(WORLD.beacon)WORLD.beacon.material.color.setHex(Math.floor(performance.now()/500)%2?0xff3d1e:0x551133);
 }
 updateRain(dt);
 if(sunLight&&G.player){ // צל חד שעוקב אחרי השחקן
   sunLight.target.position.copy(G.player.pos);
   const off=save.settings.env==='city'?[-140,240,90]:save.settings.env==='coast'?[260,150,120]:[260,150,-180];
   sunLight.position.set(G.player.pos.x+off[0],off[1],G.player.pos.z+off[2]);
 }
 renderer.render(scene,camera);
 // הורדת איכות אוטומטית אם מקרטע
 fpsAcc+=dt;fpsN++;fpsTimer+=dt;
 if(fpsTimer>4){const avg=fpsN/fpsAcc;fpsAcc=0;fpsN=0;fpsTimer=0;
   if(avg<27&&G.state==='racing'){
     if(save.settings.quality==='auto'&&autoQualityTier>0){
       autoQualityTier--;applyQuality();
       toast('האיכות הותאמה אוטומטית למכשיר לביצועים חלקים');
     } else if(save.settings.quality==='high'||save.settings.quality==='med'){
       save.settings.quality=save.settings.quality==='high'?'med':'low';
       persist();applyQuality();toast('האיכות הותאמה למכשיר לביצועים חלקים');
     }
   } else if(avg>52&&save.settings.quality==='auto'&&autoQualityTier<2&&G.state==='menu'){
     autoQualityTier++;applyQuality();
   }}
}
function autopilot(){
 if(!G.player)return;
 const ahead=trackPointAt(G.player.s+42,0);
 const desired=Math.atan2(ahead.pos.x-G.player.pos.x,ahead.pos.z-G.player.pos.z);
 let dh=desired-G.player.heading;
 while(dh>Math.PI)dh-=2*Math.PI;while(dh<-Math.PI)dh+=2*Math.PI;
 input.steer=clamp(dh*1.5,-1,1);
 input.brake=Math.abs(dh)>0.85&&Math.abs(G.player.speed)>34;
 input.nitro=Math.abs(dh)<0.12;
}
/* ---------- אתחול ---------- */
window.addEventListener('load',()=>{
 const qp=new URLSearchParams(location.search);
 if(qp.get('q'))save.settings.quality=qp.get('q');
 if(qp.get('env'))save.settings.env=qp.get('env');
 if(qp.get('track')&&TRACKS[qp.get('track')])save.settings.track=qp.get('track');
 if(qp.get('angle'))window.__shotT=parseFloat(qp.get('angle'));
 const dots=$('carDots');if(dots)dots.innerHTML=CARS.map(()=>'<span class="carDot"></span>').join('');
 initGL();bindUI();bindControls();refreshMenu();updateShowcase();loop();
 const ld=$('loading');
 const hideLoading=()=>{if(ld&&ld.parentNode){ld.classList.add('done');setTimeout(()=>ld.remove(),700);}};
 preloadCarModels().then(hideLoading);
 setTimeout(hideLoading,6000);
 if(!save.seenTutorial){save.seenTutorial=true;persist();
   setTimeout(()=>toast('ברוך הבא למהירות שיא! 🌅 שקיעה מדברית, רכב אדום וניטרו. ההיגוי בהטיית הטלפון כמו הגה. לחץ ״למרוץ עכשיו״, החזק לרוחב והטה כדי לפנות',5200),600);}
 // בדיקת עדכון שקטה בפתיחה — חלונית רק בתפריט הראשי, לא באמצע מרוץ
 if(!qp.get('demo'))setTimeout(autoCheckUpdateOnLaunch,1200);
 // מצב צילום/בדיקה: ?demo=race|garage|menu
 const demo=new URLSearchParams(location.search).get('demo');
 if(qp.get('freeze'))setTimeout(()=>{G.freeze=true;},1400);
 if(demo==='race'){setTimeout(()=>{startRace('circuit');
   input.gas=true;G.state='racing';$('countdown').style.display='none';
   G.headlessTest=true;for(let i=0;i<210;i++){autopilot();updateRace(1/30);}G.headlessTest=false;updateHUD();updateCamera(0.016);if(new URLSearchParams(location.search).get('freeze'))G.freeze=true;},300);}
 else if(demo==='garage'){setTimeout(()=>{const cid=qp.get('car');
   if(cid){const i=CARS.findIndex(c=>c.id===cid);if(i>=0)garageIdx=i;}
   if(qp.get('paint'))save.paint=parseInt(qp.get('paint'),16);
   $('mGarage').click();
   if(cid){const i=CARS.findIndex(c=>c.id===cid);if(i>=0){garageIdx=i;renderGarage();}}
   if(qp.get('freeze'))setTimeout(()=>{G.freeze=true;},900);},300);}
 else if(demo==='tilt'){setTimeout(()=>{showScreen('scrTiltTest');
   window.__tiltTest.setSim(0);window.__tiltTest.calibrate();
   window.__tiltTest.setSim(-17);},300);}
 else if(demo==='menu'){/* תפריט ראשי כמו שהוא */}
 else if(demo==='test'){setTimeout(()=>{
   G.headlessTest=true;
   const out=[];
   try{
     startRace('timetrial');input.gas=true;G.state='racing';$('countdown').style.display='none';
     let steps=0;
     while(G.state==='racing'&&steps<6000){autopilot();updateRace(1/30);steps++;}
     out.push('raceState='+G.state+' time='+G.time.toFixed(1)+' steps='+steps);
     const code=encodeGhost();out.push('ghostCodeLen='+code.length);
     const dec=decodeGhost(code);
     out.push('ghostSamples='+dec.samples.length+' ghostTime='+dec.time+' car='+dec.car);
     const rtc=rtcEncode({type:'offer',sdp:'x'.repeat(500),car:'wolf'});
     out.push('rtcRoundtrip='+(rtcDecode(rtc).car==='wolf'));
     out.push('coins='+save.coins+' races='+save.races+' bestLap='+save.bestLap);
     // בדיקת היגוי בהטיה מדומה
     window.__tiltTest.setSim(0);window.__tiltTest.calibrate();
     window.__tiltTest.setSim(20);
     const steerLeft=window.__tiltTest.steer(0.5);
     window.__tiltTest.setSim(-20);
     const steerRight=window.__tiltTest.steer(0.5);
     window.__tiltTest.setSim(1);
     const steerCenter=window.__tiltTest.steer(0.5);
     window.__tiltTest.setSim(null);
     out.push('tiltLeft='+steerLeft.toFixed(2)+' tiltRight='+steerRight.toFixed(2)+' tiltCenter='+steerCenter.toFixed(2));
     out.push('steerMode='+save.settings.steerMode+' env='+save.settings.env+' ver='+APP_VERSION_NAME);
     out.push('models='+Object.keys(CAR_MODELS).length+' model5='+(G.player&&G.player.mesh.userData.model5?'yes':'no'));
     out.push('arrows='+(document.getElementById('btnLeft')||document.getElementById('btnRight')?'PRESENT':'none'));
     // מיפוי חיישן: הטיה ימינה 20° בשני כיווני לנדסקייפ => שלילי (ימינה); שמאלה => חיובי
     const g20=9.81*Math.sin(20*Math.PI/180);
     const r90right=tiltDegreesFromGravity(0,g20,90),r90left=tiltDegreesFromGravity(0,-g20,90);
     const r270right=tiltDegreesFromGravity(0,-g20,270),r270left=tiltDegreesFromGravity(0,g20,270);
     out.push('map90R='+r90right.toFixed(1)+' map90L='+r90left.toFixed(1)+
       ' map270R='+r270right.toFixed(1)+' map270L='+r270left.toFixed(1));
     out.push('tiltMapOK='+((r90right<-19&&r90left>19&&r270right<-19&&r270left>19)?'yes':'NO'));
     // מרוץ רוח מול הקוד
     startRace('timetrial',{ghost:dec});input.gas=true;G.state='racing';$('countdown').style.display='none';
     steps=0;while(G.state==='racing'&&steps<6000){autopilot();updateRace(1/30);steps++;}
     out.push('ghostRaceState='+G.state+' time='+G.time.toFixed(1));
   }catch(e){out.push('ERROR '+e.message+' '+e.stack);}
   document.title='TESTRESULT '+out.join(' | ');
   const d=document.createElement('div');d.id='testout';d.textContent='TESTRESULT '+out.join(' | ');
   document.body.appendChild(d);
 },300);}
 else if(demo==='coast'||demo==='canyon'){setTimeout(()=>{
   applyEnvironment(demo,true);startRace('circuit');
   input.gas=true;G.state='racing';$('countdown').style.display='none';
   G.headlessTest=true;for(let i=0;i<210;i++){autopilot();updateRace(1/30);}G.headlessTest=false;updateHUD();updateCamera(0.016);},300);}
 else if(demo==='police'){setTimeout(()=>{startRace('police');
   input.gas=true;G.state='racing';$('countdown').style.display='none';
   G.headlessTest=true;for(let i=0;i<210;i++){autopilot();updateRace(1/30);}G.headlessTest=false;updateHUD();updateCamera(0.016);},300);}
});

function shareApkFile(){try{if(window.AndroidShare&&AndroidShare.shareApk){AndroidShare.shareApk();return;}}catch(e){}shareText('מהירות שיא\nhttps://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/racing/version.json');}
