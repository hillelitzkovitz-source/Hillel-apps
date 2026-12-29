#!/usr/bin/env python3
"""Build the built-in national product index for קנייה חכמה from the official
price-transparency PriceFull files reachable from this machine.
Only legal official feeds. Excluded chains are never fetched.
Output: assets/product-index.js  (window.PRODUCT_INDEX = {...})
Each row: code -> [name, manuf, qty, unit, minPrice, chainId, city, date, chainsSeen]
Rows with minPrice=0 come from the previous il-index harvest (name only,
no price invented)."""
import urllib.request, urllib.parse, re, json, gzip, io, time, os, sys
import xml.etree.ElementTree as ET
from collections import defaultdict

UA={'User-Agent':'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36',
    'Accept-Language':'he-IL,he;q=0.9'}
CACHE='/tmp/price-harvest'; os.makedirs(CACHE,exist_ok=True)
REPORT={'chains':{},'built':time.strftime('%Y-%m-%d %H:%M')}

def fetch(url,data=None,timeout=25,cache_key=None):
    if cache_key:
        p=os.path.join(CACHE,cache_key)
        if os.path.exists(p) and os.path.getsize(p)>0:
            return open(p,'rb').read()
    # curl: urllib bodies from Bina arrived truncated (gzip EOF) while
    # curl gets complete files from the same URLs (verified 2026-12-29).
    import subprocess
    last=None
    for attempt in range(3):
        cmd=['curl','-sS','-m',str(timeout),'-A',UA['User-Agent'],
             '-H','Accept-Language: '+UA['Accept-Language']]
        if data is not None:
            cmd+=['--data-binary','@-']
        cmd.append(url)
        r=subprocess.run(cmd,input=data,capture_output=True)
        if r.returncode==0 and r.stdout:
            b=r.stdout;break
        last=RuntimeError('curl rc=%s %s'%(r.returncode,r.stderr.decode()[:120]))
        time.sleep(2)
    else:
        raise last
    if cache_key:
        open(os.path.join(CACHE,cache_key),'wb').write(b)
    return b

def parse_name(name):
    m=re.match(r'(PriceFull|PromoFull|StoresFull|Stores|Price|Promo)',name,re.I)
    if not m: return None
    kind=m.group(1); rest=re.sub(r'\.(xml\.gz|gz|xml)$','',name[len(kind):],flags=re.I)
    seg=[s for s in rest.split('-') if s]
    before=seg[1:]; date=''
    if before and re.fullmatch(r'\d{12}',before[-1]): date=before[-1][:8]; before=before[:-1]
    elif len(before)>=2 and re.fullmatch(r'\d{6}',before[-1]) and re.fullmatch(r'\d{8}',before[-2]):
        date=before[-2]; before=before[:-2]
    elif before and re.fullmatch(r'\d{8}',before[-1]): date=before[-1]; before=before[:-1]
    norm=lambda v:re.sub(r'^0+(?=\d)','',str(v or ''))
    sub=norm(before[-2]) if len(before)>=2 else ''
    store=norm(before[-1]) if before else ''
    return {'name':name,'kind':kind,'subchain':sub,'store':store,'date':date}

def latest_per_store(files):
    best={}
    for f in files:
        p=parse_name(f['name'])
        if not p or p['kind'].lower()!='pricefull' or not p['store']: continue
        k=(p['subchain'],p['store'])
        if k not in best or p['date']>best[k][0]['date']:
            best[k]=(p,f)
    return best

def parse_items(raw):
    if raw[:2]==b'\x1f\x8b': raw=gzip.decompress(raw)
    elif raw[:2]==b'PK':
        import zipfile; z=zipfile.ZipFile(io.BytesIO(raw)); raw=z.read(z.namelist()[0])
    items=[]
    root=ET.fromstring(raw)
    for it in root.iter():
        if it.tag.split('}')[-1].lower()!='item': continue
        f={}
        for ch in it.iter():
            t=ch.tag.split('}')[-1]
            if ch.text and ch.text.strip() and t not in f: f[t]=ch.text.strip()
        code=f.get('ItemCode','').strip()
        name=f.get('ItemName','').strip()
        try: price=float(f.get('ItemPrice','0').replace(',',''))
        except: price=0
        if code and name:
            items.append((code,name,f.get('ManufactureName','').strip(),
                          f.get('Quantity') or f.get('UnitQty') or '',
                          f.get('UnitOfMeasure','').strip(),price))
    return items

