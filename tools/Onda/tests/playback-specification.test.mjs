import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
async function runPlaybackSpecification(source) {
    const results=[];
    function check(condition,description){if(!condition)throw Error(description);results.push(description);}
    function section(from,to){const i=source.indexOf(from),j=source.indexOf(to,i);if(i<0||j<0)throw Error('Missing source anchor '+from);return source.slice(i,j);}
    const modes=section("        function readPlaybackModes()", "        const savedPlaybackModes");
    for(const [raw,shuffle,repeat] of [['{"shuffle":true,"repeat":"one"}',true,'one'],['{"shuffle":true,"repeat":"all"}',true,'all'],['{"shuffle":"true","repeat":"bad"}',false,'off'],['null',false,'off'],['{bad',false,'off']]){
        const v=new Function('localStorage','PLAYBACK_MODES_KEY',modes+'return readPlaybackModes();')({getItem:()=>raw},'key');
        check(v.shuffle===shuffle&&v.repeat===repeat,'mode hydration '+raw);
    }
    const queue=section("        function restorePlaybackQueueSnapshot()", "        let pendingResumePosition");
    const queueResult=new Function('localStorage', `let playlistTracks=[],currentPlaybackPlaylistName=null,shuffleQueue=[],isShuffle=true,playbackQueueSnapshotRestored=false,pendingPlayNextIds=[],shuffleDisplayIds=[];const virtualLibrary={a:{id:'a'},b:{id:'b'},c:{id:'c'}},playlists={saved:['a','b','c']},PLAYBACK_QUEUE_KEY='key';const createPlayableTrackFromMeta=m=>({name:m.id});function resetShuffleQueue(){shuffleQueue=[0,1,2]};`+queue+`restorePlaybackQueueSnapshot();return {ids:playlistTracks.map(t=>t.name),upcoming:shuffleQueue,playlist:currentPlaybackPlaylistName}`)({getItem:()=>JSON.stringify({ids:['a','missing','b','c','b'],playlist:'saved',upcomingIds:['c','missing','b']})});
    check(JSON.stringify(queueResult.ids)==='["a","b","c"]','restore valid unique queue IDs');
    check(JSON.stringify(queueResult.upcoming)==='[2,1]','restore exact surviving upcoming shuffle order');
    check(queueResult.playlist==='saved','restore existing playlist identity');
    const prep=section("        async function prepareTrack(", "        async function commitPreparedTrack(");
    const commit=section("        async function commitPreparedTrack(", "        async function loadTrack(");
    const env=new Function(`
        const calls=[];let trackLoadRequestId=1,currentTrackIndex=0,committedSourceGeneration=0,committedPlaybackMetadata=null,pendingResumePosition=null,playbackIntent=false;
        const blob={arrayBuffer:()=>Promise.resolve(new ArrayBuffer(8))};
        const virtualLibrary={a:{id:'a',sourceType:'local',blobFile:blob},b:{id:'b',sourceType:'local',blobFile:blob},missing:{id:'missing',sourceType:'local'},stream:{id:'stream',sourceType:'stream',streamUrl:'https://example.invalid/audio'},midi:{id:'midi',sourceType:'midi',blobFile:blob}};
        const playlistTracks=Object.keys(virtualLibrary).map(name=>({name,sourceType:virtualLibrary[name].sourceType}));
        const localAudio={src:'blob:old',pause:()=>calls.push('local-pause'),removeAttribute:()=>calls.push('local-detach')};
        const streamAudio={pause:()=>calls.push('stream-pause')};
        const midiAudio={pause:()=>calls.push('midi-pause'),duration:10};
        const window={OndaMidi:{audio:midiAudio,isMidiTrack:f=>f.sourceType==='midi',prepare:async()=>({notes:[1]}),commitPrepared:()=>calls.push('midi-commit'),stopForTrackChange:()=>calls.push('midi-stop')}};
        let activeAudio=localAudio,currentFile=playlistTracks[0],shuffleSignature='sig',shuffleQueue=[1,2,3,4],isShuffle=true,pendingPlayNextIds=[],suppressQueueAutoScroll=false;const anchorPlayNextBlock=()=>{};
        const URL={createObjectURL:()=>{calls.push('new-url');return 'blob:new'},revokeObjectURL:u=>calls.push('revoke:'+u)};
        const nativeLocalPlayback=true,volSlider={value:1},speedSlider={value:1};
        const getTrackId=f=>f?.name,getPlaylistSignature=()=>'sig';
        let hydrateLocalAudioBlob=async()=>null;
        const tracePlayback=()=>{},rememberRecentTrack=()=>{},updateMetadataUI=()=>{},checkpointPlaybackQueue=()=>{},startVisualizer=()=>{},playAudio=async()=>{calls.push('play');return true;};
        `+prep+commit+`return {calls,playlistTracks,localAudio,streamAudio,prepareTrack,commitPreparedTrack,changeGeneration:()=>++trackLoadRequestId, setHydrator:f=>hydrateLocalAudioBlob=f,state:()=>({index:currentTrackIndex,id:currentFile.name,source:activeAudio.src,shuffleQueue,playbackIntent,metadata:committedPlaybackMetadata})};`)();
    const missing=await env.prepareTrack(env.playlistTracks[2],1);
    check(missing.status==='missing'&&env.calls.length===0&&env.state().id==='a','missing target does not interrupt active audio');
    const next=await env.prepareTrack(env.playlistTracks[1],1);
    check(next.status==='ready'&&env.calls.length===0&&env.state().index===0,'preparation does not change active queue index or source');
    const done=await env.commitPreparedTrack(next,{index:1,autoplay:false,position:4});
    check(done.status==='ready'&&env.state().id==='b'&&env.state().index===1,'commit atomically updates target and queue index');
    check(!env.calls.includes('local-pause')&&!env.calls.includes('stream-pause')&&!env.calls.includes('play'),'same-element paused preparation avoids extra pause and autoplay');
    check(env.calls.indexOf('new-url')<env.calls.indexOf('revoke:blob:old'),'old blob revoked only after new source assignment');
    check(!env.state().shuffleQueue.includes(1)&&env.state().shuffleQueue.includes(2),'shuffle index consumed only on successful commit');
    check(env.state().metadata.id==='b'&&!('blobFile' in env.state().metadata),'committed metadata snapshot excludes blob');
    const stale=await env.prepareTrack(env.playlistTracks[3],1);env.changeGeneration();
    check((await env.commitPreparedTrack(stale,{index:3})).status==='stale'&&env.state().id==='b','stale prepared target cannot commit');
    let release;env.setHydrator(()=>new Promise(r=>release=r));
    const pending=env.prepareTrack(env.playlistTracks[2],2);env.changeGeneration();release({arrayBuffer:()=>Promise.resolve(new ArrayBuffer(8))});
    check((await pending).status==='stale','late asynchronous hydration cannot change active source');
    const midi=await env.prepareTrack(env.playlistTracks[4],3);
    check(midi.status==='ready'&&!env.calls.includes('midi-commit'),'MIDI parsing occurs before transport commit');
    check((await env.commitPreparedTrack(midi,{index:4,autoplay:true})).status==='ready'&&env.calls.includes('midi-commit')&&env.calls.includes('play'),'prepared MIDI commits and plays');
    const mirrors=section("        function mirrorLibraryRevision(", "        async function flushActiveLibraryState(");
    const mirrorEnv=new Function(`let pendingLibraryMirror=null,mirroredLibraryRevision=0,count=0,release;const mirrorActiveLibraryPayloadToIndexedDb=()=>{count++;return new Promise(r=>release=r)};`+mirrors+`return {mirrorLibraryRevision,count:()=>count,release:()=>release(true),revision:()=>mirroredLibraryRevision};`)();
    const first=mirrorEnv.mirrorLibraryRevision({},'{}','test',1);const second=mirrorEnv.mirrorLibraryRevision({},'{}','hide',1);
    check(first===second&&mirrorEnv.count()===1,'dirty flush coalesces same in-flight revision');
    mirrorEnv.release();await first;check(mirrorEnv.revision()===1,'successful mirror advances durable revision');
    const startup=section("        let startupPlayPending = false;", "        // --- 4. PLAYBACK TRANSPORT");
    function makeStartup(initial, tracks, fail=[], initialQueue=[]){
        return new Function('initial','tracks','fail','initialQueue',`
            const store=new Map(Object.entries(initial)),localStorage={getItem:k=>store.get(k)||null};
            const LAST_PLAYED_TRACK_KEY='last',LAST_POSITION_KEY='position';
            let trackLoadRequestId=0,currentFile=null,playlistTracks=initialQueue.map(name=>({name})),isShuffle=false;
            const virtualLibrary=Object.fromEntries(tracks.map(id=>[id,{id,streamUrl:id==='stream'?'https://example.invalid':null}]));
            let resolveLibrary,prepared=[],commits=[],plays=0,notices=[];
            const persistentLibraryReady=new Promise(r=>resolveLibrary=r);
            const reconcilePlayNext=()=>[],restorePlaybackQueueSnapshot=()=>{},getTrackId=f=>f?.name,createPlayableTrackFromMeta=m=>({name:m.id}),shuffleIndexes=a=>a;
            const prepareTrack=async (file,generation)=>{prepared.push(file.name);if(fail.includes(file.name))return {status:'missing'};return {status:'ready',file,generation}};
            const commitPreparedTrack=async (p,opts)=>{if(p.generation!==trackLoadRequestId)return {status:'stale'};currentFile=p.file;commits.push({id:p.file.name,...opts});return {status:'ready'}};
            const playAudio=async()=>{plays++;return true},showToast=m=>notices.push(m);
        `+startup+`return {resolveLibrary,prepareStartupCandidate,restoreLastPlayedTrack,clear:()=>{trackLoadRequestId++;currentFile=null;playlistTracks=[];store.delete('last')},state:()=>({prepared,commits,plays,notices,queue:playlistTracks.map(getTrackId),current:currentFile?.name})};`)(initial,tracks,fail,initialQueue);
    }
    const saved=makeStartup({last:'a',position:'{"id":"a","time":7}'},['a','b']);
    saved.resolveLibrary();await saved.prepareStartupCandidate();
    check(saved.state().current==='a'&&saved.state().plays===0&&saved.state().commits[0].autoplay===false&&saved.state().commits[0].position===7,'startup prepares saved source and position without autoplay');
    const fallback=makeStartup({last:'missing'},['missing','stream','b'],['missing'],['missing','b']);
    const tap=fallback.restoreLastPlayedTrack();const duplicate=await fallback.restoreLastPlayedTrack();
    check(duplicate.status==='loading','rapid startup taps coalesce before library hydration');
    fallback.resolveLibrary();check((await tap).status==='ready'&&fallback.state().plays===1&&fallback.state().current==='b'&&!fallback.state().prepared.includes('stream'),'missing source falls back to local queue; skips streams');
    const cleared=makeStartup({},['a']);cleared.resolveLibrary();await Promise.resolve();
    check(cleared.state().queue.length===0&&cleared.state().plays===0,'cleared or new queue is not populated automatically');
    check((await cleared.restoreLastPlayedTrack()).status==='ready'&&cleared.state().queue.length===1&&cleared.state().plays===1,'explicit Play after clear chooses one new library track');
    const empty=makeStartup({},['stream']);empty.resolveLibrary();
    check((await empty.restoreLastPlayedTrack()).status==='empty'&&empty.state().plays===0&&empty.state().notices.length===1,'empty offline library surfaces actionable failure');
    const staleStartup=makeStartup({last:'a'},['a']);const pendingStartup=staleStartup.prepareStartupCandidate();staleStartup.clear();staleStartup.resolveLibrary();
    check((await pendingStartup).status==='stale'&&staleStartup.state().commits.length===0,'explicit clear invalidates pending startup preparation');
    const advance=section("        async function advanceAfterEnd(", "        function handleTrackEnded(");
    const skipEnv=new Function(`const activeAudio={ended:true};let currentTrackIndex=2,playlistTracks=[0,1,2],isShuffle=true,isRepeatAll=true,shuffleQueue=[0],shuffleSignature='sig',pendingPlayNextIds=[];const reconcilePlayNext=()=>[],getTrackId=x=>x,checkpointPlaybackQueue=()=>{};const attempts=[];let stopped=false;const getPlaylistSignature=()=>'sig';function resetShuffleQueue(){shuffleQueue=[0,1]};async function switchTrack(i){attempts.push(i);return {status:i===1?'ready':'missing'}};function stopAtPlaylistEnd(){stopped=true};`+advance+`return {run:()=>advanceAfterEnd(activeAudio),state:()=>({attempts,stopped})};`)();
    await skipEnv.run();
    check(JSON.stringify(skipEnv.state().attempts)==='[0,1]'&&!skipEnv.state().stopped,'shuffle repeat-all skips missing target without retrying already attempted index');
    return results;
}
test('Onda playback specification isolated source transitions', async()=>{const source=await readFile(new URL('../js/app-core.js',import.meta.url),'utf8');const passed=await runPlaybackSpecification(source);for(const item of passed)console.log('PASS '+item);});
