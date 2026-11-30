/* Optional native Picture-in-Picture title card. Existing audio owns playback;
 * the canvas stream contains video only and changes only when track text changes.
 * Browser/OS provides dragging and the Media Session transport controls. */
(function () {
    'use strict';
    const button=document.getElementById('btn-toggle-floating');
    if (!button) return;
    let video=null, canvas=null, stream=null, lastTitle='', busy=false;
    const support=()=>Boolean(document.pictureInPictureEnabled &&
        typeof HTMLVideoElement.prototype.requestPictureInPicture==='function' &&
        typeof HTMLCanvasElement.prototype.captureStream==='function' &&
        window.OndaMediaSession?.supported);
    const notify=message=>{
        try { if(typeof showToast==='function'){showToast(message);return;} }catch(_){}
        const toast=document.getElementById('toast-notice');
        if(toast){toast.textContent=message;toast.classList.add('is-open');setTimeout(()=>toast.classList.remove('is-open'),3500);}
    };
    function trackTitle(){
        try{
            const preview=window.OndaQuickPlay?.getMetadata?.();
            const meta=preview || (currentFile?.name ? virtualLibrary[currentFile.name] || committedPlaybackMetadata : null);
            if(meta) return String(meta.nickname || meta.title || meta.fileName || 'Onda');
        }catch(_){}
        return 'No track selected';
    }
    function audioPlaying(){
        try { const audio=window.OndaQuickPlay?.getActiveAudio?.() || activeAudio; return Boolean(audio && !audio.paused && !audio.ended); } catch(_){return false;}
    }
    function drawTitle(force=false){
        if(!canvas)return;
        const title=trackTitle();
        if(!force && title===lastTitle)return;
        lastTitle=title;
        const ctx=canvas.getContext('2d');
        ctx.fillStyle='#202624';ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.fillStyle='#75b2de';ctx.fillRect(0,0,canvas.width,5);
        ctx.font='600 35px sans-serif';ctx.fillStyle='#f1eee8';ctx.textAlign='center';ctx.textBaseline='middle';
        // At most three lines; ellipsis for exceptionally long titles.
        const text=Array.from(title.replace(/\s+/g,' ').trim());
        const lines=[];let line='';
        for(let i=0;i<text.length;i++){
            const ch=text[i];
            if(line && ctx.measureText(line+ch).width>canvas.width-54){
                if(lines.length===2){
                    while(line && ctx.measureText(line+'…').width>canvas.width-54)line=Array.from(line).slice(0,-1).join('');
                    lines.push(line.trimEnd()+'…');line='';break;
                }
                lines.push(line.trim());line=ch.trimStart();
            }else line+=ch;
        }
        if(line)lines.push(line.trim());
        lines.forEach((value,i)=>ctx.fillText(value,canvas.width/2,80+(i-(lines.length-1)/2)*42));
    }
    function setButton(active){
        button.classList.toggle('active',active);
        button.setAttribute('aria-pressed',String(active));
        button.title=active?'Close floating player':'Floating player (Picture-in-Picture)';
    }
    function cleanup(){
        const old=video;video=null;
        if(old){old.pause();old.srcObject=null;old.remove();}
        stream?.getTracks().forEach(track=>track.stop());
        stream=null;canvas=null;lastTitle='';setButton(false);
    }
    function refresh(){
        if(!video || document.pictureInPictureElement!==video)return;
        drawTitle();
        // Keep the native play/pause icon aligned with the real audio, never
        // change the audio's state merely because PiP opens or closes.
        if(audioPlaying()){
            if(video.paused)video.play().catch(()=>{});
        }else if(!video.paused)video.pause();
    }
    async function toggle(){
        if(busy)return;
        if(!support()){notify('Floating player is not available in this browser. Check Android Picture-in-Picture permission.');return;}
        busy=true;
        try{
            if(video && document.pictureInPictureElement===video){await document.exitPictureInPicture();cleanup();notify('Floating player closed.');return;}
            cleanup();
            canvas=document.createElement('canvas');canvas.width=640;canvas.height=240;
            stream=canvas.captureStream(5);
            video=document.createElement('video');video.muted=true;video.playsInline=true;
            video.setAttribute('aria-hidden','true');video.tabIndex=-1;
            video.style.cssText='position:fixed;left:-1000px;top:0;width:320px;height:120px;pointer-events:none;';
            video.srcObject=stream;document.body.appendChild(video);
            video.addEventListener('leavepictureinpicture',()=>cleanup(),{once:true});
            drawTitle(true);
            await video.play();
            await video.requestPictureInPicture();
            if(document.pictureInPictureElement!==video)throw new Error('Picture-in-Picture did not open');
            setButton(true);refresh();notify('Floating player opened. Drag it around your screen.');
        }catch(error){cleanup();notify('Floating player could not open: '+(error?.message || 'browser denied Picture-in-Picture')); }
        finally{busy=false;}
    }
    button.addEventListener('click',toggle);
    const title=document.getElementById('now-playing');
    if(title && typeof MutationObserver==='function')new MutationObserver(refresh).observe(title,{childList:true,characterData:true,subtree:true});
    window.OndaFloatingPlayer={refresh, supported:support, isActive:()=>Boolean(video && document.pictureInPictureElement===video)};
})();