def parse_stores(raw):
    if raw[:2]==b'\x1f\x8b': raw=gzip.decompress(raw)
    elif raw[:2]==b'PK':
        import zipfile; z=zipfile.ZipFile(io.BytesIO(raw)); raw=z.read(z.namelist()[0])
    stores={}; sub_id=''
    root=ET.fromstring(raw)
    for el in root.iter():
        t=el.tag.split('}')[-1]
        if t.lower()=='subchainid' and el.text: sub_id=el.text.strip()
        if t.lower()!='store': continue
        f={}
        for ch in el.iter():
            tt=ch.tag.split('}')[-1].lower()
            if ch.text and ch.text.strip() and tt not in f: f[tt]=ch.text.strip()
        sid=re.sub(r'^0+(?=\d)','',f.get('storeid',''))
        sub=re.sub(r'^0+(?=\d)','',f.get('subchainid',sub_id) or '')
        if sid: stores[(sub,sid)]={'name':f.get('storename',''),'city':f.get('cityname') or f.get('city',''),
                                   'subname':f.get('subchainname','')}
    return stores

PRODUCTS={}   # code -> dict
def ingest(chain_id, items, city, date):
    n=0
    for code,name,manuf,qty,unit,price in items:
        if not (8<=len(code)<=13 and code.isdigit()): continue  # real barcodes only; PLU/internal collide across chains
        if price<=0: continue
        n+=1
        cur=PRODUCTS.get(code)
        if cur is None:
            PRODUCTS[code]={'name':name,'manuf':manuf,'qty':qty,'unit':unit,'price':price,
                            'chain':chain_id,'city':city,'date':date,'chains':{chain_id}}
        else:
            cur['chains'].add(chain_id)
            if len(name)>len(cur['name']): cur['name']=name
            if not cur['manuf'] and manuf: cur['manuf']=manuf
            if price<cur['price']:
                cur.update(price=price,chain=chain_id,city=city,date=date)
                if qty: cur['qty']=qty
                if unit: cur['unit']=unit
    return n

