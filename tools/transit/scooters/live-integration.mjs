// Apply to the deployed Transit Worker, not the older standalone index.html.
// Scooter UI is bundled on the Transit origin; provider API stays on its existing Worker.
export function integrateTransit(source, testHtml, css, moduleSource) {
  function replaceOnce(s, from, to) {
    if (s.split(from).length !== 2) throw Error('Expected exactly one occurrence: ' + from.slice(0,100));
    return s.replace(from, () => to);
  }
  const embedded = source.match(/^const HTML=("(?:\\.|[^"\\])*");/);
  if (!embedded) throw Error('Transit HTML not found');
  let html = JSON.parse(embedded[1]);
  if (html.includes('id="board-mode-scooters"')) throw Error('Scooter button already installed');
  const gps = '<button id="board-mode-gps" type="button" aria-pressed="false">⌖ GPS</button>';
  html = replaceOnce(html, gps, '<button id="board-mode-scooters" type="button" title="Nearby scooters and bikes" aria-label="Nearby scooters and bikes" aria-haspopup="dialog">🚲</button>'+gps);
  html = replaceOnce(html, '</head>', '<style>.board-view-switch #board-mode-scooters{flex:0 0 42px;min-width:42px;padding:4px 5px;font-size:18px;line-height:1;background:#292a24;border-color:#55564a}#scooter-dialog{position:fixed;inset:0;margin:0;padding:0;width:100%;height:100%;height:100dvh;max-width:none;max-height:none;border:0;background:#181919;overflow:hidden;z-index:99999}#scooter-dialog::backdrop{background:#181919}#scooter-dialog iframe{display:block;width:100%;height:100%;border:0}</style></head>');
  const overlay = `<dialog id="scooter-dialog" aria-label="Nearby scooters and bikes"></dialog><script>
  (()=>{
    const button=document.getElementById('board-mode-scooters'),dialog=document.getElementById('scooter-dialog');
    let frame=null;
    button.addEventListener('click',()=>{
      if(dialog.open)return;
      const city=document.getElementById('city-select').value;
      const u=new URL('/scooters/',location.origin);
      if(['berlin','cologne','hamburg'].includes(city))u.searchParams.set('city',city);
      frame=document.createElement('iframe');frame.title='Nearby scooters and bikes';frame.allow='geolocation';frame.src=u.href;
      dialog.append(frame);
      try{dialog.showModal();}catch(e){dialog.replaceChildren();frame=null;location.href=u.href;}
    });
    dialog.addEventListener('close',()=>{dialog.replaceChildren();frame=null;button.focus({preventScroll:true});});
    window.addEventListener('message',e=>{if(e.origin===location.origin&&frame&&e.source===frame.contentWindow&&e.data==='organon-scooters-close')dialog.close();});
  })();
  </script>`;
  html=replaceOnce(html,'</body>',overlay+'</body>');
  source=replaceOnce(source,embedded[0],'const HTML='+JSON.stringify(html)+';');
  let js=replaceOnce(moduleSource,"testMode=false,initialCity='cologne',leaflet=globalThis.L","testMode=false,initialCity='cologne',preferInitialCity=false,autoLocate=false,onClose=null,leaflet=globalThis.L");
  js=replaceOnce(js,'if(CITIES[p.city])city=p.city;','if(!preferInitialCity&&CITIES[p.city])city=p.city;');
  js=replaceOnce(js,"brand.append(title);if(testMode)","brand.append(title);if(onClose){const back=btn('✕','Back to Transit','sc-return');back.onclick=onClose;brand.append(back);}if(testMode)");
  js=replaceOnce(js, ' load();\n return {destroy()', ' load();if(autoLocate)locate();\n return {destroy()');
  css+='\n.scooter-root .sc-return{margin-left:auto;min-width:42px;padding:4px 10px;font-size:20px;line-height:1;flex-shrink:0}.sc-brand h1{min-width:0;white-space:normal}';
  const page=replaceOnce(testHtml,"mountScooters(document.getElementById('scooter-root'), {apiBase:'./api/scooters',testMode:true});",`const city=new URL(location.href).searchParams.get('city');const valid=['berlin','cologne','hamburg'].includes(city);const close=()=>{if(parent!==window)parent.postMessage('organon-scooters-close',location.origin);else location.href='/';};mountScooters(document.getElementById('scooter-root'), {apiBase:'https://organon-scooters-test.cinaedvsstudios.workers.dev/api/scooters',testMode:false,initialCity:valid?city:'berlin',preferInitialCity:valid,autoLocate:true,onClose:close});`);
  const assets={'/scooters/':{body:page,type:'text/html'},'/scooters/scooters.css':{body:css,type:'text/css'},'/scooters/scooters.mjs':{body:js,type:'application/javascript'}};
  const exportMarker='export default {async fetch(request){const path=new URL(request.url).pathname;';
  return replaceOnce(source,exportMarker,'const SCOOTER_ASSETS='+JSON.stringify(assets)+';\n'+exportMarker+'if(Object.hasOwn(SCOOTER_ASSETS,path)){const a=SCOOTER_ASSETS[path];return new Response(a.body,{headers:{"content-type":a.type+"; charset=utf-8","cache-control":"no-cache","x-robots-tag":"noindex"}});}if(path==="/scooters")return Response.redirect(new URL("/scooters/"+new URL(request.url).search,request.url),302);');
}
