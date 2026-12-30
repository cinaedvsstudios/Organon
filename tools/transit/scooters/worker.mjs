// Reusable city-wide GBFS adapter. No user coordinates or rider sessions are sent upstream.
// Static assets are injected as separate modules by the deployment wrapper.
import { HTML, CSS, JS } from './assets.mjs';
const DAY=900000, CITY={berlin:{dott:'berlin',providers:['dott','voi','bolt','lime']},cologne:{dott:'cologne',providers:['dott','voi','bolt','lime','ridemovi','ryde']},hamburg:{providers:['dott','voi','bolt','lime']}};
const DOTT='https://gbfs.api.ridedott.com/public/v2';
const NRW='https://www.mobilitaetsdaten.nrw/api/systemadapter-gbfs-provider/feed/v3.0';
const TOKEN='https://www.mobilitaetsdaten.nrw/keycloak/realms/mobidrom/protocol/openid-connect/token';
const NRW_FEEDS={voi:NRW+'/voi-nrw/source-voi-koeln',bolt:NRW+'/bolt-koeln-bonn/source-bolt-koeln-bonn'};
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
 if(!Number.isFinite(updated)||updated>now+300000||now-updated>DAY)return {provider,state:'stale',updated:Number.isFinite(updated)?updated:null,vehicles:[]};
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
async function fetchFeed(base,provider,headers={}){
 const files=provider==='dott'?['free_bike_status','vehicle_types','system_pricing_plans']:['vehicle_status','vehicle_types','system_pricing_plans'];
 const [status,types,plans]=await Promise.all(files.map((file,i)=>requestJson(base+'/'+file+'.json',{headers}).catch(e=>{if(i===2)return null;throw e;})));
 return normalize({provider,status,types,plans});
}
async function token(env){
 if(!env.MOBIDROM_CLIENT_SECRET)throw Error('NRW credentials not configured');
 const p=await requestJson(TOKEN,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',client_id:'gbfs-api',client_secret:env.MOBIDROM_CLIENT_SECRET})});
 if(!p.access_token)throw Error('No OAuth token');return p.access_token;
}
function json(data,status=200,extra={}){return new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...extra}});}
async function cachedProvider(request,ctx,provider,city,ttl,load){
 const key=new Request(new URL('/__internal-cache/'+city+'/'+provider,request.url).href);
 const cache=caches.default;
 try{
  const hit=await cache.match(key);if(hit){const r=await hit.json();if(r.state!=='live'||Date.now()-r.updated<=DAY)return r;}
 }catch{}
 try{
  const result=await load();
  const response=json(result,200,{'cache-control':'public, max-age='+ttl});
  ctx.waitUntil(cache.put(key,response).catch(()=>{}));return result;
 }catch(e){const result={provider,state:'error',updated:null,vehicles:[],message:String(e.message||'Unavailable').slice(0,100)};ctx.waitUntil(cache.put(key,json(result,200,{'cache-control':'public, max-age=60'})).catch(()=>{}));return result;}
}
async function cityData(request,env,ctx,city){
 const spec=CITY[city],jobs=[];
 if(spec.dott)jobs.push(cachedProvider(request,ctx,'dott',city,240,()=>fetchFeed(DOTT+'/'+spec.dott,'dott')));
 // Only fetch the official Cologne feeds; no unauthorised rider APIs.
 if(city==='cologne'){
  // One lazily requested token shared within this request if both provider caches miss.
  let t;const bearer=async()=>({authorization:'Bearer '+await (t??=token(env))});
  jobs.push(...['voi','bolt'].map(provider=>cachedProvider(request,ctx,provider,city,provider==='bolt'?300:60,async()=>fetchFeed(NRW_FEEDS[provider],provider,await bearer()))));
 }
 const results=await Promise.all(jobs);
 const providers=spec.providers.map(provider=>{const r=results.find(x=>x.provider===provider);if(!r)return {provider,state:'pending',updated:null,count:0};const {vehicles,...meta}=r;return {...meta,count:vehicles.length};});
 return {city,providers,vehicles:results.flatMap(r=>r.state==='live'?r.vehicles:[]),fetchedAt:Date.now()};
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
