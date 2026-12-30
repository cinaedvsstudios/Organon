// Reusable city-wide GBFS adapter. No user coordinates or rider sessions are sent upstream.
// Static assets are injected as separate modules by the deployment wrapper.
import { HTML, CSS, JS } from './assets.mjs';
const MAX_AGE=900000, CITY={berlin:{dott:'berlin',providers:['dott','voi','bolt','lime']},cologne:{dott:'cologne',providers:['dott','voi','bolt','lime','ridemovi','ryde']},hamburg:{providers:['dott','voi','bolt','lime']}};
const DOTT='https://gbfs.api.ridedott.com/public/v2';
const NRW='https://www.mobilitaetsdaten.nrw/api/systemadapter-gbfs-provider/feed/v3.0';
const TOKEN='https://www.mobilitaetsdaten.nrw/keycloak/realms/mobidrom/protocol/openid-connect/token';
const NRW_FEEDS={voi:NRW+'/voi-nrw/source-voi-koeln',bolt:NRW+'/bolt-koeln-bonn/source-bolt-koeln-bonn'};
const FALLBACK_AGE=120000;
const BERLIN_BOX={minLat:52.33,maxLat:52.69,minLon:13.08,maxLon:13.78};
const timestamp=v=>typeof v==='number'?(v<1e12?v*1000:v):typeof v==='string'?Date.parse(v):NaN;
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const flag=v=>v===false||v===0;
const allowedType=t=>['scooter','scooter_standing'].includes(t?.form_factor)&&t?.propulsion_type==='electric';
const safeHttps=u=>{try{const p=new URL(u);return p.protocol==='https:'?p.href:null;}catch{return null;}};
export function tariffFor(plan){
 if(!plan||plan.currency!=='EUR'||!finite(plan.price)||plan.price<0||plan.surge_pricing===true||plan.per_km_pricing?.length)return null;
 const rates=plan.per_min_pricing;if(!Array.isArray(rates)||rates.length!==1)return null;
 const r=rates[0];if(!finite(r.rate)||r.rate<0||r.interval!==1||![0,1].includes(r.start)||r.end!==undefined&&r.end!==null)return null;
 return {currency:'EUR',unlock:plan.price,perMinute:r.rate};
}
export function normalize({provider,status,types,plans,now=Date.now()}){
 const updated=timestamp(status?.last_updated);
 if(!Number.isFinite(updated)||updated>now+300000||now-updated>MAX_AGE)return {provider,state:'stale',updated:Number.isFinite(updated)?updated:null,vehicles:[]};
 const vehicles=status?.data?.vehicles??status?.data?.bikes;
 const typeRows=types?.data?.vehicle_types;
 if(!Array.isArray(vehicles)||!Array.isArray(typeRows))throw Error('Missing vehicle status or type data');
 const typeById=new Map(typeRows.map(x=>[x.vehicle_type_id,x])),planById=new Map((plans?.data?.plans??[]).map(x=>[x.plan_id,x]));
 const out=[];
 for(const v of vehicles){
  const t=typeById.get(v.vehicle_type_id);if(!allowedType(t)||!flag(v.is_reserved)||!flag(v.is_disabled)||!finite(v.lat)||!finite(v.lon)||Math.abs(v.lat)>90||Math.abs(v.lon)>180)continue;
  const id=v.vehicle_id??v.bike_id;if(!id)continue;
  // Direct ID is preferred; otherwise a declared default or unambiguous single type plan.
  const planId=v.pricing_plan_id??t.default_pricing_plan_id??(t.pricing_plan_ids?.length===1?t.pricing_plan_ids[0]:null);
  const fuel=v.current_fuel_percent;
  out.push({id:String(id),provider,kind:'scooter',lat:v.lat,lon:v.lon,sourceUpdated:updated,lastReported:timestamp(v.last_reported)||null,battery:finite(fuel)&&fuel>=0&&fuel<=1?Math.round(fuel*100):null,range:finite(v.current_range_meters)&&v.current_range_meters>=0?v.current_range_meters:null,tariff:tariffFor(planById.get(planId)),rentalAndroid:safeHttps(v.rental_uris?.android),rentalWeb:safeHttps(v.rental_uris?.web)});
 }
 return {provider,state:'live',updated,vehicles:out};
}
async function requestJson(url,init={}){
 const response=await fetch(url,{...init,signal:AbortSignal.timeout(13000),headers:{accept:'application/json',...(init.headers||{})}});
 if(!response.ok)throw Error('HTTP '+response.status);
 return response.json();
}
// Test-only, manually requested public Transitous alternate. Its response does not
// expose the original update timestamp: never classify it as live or infer prices.
export function normalizeTransitous(payload,now=Date.now()){
 if(!Array.isArray(payload?.vehicles))throw Error('Missing rental vehicles');
 const box=BERLIN_BOX,seen=new Set(),vehicles=[];
 for(const v of payload.vehicles){
  if(v.providerId!=='de-DottBerlin'||v.formFactor!=='SCOOTER_STANDING'||v.propulsionType!=='ELECTRIC'||v.isReserved!==false||v.isDisabled!==false||!finite(v.lat)||!finite(v.lon)||v.lat<box.minLat||v.lat>box.maxLat||v.lon<box.minLon||v.lon>box.maxLon||!v.id||seen.has(String(v.id)))continue;
  seen.add(String(v.id));vehicles.push({id:String(v.id),provider:'dott',kind:'scooter',lat:v.lat,lon:v.lon,sourceUpdated:null,retrievedAt:now,unverified:true,battery:null,range:null,tariff:null,rentalAndroid:safeHttps(v.rentalUriAndroid),rentalWeb:safeHttps(v.rentalUriWeb)});
 }
 return {provider:'dott',state:'unverified',updated:null,retrievedAt:now,source:'Transitous',vehicles};
}
async function alternateBerlin(request,ctx){
 const key=new Request(new URL('/__manual-fallback/v1/berlin/dott',request.url));
 try{const hit=await caches.default.match(key);if(hit){const r=await hit.json();if(Date.now()-r.retrievedAt<=FALLBACK_AGE)return r;}}catch{}
 const u=new URL('https://api.transitous.org/api/v1/rentals');
 u.search=new URLSearchParams({min:'52.33,13.08',max:'52.69,13.78',providers:'de-DottBerlin',withVehicles:'true',withStations:'false',withZones:'false'});
 const r=normalizeTransitous(await requestJson(u,{headers:{'User-Agent':'Organon-Scooters-Test/1.1 (+https://github.com/cinaedvsstudios/Organon)'}}));
 ctx.waitUntil(caches.default.put(key,json(r,200,{'cache-control':'public, max-age=120'})).catch(()=>{}));return r;
}
async function fetchFeed(base,provider,headers={},version=provider==='dott'?2:3){
 const files=version===2?['free_bike_status','vehicle_types','system_pricing_plans']:['vehicle_status','vehicle_types','system_pricing_plans'];
 const [status,types,plans]=await Promise.all(files.map((file,i)=>requestJson(base+'/'+file+'.json',{headers}).catch(e=>{if(i===2)return null;throw e;})));
 return normalize({provider,status,types,plans});
}
async function token(env){
 if(!env.MOBIDROM_CLIENT_SECRET)throw Error('NRW credentials not configured');
 const p=await requestJson(TOKEN,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',client_id:'gbfs-api',client_secret:env.MOBIDROM_CLIENT_SECRET})});
 if(!p.access_token)throw Error('No OAuth token');return p.access_token;
}
function json(data,status=200,extra={}){return new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...extra}});}
// Run sources in preference order per provider, never fail the whole city.
// A fresh empty feed is authoritative; do not resurrect scooters from an older source.
export async function firstFreshSource(provider,sources,now=()=>Date.now()){
 const attempts=[];let newestStale=null;
 for(const source of sources){
  try{
   const r=await source.load();
   if(r.provider!==provider||!Array.isArray(r.vehicles))throw Error('Invalid source payload');
   const fresh=r.state==='live'&&Number.isFinite(r.updated)&&r.updated<=now()+300000&&now()-r.updated<=MAX_AGE;
   if(fresh)return {...r,source:source.name,attempts:[...attempts,{source:source.name,state:'live'}]};
   attempts.push({source:source.name,state:'stale'});
   if(!newestStale||(r.updated??0)>(newestStale.updated??0))newestStale=r;
  }catch(e){attempts.push({source:source.name,state:'error',message:String(e.message||'Unavailable').slice(0,100)});}
 }
 return {provider,state:!sources.length?'pending':newestStale?'stale':'error',updated:newestStale?.updated??null,vehicles:[],attempts};
}
async function cachedProvider(request,ctx,provider,city,ttl,sources){
 if(!sources.length)return firstFreshSource(provider,sources);
 const key=new Request(new URL('/__internal-cache/v2/'+city+'/'+provider,request.url).href);
 const goodKey=new Request(new URL('/__last-good/v2/'+city+'/'+provider,request.url).href);
 const cache=caches.default;
 try{const hit=await cache.match(key);if(hit){const r=await hit.json();if(r.state!=='live'||Date.now()-r.updated<=MAX_AGE)return r;}}catch{}
 const result=await firstFreshSource(provider,sources);
 let selected=result;
 if(result.state==='live'){
  // Retain a last known good copy, but never beyond its actual feed timestamp.
  const remain=Math.max(1,Math.floor((MAX_AGE-(Date.now()-result.updated))/1000));
  ctx.waitUntil(cache.put(goodKey,json(result,200,{'cache-control':'public, max-age='+remain})).catch(()=>{}));
 }else{
  try{const hit=await cache.match(goodKey);if(hit){const r=await hit.json();if(r.state==='live'&&Date.now()-r.updated<=MAX_AGE)selected={...r,cached:true,attempts:result.attempts};}}catch{}
 }
 ctx.waitUntil(cache.put(key,json(selected,200,{'cache-control':'public, max-age='+(!selected.cached&&selected.state==='live'?ttl:60)})).catch(()=>{}));
 return selected;
}
// Optional additional *approved* GBFS feeds. This server-only configuration is never
// populated by a browser request; secrets remain in Worker bindings.
// Example row: {city,provider,name,base,version:2,headerName,secretName,priority:1}
function configuredSources(env,city,provider){
 let rows;try{rows=JSON.parse(env.SCOOTER_SOURCE_CONFIG||'[]');}catch{return [];}
 if(!Array.isArray(rows))return [];
 return rows.filter(r=>r?.city===city&&r.provider===provider&&safeHttps(r.base)&&[2,3].includes(r.version)&&typeof r.name==='string'&&(!r.secretName||typeof env[r.secretName]==='string'&&r.headerName)).slice(0,3).map(r=>({name:r.name.slice(0,80),priority:Number.isFinite(r.priority)?r.priority:30,load:()=>fetchFeed(safeHttps(r.base).replace(/\/$/,''),provider,r.secretName?{[r.headerName]:env[r.secretName]}:{},r.version)}));
}
async function cityData(request,env,ctx,city){
 const spec=CITY[city],jobs=[];
 let t;const bearer=async()=>({authorization:'Bearer '+await (t??=token(env))});
 for(const provider of spec.providers){
  const sources=[];
  if(provider==='dott'&&spec.dott)sources.push({name:'Dott GBFS',priority:10,load:()=>fetchFeed(DOTT+'/'+spec.dott,provider)});
  if(city==='cologne'&&NRW_FEEDS[provider]){
   sources.push({name:'NRW.Mobidrom',priority:20,load:async()=>fetchFeed(NRW_FEEDS[provider],provider,await bearer())});
   // Same regional authority, separate bundled route (availability fallback only).
   // The manifest documents these same system IDs under e-scooter-sharing-nrw.
   sources.push({name:'NRW.Mobidrom combined',priority:25,load:async()=>fetchFeed(NRW+'/'+ 'e-scooter-sharing-nrw/'+NRW_FEEDS[provider].split('/').at(-1),provider,await bearer())});
  }
  sources.push(...configuredSources(env,city,provider));sources.sort((a,b)=>a.priority-b.priority);
  jobs.push(cachedProvider(request,ctx,provider,city,provider==='bolt'?300:provider==='dott'?240:60,sources));
 }
 const results=await Promise.all(jobs);
 // Only explicit user refresh can query the alternate; normal automatic refreshes
 // never call Transitous. Verified primary/last-good data always takes precedence.
 if(city==='berlin'&&new URL(request.url).searchParams.get('alternate')==='1'){
  const i=results.findIndex(r=>r.provider==='dott');
  if(i>=0&&results[i].state!=='live')try{const r=await alternateBerlin(request,ctx);if(r.vehicles.length)results[i]={...r,attempts:results[i].attempts};}catch(e){results[i].attempts=[...(results[i].attempts||[]),{source:'Transitous',state:'error',message:String(e.message||'Unavailable').slice(0,100)}];}
 }
 const providers=results.map(({vehicles,...meta})=>({...meta,count:vehicles.length}));
 return {city,providers,vehicles:results.flatMap(r=>['live','unverified'].includes(r.state)?r.vehicles.map(v=>({...v,source:r.source,cached:!!r.cached})):[]),fetchedAt:Date.now()};
}
const allowedOrigins=new Set(['https://cinaedvsstudios.github.io','https://organon-transit.cinaedvsstudios.workers.dev']);
function cors(request){const origin=request.headers.get('origin');return origin&&allowedOrigins.has(origin)?{'access-control-allow-origin':origin,'vary':'Origin'}:{};}
function asset(payload,type){return new Response(payload,{headers:{'content-type':type+'; charset=utf-8','cache-control':'no-cache','x-robots-tag':'noindex, nofollow','x-content-type-options':'nosniff'}});}
export default {async fetch(request,env,ctx){
 const u=new URL(request.url),path=u.pathname;
 if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405});
 if(path==='/'||path==='/index.html'||path==='/scooters-test.html')return asset(HTML,'text/html');
 if(path==='/scooters.css')return asset(CSS,'text/css');
 if(path==='/scooters.mjs')return asset(JS,'application/javascript');
 if(path==='/api/scooters'){
  const city=u.searchParams.get('city');if(!Object.hasOwn(CITY,city))return json({error:'Unsupported city'},400,cors(request));
  return json(await cityData(request,env,ctx,city),200,cors(request));
 }
 return new Response('Not found',{status:404});
}};
