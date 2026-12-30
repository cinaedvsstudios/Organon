import assert from 'node:assert/strict';
import {localRanks,priceEstimate,distanceMeters,stabilizeGPS} from './scooters.mjs';
import {normalize,tariffFor} from './worker.mjs';
const selected={id:'a',provider:'dott',lat:50.9,lon:6.95,tariff:{currency:'EUR',unlock:0,perMinute:.2}};
const vehicle=(i,perMinute)=>({...selected,id:String(i),provider:'dott',lat:50.9+i*.00001,tariff:perMinute===null?null:{currency:'EUR',unlock:0,perMinute}});
for(const [prices,want] of [[[.2],[1]],[[.2,.3],[1,5]],[[.2,.3,.4],[1,3,5]],[[.2,.3,.4,.5],[1,2,4,5]],[[.1,.2,.3,.4,.5],[1,2,3,4,5]],[[.2,.2,.3],[1,1,5]],[[.2,.3,null],[1,5,null]]]){
 assert.deepEqual(localRanks(prices.map((p,i)=>vehicle(i,p)),selected,100,10).map(p=>p.coins),want);
}
assert.equal(localRanks([vehicle(0,.2),{...vehicle(1,.1),lat:51}],selected,100,10).length,1);
assert.equal(priceEstimate({currency:'EUR',unlock:.49,perMinute:.26},10),309);
assert.equal(priceEstimate(null,10),null);
assert.ok(distanceMeters([50.9,6.95],[50.9009,6.95])>90);
const now=Date.now(),status={last_updated:now/1000,data:{bikes:[{bike_id:'s',lat:50.9,lon:6.95,vehicle_type_id:'s',is_reserved:false,is_disabled:false,pricing_plan_id:'p',current_fuel_percent:.5},{bike_id:'b',lat:50.9,lon:6.95,vehicle_type_id:'b',is_reserved:false,is_disabled:false},{bike_id:'r',lat:50.9,lon:6.95,vehicle_type_id:'s',is_reserved:true,is_disabled:false}]}};
const types={data:{vehicle_types:[{vehicle_type_id:'s',form_factor:'scooter',propulsion_type:'electric'},{vehicle_type_id:'b',form_factor:'bicycle',propulsion_type:'electric_assist'}]}},plans={data:{plans:[{plan_id:'p',currency:'EUR',price:0,per_min_pricing:[{start:1,rate:.3,interval:1}]}]}};
const r=normalize({provider:'dott',status,types,plans,now});assert.equal(r.vehicles.length,1);assert.equal(r.vehicles[0].battery,50);assert.equal(r.vehicles[0].tariff.perMinute,.3);
assert.equal(normalize({provider:'dott',status:{...status,last_updated:(now-86400000)/1000},types,plans,now}).state,'stale');
assert.equal(tariffFor({...plans.data.plans[0],surge_pricing:true}),null);
console.log('PASS: coin ranking 1–5, duplicate prices, unknown tariff, geographical radius, cent rounding, scooter/availability filtering, stale feeds and surge exclusion.');
const {firstFreshSource}=await import('./worker.mjs');
const live={provider:'dott',state:'live',updated:now,vehicles:[selected]};
let calls=[];
const candidate=(name,value)=>({name,load:async()=>{calls.push(name);if(value instanceof Error)throw value;return value;}});
let failover=await firstFreshSource('dott',[candidate('official',new Error('HTTP 503')),candidate('regional',{...live,state:'stale',updated:now-86400000}),candidate('approved aggregate',live)],()=>now);
assert.equal(failover.source,'approved aggregate');assert.deepEqual(calls,['official','regional','approved aggregate']);assert.equal(failover.vehicles.length,1);
calls=[];failover=await firstFreshSource('dott',[candidate('official',{...live,vehicles:[]}),candidate('regional',live)],()=>now);assert.equal(failover.source,'official');assert.equal(failover.vehicles.length,0);assert.deepEqual(calls,['official']);
assert.equal((await firstFreshSource('dott',[candidate('stale',{...live,updated:now-86400000})],()=>now)).state,'stale');
assert.equal((await firstFreshSource('dott',[],()=>now)).state,'pending');
console.log('PASS: ordered provider fallback, fresh empty data, stale rejection, unconfigured provider status.');
const {normalizeTransitous}=await import('./worker.mjs');
const sample={id:'a',providerId:'de-DottBerlin',lat:52.52,lon:13.405,formFactor:'SCOOTER_STANDING',propulsionType:'ELECTRIC',isReserved:false,isDisabled:false};
const alt=normalizeTransitous({vehicles:[sample,{...sample,id:'b',isReserved:true},{...sample,id:'c',formFactor:'BICYCLE'},{...sample,id:'d',lat:50.9},{...sample,id:'e',providerId:'other'},sample]},now);
assert.equal(alt.state,'unverified');assert.equal(alt.vehicles.length,1);assert.equal(alt.vehicles[0].sourceUpdated,null);assert.equal(alt.vehicles[0].retrievedAt,now);assert.equal(alt.vehicles[0].tariff,null);assert.equal(alt.vehicles[0].unverified,true);
console.log('PASS: manual Transitous fallback excludes other cities, providers, bicycles, reservations and duplicates; timestamps and prices remain unverified.');
const coords=(lat,accuracy=8)=>({latitude:lat,longitude:6.95,accuracy});
const fix=stabilizeGPS(null,coords(50.9));
assert.equal(stabilizeGPS(fix,coords(50.90002)),fix); // ~2 m stationary noise
assert.equal(stabilizeGPS(fix,coords(50.901,90)),fix); // low-quality jump
assert.notEqual(stabilizeGPS(fix,coords(50.90012)),fix); // real movement
assert.equal(stabilizeGPS(fix,coords(NaN)),fix);
console.log('PASS: GPS noise suppression, poor-fix rejection, meaningful movement, invalid coordinates.');
