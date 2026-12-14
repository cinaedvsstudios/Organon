/** MotoriClip #88 real JPEG preview and decoded MP4 acceptance.
 * Run in existing browser QA environment; horizontal movement is a test only.
 * No preset selection, editor changes or new dependencies.
 */
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {createServer} from 'node:http';
import {existsSync,readFileSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,extname,sep} from 'node:path';
import {spawnSync} from 'node:child_process';
const root=process.cwd(),W=640,H=360,FPS=25,N=50;
const cases=[
 {name:'zoom-in',from:[1,0,0],to:[1.15,0,0]},
 {name:'zoom-out',from:[1.15,0,0],to:[1,0,0]},
 {name:'diagonal',from:[1.15,43,24],to:[1.15,-43,-24]},
 {name:'reverse-diagonal',from:[1.15,-43,-24],to:[1.15,43,24]},
 {name:'horizontal-test-only',from:[1.15,43,0],to:[1.15,-43,0]}
];
const total=cases.length*N;
const chrome=process.env.CHROME_BIN||['/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync);
assert.ok(chrome&&existsSync(chrome),'Existing Chromium QA executable required');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css'};
const temp=mkdtempSync(join(tmpdir(),'motoriclip-image-transform-'));
const server=createServer((req,res)=>{
 try{
  const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
  if(!path.startsWith(root+sep)){res.writeHead(403);res.end();return}
  const bytes=readFileSync(path);
  res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream','Cache-Control':'no-store'});
  res.end(bytes);
 }catch(e){if(!res.headersSent)res.writeHead(404);res.end()}
});
function run(bin,args){
 const r=spawnSync(bin,args,{encoding:null,timeout:120000,maxBuffer:32*1024*1024});
 if(r.error||r.signal||r.status!==0)throw Error(bin+' failed: '+String(r.stderr||r.error||r.signal).slice(-2000));
 return r.stdout;
}
function decodeRgb(file,index){
 const b=run('ffmpeg',['-hide_banner','-loglevel','error','-i',file,
 '-vf','select=eq(n\\,'+index+'),format=rgb24','-fps_mode','vfr','-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','pipe:1']);
 assert.equal(b.length,W*H*3,'Decoded frame size '+index);return b;
}
function mae(a,b){assert.equal(a.length,b.length);let sum=0;for(let i=0;i<a.length;i++)sum+=Math.abs(a[i]-b[i]);return sum/a.length}
let browser;
try{
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)});
 browser=await chromium.launch({executablePath:chrome,headless:true});
 const page=await browser.newPage({viewport:{width:1100,height:850}});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://127.0.0.1:'+server.address().port+'/tools/audio-timeline/tests/browser-harness.html');
 const result=await page.evaluate(async({W,H,FPS,N,cases})=>{
  const [{AdvancedMediaEngine},{AdvancedOfflineExporter},{upsertVisualKeyframe,visualParameterAt},
   {snapshotClip,applyClipData},{createRecoveryRecord,serializeRecoveryRecord,validateRecoveryRecord}]=await Promise.all([
    import('../js/advanced-media-engine-v0.24.js'),import('../js/advanced-offline-export.mjs'),
    import('../js/visual-clip-adjustments.mjs'),import('../js/project-history.mjs'),import('../js/project-recovery.mjs')
   ]);
  const need=(x,msg)=>{if(!x)throw Error(msg)};
  const source=document.createElement('canvas');source.width=1920;source.height=1080;
  const src=source.getContext('2d');
  // Opaque non-black asymmetric image; markers make zoom and direction observable.
  for(const [color,x,y] of [['#c45d47',0,0],['#49a6c7',960,0],['#65a765',0,540],['#e2b956',960,540]]){
   src.fillStyle=color;src.fillRect(x,y,960,540);
  }
  src.fillStyle='#f7e9be';src.fillRect(190,160,360,260);
  src.fillStyle='#973a91';src.fillRect(1360,710,260,190);
  for(let i=0;i<9;i++){src.fillStyle=i%2?'#f2edbd':'#de8147';src.fillRect(760+i*42,240,23,600)}
  const blob=await new Promise(ok=>source.toBlob(ok,'image/jpeg',.98));
  need(blob&&blob.type==='image/jpeg','Real JPEG generation failed');
  const file=new File([blob],'image-transform-1920x1080.jpg',{type:'image/jpeg'});
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  const mediaBin=document.createElement('div');document.body.append(canvas,mediaBin);
  const makeEngine=()=>new AdvancedMediaEngine({canvas,mediaBin,onTimeChange(){},onDurationChange(){},
   onPlaybackChange(){},onRenderError(e){throw e}});
  let engine=makeEngine();
  const tracks=[],seconds=N/FPS,props=['transform.scale','transform.x','transform.y'];
  const rgb=c=>{
   const rgba=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   const data=new Uint8Array(c.width*c.height*3);
   for(let i=0;i<data.length/3;i++){data[i*3]=rgba[i*4];data[i*3+1]=rgba[i*4+1];data[i*3+2]=rgba[i*4+2]}
   return data;
  };
  const error=(a,b)=>{need(a.length===b.length,'Raster dimensions differ');let sum=0;for(let i=0;i<a.length;i++)sum+=Math.abs(a[i]-b[i]);return sum/a.length};
  const b64=bytes=>{const parts=[];for(let i=0;i<bytes.length;i+=16384)parts.push(String.fromCharCode(...bytes.subarray(i,i+16384)));return btoa(parts.join(''))};
  const noBlack=(bytes,label)=>{for(let i=0;i<bytes.length;i+=3)need(Math.max(bytes[i],bytes[i+1],bytes[i+2])>30,label+' exposed black pixel '+i/3)};
  const oracle=(image,w,h,params)=>{
   const c=document.createElement('canvas');c.width=w;c.height=h;
   const ctx=c.getContext('2d'),[scale,x,y]=params;
   ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);
   ctx.drawImage(image,(w-w*scale)/2+x*w/W,(h-h*scale)/2+y*h/H,w*scale,h*scale);
   return rgb(c);
  };
  try{
   for(let i=0;i<cases.length;i++){
    const c=cases[i],track={id:'still-'+i,type:'background',order:1,laneId:'bg1',start:i*seconds,
     sourceOffset:0,sourceDuration:300,clipDuration:seconds,sourceFileId:'image-source',sourceName:file.name,
     visible:true,opacity:1,blendMode:'source-over',transform:{scale:1,x:0,y:0,rotation:0,opacity:1},
     adjustments:{},keyframes:{}};
    await engine.loadTrack(track,file);
    need(track.media.naturalWidth===1920&&track.media.naturalHeight===1080,'Actual decoded JPEG size');
    for(let k=0;k<props.length;k++){
     upsertVisualKeyframe(track,props[k],track.start,c.from[k]);
     upsertVisualKeyframe(track,props[k],track.start+seconds,c.to[k]);
     need(Math.abs(visualParameterAt(track,props[k],track.start+seconds)-c.to[k])<1e-8,'Exact stored endpoint '+c.name);
    }
    tracks.push(track);
   }
   engine.setTracks(tracks);
   const measurements=[],frames=[];
   async function sample(index,quality,keep=false){
    const t=index/FPS,i=Math.floor(index/N),local=(index-i*N)/N;
    const c=cases[i],track=engine.tracks[i],params=c.from.map((v,k)=>v+(c.to[k]-v)*local);
    engine.setPreviewQuality(quality);
    need(await engine.seek(t,{resume:false})!==false,'Seek failed '+index);
    const divisor={normal:1,fast:2,low:4}[quality];
    need(canvas.width===W/divisor&&canvas.height===H/divisor,'Preview size '+quality);
    const actual=rgb(canvas),expected=oracle(track.media,canvas.width,canvas.height,params);
    const difference=error(actual,expected);
    need(difference<1.5,'Raster geometry '+c.name+' '+quality+' '+index+' MAE '+difference);
    noBlack(actual,c.name+' '+quality+' '+index);
    if(keep)frames.push({index,name:c.name,rgb:b64(actual)});
    measurements.push({index,name:c.name,quality,mae:difference});
    return actual;
   }
   const indices=cases.flatMap((_,i)=>[i*N,i*N+N/2,i*N+N-1]);
   for(const index of indices)for(const quality of ['normal','fast','low'])await sample(index,quality,quality==='normal');
   for(const frame of [...frames].reverse()){
    const actual=await sample(frame.index,'normal');
    need(b64(actual)===frame.rgb,'Reverse seek changed raster '+frame.index);
   }
   // Existing history functions and recovery JSON, then new engine and real JPEG reload.
   const before=snapshotClip(tracks[2]);
   upsertVisualKeyframe(tracks[2],'transform.x',tracks[2].start+seconds/2,10);
   const after=snapshotClip(tracks[2]);
   applyClipData(tracks[2],before);
   need(JSON.stringify(tracks[2].keyframes)===JSON.stringify(before.keyframes),'Undo metadata');
   applyClipData(tracks[2],after);
   need(JSON.stringify(tracks[2].keyframes)===JSON.stringify(after.keyframes),'Redo metadata');
   applyClipData(tracks[2],before);
   const record=createRecoveryRecord({files:[{id:'image-source',name:file.name,kind:'background',file}],
    tracks,selectedTrackIds:[],canvasWidth:W,canvasHeight:H});
   const reopened=validateRecoveryRecord(JSON.parse(serializeRecoveryRecord(record)));
   engine.destroy();canvas.width=W;canvas.height=H;engine=makeEngine();
   const restored=[];
   for(const saved of reopened.tracks){
    const track={};applyClipData(track,saved);await engine.loadTrack(track,file);restored.push(track);
   }
   engine.setTracks(restored);
   for(const frame of frames){
    const actual=await sample(frame.index,'normal');
    need(b64(actual)===frame.rgb,'Reopened image differs '+frame.index);
   }
   engine.setPreviewQuality('low');
   let encoded=null;
   const exporter=new AdvancedOfflineExporter({engine,onProgress(){},onState(){},onDownload({blob,extension}){
    need(extension==='mp4','Wrong container');encoded=blob;
   }});
   need(await exporter.start({format:'mp4',fps:FPS,bitrateKbps:6000}),'Offline export failed');
   need(encoded&&encoded.size>0&&!exporter.busy,'No encoded MP4');
   need(engine.previewQuality==='low'&&canvas.width===W/4,'Export changed preview quality');
   return {frames,measurements,jpeg:b64(new Uint8Array(await blob.arrayBuffer())),mp4:b64(new Uint8Array(await encoded.arrayBuffer())),duration:engine.getTimelineDuration()};
  }finally{engine.destroy();canvas.remove();mediaBin.remove()}
 },{W,H,FPS,N,cases});
 assert.equal(result.duration,total/FPS);
 assert.equal(result.frames.length,15);
 assert.equal(result.measurements.length,75);
 const output=join(temp,'image-transform-parity.mp4');writeFileSync(output,Buffer.from(result.mp4,'base64'));
 const info=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_entries',
 'stream=codec_type,codec_name,width,height,nb_read_frames','-show_entries','format=duration','-of','json',output]).toString());
 const stream=info.streams.find(x=>x.codec_type==='video');
 assert.equal(stream.codec_name,'h264');assert.equal(Number(stream.width),W);assert.equal(Number(stream.height),H);
 assert.equal(Number(stream.nb_read_frames),total);
 assert.ok(Math.abs(Number(info.format.duration)-total/FPS)<.12);
 for(const frame of result.frames){
  const decoded=decodeRgb(output,frame.index);
  const difference=mae(Buffer.from(frame.rgb,'base64'),decoded);
  assert.ok(difference<16,frame.name+' decoded RGB MAE '+difference);
  console.log('[image transform decoded parity]',frame.name,frame.index,difference.toFixed(3));
 }
 assert.deepEqual(errors,[]);
 console.log('[image transform] PASS 5 motions, 75 raster checks, reverse seek, recovery reload, 250 decoded H264 frames');
 // Exercise the real editor, including inspector keyframes, actual timeline
 // edits, history buttons, downloaded portable JSON and a fresh browser context.
 const editorUrl='http://127.0.0.1:'+server.address().port+'/tools/audio-timeline/advanced.html';
 const uiErrors=[],media={name:'image-transform-1920x1080.jpg',mimeType:'image/jpeg',buffer:Buffer.from(result.jpeg,'base64')};
 async function openEditor(){
  const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true});
  const ui=await context.newPage();ui.on('pageerror',e=>uiErrors.push(String(e)));
  await ui.goto(editorUrl,{waitUntil:'domcontentloaded'});
  await ui.locator('#preview-quality').selectOption('normal');
  return {context,ui};
 }
 let {context,ui}=await openEditor();
 const clips=()=>ui.locator('.timeline-clip.background:not(.placeholder)');
 const seek=async time=>ui.evaluate(async t=>{
  const input=document.getElementById('preview-seek');
  if(t>Number(input.max)+.001)throw Error('Seek beyond fixture: '+t);
  input.value=String(t);input.dispatchEvent(new Event('input',{bubbles:true}));
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  return document.getElementById('advanced-canvas').toDataURL();
 },time);
 const save=async()=>{
  const pending=ui.waitForEvent('download',{timeout:20000});
  await ui.locator('#btn-save-project').click();
  const file=await pending,bytes=readFileSync(await file.path());
  return {name:file.suggestedFilename(),bytes,record:JSON.parse(bytes.toString())};
 };
 const edit=async(property,value)=>{
  const input=ui.locator('[data-visual-param="'+property+'"]');
  await input.fill(String(value));await input.dispatchEvent('input');
 };
 const key=(track,property)=>track.keyframes[property].map(frame=>({time:frame.time,value:frame.value}));
 await ui.locator('#btn-project-settings').click();
 await ui.locator('#canvas-width').fill(String(W));await ui.locator('#canvas-height').fill(String(H));
 await ui.locator('#btn-apply-canvas').click();await ui.locator('#project-fps').selectOption(String(FPS));
 await ui.locator('#project-settings-modal [data-close-modal]').click();
 await ui.locator('#file-input').setInputFiles(media);
 await ui.locator('.file-row:not(.is-unlinked)').waitFor({timeout:15000});
 await ui.evaluate(()=>{
  const dt=new DataTransfer(),row=document.querySelector('.file-row');
  dt.setData('application/x-organon-project-file',row.dataset.fileId);
  document.querySelector('#timeline-empty').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));
 });
 await clips().waitFor({timeout:20000});
 await ui.locator('.timeline-clip.background.selected').waitFor();
 const initial=(await save()).record.tracks[0],length=initial.clipDuration;
 assert.equal(initial.start,0);assert.equal(length,3,'Expected default three-second still');
 await seek(0);
 for(const [property,value] of [['transform.scale',115],['transform.x',43],['transform.y',24]]){
  await edit(property,value);await ui.locator('[data-keyframe="'+property+'"]').click();
 }
 await seek(length);
 for(const [property,value] of [['transform.scale',115],['transform.x',-43],['transform.y',-24]])await edit(property,value);
 const original=(await save()).record.tracks[0];
 for(const [property,first,last] of [['transform.scale',1.15,1.15],['transform.x',43,-43],['transform.y',24,-24]]){
  assert.deepEqual(key(original,property),[{time:0,value:first},{time:length,value:last}],property+' editable endpoints');
 }
 const times=[.5,1.5,2.5],expected=[];
 for(const t of times)expected.push(await seek(t));
 assert.notEqual(expected[0],expected[2],'UI fixture must visibly animate');
 for(const [i,t] of [...times.entries()].reverse())assert.equal(await seek(t),expected[i],'UI reverse seek '+t);
 // Existing Nudge is a real one-frame move, independent of clip-local keys.
 await ui.locator('#btn-nudge-right').click();
 const moved=(await save()).record.tracks[0];
 assert.equal(moved.start,1/FPS);assert.deepEqual(moved.keyframes,original.keyframes);
 assert.equal(await seek(.5+1/FPS),expected[0],'Move changes image phase');
 await ui.locator('#btn-undo').click();
 await ui.waitForFunction(()=>Number(document.querySelector('.timeline-clip.background')?.style.left.replace('px',''))===0);
 assert.equal(await seek(.5),expected[0],'Undo move pixels');
 // Actual right-edge drag; it crops rather than retimes keyframes.
 await clips().scrollIntoViewIfNeeded();
 const clipBox=await clips().boundingBox(),handle=await clips().locator('.clip-resize-handle').boundingBox();
 assert.ok(clipBox&&handle,'Real trim handle unavailable');
 await ui.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2);
 await ui.mouse.down();await ui.mouse.move(handle.x+handle.width/2-clipBox.width/length*.5,handle.y+handle.height/2,{steps:6});await ui.mouse.up();
 const trimmed=(await save()).record.tracks[0];
 assert.ok(trimmed.clipDuration>2.3&&trimmed.clipDuration<2.7,'Trim did not shorten half a second');
 assert.equal(trimmed.sourceOffset,original.sourceOffset);assert.deepEqual(trimmed.keyframes,original.keyframes);
 assert.equal(await seek(1.5),expected[1],'Trim retimed retained pixels');
 await ui.locator('#btn-undo').click();
 await ui.waitForFunction(()=>Number(document.getElementById('preview-seek').max)>=3);
 assert.equal(await seek(2.5),expected[2],'Undo trim restores cropped pixels');
 await seek(1.5);await ui.locator('#btn-split-all').click();
 await ui.waitForFunction(()=>document.querySelectorAll('.timeline-clip.background:not(.placeholder)').length===2);
 const split=(await save()).record.tracks.sort((a,b)=>a.start-b.start);
 assert.equal(split[0].clipDuration,1.5);assert.equal(split[1].start,1.5);assert.equal(split[1].sourceOffset,1.5);
 for(const [property,value] of [['transform.scale',1.15],['transform.x',0],['transform.y',0]]){
  assert.deepEqual(key(split[0],property).at(-1),{time:1.5,value});
  assert.deepEqual(key(split[1],property)[0],{time:0,value});
 }
 assert.equal(await seek(.5),expected[0],'UI split left pixels');assert.equal(await seek(2.5),expected[2],'UI split right pixels');
 await ui.locator('#btn-undo').click();
 await ui.waitForFunction(()=>document.querySelectorAll('.timeline-clip.background:not(.placeholder)').length===1);
 assert.equal(await seek(2.5),expected[2],'UI Undo split pixels');
 await ui.locator('#btn-redo').click();
 await ui.waitForFunction(()=>document.querySelectorAll('.timeline-clip.background:not(.placeholder)').length===2);
 assert.equal(await seek(2.5),expected[2],'UI Redo split pixels');
 const backup=await save();
 assert.deepEqual(backup.record.tracks.map(t=>t.keyframes),split.map(t=>t.keyframes),'Portable save lost keys');
 assert.ok(backup.record.history.undo.length>0,'Portable history missing');
 await context.close();
 // Fresh context has no cached files or project state. Reopen exact downloaded
 // JSON via the existing picker, then relink the original JPEG.
 ({context,ui}=await openEditor());
 await ui.locator('#project-open-input').setInputFiles({name:backup.name,mimeType:'application/json',buffer:backup.bytes});
 await ui.locator('#timeline-action-modal').waitFor({state:'visible'});
 await ui.locator('#timeline-action-apply').click();
 await ui.waitForFunction(()=>document.querySelectorAll('.timeline-clip.background.needs-relink').length===2);
 await ui.locator('#file-input').setInputFiles(media);
 await ui.waitForFunction(()=>document.querySelectorAll('.timeline-clip.background:not(.needs-relink):not(.placeholder)').length===2);
 const reopened=(await save()).record;
 assert.deepEqual(reopened.tracks.map(t=>t.keyframes),backup.record.tracks.map(t=>t.keyframes),'Reopen lost editable keys');
 assert.equal(reopened.settings.canvasWidth,W);assert.equal(reopened.settings.canvasHeight,H);
 assert.equal(reopened.settings.fps,FPS);
 for(const [i,t] of times.entries())assert.equal(await seek(t),expected[i],'Portable reopen pixels '+t);
 assert.deepEqual(uiErrors,[]);
 await context.close();
 console.log('[image transform UI] PASS editable endpoints, reverse seek, move, right trim, split, Undo/Redo, portable Save, fresh context Open and relink');

}finally{
 if(browser)await browser.close();
 if(server.listening)await new Promise(ok=>server.close(ok));
 rmSync(temp,{recursive:true,force:true});
}
