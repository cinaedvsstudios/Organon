import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
async function runQueueSpecification(source) {
    const results=[];
    function check(condition,label){if(!condition)throw Error(label);results.push(label);}
    function section(from,to){const i=source.indexOf(from),j=source.indexOf(to,i);if(i<0||j<0)throw Error('Missing '+from);return source.slice(i,j);}
    const helpers=section("        function reconcilePlayNext()", "        async function downloadSavedTrack(");
    const shuffle=section("        function getPlaylistSignature()", "        function syncPlaybackModeButtons()");
    const snapshot=section("        function checkpointPlaybackQueue()", "        let pendingResumePosition");
    const peek=section("        function peekNextTrackIndex(", "        function prefetchNextLocalTrack()");
    const advance=section("        async function advanceAfterEnd(", "        function handleTrackEnded(");
    const commit=section("        async function commitPreparedTrack(", "        async function loadTrack(");
    const manual=section("        function skipToNextTrack()", "        function formatTime(");
    function make({ids='ABCDEFGH',current='A',shuffleOn=false,saved=null,missing=[]}={}){
        return new Function('ids','current','shuffleOn','saved','missing',`
            const virtualLibrary=Object.fromEntries('ABCDEFGHI'.split('').map(id=>[id,{id,sourceType:'local'}]));
            const createPlayableTrackFromMeta=m=>({name:m.id});
            let playlistTracks=ids.split('').map(name=>({name})),currentTrackIndex=ids.indexOf(current),currentFile=playlistTracks[currentTrackIndex]||null;
            let isShuffle=shuffleOn,isRepeatOne=false,isRepeatAll=false,shuffleSignature='',shuffleQueue=[],shuffleDisplayIds=[],pendingPlayNextIds=[],nextPrefetch={id:'old',signature:'old'};
            let playbackQueueSnapshotRestored=!saved,currentPlaybackPlaylistName=null,suppressQueueAutoScroll=false;
            const playlists={},PLAYBACK_QUEUE_KEY='queue',store=new Map(saved?[['queue',JSON.stringify(saved)]]:[]),localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
            const getTrackId=f=>f?.name,getCurrentPlaybackPlaylistName=()=>null;
            const changes=[],notices=[],calls=[],attempts=[];let preload=0;
            const saveActiveLibraryState=x=>changes.push(x),updateNowPlayingPlaylistPanel=()=>{},showToast=x=>notices.push(x),prefetchNextLocalTrack=()=>{preload++};
            const localAudio={src:'blob:old',currentTime:42,paused:false,pause:()=>calls.push('pause'),removeAttribute:()=>calls.push('detach'),ended:true};
            const streamAudio={pause:()=>calls.push('stream-pause')},window={OndaMidi:{audio:{}}};
            let activeAudio=localAudio,trackLoadRequestId=1,committedSourceGeneration=1,committedPlaybackMetadata=null,playbackIntent=true,pendingResumePosition=null;
            const URL={createObjectURL:()=>{calls.push('source');return 'blob:new'},revokeObjectURL:()=>{}};
            const nativeLocalPlayback=true,volSlider={value:1},speedSlider={value:1},tracePlayback=()=>{},rememberRecentTrack=()=>{},updateMetadataUI=()=>{},startVisualizer=()=>{},playAudio=async()=>true;
            const stopAtPlaylistEnd=()=>calls.push('end');
            async function switchTrack(index,options={}){const file=playlistTracks[index],key=getTrackId(file);attempts.push(key);if(missing.includes(key))return {status:'missing'};return commitPreparedTrack({file,key,meta:virtualLibrary[key],blob:{},generation:trackLoadRequestId,midi:false,stream:false},{index,...options});}
        `+helpers+shuffle+snapshot+peek+advance+commit+manual+`
            if(saved){currentFile=null;currentTrackIndex=-1;restorePlaybackQueueSnapshot();}
            else if(isShuffle){resetShuffleQueue(currentTrackIndex);shuffleDisplayIds=ids.split('');shuffleQueue=playlistTracks.map((_,i)=>i).filter(i=>i!==currentTrackIndex);}
            return {schedule:id=>repositionTrackInQueue(id,true),end:id=>repositionTrackInQueue(id,false),remove:removeTrackFromActiveQueue,play:id=>switchTrack(playlistTracks.findIndex(t=>getTrackId(t)===id),{manualQueuePlay:true}),advance:()=>advanceAfterEnd(activeAudio),next:skipToNextTrack,peek:peekNextTrackIndex,reshuffle:()=>resetShuffleQueue(currentTrackIndex),repeatOne:v=>{isRepeatOne=v},repeatAll:v=>{isRepeatAll=v},save:()=>{checkpointPlaybackQueue();return JSON.parse(store.get('queue'));},state:()=>({queue:playlistTracks.map(getTrackId).join(''),current:currentFile?.name,index:currentTrackIndex,priority:pendingPlayNextIds.join(''),display:isShuffle?getStableShuffleDisplayIds().join(''):playlistTracks.map(getTrackId).join(''),upcoming:shuffleQueue.map(i=>getTrackId(playlistTracks[i])).join(''),calls:calls.slice(),time:activeAudio.currentTime,paused:activeAudio.paused,preload,attempts:attempts.slice(),prefetch:nextPrefetch})};
        `)(ids,current,shuffleOn,saved,missing);
    }
    const normal=make({ids:'ABCDEF'});await normal.play('D');
    check(normal.state().queue==='ABCDEF'&&normal.state().current==='D'&&normal.peek()===4,'manual Play leaves sequential queue order unchanged');
    await normal.advance();check(normal.state().current==='E','sequential advance continues from selected row');
    const shuffled=make({shuffleOn:true});await shuffled.play('D');
    check(shuffled.state().display==='ABCDEFGH'&&shuffled.state().upcoming==='EFGH','manual shuffled Play keeps displayed order and selects suffix');
    await shuffled.advance();check(shuffled.state().current==='E'&&shuffled.state().display==='ABCDEFGH','shuffle advance follows stable visible sequence without row promotion');
    for(const shuffleOn of [false,true]){
        const env=make({shuffleOn});env.schedule('F');env.schedule('H');env.schedule('D');
        check(env.state().queue==='AFHDBCEG'&&env.state().priority==='FHD','FIFO physical block '+shuffleOn);
        check(env.state().current==='A'&&env.state().time===42&&!env.state().paused&&!env.state().calls.length,'scheduling preserves active source, time and state '+shuffleOn);
        check(env.state().prefetch===null&&env.state().preload===3,'priority edits invalidate and refresh preload '+shuffleOn);
        env.schedule('H');env.schedule('A');check(env.state().queue==='AFHDBCEG'&&env.state().priority==='FHD','duplicate/current priority requests are idempotent '+shuffleOn);
        if(shuffleOn)env.reshuffle();
        check(env.state().priority==='FHD'&&env.state().queue[env.peek()]==='F','priority precedes ordinary order and reshuffle '+shuffleOn);
        const snapshot=env.save();
        const restored=make({shuffleOn,saved:snapshot});
        check(restored.state().priority==='FHD'&&restored.state().queue==='AFHDBCEG','priority IDs survive snapshot reopen '+shuffleOn);
        await restored.play('A');check(restored.state().priority==='FHD'&&restored.state().queue[restored.peek()]==='F','restored current track preserves next priority '+shuffleOn);
        await env.advance();await env.advance();await env.advance();
        check(env.state().attempts.join('')==='FHD'&&env.state().priority===''&&env.state().current==='D','priority plays FIFO and consumes exactly once '+shuffleOn);
        if(!shuffleOn){await env.advance();check(env.state().current==='B','ordinary sequence resumes after priority block');}
    }
    const reorder=make({current:'D'});reorder.schedule('B');reorder.schedule('I');
    check(reorder.state().queue==='ACDBIEFGH'&&reorder.state().index===2,'move earlier item and insert nonqueued item while retaining current identity');
    reorder.end('B');check(reorder.state().priority==='I'&&reorder.state().queue.endsWith('B'),'move-to-end cancels pending priority');
    reorder.remove('I');check(!reorder.state().priority&&!reorder.state().queue.includes('I'),'remove cancels priority without duplicate');
    const manualPriority=make({shuffleOn:true});manualPriority.schedule('F');manualPriority.schedule('H');manualPriority.schedule('D');await manualPriority.play('H');
    check(manualPriority.state().priority==='FD'&&manualPriority.state().queue.slice(manualPriority.state().index+1,manualPriority.state().index+3)==='FD','manual priority selection consumes selected ID and reanchors remaining requests');
    manualPriority.repeatOne(true);check(manualPriority.peek()===manualPriority.state().index,'repeat-one continues current song');
    await manualPriority.next();check(manualPriority.state().current==='F','manual Next bypasses repeat-one and honors priority');
    const empty=make({ids:'',current:''});empty.schedule('F');empty.schedule('H');check(empty.state().queue==='FH'&&empty.state().index===-1&&empty.peek()===0,'empty queue schedules FIFO without autoplay');
    const failed=make({missing:['F']});failed.schedule('F');failed.schedule('H');await failed.advance();check(failed.state().attempts.join('')==='FH'&&failed.state().current==='H'&&!failed.state().priority,'missing priority bounded skip and removal');
    const invalid=make({saved:{ids:['A','B','C'],trackId:'A',priorityIds:['B','missing','A','B','C']}});check(invalid.state().priority==='BC','invalid/current/duplicate saved priority IDs are filtered');
    check(source.includes("if (button.classList.contains('btn-onda-track-more')) { openTrackActions(id); return; }")&&source.includes("'Play Next',()=>repositionTrackInQueue"),'queue-local More route and explicit Play Next label');
    check(source.includes("pendingPlayNextIds=[];shuffleDisplayIds=[];\n            playlistTracks=retained?")&&source.includes("pendingPlayNextIds=[];shuffleDisplayIds=[];nextPrefetch=null;\n            playlistTracks = tracksInPl;"),'clear and playlist replacement reset priority state');
    return results;
}
test('Onda queue selection and Play Next FIFO',async()=>{const source=await readFile(new URL('../js/app-core.js',import.meta.url),'utf8');for(const item of await runQueueSpecification(source))console.log('PASS '+item);});
