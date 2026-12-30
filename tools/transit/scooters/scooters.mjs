export const PROVIDERS={
 dott:{name:'Dott',color:'#00a7e1',website:'https://ridedott.com/',android:'https://play.google.com/store/apps/details?id=com.ridedott.rider'},
 voi:{name:'Voi',color:'#f56e65',website:'https://www.voi.com/',android:'https://play.google.com/store/apps/details?id=io.voiapp.voi'},
 bolt:{name:'Bolt',color:'#34d186',website:'https://bolt.eu/',android:'https://play.google.com/store/apps/details?id=ee.mtakso.client'},
 lime:{name:'Lime',color:'#00dd00',website:'https://www.li.me/',android:'https://play.google.com/store/apps/details?id=com.limebike'},
 ridemovi:{name:'RideMovi',color:'#ff6b00',website:'https://www.ridemovi.com/',android:'https://play.google.com/store/apps/details?id=com.ridemovi.app'},
 ryde:{name:'Ryde',color:'#4dcb1f',website:'https://www.ryde-technology.com/'}
};
export const CITIES={berlin:{name:'Berlin',center:[52.5200,13.4050]},cologne:{name:'Cologne',center:[50.9375,6.9603]},hamburg:{name:'Hamburg',center:[53.5511,9.9937]}};
export function distanceMeters(a,b){const rad=Math.PI/180;const dlat=(b[0]-a[0])*rad,dlon=(b[1]-a[1])*rad;const h=Math.sin(dlat/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin(dlon/2)**2;return 6371000*2*Math.atan2(Math.sqrt(h),Math.sqrt(Math.max(0,1-h)));}
// Stationary GPS samples wander within their reported accuracy. Keep the last
// accepted position until the shift is meaningful, rather than snapping to noise.
export function stabilizeGPS(previous,coords){
 const next=[coords?.latitude,coords?.longitude],accuracy=coords?.accuracy;
 if(!next.every(Number.isFinite)||Math.abs(next[0])>90||Math.abs(next[1])>180||!Number.isFinite(accuracy)||accuracy<0)return previous;
 const fix={position:next,accuracy};if(!previous)return fix;
 if(accuracy>Math.max(50,previous.accuracy*2))return previous;
 const movement=distanceMeters(previous.position,next),deadband=Math.max(6,Math.min(20,Math.max(accuracy,previous.accuracy)*.6));
 return movement>=deadband||accuracy<previous.accuracy*.55?fix:previous;
}
export function priceEstimate(tariff,minutes){
 if(!tariff||!Number.isFinite(tariff.unlock)||!Number.isFinite(tariff.perMinute)||tariff.currency!=='EUR'||!Number.isFinite(minutes)||minutes<=0)return null;
 return Math.round((tariff.unlock+minutes*tariff.perMinute)*100);
}
export function localRanks(vehicles,selected,radius,minutes){
 const near=vehicles.filter(v=>distanceMeters([selected.lat,selected.lon],[v.lat,v.lon])<=radius);
 const prices=[...new Set(near.map(v=>priceEstimate(v.tariff,minutes)).filter(v=>v!==null))].sort((a,b)=>a-b);
 const scores=new Map(prices.map((p,i)=>[p,prices.length===1?1:Math.round(1+4*i/(prices.length-1))]));
 return near.map(v=>{const cents=priceEstimate(v.tariff,minutes);return {vehicle:v,cents,coins:cents===null?null:scores.get(cents),distance:distanceMeters([selected.lat,selected.lon],[v.lat,v.lon])};}).sort((a,b)=>(a.cents??Infinity)-(b.cents??Infinity)||a.distance-b.distance);
}
const fmt=cents=>cents===null?'Price unavailable':new Intl.NumberFormat('en-DE',{style:'currency',currency:'EUR'}).format(cents/100);
const dist=m=>m<1000?Math.round(m)+' m':(m/1000).toFixed(1)+' km';
const time=t=>new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',hour:'2-digit',minute:'2-digit'}).format(new Date(t));
const coin=n=>n===null?'—':'🪙'.repeat(n);
const el=(tag,cls,txt)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(txt!==undefined)a.textContent=txt;return a;};
const btn=(txt,label,cls='')=>{const b=el('button',cls,txt);b.type='button';if(label)b.setAttribute('aria-label',label);return b;};
const select=(options,label,value)=>{const s=el('select');s.setAttribute('aria-label',label);for(const [v,t] of options){const o=el('option','',t);o.value=v;s.append(o);}s.value=value;return s;};
const link=(text,url)=>{const a=el('a','sc-button',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;};
function safeHttps(u){try{const p=new URL(u);return p.protocol==='https:'?p.href:null;}catch{return null;}}
function demoVehicles(city){
 const [lat,lon]=CITIES[city].center,prices=[{unlock:.49,perMinute:.19},{unlock:.5,perMinute:.22},{unlock:1,perMinute:.19},{unlock:1,perMinute:.25},{unlock:1,perMinute:.29}];
 return ['voi','bolt','dott','ridemovi','lime'].map((provider,i)=>({id:'demo-'+provider,provider,lat:lat+[0,.00022,-.00015,.00031,-.00027][i],lon:lon+[.0001,-.0003,.00027,.00025,-.00026][i],kind:'scooter',battery:65+i*5,range:14000+i*1500,tariff:{...prices[i],currency:'EUR'},demo:true}));
}
export function mountScooters(root,{apiBase='./api/scooters',testMode=false,initialCity='cologne',leaflet=globalThis.L}={}){
 if(!root)throw Error('Missing scooter root');
 if(!leaflet){root.textContent='Map library could not load. Check your connection and reload.';return {destroy(){}};}
 root.classList.add('scooter-root');
 let city=CITIES[initialCity]?initialCity:'cologne',radius=500,compareRadius=100,minutes=10,vehicles=[],statuses=[],selection=null,demo=false,position=null,gpsFix=null,gpsFollow=false,watch=null,busy=false,seq=0,controller=null,disposed=false,settingsOpen=false,lastGood=null,lastError=null,activeProviders=new Set(Object.keys(PROVIDERS)),markerGroup,positionGroup,scanRing=null,locationMarker=null,rangeLayers=[],rangeAnchor=null;
 try{const p=JSON.parse(localStorage.getItem('organon-transit-scooter-prefs-v1'));if(p){if(CITIES[p.city])city=p.city;if([250,500,1000,2000].includes(p.radius))radius=p.radius;if([50,100,200,500].includes(p.compareRadius))compareRadius=p.compareRadius;if([5,10,15,20,30].includes(p.minutes))minutes=p.minutes;}}catch{}
 const save=()=>{try{localStorage.setItem('organon-transit-scooter-prefs-v1',JSON.stringify({city,radius,compareRadius,minutes}));}catch{}};
 const header=el('header','sc-header'),brand=el('div','sc-brand'),title=el('h1','','🛴 Organon Scooters');
 brand.append(title);if(testMode)brand.append(el('span','sc-test','TEST PAGE'));header.append(brand);
 const row=el('div','sc-row'),citySelect=select(Object.entries(CITIES).map(([v,c])=>[v,c.name]),'City',city),gps=btn('📍 GPS','Find my location','sc-gps'),refresh=btn('↻','Refresh scooters','sc-refresh'),settings=btn('⚙','Settings','sc-settings');
 row.append(citySelect,gps,refresh,settings);header.append(row);
 const panel=el('div','sc-settings-panel');panel.hidden=true;const makeSetting=(label,opts,val)=>{const l=el('label','',label),s=select(opts,label,val);l.append(s);panel.append(l);return s;};
 const radiusSelect=makeSetting('Map radius',[[250,'250 m'],[500,'500 m'],[1000,'1 km'],[2000,'2 km']],radius),compareSelect=makeSetting('Price radius',[[50,'50 m'],[100,'100 m'],[200,'200 m'],[500,'500 m']],compareRadius),minuteSelect=makeSetting('Ride estimate',[[5,'5 min'],[10,'10 min'],[15,'15 min'],[20,'20 min'],[30,'30 min']],minutes);
 let demoBtn;if(testMode){demoBtn=btn('🧪 Try demo','Toggle fictional demo data','sc-demo');panel.append(demoBtn);}header.append(panel);
 const filters=el('div','sc-filters'),status=el('div','sc-status');status.setAttribute('role','status');header.append(filters,status);
 const mapWrap=el('div','sc-map-wrap'),mapNode=el('div','sc-map'),mapMsg=el('div','sc-map-message'),note=el('div','sc-map-note'),recenter=btn('⌖','Recenter to my location','sc-recenter');mapWrap.append(mapNode,mapMsg,note,recenter);
 const sheet=el('section','sc-sheet'),footer=el('footer','sc-footer');sheet.hidden=true;
 const credits=el('span','','Dott • NRW.Mobidrom (Voi, Bolt) · CC BY / BY-SA'),info=el('a','','Data sources');info.href='https://www.mobilitaetsdaten.nrw/api/ckan/en/dataset/e-scooter-sharing-nrw';info.target='_blank';info.rel='noopener';const altCredits=el('a','','Transitous sources');altCredits.href='https://transitous.org/sources/';altCredits.target='_blank';altCredits.rel='noopener';footer.append(credits,info,altCredits);
 root.replaceChildren(header,mapWrap,sheet,footer);
 const map=leaflet.map(mapNode,{zoomControl:false,attributionControl:true,minZoom:11,maxZoom:19,preferCanvas:true}).setView(CITIES[city].center,16);
 leaflet.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
 leaflet.control.zoom({position:'topright'}).addTo(map);
 markerGroup=leaflet.layerGroup().addTo(map);positionGroup=leaflet.layerGroup().addTo(map);
 // The distance rings sit below vehicle markers; the GPS reticle stays above them.
 map.createPane('scDistanceRings').style.zIndex='350';
 const locationPane=map.createPane('scLocation');locationPane.style.zIndex='640';locationPane.style.pointerEvents='none';
 function renderGPS(){
  if(!position)return; // No reticle at a guessed map centre before GPS is granted.
  if(!locationMarker){
   for(const meters of [250,100]){
    const circle=leaflet.circle(position,{pane:'scDistanceRings',radius:meters,color:'#007da7',weight:meters===100?1.8:1.4,opacity:.65,fillColor:'#007da7',fillOpacity:meters===100?.055:.025,interactive:false}).addTo(positionGroup);
    const label=leaflet.marker(position,{pane:'scLocation',interactive:false,keyboard:false,icon:leaflet.divIcon({className:'sc-distance-label',html:meters+' m',iconSize:[44,18],iconAnchor:[22,9]})});
    rangeLayers.push({meters,circle,label});
   }
   locationMarker=leaflet.marker(position,{pane:'scLocation',interactive:false,keyboard:false,icon:leaflet.divIcon({className:'sc-location-icon sc-location-gps',html:'<span class="sc-crosshair"><i></i></span>',iconSize:[36,36],iconAnchor:[18,18]})}).addTo(positionGroup);
  }
  // Update existing Leaflet layers; refreshes must not remove/recreate the GPS marker.
  if(rangeAnchor!==position){locationMarker.setLatLng(position);for(const {meters,circle,label} of rangeLayers){circle.setLatLng(position);label.setLatLng([position[0]+meters/6371000*180/Math.PI,position[1]]);}rangeAnchor=position;}
  for(const {label} of rangeLayers){if(map.getZoom()>=15&&!positionGroup.hasLayer(label))positionGroup.addLayer(label);else if(map.getZoom()<15&&positionGroup.hasLayer(label))positionGroup.removeLayer(label);}
 }
 function centerGPS(zoom=map.getZoom()){if(position){gpsFollow=true;const c=map.getCenter();if(zoom!==map.getZoom()||distanceMeters([c.lat,c.lng],position)>.4)map.setView(position,zoom,{animate:false});renderGPS();}}
 function resizeMap(){map.invalidateSize({pan:false});if(gpsFollow&&position)centerGPS();}
 function eligibleProviders(){return demo?['dott','voi','bolt','lime','ridemovi']:city==='cologne'?['dott','voi','bolt','lime','ridemovi','ryde']:['dott','voi','bolt','lime'];}
 function inArea(v){const c=map.getCenter();return distanceMeters([c.lat,c.lng],[v.lat,v.lon])<=radius;}
 function available(){return vehicles.filter(v=>demo||(v.unverified?Number.isFinite(v.retrievedAt)&&Date.now()-v.retrievedAt<=120000:Number.isFinite(v.sourceUpdated)&&Date.now()-v.sourceUpdated<=900000));}
 function renderFilters(){
  filters.replaceChildren();
  const valid=available();
  for(const id of eligibleProviders()){
   const p=PROVIDERS[id],count=valid.filter(v=>v.provider===id&&inArea(v)).length,s=statuses.find(x=>x.provider===id),b=btn('',p.name+' filter');
   b.setAttribute('aria-pressed',String(activeProviders.has(id)));b.classList.toggle('sc-chip-pending',!demo&&s?.state!=='live');b.style.setProperty('--provider',p.color);
   const dot=el('span','sc-dot');dot.style.setProperty('--provider',p.color);
   b.append(dot,el('span','',p.name+(s?.state==='pending'&&!demo?' · pending':s?.state==='stale'&&!demo?' · stale':s?.state==='error'&&!demo?' · error':!demo&&s?.state==='unverified'?' '+count+' · age unknown':!demo&&s?.cached?' '+count+' · cached':' '+count)));
   b.onclick=()=>{activeProviders.has(id)?activeProviders.delete(id):activeProviders.add(id);renderMap();};filters.append(b);
  }
 }
 function renderMap(){
  const valid=available(),data=valid.filter(v=>activeProviders.has(v.provider)&&inArea(v));markerGroup.clearLayers();
  for(const v of data){
   const colour=PROVIDERS[v.provider]?.color||'#aaa',selected=selection?.id===v.id&&selection?.provider===v.provider;
   const pin=leaflet.divIcon({className:'sc-marker',html:'<span class="sc-pin'+(selected?' selected':'')+(v.unverified?' sc-pin-unverified':'')+'" style="--provider:'+colour+'"><span class="sc-pin-glyph">🛴</span></span>',iconSize:[36,36],iconAnchor:[18,18]});
   leaflet.marker([v.lat,v.lon],{icon:pin,title:PROVIDERS[v.provider]?.name||v.provider,alt:'Select '+(PROVIDERS[v.provider]?.name||v.provider)+' scooter',riseOnHover:true}).on('click',()=>choose(v)).addTo(markerGroup);
  }
  renderGPS();const c=map.getCenter();
  if(radius!==250||!position||!gpsFollow){if(!scanRing)scanRing=leaflet.circle([c.lat,c.lng],{pane:'scDistanceRings',radius,color:'#ac895d',weight:1,dashArray:'5 8',opacity:.28,fill:false,interactive:false}).addTo(map);else{scanRing.setLatLng(c);scanRing.setRadius(radius);}}
  else if(scanRing){scanRing.remove();scanRing=null;}
  note.textContent=(position?(map.getBounds().contains(position)?'GPS location':'GPS off screen'):'Tap GPS for your location')+' · '+dist(radius)+' search · '+data.length+' shown'+(data.some(v=>v.unverified)?' · dashed pins: age unknown':'');
  mapMsg.hidden=data.length>0;
  if(!data.length)mapMsg.textContent=busy?'Loading scooters…':demo?'Move to the city centre to see demo scooters':valid.length?'No matching scooters in this area. Drag the map or increase radius.':city==='hamburg'?'No verified Hamburg feeds yet.':'No fresh scooter data. Try refresh.';
  renderFilters();
 }
 function choose(v){selection=v;renderMap();renderSheet();}
 function renderSheet(){
  if(!selection){sheet.hidden=true;sheet.replaceChildren();resizeMap();return;}
  const v=selection,p=PROVIDERS[v.provider];const rows=localRanks(available(),v,compareRadius,minutes),mine=rows.find(x=>x.vehicle.id===v.id&&x.vehicle.provider===v.provider),cents=mine?.cents??null;
  sheet.hidden=false;sheet.replaceChildren();
  const head=el('div','sc-sheet-top'),name=el('div','sc-name'),dot=el('span','sc-dot');dot.style.setProperty('--provider',p.color);name.append(dot,el('h2','',p.name+' scooter'));const close=btn('×','Close scooter details','sc-close');close.onclick=()=>{selection=null;renderMap();renderSheet();};head.append(name,close);sheet.append(head);
  const price=el('div','sc-cost',fmt(cents));sheet.append(price,el('div','sc-caption',cents===null?'No verified tariff for this vehicle':coin(mine.coins)+' · estimated '+minutes+' min ride'+(demo?' · DEMO':'') ));
  const details=el('div','sc-detail');if(v.tariff)details.append(el('span','',fmt(Math.round(v.tariff.unlock*100))+' unlock'),el('span','',fmt(Math.round(v.tariff.perMinute*100))+'/min'));
  if(Number.isFinite(v.battery))details.append(el('span','','🔋 '+Math.round(v.battery)+'%'));if(Number.isFinite(v.range))details.append(el('span','','Range '+dist(v.range)));if(position)details.append(el('span','','📍 '+dist(distanceMeters(position,[v.lat,v.lon]))+' straight-line'));sheet.append(details);
  if(!demo){
   const actions=el('div','sc-actions');const mobile=safeHttps(v.rentalAndroid)||safeHttps(p.android)||p.website;actions.append(link('Open app ↗',mobile),link('Website ↗',p.website));if(p.android)actions.append(link('Install ↗',p.android));sheet.append(actions);
   if(v.unverified)sheet.append(el('div','sc-caption','Transitous · original update time not supplied. Location may be outdated; check the provider app.'));
   else if(v.sourceUpdated)sheet.append(el('div','sc-caption',(v.source||'Feed')+' · updated '+time(v.sourceUpdated)+(v.cached?' · last verified':'')+' · Actual price confirmed in provider app.'));
  }
  const comp=el('div','sc-comparison');comp.append(el('h3','','Compare within '+compareRadius+' m · '+minutes+' min'));
  const unique=new Map();for(const r of rows){const k=r.vehicle.provider+'|'+r.cents;if(!unique.has(k)||unique.get(k).distance>r.distance)unique.set(k,r);}
  for(const r of [...unique.values()].sort((a,b)=>(a.cents??Infinity)-(b.cents??Infinity)||a.distance-b.distance)){
   const pp=PROVIDERS[r.vehicle.provider],b=btn('','Select '+pp.name+' scooter','sc-comp-row'),color=el('span','sc-dot');color.style.setProperty('--provider',pp.color);
   const meta=el('span','sc-comp-meta');meta.append(el('strong','',pp.name+(r.vehicle.id===v.id?' · selected':'')),el('span','sc-caption',dist(r.distance)+' away · '+fmt(r.cents)));
   b.append(color,meta,el('span','sc-coins',coin(r.coins)));b.onclick=()=>{gpsFollow=false;choose(r.vehicle);map.panTo([r.vehicle.lat,r.vehicle.lon]);};comp.append(b);
  }
  comp.append(el('div','sc-caption',rows.length+' reported scooters in comparison area · same prices share ratings. Unknown prices are excluded from ranking.'));sheet.append(comp);
  resizeMap();
 }
 function renderStatus(){
  if(demo){status.textContent='DEMO — fictional scooter locations and prices. No rentals.';status.dataset.error='true';return;}
  status.dataset.error=String(!!lastError);
  const live=statuses.filter(s=>s.state==='live').length,pending=statuses.filter(s=>s.state==='pending').length,unverified=statuses.filter(s=>s.state==='unverified').length;
  status.textContent=busy?'Refreshing…':lastError?lastError:(live?live+' live provider'+(live===1?'':'s')+' · updated '+time(lastGood||Date.now()):'No verified live providers')+(unverified?' · Transitous: age unknown':'')+' · '+pending+' pending'+(!live&&!unverified&&city==='berlin'?' · ↻ tries alternate':'');
 }
 async function load(manual=false){
  const current=++seq;controller?.abort();controller=new AbortController();busy=true;renderStatus();renderMap();
  try{
   if(demo){vehicles=demoVehicles(city);statuses=[];lastGood=Date.now();lastError=null;return;}
   const u=new URL(apiBase,document.baseURI);u.searchParams.set('city',city);if(manual===true&&city==='berlin')u.searchParams.set('alternate','1');const res=await fetch(u,{signal:controller.signal,cache:'no-store'});if(!res.ok)throw Error('HTTP '+res.status);
   const payload=await res.json();if(current!==seq||disposed)return;if(!Array.isArray(payload.vehicles)||!Array.isArray(payload.providers))throw Error('Unexpected scooter response');
   const oldFallback=available().filter(v=>v.unverified),oldStatus=statuses.find(s=>s.state==='unverified');
   vehicles=payload.vehicles.filter(v=>PROVIDERS[v.provider]&&v.kind==='scooter'&&Number.isFinite(v.lat)&&Number.isFinite(v.lon));statuses=payload.providers;
   if(oldFallback.length&&oldStatus&&!statuses.some(s=>s.provider===oldStatus.provider&&['live','unverified'].includes(s.state))){vehicles.push(...oldFallback);statuses=statuses.map(s=>s.provider===oldStatus.provider?oldStatus:s);}
   lastGood=Date.now();lastError=null;
  }catch(e){if(current!==seq||disposed)return;if(e.name!=='AbortError'){vehicles=available();lastError=vehicles.length?'Refresh unavailable · showing retained scooter reports':'Unable to refresh scooter feeds. Tap ↻ to retry.';}}
  finally{if(current===seq&&!disposed){busy=false;if(selection)selection=available().find(v=>v.id===selection.id&&v.provider===selection.provider)||null;renderStatus();renderMap();renderSheet();}}
 }
 function changeCity(next){if(!CITIES[next])return;gpsFollow=false;city=next;citySelect.value=city;vehicles=[];statuses=[];selection=null;lastError=null;map.setView(CITIES[city].center,16);save();renderSheet();load();}
 function locate(){if(!navigator.geolocation){status.textContent='GPS is unavailable in this browser.';return;}gps.disabled=true;if(watch!==null)navigator.geolocation.clearWatch(watch);
  let first=true;watch=navigator.geolocation.watchPosition(pos=>{const accepted=stabilizeGPS(gpsFix,pos.coords);if(!accepted)return;const changed=accepted!==gpsFix;gpsFix=accepted;position=accepted.position;gps.disabled=false;gps.setAttribute('aria-pressed','true');if(first){first=false;const nearest=Object.entries(CITIES).sort((a,b)=>distanceMeters(position,a[1].center)-distanceMeters(position,b[1].center))[0];if(distanceMeters(position,nearest[1].center)<40000&&city!==nearest[0])changeCity(nearest[0]);centerGPS(17);}else if(changed&&gpsFollow)centerGPS();if(changed||!locationMarker){renderGPS();renderMap();if(selection)renderSheet();}},()=>{gps.disabled=false;status.textContent='GPS unavailable. Use the city menu or drag the map.';},{enableHighAccuracy:true,maximumAge:5000,timeout:12000});
 }
 citySelect.onchange=()=>changeCity(citySelect.value);gps.onclick=()=>position?centerGPS(17):locate();recenter.onclick=()=>position?centerGPS(17):locate();refresh.onclick=()=>load(true);settings.onclick=()=>{settingsOpen=!settingsOpen;panel.hidden=!settingsOpen;settings.setAttribute('aria-pressed',String(settingsOpen));requestAnimationFrame(resizeMap);};
 radiusSelect.onchange=()=>{radius=Number(radiusSelect.value);save();renderMap();};compareSelect.onchange=()=>{compareRadius=Number(compareSelect.value);save();renderSheet();};minuteSelect.onchange=()=>{minutes=Number(minuteSelect.value);save();renderSheet();};
 if(demoBtn)demoBtn.onclick=()=>{demo=!demo;demoBtn.textContent=demo?'🟢 Return to live':'🧪 Try demo';demoBtn.setAttribute('aria-pressed',String(demo));selection=null;vehicles=[];statuses=[];lastError=null;if(demo)map.setView(CITIES[city].center,17);load();};
 let renderTimer;map.on('dragstart',()=>{gpsFollow=false;});map.on('moveend',()=>{clearTimeout(renderTimer);renderTimer=setTimeout(renderMap,75);});
 const refreshTimer=setInterval(()=>{if(!document.hidden&&!busy&&!demo)load();},60000);
 const observer=typeof ResizeObserver==='function'?new ResizeObserver(resizeMap):null;observer?.observe(mapNode);
 load();
 return {destroy(){disposed=true;controller?.abort();clearInterval(refreshTimer);clearTimeout(renderTimer);observer?.disconnect();if(watch!==null)navigator.geolocation.clearWatch(watch);map.remove();root.replaceChildren();}};
}