def sample_branches(best, per_subchain, total_cap):
    by_sub=defaultdict(list)
    for (sub,store),(p,f) in best.items(): by_sub[sub].append((store,p,f))
    chosen=[]
    for sub in sorted(by_sub):
        lst=sorted(by_sub[sub])
        step=max(1,len(lst)//per_subchain)
        chosen += [(sub,s,p,f) for s,p,f in lst[::step][:per_subchain]]
    return chosen[:total_cap]

def harvest_chain(chain_id, files, stores, per_subchain=10, total_cap=60):
    best=latest_per_store(files)
    chosen=sample_branches(best,per_subchain,total_cap)
    total_items=0; ok=0; errors=[]
    for sub,store,p,f in chosen:
        try:
            raw=fetch(f['url'],cache_key=re.sub(r'[^A-Za-z0-9_.-]','_',chain_id+'_'+f['name']))
            items=parse_items(raw)
            meta=stores.get((sub,store)) or stores.get(('',store)) or {}
            total_items+=ingest(chain_id,items,meta.get('city',''),p['date'])
            ok+=1
        except Exception as e:
            errors.append(f"{f['name']}: {type(e).__name__} {str(e)[:80]}")
        time.sleep(0.15)
    REPORT['chains'][chain_id]={'pricefullStores':len(best),'storesFile':len(stores),
        'sampledBranches':ok,'itemsIngested':total_items,'errors':errors[:5]}
    print(chain_id, REPORT['chains'][chain_id], flush=True)

# ---- Shufersal (incl. יש/דיל/BE subchains) ----
def shufersal():
    files=[]; seen=set()
    for cat,maxp in [(2,40),(5,2)]:
        for page in range(1,maxp+1):
            url=f'https://prices.shufersal.co.il/FileObject/UpdateCategory?catID={cat}&storeId=0'+(f'&page={page}' if page>1 else '')
            html=fetch(url,cache_key=f'shuf-cat{cat}-p{page}.html').decode('utf-8','ignore')
            added=0
            for href in re.findall(r'href\s*=\s*["\']([^"\']+)',html,re.I):
                href=href.replace('&amp;','&')
                if '.gz' not in href.lower(): continue
                name=urllib.parse.unquote(href.split('?')[0].rstrip('/').split('/')[-1])
                if name in seen: continue
                seen.add(name); files.append({'name':name,'url':href}); added+=1
            if not added: break
            time.sleep(0.2)
    stores={}
    for f in files:
        p=parse_name(f['name'])
        if p and p['kind'].lower().startswith('stores'):
            try: stores=parse_stores(fetch(f['url'],cache_key='shuf_'+f['name'])); break
            except Exception as e: print('shuf stores err',e)
    harvest_chain('shufersal',files,stores,per_subchain=14,total_cap=80)

# ---- Bina chains ----
BINA={'shefa':'shefabirkathashem','meshnat':'ktshivuk','superbareket':'superbareket',
      'kingstore':'kingstore','maayan2000':'maayan2000','shukhayir':'shuk-hayir',
      'supersapir':'supersapir','zol':'zolvebegadol','citymarket':'citymarketkiryatgat',
      'goodpharm':'goodpharm'}
def bina(chain_id,prefix):
    base=f'https://{prefix}.binaprojects.com'
    files=[]; seen=set(); stores={}
    for typ in ['1','4']:
        data=urllib.parse.urlencode({'WStore':'','WDate':'','WFileType':typ}).encode()
        body=fetch(base+'/MainIO_Hok.aspx',data=data,cache_key=f'bina-{prefix}-{typ}.json')
        for name in re.findall(rb'"FileNm"\s*:\s*"([^"]+)"',body):
            name=name.decode().strip()
            if name in seen: continue
            seen.add(name); files.append({'name':name,'url':base+'/Download/'+name})
        time.sleep(0.3)
    for f in files:
        p=parse_name(f['name'])
        if p and p['kind'].lower().startswith('stores'):
            try: stores=parse_stores(fetch(f['url'],cache_key=chain_id+'_'+f['name']))
            except Exception as e: print(chain_id,'stores err',e)
            if stores: break
    harvest_chain(chain_id,files,stores,per_subchain=10,total_cap=10)

# ---- Wolt Market ----
def wolt():
    import datetime
    files=[]; seen=set(); stores={}
    for back in range(4):
        day=(datetime.date.today()-datetime.timedelta(days=back)).isoformat()
        try:
            html=fetch(f'https://wm-gateway.wolt.com/isr-prices/public/v1/{day}.html',
                       cache_key=f'wolt-{day}.html').decode('utf-8','ignore')
        except Exception as e:
            print('wolt list err',day,e); continue
        for rel in re.findall(r'href="(download/[^"]+?\.(?:gz|xml))"',html):
            name=rel.rsplit('/',1)[-1]
            if name in seen: continue
            seen.add(name)
            files.append({'name':name,'url':'https://wm-gateway.wolt.com/isr-prices/public/v1/'+rel})
        if files: break
    for f in files:
        p=parse_name(f['name'])
        if p and p['kind'].lower().startswith('stores'):
            try: stores=parse_stores(fetch(f['url'],cache_key='wolt_'+f['name'])); break
            except Exception as e: print('wolt stores err',e)
    harvest_chain('wolt',files,stores,per_subchain=10,total_cap=10)

if __name__=='__main__':
    shufersal()
    for cid,prefix in BINA.items():
        try: bina(cid,prefix)
        except Exception as e:
            REPORT['chains'][cid]={'error':f'{type(e).__name__} {str(e)[:120]}'}
            print(cid,'FAIL',e,flush=True)
    try: wolt()
    except Exception as e:
        REPORT['chains']['wolt']={'error':str(e)[:120]}; print('wolt FAIL',e)
    # union previous il-index (official files, 2026-12-20) name-only extras
    extra=0
    src='/home/hatch/workspace/home-app-apk/assets/il-index.js'
    if os.path.exists(src):
        s=open(src,encoding='utf-8').read()
        m=re.search(r'=\s*(\{.*\});?\s*$',s,re.S)
        old=json.loads(m.group(1))
        for code,v in old.items():
            if code not in PRODUCTS and code.isdigit() and 8<=len(code)<=13 and v and v[0]:
                PRODUCTS[code]={'name':v[0],'manuf':'','qty':v[1] if len(v)>1 else '','unit':'',
                                'price':0,'chain':'','city':'','date':'','chains':set()}
                extra+=1
    REPORT['ilIndexExtras']=extra
    REPORT['totalProducts']=len(PRODUCTS)
    REPORT['withPrice']=sum(1 for v in PRODUCTS.values() if v['price']>0)
    out={code:[v['name'],v['manuf'],v['qty'],v['unit'],round(v['price'],2),v['chain'],v['city'],v['date'],len(v['chains'])]
         for code,v in sorted(PRODUCTS.items())}
    js=('/* אינדקס מוצרים ארצי מובנה — נבנה '+REPORT['built']+' מקבצי שקיפות המחירים הרשמיים\n'
        '   (שופרסל כולל תתי־רשתות, רשתות Bina, וולט מרקט; בתוספת שמות מהאינדקס הקודם).\n'
        '   מחיר = הזול ביותר שנצפה בסניפים שנדגמו, עם רשת/עיר/תאריך. 0 = שם בלבד, בלי מחיר. */\n'
        'window.PRODUCT_INDEX_META='+json.dumps({'built':REPORT['built'],'count':len(out),
            'withPrice':REPORT['withPrice']},ensure_ascii=False)+';\n'
        'window.PRODUCT_INDEX='+json.dumps(out,ensure_ascii=False,separators=(',',':'))+';\n')
    dest='/home/hatch/workspace/prices-app-apk/assets/product-index.js'
    open(dest,'w',encoding='utf-8').write(js)
    json.dump(REPORT,open('/home/hatch/workspace/prices-app-apk/search-audit/harvest-report.json','w',encoding='utf-8'),
              ensure_ascii=False,indent=1)
    print(json.dumps(REPORT,ensure_ascii=False,indent=1))
    print('index bytes',len(js.encode()))
