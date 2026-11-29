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
    const queueResult=new Function('localStorage', `let playlistTracks=[],currentPlaybackPlaylistName=null,shuffleQueue=[],isShuffle=true;const virtualLibrary={a:{id:'a'},b:{id:'b'},c:{id:'c'}},playlists={saved:['a','b','c']},PLAYBACK_QUEUE_KEY='key';const createPlayableTrackFromMeta=m=>({name:m.id});function resetShuffleQueue(){shuffleQueue=[0,1,2]};`+queue+`restorePlaybackQueueSnapshot();return {ids:playlistTracks.map(t=>t.name),upcoming:shuffleQueue,playlist:currentPlaybackPlaylistName}`)({getItem:()=>JSON.stringify({ids:['a','missing','b','c','b'],playlist:'saved',upcomingIds:['c','missing','b']})});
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
        let activeAudio=localAudio,currentFile=playlistTracks[0],shuffleSignature='sig',shuffleQueue=[1,2,3,4],isShuffle=true;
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
    return results;
}
test('Onda playback specification isolated source transitions', async()=>{const source=await readFile(new URL('../js/app-core.js',import.meta.url),'utf8');const passed=await runPlaybackSpecification(source);for(const item of passed)console.log('PASS '+item);});
