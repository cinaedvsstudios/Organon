/* Onda Android/background playback integration. Uses the existing Onda audio engine. */
(function () {
    'use strict';

    const supported = 'mediaSession' in navigator && typeof window.MediaMetadata === 'function';
    if (!supported) {
        window.OndaMediaSession = { supported: false };
        return;
    }

    const boundAudio = new WeakSet();
    let lastActiveAudio = null;
    let lastMetadataKey = '';
    let stableMetadata = null;
    let stableTrack = null;
    let stableAudio = null;
    let stableGeneration = null;

    function getActiveAudioElement() {
        const temporary = window.OndaQuickPlay?.getActiveAudio?.();
        if (temporary) return temporary;
        try { return activeAudio || null; } catch (error) { return null; }
    }

    function getCurrentTrackMeta() {
        const temporary = window.OndaQuickPlay?.getMetadata?.();
        if (temporary) return temporary;
        try {
            if (!currentFile?.name || !virtualLibrary) return null;
            return virtualLibrary[currentFile.name] || (committedPlaybackMetadata?.id === currentFile.name ? committedPlaybackMetadata : null);
        } catch (error) {
            return null;
        }
    }

    function currentPlaylistName() {
        if (window.OndaQuickPlay?.getActiveAudio?.()) return 'Quick Play';
        try {
            return typeof getCurrentPlaybackPlaylistName === 'function'
                ? getCurrentPlaybackPlaylistName()
                : '';
        } catch (error) {
            return '';
        }
    }

    function resolveArtwork(meta) {
        let source = '';
        try {
            if (typeof getTrackArtwork === 'function') source = getTrackArtwork(meta) || '';
        } catch (error) {}
        if (!source && meta) source = meta.imageUrl || meta.artwork || meta.coverUrl || '';
        if (!source || typeof source !== 'string') return [];
        try { source = new URL(source, document.baseURI).href; } catch (error) {}
        return [{ src: source }];
    }

    function metadataKey(meta) {
        if (!meta) return '';
        return [
            meta.id || '',
            meta.nickname || '',
            meta.title || '',
            meta.fileName || '',
            meta.artist || '',
            meta.imageUrl || '',
            currentPlaylistName()
        ].join('\u001f');
    }

    function syncMetadata(force = false) {
        let meta = getCurrentTrackMeta();
        const audio = getActiveAudioElement();
        const track = window.OndaQuickPlay?.getActiveAudio?.() || currentFile;
        const generation = window.OndaQuickPlay?.getActiveAudio?.() ? null : committedSourceGeneration;
        if (meta) { stableMetadata = {...meta}; stableTrack = track; stableAudio = audio; stableGeneration = generation; }
        else if (track && track === stableTrack && audio === stableAudio && generation === stableGeneration) meta = stableMetadata;
        else { stableMetadata = null; stableTrack = null; stableAudio = null; stableGeneration = null; }
        if (!meta) {
            if(lastMetadataKey && !currentFile && !window.OndaQuickPlay?.getActiveAudio?.()){lastMetadataKey='';try{navigator.mediaSession.metadata=null;navigator.mediaSession.setPositionState?.();}catch(_){}}
            return;
        }
        const key = metadataKey(meta);
        if (!force && key === lastMetadataKey) return;
        lastMetadataKey = key;

        let title = meta.nickname || meta.title || meta.fileName || 'Onda';
        try {
            if (typeof getDisplayTitle === 'function') title = getDisplayTitle(meta) || title;
        } catch (error) {}

        navigator.mediaSession.metadata = new MediaMetadata({
            title,
            artist: meta.artist || meta.albumArtist || '',
            album: currentPlaylistName() || meta.album || 'Onda',
            artwork: resolveArtwork(meta)
        });
    }

    function syncPlaybackState() {
        const audio = getActiveAudioElement();
        try {
            navigator.mediaSession.playbackState = !currentFile && !window.OndaQuickPlay?.getActiveAudio?.() ? 'none' : audio && !audio.paused ? 'playing' : 'paused';
        } catch (error) {}
    }

    function syncPosition() {
        const audio = getActiveAudioElement();
        if (!audio || typeof navigator.mediaSession.setPositionState !== 'function') return;
        const duration = Number(audio.duration);
        const position = Number(audio.currentTime);
        const playbackRate = Number(audio.playbackRate) || 1;
        if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(position)) return;
        try {
            navigator.mediaSession.setPositionState({
                duration,
                playbackRate: playbackRate > 0 ? playbackRate : 1,
                position: Math.min(duration, Math.max(0, position))
            });
        } catch (error) {}
    }

    function bindAudioElement(audio) {
        if (!audio || typeof audio.addEventListener !== 'function' || boundAudio.has(audio)) return;
        boundAudio.add(audio);
        audio.setAttribute?.('playsinline', '');
        ['play', 'playing', 'pause', 'ended', 'error', 'emptied', 'loadedmetadata', 'durationchange', 'ratechange', 'seeked'].forEach((eventName) => {
            audio.addEventListener(eventName, () => {
                if (audio !== getActiveAudioElement()) return;
                syncMetadata();
                syncPlaybackState();
                syncPosition();
                window.OndaFloatingPlayer?.refresh?.();
            });
        });
        audio.addEventListener('timeupdate', () => {
            if (audio === getActiveAudioElement()) syncPosition();
        });
    }

    function bindCurrentAudio() {
        try { bindAudioElement(localAudio); } catch (error) {}
        try { bindAudioElement(streamAudio); } catch (error) {}
        try { bindAudioElement(window.OndaMidi?.audio); } catch (error) {}

        const audio = getActiveAudioElement();
        bindAudioElement(audio);
        if (audio !== lastActiveAudio) {
            lastActiveAudio = audio;
            lastMetadataKey = '';
            syncMetadata(true);
        } else {
            syncMetadata();
        }
        syncPlaybackState();
        syncPosition();
        window.OndaFloatingPlayer?.refresh?.();
    }

    function playFromSystem() {
        if (window.OndaQuickPlay?.getActiveAudio?.()) {
            window.OndaQuickPlay.play?.();
            return;
        }
        try {
            const result = typeof playAudio === 'function' ? (currentFile ? playAudio() : restoreLastPlayedTrack()) : getActiveAudioElement()?.play();
            if (result?.catch) result.catch(() => {});
        } catch (error) {}
    }

    function pauseFromSystem() {
        if (window.OndaQuickPlay?.getActiveAudio?.()) {
            window.OndaQuickPlay.pause?.();
            return;
        }
        try {
            if (typeof pauseAudio === 'function') pauseAudio();
            else getActiveAudioElement()?.pause();
        } catch (error) {}
    }

    function previousFromSystem() {
        if (window.OndaQuickPlay?.getActiveAudio?.()) return; // Preview has no queue.
        try {
            if (typeof skipToPreviousTrack === 'function') skipToPreviousTrack();
        } catch (error) {}
    }

    function nextFromSystem() {
        if (window.OndaQuickPlay?.getActiveAudio?.()) return; // Preview has no queue.
        const button = document.getElementById('btn-next');
        if (button) {
            button.click();
            return;
        }
        try {
            if (typeof skipToNextTrack === 'function') skipToNextTrack();
        } catch (error) {}
    }

    function seekBy(delta) {
        const audio = getActiveAudioElement();
        if (!audio || !Number.isFinite(audio.currentTime)) return;
        const duration = Number(audio.duration);
        const next = audio.currentTime + delta;
        audio.currentTime = Number.isFinite(duration)
            ? Math.min(duration, Math.max(0, next))
            : Math.max(0, next);
        if (!window.OndaQuickPlay?.getActiveAudio?.()) { try { checkpointPlaybackPosition(true); } catch (_) {} }
        syncPosition();
    }

    const handlers = {
        play: playFromSystem,
        pause: pauseFromSystem,
        previoustrack: previousFromSystem,
        nexttrack: nextFromSystem,
        stop: () => {
            if (window.OndaQuickPlay?.getActiveAudio?.()) {
                window.OndaQuickPlay.stop?.();
                bindCurrentAudio();
                return;
            }
            pauseFromSystem();
            const audio = getActiveAudioElement();
            if (audio) {
                try { audio.currentTime = 0; checkpointPlaybackPosition(true); } catch (error) {}
            }
            syncPosition();
        },
        seekbackward: (details) => seekBy(-(Number(details?.seekOffset) || 10)),
        seekforward: (details) => seekBy(Number(details?.seekOffset) || 10),
        seekto: (details) => {
            const audio = getActiveAudioElement();
            const seekTime = Number(details?.seekTime);
            if (!audio || !Number.isFinite(seekTime)) return;
            try {
                if (details?.fastSeek && typeof audio.fastSeek === 'function') audio.fastSeek(seekTime);
                else audio.currentTime = seekTime;
            } catch (error) {}
            if (!window.OndaQuickPlay?.getActiveAudio?.()) { try { checkpointPlaybackPosition(true); } catch (_) {} }
            syncPosition();
        }
    };

    Object.entries(handlers).forEach(([action, handler]) => {
        try { navigator.mediaSession.setActionHandler(action, handler); } catch (error) {}
    });

    const nowPlaying = document.getElementById('now-playing');
    if (nowPlaying && typeof MutationObserver === 'function') {
        new MutationObserver(() => syncMetadata(true)).observe(nowPlaying, {
            childList: true,
            characterData: true,
            subtree: true
        });
    }

    document.addEventListener('visibilitychange', () => {
        // Deliberately do not pause when hidden. On return, refresh WebAudio if Chrome suspended it.
        try { const audio=getActiveAudioElement(); if(document.visibilityState==='visible'&&!nativeLocalPlayback&&audio===localAudio&&!audio.paused&&audioCtx&&['suspended','interrupted'].includes(audioCtx.state))audioCtx.resume().catch(()=>{}); } catch(error) {}
        bindCurrentAudio();
    });

    window.setInterval(bindCurrentAudio, 1000);
    bindCurrentAudio();

    window.OndaMediaSession = {
        supported: true,
        refresh: () => bindCurrentAudio()
    };
})();
