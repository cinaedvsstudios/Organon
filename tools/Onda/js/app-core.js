// --- CORE DUAL AUDIO ENGINE SETUP ---
        const finishOndaCoreInit = window.OndaDiagnostics?.begin('core-init');
        // Using two elements solves WebAudio Context blocking CORS streams while preserving local file visualizers
        const PLAYBACK_ENGINE_KEY='ondaPlaybackEngineModeV1';
        function readPlaybackEnginePreference(){try{const v=localStorage.getItem(PLAYBACK_ENGINE_KEY);return ['native','visual'].includes(v)?v:'auto';}catch(_){return 'auto';}}
        const initialPlaybackEngine=readPlaybackEnginePreference();
        const ENGINE_SWITCH_RECEIPT_KEY='ondaEngineSwitchReceiptV1';
        let playbackEngineSwitchPending=false;
        let playbackEngineSwitchMessage='';
        let playbackEngineSwitchConfirmed=false;
        const nativeLocalPlayback=initialPlaybackEngine==='native'||(initialPlaybackEngine==='auto'&&(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||matchMedia('(pointer: coarse)').matches));
        const localAudio = new Audio();
        const streamAudio = new Audio();

        localAudio.preload = 'metadata';
        streamAudio.preload = 'metadata';
        
        // Ensure elements exist in the DOM (hidden) to prevent browser pipeline suspension bugs
        localAudio.hidden = true;
        streamAudio.hidden = true;
        localAudio.classList.add('onda-hidden-audio');
        streamAudio.classList.add('onda-hidden-audio');
        document.body.appendChild(localAudio);
        document.body.appendChild(streamAudio);

        let activeAudio = localAudio;
        
        let audioCtx = null;
        let gainNode = null;
        let analyser = null;
        let localSource = null;
        let isPlaying = false;
        const SCREEN_WAKE_KEY='ondaKeepScreenAwakeV1';
        let keepScreenAwake=false;
        try {keepScreenAwake=localStorage.getItem(SCREEN_WAKE_KEY)==='1';}catch(_){}
        let screenWakeLock=null,screenWakePending=false,screenWakeError='';
        let visualizerRunning = false;
        let visualizerFrameId = 0;
        
        // Multi-track Active Playlist queue
        let playlistTracks = [];
        let pendingPlayNextIds = [];
        let shuffleDisplayIds = [];
        let suppressQueueAutoScroll = false;
        let currentTrackIndex = -1;
        let currentFile = null;
        let trackLoadRequestId = 0;
        let nextPrefetch = null;
        let isSeeking = false;
        let playButtonHoldTimeout;
        let isHoldingPlay = false;
        let preHoldSpeed = 1.0;
        let ignoreNextPlayClick = false;

        let lastPrevClickTime = 0;
        let visualizerStyle = "bars";
        const VISUALIZER_STORAGE_KEY = "ondaVisualizerPresetsV1";
        const VISUALIZER_ACTIVE_STACK_KEY = "ondaActiveVisualizerStackV1";
        const ACTIVE_WORKSPACE_TAB_KEY = "ondaActiveWorkspaceTabV1";
        const LIBRARY_MOBILE_VIEW_KEY = "ondaLibraryMobileViewV1";
        const MOBILE_DB_ICON_STORAGE_KEY = "ondaMobileLibraryIconDisplayV1";
        const LOCAL_UI_SAVE_EVENT_KEY = "ondaLastLocalUiSaveV1";
        const LIBRARY_AUTOSAVE_KEY = "ondaActiveLibraryV1";
        const LIBRARY_DRAWER_HEIGHT_KEY = "ondaLibraryDrawerHeightV1";
        const LIBRARY_DRAWER_WIDTH_KEY = "ondaLibraryDrawerWidthV1";
        const LIBRARY_AUTOSAVE_BACKUP_KEY = "ondaActiveLibraryBackupV1";
        const LIBRARY_LAST_GOOD_KEY = "ondaLastGoodLibraryV1";
        const LIBRARY_RESTORE_REPORT_KEY = "ondaLibraryRestoreReportV1";
        const ONDA_IDB_NAME = "OndaMediaPlayerPersistentDB";
        const ONDA_IDB_VERSION = 2;
        const ONDA_IDB_STORE = "state";
        const ONDA_IDB_AUDIO_STORE = "audioFiles";
        let cachedAudioTrackIds = new Set();
        let cachedAudioBytes = 0;
        let audioCacheIndexState = "pending";
        let audioCacheScanPromise = null;
        // Independently stored read-only File System Access handles (never cloud-synced).
        let linkedFileTrackIds = new Set();
        let linkedFileIndexState = 'pending';
        const ONDA_IDB_ACTIVE_LIBRARY_KEY = "activeLibrary";
        const ONDA_LAST_LIBRARY_SAVE_KEY = "ondaLastLibrarySaveStatusV1";
        let libraryStorageReady = false;
        let libraryRestorePending = true;
        let lastActiveLibrarySavePayload = null;
        let pendingActiveLibrarySaveTimer = null;
        let libraryRevision = 0;
        let mirroredLibraryRevision = 0;
        let libraryWriteChain = Promise.resolve();
        let pendingLibraryMirror = null;
        let lastLibraryPayloadText = '';
        function serialLibraryWrite(payload) {
            const write = libraryWriteChain.then(() => idbSetState(ONDA_IDB_ACTIVE_LIBRARY_KEY, payload));
            libraryWriteChain = write.catch(() => {});
            return write;
        }
        let visualizerLayers = loadActiveVisualizerStack();
        let savedVisualizerPresets = loadVisualizerPresets();

        const PLAYBACK_MODES_KEY = 'ondaPlaybackModesV1';
        function readPlaybackModes() {
            try {
                const p = JSON.parse(localStorage.getItem(PLAYBACK_MODES_KEY) || '{}');
                return { shuffle: p?.shuffle === true, repeat: ['off','one','all'].includes(p?.repeat) ? p.repeat : 'off' };
            } catch (_) { return { shuffle: false, repeat: 'off' }; }
        }
        const savedPlaybackModes = readPlaybackModes();
        let isRepeatOne = savedPlaybackModes.repeat === 'one';
        let isRepeatAll = savedPlaybackModes.repeat === 'all';
        let isShuffle = savedPlaybackModes.shuffle;
        function persistPlaybackModes() {
            try {
                localStorage.setItem(PLAYBACK_MODES_KEY, JSON.stringify({
                    shuffle: isShuffle, repeat: isRepeatOne ? 'one' : isRepeatAll ? 'all' : 'off'
                }));
            } catch (_) { /* storage failure must not interrupt playback */ }
        }
        let shuffleQueue = [];
        let shuffleSignature = '';
        let durationScanRunning = false;
        const durationScanAttempted = new WeakSet();
        let marqueeFrame = 0;
        let marqueeResizeTimer = 0;
        const ONDA_VERSION = 'v3.67';
        const ONDA_BUILD_ID = 'uat-20261130-r1';
        let playbackBuildStatus = {page:ONDA_VERSION, buildId:ONDA_BUILD_ID, engine:nativeLocalPlayback?'native':'visual', worker:'unreported', pending:'unknown'};
        const DESKTOP_MODE_KEY = 'ondaForceDesktopModeV1';
        const MOBILE_BREAKPOINT = 768;
        const mobileLayoutQuery = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT}px)`);
        const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
        const MOBILE_MARQUEE_GAP_PX = 32;
        const MOBILE_MARQUEE_SELECTOR = [
            '#history-list .library-track-title',
            '#history-list .library-file-line',
            '#history-card-grid .history-card-title',
            '#history-card-grid .library-file-line',
            '#db-library-results .library-track-title',
            '#db-library-results .library-file-line',
            '#db-recent-list .library-track-title',
            '#db-recent-list .library-file-line',
            '#playlist-detail-track-list .library-track-title',
            '#playlist-detail-track-list .library-file-line',
            '#playlist-edit-track-list .library-track-title',
            '#playlist-edit-track-list .library-file-line'
        ].join(', ');

        // Start with no hardcoded playlists.
        // User-created/imported playlists should be the only playlists shown.
        let playlists = {};
        let playlistMeta = {};
        let activePlaylistView = null;
        let currentPlaybackPlaylistName = null;
        const NOW_PLAYING_HIDE_SONG_KEY = "ondaNowPlayingHideSongInfoV1";
        const NOW_PLAYING_HIDE_PLAYLIST_KEY = "ondaNowPlayingHidePlaylistV1";
        let nowPlayingHideSongInfo = localStorage.getItem(NOW_PLAYING_HIDE_SONG_KEY) === "1";
        let nowPlayingHidePlaylist = localStorage.getItem(NOW_PLAYING_HIDE_PLAYLIST_KEY) === "1";
        let editingPlaylistName = null;
        let virtualLibrary = {};
        let duplicateCleanupAt = 0;
        let duplicateCleanupRemovedIds = [];
        let duplicateReviewGroups = [];
        let duplicateReviewBusy = false;
        let nowPlayingEditMode = false;
        let isLibrarySelectMode = false;
        let selectedLibraryIds = new Set();
        let visibleLibraryIds = [];
        const FUZZY_SEARCH_STORAGE_KEY = "ondaLibraryFuzzySearchV1";
        let librarySearchFuzziness = Math.max(0, Math.min(4, parseInt(localStorage.getItem(FUZZY_SEARCH_STORAGE_KEY) || "1", 10) || 0));
        let searchHoldTimer = null;
        let searchHoldTriggered = false;

        // UI Element mappings
        const dropZone = document.getElementById('drop-zone');
        const fileInput = document.getElementById('file-input');
        const folderInput = document.getElementById('folder-input');
        const btnPlay = document.getElementById('btn-play');
        const btnPause = document.getElementById('btn-pause');
        const btnPrev = document.getElementById('btn-prev');
        const btnNext = document.getElementById('btn-next');
        const seekBar = document.getElementById('seek-bar');
        const timeCurrent = document.getElementById('time-current');
        const timeTotal = document.getElementById('time-total');
        
        const volSlider = document.getElementById('vol-slider');
        const speedSlider = document.getElementById('speed-slider');
        const btnToggleAdvanced = document.getElementById('btn-toggle-advanced');
        const advancedControls = document.getElementById('settings-popup');
        const btnCloseSettings = document.getElementById('btn-close-settings');
        const miniMetaBox = document.getElementById('mini-meta-box');
        const miniMetaSize = document.getElementById('mini-meta-size');
        const tagsBar = document.getElementById('scrollable-tags-bar');
        const visualizerLayerList = document.getElementById('visualizer-layer-list');
        const visualizerPresetSelect = document.getElementById('visualizer-preset-select');
        const btnAddVisualLayer = document.getElementById('btn-add-visual-layer');
        const btnSaveVisualStackMain = document.getElementById('btn-save-visual-stack-main');
        const libraryNameInput = document.getElementById('library-name-input');
        const libraryDrawer = document.getElementById('library-manager-drawer');
        const btnDatabaseEngine = document.getElementById('btn-database-engine');
        const btnCloseLibraryManager = document.getElementById('btn-close-library-manager');
        let isLibraryDrawerResizing = false;
        let libraryDrawerResizeStartY = 0;
        let libraryDrawerResizeStartHeight = 0;
        let isLibraryDrawerCornerResizing = false;
        let libraryDrawerResizeStartX = 0;
        let libraryDrawerResizeStartWidth = 0;
        let libraryDrawerCornerResizeSide = "right";
        let suppressLibraryDrawerToggleClick = false;
        const dbLibrarySearch = document.getElementById('db-library-search');
        let userTypedLibrarySearch = false;
        const dbClearSearch = document.getElementById('btn-db-clear-search');
        const dbLibraryFilter = document.getElementById('db-library-filter');
        const dbLibraryResults = document.getElementById('db-library-results');
        const dbRecentList = document.getElementById('db-recent-list');
        const dbPlaylistList = document.getElementById('db-playlist-list');
        const dbBulkActions = document.getElementById('db-bulk-actions');
        const dbSelectionSummary = document.getElementById('db-selection-summary');
        const btnDbSelectMode = document.getElementById('btn-db-select-mode');
        const mobileIconHelpList = document.getElementById('mobile-icon-help-list');
        const btnResetMobileIcons = document.getElementById('btn-reset-mobile-icons');
        const historyCardGrid = document.getElementById('history-card-grid');
        const historyList = document.getElementById('history-list');
        const HISTORY_STORAGE_KEY = "ondaTrackHistoryV1";
        let recentTrackIds = loadRecentTrackIds();
        const LAST_POSITION_KEY = 'ondaLastPositionV1';
        const PLAYBACK_QUEUE_KEY = 'ondaPlaybackQueueV1';
        let playbackQueueSnapshotRestored = false;
        function checkpointPlaybackQueue() {
            if (!playbackQueueSnapshotRestored) return;
            reconcilePlayNext();
            try {
                if (nextPrefetch && nextPrefetch.signature !== getPlaylistSignature()) nextPrefetch = null;
                localStorage.setItem(PLAYBACK_QUEUE_KEY, JSON.stringify({
                version: 1, ids: playlistTracks.map(getTrackId).filter(Boolean),
                playlist: currentFile ? getCurrentPlaybackPlaylistName() || null : currentPlaybackPlaylistName || null,
                trackId: currentFile?.name || null,
                priorityIds: pendingPlayNextIds.slice(),
                displayIds: isShuffle ? getStableShuffleDisplayIds() : null,
                upcomingIds: isShuffle && shuffleSignature === getPlaylistSignature()
                    ? shuffleQueue.map(i => getTrackId(playlistTracks[i])).filter(Boolean) : null
            })); } catch (_) {}
        }
        function restorePlaybackQueueSnapshot() {
            if (playbackQueueSnapshotRestored) return;
            playbackQueueSnapshotRestored = true;
            try {
                const saved = JSON.parse(localStorage.getItem(PLAYBACK_QUEUE_KEY) || 'null');
                if (!Array.isArray(saved?.ids)) return;
                const ids = [...new Set(saved.ids.filter(id => typeof id === 'string' && virtualLibrary[id]))];
                playlistTracks = ids.map(id => createPlayableTrackFromMeta(virtualLibrary[id]));
                pendingPlayNextIds = [...new Set((Array.isArray(saved.priorityIds) ? saved.priorityIds : []).filter(id => ids.includes(id) && id !== saved.trackId))];
                shuffleDisplayIds = [];
                currentPlaybackPlaylistName = typeof saved.playlist === 'string' && playlists[saved.playlist] ? saved.playlist : null;
                if (isShuffle) {
                    resetShuffleQueue(-1);
                    const upcoming = saved.upcomingIds || (Array.isArray(saved.upcoming) ? saved.upcoming.map(i => saved.ids[i]) : null);
                    if (Array.isArray(upcoming)) shuffleQueue = [...new Set(upcoming.map(id => ids.indexOf(id)).filter(i => i >= 0))];
                    if (Array.isArray(saved.displayIds)) shuffleDisplayIds = [...new Set(saved.displayIds.filter(id=>ids.includes(id)))];
                    else shuffleDisplayIds = [...new Set([saved.trackId,...(upcoming||[]),...ids].filter(id=>ids.includes(id)))];
                }
            } catch (_) {}
        }
        let pendingResumePosition = null;
        let playbackIntent = false;
        let committedSourceGeneration = 0;
        let committedPlaybackMetadata = null;
        let lastPositionCheckpoint = 0;
        function checkpointPlaybackPosition(force = false) {
            if (!currentFile?.name || !virtualLibrary[currentFile.name] || activeAudio === streamAudio || pendingResumePosition || activeAudio.ended || !Number.isFinite(activeAudio.currentTime)) return;
            if (!force && Date.now() - lastPositionCheckpoint < 10000) return;
            lastPositionCheckpoint = Date.now();
            try { localStorage.setItem(LAST_POSITION_KEY, JSON.stringify({id: currentFile.name, time: activeAudio.currentTime})); } catch (_) {}
        }
        const LAST_PLAYED_TRACK_KEY = 'ondaLastPlayedTrackId';
        const LAST_PLAYED_PLAYLIST_KEY = 'ondaLastPlayedPlaylistName';

        const overlay = document.getElementById('modal-overlay');

        // --- 0. DATA + VISUALISER COMPOSER HELPERS ---
        function createDefaultVisualizerLayer(layerNumber = 1) {
            return {
                id: 'vis_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
                style: 'bars',
                layer: layerNumber,
                blend: 'source-over',
                gradient: 'horizontal',
                align: 'center',
                hPosition: 0,
                vPosition: 0,
                amplitude: 1,
                spacing: 0,
                rotate: 0,
                flipH: false,
                flipV: false,
                randomize: false,
                mirror: true,
                hidden: false,
                drawMode: 'fill',
                matrixCharacters: 'japanese',
                matrixSpawn: 'default',
                colors: ['#00d8ff', '#75b2de', '#ff4fa3', '#ffb84d', '#000000', '#000000']
            };
        }

        function loadVisualizerPresets() {
            try {
                return JSON.parse(localStorage.getItem(VISUALIZER_STORAGE_KEY) || '{}');
            } catch (err) {
                console.warn('Could not read visualizer presets:', err);
                return {};
            }
        }

        function saveVisualizerPresets() {
            localStorage.setItem(VISUALIZER_STORAGE_KEY, JSON.stringify(savedVisualizerPresets));
        }

        function loadActiveVisualizerStack() {
            try {
                const raw = localStorage.getItem(VISUALIZER_ACTIVE_STACK_KEY);
                if (!raw) return [createDefaultVisualizerLayer(1)];
                const parsed = JSON.parse(raw);
                const storedLayers = Array.isArray(parsed) ? parsed : parsed.layers;
                if (!Array.isArray(storedLayers) || storedLayers.length === 0) return [createDefaultVisualizerLayer(1)];
                return storedLayers.map((layer, index) => ({
                    ...normalizeVisualizerLayer(layer, index + 1),
                    id: 'vis_' + Date.now().toString(36) + '_' + index + '_' + Math.random().toString(36).slice(2, 5)
                }));
            } catch (err) {
                console.warn('Could not read active visualizer stack:', err);
                return [createDefaultVisualizerLayer(1)];
            }
        }

        function saveActiveVisualizerStack() {
            try {
                const payload = {
                    app: 'Onda Media Player',
                    type: 'onda-active-visualizer-stack',
                    version: 1,
                    savedAt: new Date().toISOString(),
                    layers: visualizerLayers.map((layer, index) => {
                        const normal = normalizeVisualizerLayer(layer, index + 1);
                        return {
                            style: normal.style,
                            layer: normal.layer,
                            blend: normal.blend,
                            gradient: normal.gradient,
                            align: normal.align,
                            hPosition: normal.hPosition,
                            vPosition: normal.vPosition,
                            amplitude: normal.amplitude,
                            spacing: normal.spacing,
                            rotate: normal.rotate,
                            flipH: normal.flipH,
                            flipV: normal.flipV,
                            randomize: normal.randomize,
                            mirror: normal.mirror,
                            hidden: normal.hidden,
                            drawMode: normal.drawMode,
                            matrixCharacters: normal.matrixCharacters,
                            matrixSpawn: normal.matrixSpawn,
                            colors: (normal.colors || []).map(sanitizeHexColor).slice(0, 6)
                        };
                    })
                };
                localStorage.setItem(VISUALIZER_ACTIVE_STACK_KEY, JSON.stringify(payload));
            } catch (err) {
                console.warn('Could not save active visualizer stack:', err);
                showToast('Could not save visualiser settings. Browser storage may be blocked.');
            }
        }

        function syncVisibleVisualizerCardsToState() {
            document.querySelectorAll('.visual-layer-card').forEach(card => {
                try {
                    syncVisualizerLayerFromCard(card);
                } catch (err) {
                    console.warn('Could not sync visualiser layer before local save:', err);
                }
            });
        }

        function saveLocalUiStateCheckpoint(reason = 'checkpoint') {
            try {
                // A resize/orientation notification has not changed music, playlists
                // or visualiser presets. Avoid serialising the entire Library (and
                // every visible layer) for each Android viewport/keyboard resize.
                const layoutOnly = reason === 'screen-resize' ||
                    reason === 'screen-orientation-change' ||
                    reason === 'screen-orientation-change-settled';
                // Drawer visibility, tab navigation and browse-only Library view
                // changes are UI checkpoints, not catalogue/visualiser edits.
                // Persist their small UI keys below, but never serialise a large
                // Library or mirror its audio metadata into IndexedDB for them.
                const libraryDrawerOnly = reason === 'library-drawer-open' ||
                    reason === 'library-drawer-close' ||
                    reason === 'library-drawer-closed' ||
                    reason === 'library-drawer-resize' ||
                    reason === 'library-drawer-corner-resize';
                const navigationOnly = reason.startsWith('screen-change-before:') ||
                    reason.startsWith('screen-change-after:') ||
                    reason.startsWith('mobile-library-view:');
                const lifecycleOnly = ['visibility-hidden','pagehide','beforeunload'].includes(reason);
                if (!layoutOnly && !libraryDrawerOnly && !navigationOnly && !lifecycleOnly) {
                    syncVisibleVisualizerCardsToState();
                    saveActiveVisualizerStack();
                    if (typeof saveActiveLibraryState === 'function') saveActiveLibraryState(`ui:${reason}`);
                }

                const activeTab = document.querySelector('.viewport-content.active-content')?.id;
                if (activeTab) localStorage.setItem(ACTIVE_WORKSPACE_TAB_KEY, activeTab);
                if (libraryDrawer) localStorage.setItem(LIBRARY_MOBILE_VIEW_KEY, libraryDrawer.dataset.mobileView || 'results');

                localStorage.setItem(LOCAL_UI_SAVE_EVENT_KEY, JSON.stringify({
                    reason,
                    savedAt: new Date().toISOString()
                }));
            } catch (err) {
                console.warn('Could not save local UI checkpoint:', err);
            }
        }

        function restoreLocalUiScreen() {
            try {
                const savedMobileView = localStorage.getItem(LIBRARY_MOBILE_VIEW_KEY);
                if (savedMobileView && ['results', 'recents', 'playlists', 'help'].includes(savedMobileView)) {
                    setMobileLibraryView(savedMobileView);
                }

                const savedTab = localStorage.getItem(ACTIVE_WORKSPACE_TAB_KEY);
                if (savedTab || localStorage.getItem('ondaMainPlaybackViewV1')) {
                    switchWorkspaceTab(localStorage.getItem('ondaMainPlaybackViewV1') === 'queue' ? 'tab-queue' : 'tab-library');
                }
            } catch (err) {
                console.warn('Could not restore local UI screen:', err);
            }
        }

        function cloneVisualizerLayer(layer) {
            const normalized = normalizeVisualizerLayer(layer, (parseInt(layer.layer, 10) || 1) + 1);
            return {
                ...normalized,
                id: 'vis_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
                layer: (parseInt(layer.layer, 10) || 1) + 1,
                colors: Array.isArray(layer.colors) ? [...layer.colors].slice(0, 6) : ['#00d8ff', '#75b2de', '#000000', '#000000', '#000000', '#000000']
            };
        }

        function clampNumber(value, min, max, fallback = min) {
            const number = Number(value);
            if (!Number.isFinite(number)) return fallback;
            return Math.min(max, Math.max(min, number));
        }

        function normalizeVisualizerLayer(layer = {}, fallbackLayerNumber = 1) {
            const base = createDefaultVisualizerLayer(fallbackLayerNumber);
            const colors = Array.isArray(layer.colors) ? layer.colors.map(sanitizeHexColor).slice(0, 6) : base.colors;
            while (colors.length < 6) colors.push('#000000');
            return {
                ...base,
                ...layer,
                id: layer.id || base.id,
                style: layer.style || base.style,
                layer: Math.max(1, parseInt(layer.layer, 10) || fallbackLayerNumber),
                blend: layer.blend || base.blend,
                gradient: ['horizontal', 'vertical', 'radial', 'random'].includes(layer.gradient) ? layer.gradient : base.gradient,
                align: ['left', 'center', 'right'].includes(layer.align) ? layer.align : base.align,
                hPosition: clampNumber(layer.hPosition ?? layer.positionH, -5, 5, 0),
                vPosition: clampNumber(layer.vPosition ?? layer.positionV, -5, 5, 0),
                amplitude: clampNumber(layer.amplitude, 0.25, 5, 1),
                spacing: clampNumber(layer.spacing, 0, 3, 0),
                rotate: [0, 90, 180, 270].includes(parseInt(layer.rotate, 10)) ? parseInt(layer.rotate, 10) : 0,
                flipH: Boolean(layer.flipH),
                flipV: Boolean(layer.flipV),
                randomize: Boolean(layer.randomize || layer.randomise || layer.randomizePoints),
                mirror: layer.mirror === false ? false : true,
                hidden: Boolean(layer.hidden),
                drawMode: ['fill', 'outline', 'line'].includes(layer.drawMode) ? layer.drawMode : base.drawMode,
                matrixCharacters: ['japanese', 'runes', 'alien'].includes(layer.matrixCharacters) ? layer.matrixCharacters : (layer.characterSet === 'runes' ? 'runes' : (layer.characterSet === 'alien' ? 'alien' : 'japanese')),
                matrixSpawn: ['default', 'center', 'semi', 'random'].includes(layer.matrixSpawn) ? layer.matrixSpawn : (layer.spawnPoint || 'default'),
                colors
            };
        }

        function sanitizeHexColor(value) {
            return /^#[0-9a-fA-F]{6}$/.test(value || '') ? value : '#000000';
        }

        function colorIsBlank(value) {
            const c = sanitizeHexColor(value).toLowerCase();
            return c === '#000000';
        }



        const MATRIX_CHARACTER_SETS = {
            japanese: 'ｦ ｧ ｨ ｩ ｪ ｫ ｬ ｭ ｮ ｯ ｱ ｲ ｳ ｴ ｵ ｶ ｷ ｸ ｹ ｺ ｻ ｼ ｽ ｾ ｿ'.split(/\s+/),
            runes: 'ᚠ ᚥ ᚦ ᚨ ᚩ ᚬ ᚱ ᚲ ᚷ ᚹ ᚺ ᚼ ᚾ ᛁ ᛃ ᛅ ᛇ ᛈ ᛉ ᛊ ᛏ ᛒ ᛖ ᛗ ᛟ'.split(/\s+/),
            alien: '∀ ∁ ∂ ∃ ∄ ∅ ∇ ∈ ∉ ∋ ∌ ∏ ∐ ∑ ∝ ∞ ∟ ∠ ∡ ∢ ∧ ∨ ∩ ∪ ∫'.split(/\s+/)
        };

        const VISUAL_COLOR_PALETTE_GROUPS = [
            ['#d8a8cc', '#af63a5', '#a80084', '#79005b', '#50002f'],
            ['#d7a4b1', '#b05d78', '#a7002a', '#760016', '#520007'],
            ['#d8bea8', '#b37e62', '#a33f00', '#783d00', '#513000'],
            ['#e7d99a', '#c2a146', '#c38200', '#8b7800', '#585500'],
            ['#d0d9a8', '#a5ad63', '#78a000', '#446f00', '#234700'],
            ['#a8c8d9', '#6399ad', '#00669c', '#00436f', '#00264f'],
            ['#bca8d8', '#7c62ad', '#4b00a0', '#3d006f', '#2d004f']
        ];

        function buildVisualPaletteHtml(currentColor = '#00d8ff') {
            const swatches = [];
            swatches.push(`<button type="button" class="vis-palette-swatch blank-swatch" data-color="#000000" title="Blank / ignore this colour"></button>`);
            let swatchIndex = 0;
            VISUAL_COLOR_PALETTE_GROUPS.forEach(group => {
                group.forEach(color => {
                    swatches.push(`<button type="button" class="vis-palette-swatch vis-palette-swatch-${swatchIndex}" data-color="${color}" title="${color}"></button>`);
                    swatchIndex += 1;
                });
            });
            return `${swatches.join('')}<div class="visual-custom-color-row"><span>Custom colour</span><input type="color" class="vis-custom-color-input" value="${sanitizeHexColor(currentColor) === '#000000' ? '#00d8ff' : sanitizeHexColor(currentColor)}"></div>`;
        }

        function setVisualColorChip(chip, color) {
            const safe = sanitizeHexColor(color);
            chip.dataset.color = safe;
            chip.classList.add('visual-color-chip');
            chip.style.setProperty('--visual-chip-color', safe);
            chip.setAttribute('data-color', safe);
            chip.title = safe === '#000000' ? 'Blank / ignored' : safe;
        }

        function openVisualColorPalette(card, chip) {
            const palette = card.querySelector('.visual-color-palette');
            if (!palette || !chip) return;
            const wasOpenForSame = palette.dataset.colorIndex === chip.dataset.colorIndex && !palette.hidden;
            if (wasOpenForSame) {
                palette.hidden = true;
                palette.dataset.colorIndex = '';
                return;
            }
            palette.dataset.colorIndex = chip.dataset.colorIndex;
            palette.innerHTML = buildVisualPaletteHtml(chip.dataset.color || '#00d8ff');
            palette.hidden = false;
        }

        function getLayerColors(layer) {
            const colors = (layer.colors || []).map(sanitizeHexColor).filter(c => !colorIsBlank(c));
            return colors.length ? colors : ['#75b2de', '#e0a360', '#ff4fa3'];
        }

        let activeVisualLayerForDraw = null;

        function pickColor(colors, index, sample = null) {
            if (!colors || colors.length === 0) return '#75b2de';
            const layer = activeVisualLayerForDraw;
            const mode = layer?.gradient || 'horizontal';
            let pickedIndex = index;

            if (mode === 'vertical') {
                const level = sample === null ? (index % colors.length) / Math.max(1, colors.length - 1) : clampNumber(sample, 0, 1, 0);
                pickedIndex = Math.floor(level * Math.max(0, colors.length - 1));
            } else if (mode === 'radial') {
                const waveCount = 32;
                const distance = Math.abs((index % waveCount) - (waveCount / 2)) / (waveCount / 2);
                pickedIndex = Math.floor(distance * Math.max(0, colors.length - 1));
            } else if (mode === 'random') {
                pickedIndex = Math.abs(Math.floor(Math.sin((index + 1) * 91.345) * 10000));
            }

            return colors[Math.abs(pickedIndex) % colors.length];
        }

        function hexToRgba(hex, alpha = 1) {
            const clean = sanitizeHexColor(hex).slice(1);
            const r = parseInt(clean.slice(0, 2), 16);
            const g = parseInt(clean.slice(2, 4), 16);
            const b = parseInt(clean.slice(4, 6), 16);
            return `rgba(${r}, ${g}, ${b}, ${alpha})`;
        }

        function renderVisualizerPresetSelect() {
            if (!visualizerPresetSelect) return;
            const current = visualizerPresetSelect.value;
            visualizerPresetSelect.innerHTML = '<option value="">Load saved custom visualiser...</option>';
            Object.keys(savedVisualizerPresets).sort().forEach(name => {
                const option = document.createElement('option');
                option.value = name;
                option.textContent = `⭐ ${name}`;
                visualizerPresetSelect.appendChild(option);
            });
            visualizerPresetSelect.value = current && savedVisualizerPresets[current] ? current : '';
        }

        function renderVisualizerLayerCards() {
            if (!visualizerLayerList) return;
            visualizerLayerList.innerHTML = '';
            visualizerLayers = visualizerLayers.map((layer, index) => normalizeVisualizerLayer(layer, index + 1));
            visualizerLayers
                .slice()
                .sort((a, b) => (parseInt(a.layer, 10) || 1) - (parseInt(b.layer, 10) || 1))
                .forEach((layer, index) => {
                    const card = document.createElement('div');
                    card.className = 'visual-layer-card';
                    if (layer.hidden) card.classList.add('is-hidden');
                    card.dataset.id = layer.id;

                    const safeColors = [...(layer.colors || [])];
                    while (safeColors.length < 6) safeColors.push('#000000');

                    card.innerHTML = `
                        <div class="visual-layer-head">
                            <span class="visual-layer-title">Equaliser Layer ${index + 1}${layer.hidden ? ' · hidden' : ''}</span>
                            <div class="visual-layer-actions">
                                <button class="tiny-icon-btn btn-hide-layer" title="Show/hide this layer">${layer.hidden ? '◎' : '◉'}</button>
                                <button class="tiny-icon-btn btn-remove-layer" title="Remove this layer">×</button>
                            </div>
                        </div>
                        <div class="visual-field">
                            <label>Wave style</label>
                            <select class="vis-layer-style">
                                <option value="bars">Classic Columns</option>
                                <option value="mountain">Smooth Mountain</option>
                                <option value="led">Retro LED Blocks</option>
                                <option value="symmetric">Pulse Burst</option>
                                <option value="waveline">Neon Waveform</option>
                                <option value="orbs">Orb Chain</option>
                                <option value="ribbon">Layered Ribbon</option>
                                <option value="heartbeat">Heartbeat Line</option>
                                <option value="pixelwave">Pixel Matrix</option>
                                <option value="islands">Floating Islands</option>
                                <option value="matrixcode">Matrix Code Rain</option>
                                <option value="comb">Comb Teeth Lines</option>
                                <option value="gridwarp">Warped Audio Grid</option>
                            </select>
                        </div>
                        <div>
                            <div class="composer-help composer-help-tight">Colours 1–6. Black = ignored / blank.</div>
                            <div class="visual-color-row">
                                ${safeColors.slice(0, 6).map((color, i) => `<button type="button" class="vis-color-chip vis-layer-color visual-color-chip" data-color-index="${i}" data-color="${sanitizeHexColor(color)}" title="Colour ${i + 1}; black means blank"></button>`).join('')}
                            </div>
                            <div class="visual-color-palette" hidden></div>
                        </div>
                        <div class="visual-grid-two">
                            <div class="visual-field">
                                <label>Layer</label>
                                <input type="number" class="vis-layer-order" min="1" max="99" step="1" value="${parseInt(layer.layer, 10) || 1}">
                            </div>
                            <div class="visual-field">
                                <label>Blend</label>
                                <select class="vis-layer-blend">
                                    <option value="source-over">Normal</option>
                                    <option value="lighter">Add Glow</option>
                                    <option value="screen">Screen</option>
                                    <option value="overlay">Overlay</option>
                                    <option value="soft-light">Soft Light</option>
                                    <option value="multiply">Multiply</option>
                                    <option value="color-dodge">Colour Dodge</option>
                                    <option value="difference">Difference</option>
                                </select>
                            </div>
                        </div>
                        <div class="visual-grid-two">
                            <div class="visual-field">
                                <label>Colour blend direction</label>
                                <select class="vis-layer-gradient">
                                    <option value="horizontal">Horizontal</option>
                                    <option value="vertical">Vertical / height</option>
                                    <option value="radial">Radial / centre</option>
                                    <option value="random">Random sparkle</option>
                                </select>
                            </div>
                            <div class="visual-field">
                                <label>Align wave</label>
                                <select class="vis-layer-align">
                                    <option value="left">Left</option>
                                    <option value="center">Centre</option>
                                    <option value="right">Right</option>
                                </select>
                            </div>
                        </div>
                        <div class="visual-grid-two">
                            <div class="visual-field">
                                <label>Position H</label>
                                <input type="number" class="vis-layer-hpos" min="-5" max="5" step="1" value="${clampNumber(layer.hPosition, -5, 5, 0)}">
                            </div>
                            <div class="visual-field">
                                <label>Position V</label>
                                <input type="number" class="vis-layer-vpos" min="-5" max="5" step="1" value="${clampNumber(layer.vPosition, -5, 5, 0)}">
                            </div>
                        </div>
                        <div class="visual-grid-two">
                            <div class="visual-field">
                                <label>Rotate</label>
                                <select class="vis-layer-rotate">
                                    <option value="0">0°</option>
                                    <option value="90">90°</option>
                                    <option value="180">180°</option>
                                    <option value="270">270°</option>
                                </select>
                            </div>
                            <div class="visual-field">
                                <label>Draw mode</label>
                                <select class="vis-layer-drawmode">
                                    <option value="fill">Solid fill</option>
                                    <option value="outline">Outline only</option>
                                    <option value="line">Thin line / comb</option>
                                </select>
                            </div>
                        </div>
                        <div class="matrix-extra-settings">
                            <div class="visual-field">
                                <label>Characters</label>
                                <select class="vis-layer-matrix-chars">
                                    <option value="japanese">Japanese</option>
                                    <option value="runes">Runes</option>
                                    <option value="alien">Alien</option>
                                </select>
                            </div>
                            <div class="visual-check-row matrix-spawn-row">
                                <span class="spawn-point-label">Spawn point</span>
                                <label><input type="radio" class="vis-layer-matrix-spawn" name="matrix-spawn-${layer.id}" value="default" ${layer.matrixSpawn === 'default' ? 'checked' : ''}> Default</label>
                                <label><input type="radio" class="vis-layer-matrix-spawn" name="matrix-spawn-${layer.id}" value="center" ${layer.matrixSpawn === 'center' ? 'checked' : ''}> Center Circle</label>
                                <label><input type="radio" class="vis-layer-matrix-spawn" name="matrix-spawn-${layer.id}" value="semi" ${layer.matrixSpawn === 'semi' ? 'checked' : ''}> Semi Circle</label>
                                <label><input type="radio" class="vis-layer-matrix-spawn" name="matrix-spawn-${layer.id}" value="random" ${layer.matrixSpawn === 'random' ? 'checked' : ''}> Random</label>
                            </div>
                        </div>
                        <div class="visual-field">
                            <label>Amplitude multiplier</label>
                            <div class="visual-range-row">
                                <input type="range" class="vis-layer-amplitude" min="0.25" max="5" step="0.05" value="${clampNumber(layer.amplitude, 0.25, 5, 1)}">
                                <span class="visual-range-readout vis-layer-amplitude-readout">${clampNumber(layer.amplitude, 0.25, 5, 1).toFixed(2)}×</span>
                            </div>
                        </div>
                        <div class="visual-field">
                            <label>Spacing</label>
                            <div class="visual-range-row">
                                <input type="range" class="vis-layer-spacing" min="0" max="3" step="0.1" value="${clampNumber(layer.spacing, 0, 3, 0)}">
                                <span class="visual-range-readout vis-layer-spacing-readout">${clampNumber(layer.spacing, 0, 3, 0).toFixed(1)}</span>
                            </div>
                        </div>
                        <div class="visual-check-row">
                            <label><input type="checkbox" class="vis-layer-mirror" ${layer.mirror !== false ? 'checked' : ''}> Mirror</label>
                            <label><input type="checkbox" class="vis-layer-fliph" ${layer.flipH ? 'checked' : ''}> Flip H</label>
                            <label><input type="checkbox" class="vis-layer-flipv" ${layer.flipV ? 'checked' : ''}> Flip V</label>
                            <label><input type="checkbox" class="vis-layer-randomize" ${layer.randomize ? 'checked' : ''}> Randomise</label>
                        </div>
                        <div class="visual-layer-footer">
                            <button class="tiny-icon-btn btn-duplicate-layer" title="Duplicate this layer below">＋</button>
                            <button class="btn-pill btn-save-visual-stack" title="Save current visualiser stack">💾 Save</button>
                        </div>
                    `;

                    visualizerLayerList.appendChild(card);
                    card.querySelectorAll('.vis-layer-color').forEach((chip, i) => setVisualColorChip(chip, safeColors[i] || '#000000'));
                    card.querySelector('.vis-layer-style').value = layer.style || 'bars';
                    card.querySelector('.vis-layer-blend').value = layer.blend || 'source-over';
                    card.querySelector('.vis-layer-gradient').value = layer.gradient || 'horizontal';
                    card.querySelector('.vis-layer-align').value = layer.align || 'center';
                    card.querySelector('.vis-layer-rotate').value = String(layer.rotate || 0);
                    card.querySelector('.vis-layer-drawmode').value = layer.drawMode || 'fill';
                    card.querySelector('.vis-layer-matrix-chars').value = layer.matrixCharacters || 'japanese';
                    updateMatrixExtraVisibility(card);
                });
        }


        function updateMatrixExtraVisibility(card) {
            const style = card?.querySelector('.vis-layer-style')?.value || '';
            if (card) card.classList.toggle('matrix-active', style === 'matrixcode');
        }

        function syncVisualizerLayerFromCard(card) {
            const layer = visualizerLayers.find(item => item.id === card.dataset.id);
            if (!layer) return;
            layer.style = card.querySelector('.vis-layer-style')?.value || 'bars';
            layer.layer = Math.max(1, parseInt(card.querySelector('.vis-layer-order')?.value, 10) || 1);
            layer.blend = card.querySelector('.vis-layer-blend')?.value || 'source-over';
            layer.gradient = card.querySelector('.vis-layer-gradient')?.value || 'horizontal';
            layer.align = card.querySelector('.vis-layer-align')?.value || 'center';
            layer.hPosition = clampNumber(card.querySelector('.vis-layer-hpos')?.value, -5, 5, 0);
            layer.vPosition = clampNumber(card.querySelector('.vis-layer-vpos')?.value, -5, 5, 0);
            layer.rotate = parseInt(card.querySelector('.vis-layer-rotate')?.value, 10) || 0;
            layer.drawMode = card.querySelector('.vis-layer-drawmode')?.value || 'fill';
            layer.matrixCharacters = card.querySelector('.vis-layer-matrix-chars')?.value || 'japanese';
            layer.matrixSpawn = card.querySelector('.vis-layer-matrix-spawn:checked')?.value || 'default';
            updateMatrixExtraVisibility(card);
            layer.amplitude = clampNumber(card.querySelector('.vis-layer-amplitude')?.value, 0.25, 5, 1);
            layer.spacing = clampNumber(card.querySelector('.vis-layer-spacing')?.value, 0, 3, 0);
            layer.mirror = Boolean(card.querySelector('.vis-layer-mirror')?.checked);
            layer.flipH = Boolean(card.querySelector('.vis-layer-fliph')?.checked);
            layer.flipV = Boolean(card.querySelector('.vis-layer-flipv')?.checked);
            layer.randomize = Boolean(card.querySelector('.vis-layer-randomize')?.checked);
            layer.colors = Array.from(card.querySelectorAll('.vis-layer-color')).map(chip => sanitizeHexColor(chip.dataset.color || chip.value));
            const ampReadout = card.querySelector('.vis-layer-amplitude-readout');
            if (ampReadout) ampReadout.textContent = `${layer.amplitude.toFixed(2)}×`;
            const spacingReadout = card.querySelector('.vis-layer-spacing-readout');
            if (spacingReadout) spacingReadout.textContent = `${layer.spacing.toFixed(1)}`;
            visualizerStyle = layer.style;
            saveActiveVisualizerStack();
        }

        function saveCurrentVisualizerStack() {
            const name = prompt('Name this custom visualiser stack:');
            if (!name || !name.trim()) return;
            const cleanedName = name.trim();
            savedVisualizerPresets[cleanedName] = {
                name: cleanedName,
                savedAt: new Date().toISOString(),
                layers: visualizerLayers.map((layer, index) => {
                    const normal = normalizeVisualizerLayer(layer, index + 1);
                    return {
                        style: normal.style,
                        layer: normal.layer,
                        blend: normal.blend,
                        gradient: normal.gradient,
                        align: normal.align,
                        hPosition: normal.hPosition,
                        vPosition: normal.vPosition,
                        amplitude: normal.amplitude,
                        spacing: normal.spacing,
                        rotate: normal.rotate,
                        flipH: normal.flipH,
                        flipV: normal.flipV,
                        randomize: normal.randomize,
                        mirror: normal.mirror,
                        hidden: normal.hidden,
                        drawMode: normal.drawMode,
                        matrixCharacters: normal.matrixCharacters,
                        matrixSpawn: normal.matrixSpawn,
                        colors: (normal.colors || []).map(sanitizeHexColor).slice(0, 6)
                    };
                })
            };
            saveVisualizerPresets();
            saveActiveVisualizerStack();
            renderVisualizerPresetSelect();
            showToast(`Saved visualiser: ${cleanedName}`);
        }

        function loadVisualizerPreset(name) {
            const preset = savedVisualizerPresets[name];
            if (!preset || !Array.isArray(preset.layers)) return;
            visualizerLayers = preset.layers.map((layer, index) => ({
                ...normalizeVisualizerLayer(layer, index + 1),
                id: 'vis_' + Date.now().toString(36) + '_' + index + '_' + Math.random().toString(36).slice(2, 5)
            }));
            if (visualizerLayers.length === 0) visualizerLayers = [createDefaultVisualizerLayer(1)];
            renderVisualizerLayerCards();
            saveActiveVisualizerStack();
            showToast(`Loaded visualiser: ${name}`);
        }

        function initVisualizerComposerUI() {
            renderVisualizerPresetSelect();
            renderVisualizerLayerCards();

            if (visualizerLayerList) {
                visualizerLayerList.addEventListener('input', (e) => {
                    const card = e.target.closest('.visual-layer-card');
                    if (!card) return;
                    if (e.target.classList.contains('vis-custom-color-input')) {
                        const palette = e.target.closest('.visual-color-palette');
                        const chip = card.querySelector(`.vis-color-chip[data-color-index="${palette?.dataset.colorIndex}"]`);
                        if (chip) setVisualColorChip(chip, e.target.value || '#00d8ff');
                    }
                    syncVisualizerLayerFromCard(card);
                });
                visualizerLayerList.addEventListener('change', (e) => {
                    const card = e.target.closest('.visual-layer-card');
                    if (card) syncVisualizerLayerFromCard(card);
                    saveLocalUiStateCheckpoint('visualiser-field-change');
                });
                visualizerLayerList.addEventListener('focusout', (e) => {
                    const card = e.target.closest('.visual-layer-card');
                    if (card) syncVisualizerLayerFromCard(card);
                    saveLocalUiStateCheckpoint('visualiser-field-blur');
                });
                visualizerLayerList.addEventListener('click', (e) => {
                    const card = e.target.closest('.visual-layer-card');
                    if (!card) return;
                    const layer = visualizerLayers.find(item => item.id === card.dataset.id);
                    if (!layer) return;

                    if (e.target.classList.contains('vis-color-chip')) {
                        e.preventDefault();
                        openVisualColorPalette(card, e.target);
                        return;
                    }

                    if (e.target.classList.contains('vis-palette-swatch')) {
                        e.preventDefault();
                        const palette = e.target.closest('.visual-color-palette');
                        const chip = card.querySelector(`.vis-color-chip[data-color-index="${palette?.dataset.colorIndex}"]`);
                        if (chip) {
                            setVisualColorChip(chip, e.target.dataset.color || '#000000');
                            syncVisualizerLayerFromCard(card);
                        }
                        if (palette) palette.hidden = true;
                        return;
                    }

                    if (e.target.classList.contains('btn-hide-layer')) {
                        syncVisualizerLayerFromCard(card);
                        layer.hidden = !layer.hidden;
                        saveActiveVisualizerStack();
                        renderVisualizerLayerCards();
                        return;
                    }

                    if (e.target.classList.contains('btn-remove-layer')) {
                        if (visualizerLayers.length <= 1) {
                            showToast('Keep at least one visualiser layer.');
                            return;
                        }
                        visualizerLayers = visualizerLayers.filter(item => item.id !== layer.id);
                        saveActiveVisualizerStack();
                        renderVisualizerLayerCards();
                    }

                    if (e.target.classList.contains('btn-duplicate-layer')) {
                        syncVisualizerLayerFromCard(card);
                        visualizerLayers.push(cloneVisualizerLayer(layer));
                        saveActiveVisualizerStack();
                        renderVisualizerLayerCards();
                    }

                    if (e.target.classList.contains('btn-save-visual-stack')) {
                        syncVisualizerLayerFromCard(card);
                        saveCurrentVisualizerStack();
                    }
                });
            }

            if (btnSaveVisualStackMain) {
                btnSaveVisualStackMain.addEventListener('click', () => {
                    document.querySelectorAll('.visual-layer-card').forEach(card => syncVisualizerLayerFromCard(card));
                    saveCurrentVisualizerStack();
                });
            }

            if (btnAddVisualLayer) {
                btnAddVisualLayer.addEventListener('click', () => {
                    const lastLayer = visualizerLayers[visualizerLayers.length - 1] || createDefaultVisualizerLayer(1);
                    visualizerLayers.push(cloneVisualizerLayer(lastLayer));
                    saveActiveVisualizerStack();
                    renderVisualizerLayerCards();
                });
            }

            if (visualizerPresetSelect) {
                visualizerPresetSelect.addEventListener('change', (e) => {
                    if (e.target.value) loadVisualizerPreset(e.target.value);
                });
            }
        }

        function createTrackIdFromParts(parts) {
            const input = parts.filter(Boolean).join('|');
            let hash = 2166136261;
            for (let i = 0; i < input.length; i++) {
                hash ^= input.charCodeAt(i);
                hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
            }
            return 'trk_' + (hash >>> 0).toString(36);
        }

        function createPlayableTrackFromMeta(meta) {
            return {
                name: meta.id,
                libraryId: meta.id,
                fileName: meta.fileName || meta.title || meta.id,
                sourceType: meta.sourceType || (meta.streamUrl ? 'stream' : 'local'),
                streamUrl: meta.streamUrl || null,
                blobFile: meta.blobFile || null,
                needsRelink: (meta.sourceType !== 'stream' && meta.sourceType !== 'reference' && !meta.streamUrl && !meta.blobFile && audioCacheIndexState === 'ready' && !cachedAudioTrackIds.has(meta.id) && !linkedFileTrackIds.has(meta.id))
            };
        }

        function sanitizeTrackForExport(meta) {
            const copy = { ...meta };
            delete copy.blobFile;
            return copy;
        }

        function normalisePlaylistToIds(value) {
            if (Array.isArray(value)) {
                return value.map(item => typeof item === 'string' ? item : item.name || item.libraryId || item.id).filter(Boolean);
            }
            if (value && Array.isArray(value.trackIds)) return value.trackIds.filter(Boolean);
            if (value && Array.isArray(value.tracks)) return value.tracks.map(item => typeof item === 'string' ? item : item.name || item.libraryId || item.id).filter(Boolean);
            return [];
        }

        function playlistIdsToTrackObjects(trackIds) {
            return trackIds
                .map(id => virtualLibrary[id] ? createPlayableTrackFromMeta(virtualLibrary[id]) : null)
                .filter(Boolean);
        }

        function getTrackId(trackLike) {
            return typeof trackLike === 'string' ? trackLike : (trackLike?.name || trackLike?.libraryId || trackLike?.id || null);
        }

        function ensureVirtualLibraryRecordsFromPlaylists() {
            let changed = false;

            const recoverTrack = (trackLike, playlistName = '') => {
                const id = getTrackId(trackLike);
                if (!id || virtualLibrary[id]) return;
                if (trackLike && typeof trackLike === 'object') {
                    virtualLibrary[id] = {
                        id,
                        fileName: trackLike.fileName || trackLike.title || trackLike.name || id,
                        title: trackLike.title || trackLike.fileName || trackLike.name || id,
                        nickname: trackLike.nickname || '',
                        lyrics: trackLike.lyrics || '',
                        tags: Array.isArray(trackLike.tags) ? trackLike.tags : [],
                        playlists: playlistName ? [playlistName] : [],
                        sourceType: trackLike.sourceType || (trackLike.streamUrl ? 'stream' : 'local'),
                        size: trackLike.size || '',
                        sizeBytes: trackLike.sizeBytes || null,
                        streamUrl: trackLike.streamUrl || null,
                        localPath: trackLike.localPath || null,
                        phonePath: trackLike.phonePath || null,
                        desktopPath: trackLike.desktopPath || null,
                        imageUrl: trackLike.imageUrl || null,
                        imageData: trackLike.imageData || null,
                        notes: trackLike.notes || '',
                        recoveredFromPlaylist: true,
                        needsRelink: !(trackLike.streamUrl || trackLike.blobFile),
                        updatedAt: new Date().toISOString()
                    };
                } else {
                    virtualLibrary[id] = {
                        id,
                        fileName: id,
                        title: id,
                        nickname: '',
                        lyrics: '',
                        tags: [],
                        playlists: playlistName ? [playlistName] : [],
                        sourceType: 'local',
                        size: '',
                        streamUrl: null,
                        localPath: null,
                        phonePath: null,
                        desktopPath: null,
                        imageUrl: null,
                        imageData: null,
                        notes: '',
                        recoveredFromPlaylist: true,
                        needsRelink: true,
                        updatedAt: new Date().toISOString()
                    };
                }
                changed = true;
            };

            Object.entries(playlists || {}).forEach(([playlistName, tracks]) => {
                if (Array.isArray(tracks)) tracks.forEach(trackLike => recoverTrack(trackLike, playlistName));
            });
            if (Array.isArray(playlistTracks)) playlistTracks.forEach(trackLike => recoverTrack(trackLike, activePlaylistView || 'Current Queue'));

            if (changed) syncAllTrackPlaylistMetadata();
            return changed;
        }

        function clearLibrarySearchValue(reason = '') {
            if (!dbLibrarySearch) return false;
            if (!dbLibrarySearch.value) return false;
            dbLibrarySearch.value = '';
            userTypedLibrarySearch = false;
            return true;
        }

        function getTrackPlaylistNames(trackId) {
            return Object.entries(playlists)
                .filter(([, tracks]) => Array.isArray(tracks) && tracks.some(track => getTrackId(track) === trackId))
                .map(([name]) => name);
        }

        function ensurePlaylistMeta(name) {
            if (!playlistMeta[name]) playlistMeta[name] = { imageUrl: '', imageData: '', description: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
            if (!playlistMeta[name].createdAt) playlistMeta[name].createdAt = new Date().toISOString();
            return playlistMeta[name];
        }
        const STARTER_PLAYLIST_NAMES_TO_PURGE = new Set(['Favorites', 'Favourites', 'Chill Vocals', 'Work Focus']);

        function purgeEmptyStarterPlaylists() {
            let changed = false;
            STARTER_PLAYLIST_NAMES_TO_PURGE.forEach(name => {
                if (!Object.prototype.hasOwnProperty.call(playlists, name)) return;
                const trackIds = normalisePlaylistToIds(playlists[name]);
                const meta = playlistMeta[name] || {};
                const hasCustomMeta = Boolean(meta.imageUrl || meta.imageData || meta.description);
                if (trackIds.length === 0 && !hasCustomMeta) {
                    delete playlists[name];
                    delete playlistMeta[name];
                    if (activePlaylistView === name) activePlaylistView = null;
                    changed = true;
                }
            });
            return changed;
        }



        function getDefaultArtworkSrc() {
            return 'placeholder.jpg';
        }

        function imageHtmlOrFallback(src, altText = 'Artwork') {
            const safeSrc = escapeHtml(src || getDefaultArtworkSrc());
            const safeAlt = escapeHtml(altText || 'Artwork');
            return `<img src="${safeSrc}" alt="${safeAlt}" onerror="this.onerror=null;this.parentElement.textContent='NO IMAGE';">`;
        }

        function getPlaylistArtwork(name) {
            const meta = ensurePlaylistMeta(name);
            return meta.imageData || meta.imageUrl || '';
        }

        function playlistThumbHtml(name, large = false) {
            const art = getPlaylistArtwork(name);
            const initials = (name || '?').split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase() || '▤';
            const className = large ? 'playlist-thumb-large' : 'playlist-thumb';
            return `<div class="${className}">${imageHtmlOrFallback(art || getDefaultArtworkSrc(), `${name} artwork`) }</div>`;
        }

        function getTrackArtwork(meta) {
            if (!meta) return '';
            if (meta.imageData || meta.imageUrl) return meta.imageData || meta.imageUrl;
            const firstPlaylist = getTrackPlaylistNames(meta.id)[0];
            return firstPlaylist ? getPlaylistArtwork(firstPlaylist) : '';
        }

        function addTrackIdToPlaylist(trackId, playlistName) {
            if (!trackId || !virtualLibrary[trackId] || !playlistName) return false;
            if (!playlists[playlistName]) playlists[playlistName] = [];
            ensurePlaylistMeta(playlistName);
            const exists = playlists[playlistName].some(track => getTrackId(track) === trackId);
            if (!exists) playlists[playlistName].push(createPlayableTrackFromMeta(virtualLibrary[trackId]));
            syncTrackPlaylistMetadata(trackId);
            return !exists;
        }

        function removeTrackIdFromAllPlaylists(trackId) {
            Object.keys(playlists).forEach(name => {
                playlists[name] = normalisePlaylistToIds(playlists[name])
                    .filter(id => id !== trackId)
                    .map(id => virtualLibrary[id] ? createPlayableTrackFromMeta(virtualLibrary[id]) : id);
            });
        }

        function syncTrackPlaylistMetadata(trackId) {
            if (!trackId || !virtualLibrary[trackId]) return;
            virtualLibrary[trackId].playlists = getTrackPlaylistNames(trackId);
        }

        function syncAllTrackPlaylistMetadata() {
            const memberships = new Map();
            for (const [name, tracks] of Object.entries(playlists)) {
                if (!Array.isArray(tracks)) continue;
                for (const id of new Set(tracks.map(getTrackId))) {
                    if (!memberships.has(id)) memberships.set(id, []);
                    memberships.get(id).push(name);
                }
            }
            for (const [id, meta] of Object.entries(virtualLibrary)) {
                if (meta) meta.playlists = memberships.get(id) || [];
            }
        }

        function loadRecentTrackIds() {
            try {
                const parsed = JSON.parse(localStorage.getItem(HISTORY_STORAGE_KEY) || '[]');
                return Array.isArray(parsed) ? parsed.filter(Boolean).slice(0, 50) : [];
            } catch (err) {
                console.warn('Could not load Onda history:', err);
                return [];
            }
        }

        function saveRecentTrackIds() {
            try {
                localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(recentTrackIds.slice(0, 50)));
                if (typeof saveActiveLibraryState === 'function') saveActiveLibraryState('history-update');
            } catch (err) {
                console.warn('Could not save Onda history:', err);
            }
        }

        function rememberRecentTrack(trackId) {
            if (!trackId) return;
            const existingIndex = recentTrackIds.indexOf(trackId);
            if (existingIndex !== -1) recentTrackIds.splice(existingIndex, 1);
            recentTrackIds.unshift(trackId);
            while (recentTrackIds.length > 50) recentTrackIds.pop();
            saveRecentTrackIds();
            renderHistoryTab();
        }

        function getDisplayTitle(meta) {
            return meta?.nickname || meta?.title || meta?.fileName || meta?.id || 'Unknown Track';
        }

        function sourceStatus(meta) {
            if (!meta) return 'unknown';
            if (meta.sourceType === 'stream' || meta.streamUrl) return 'stream';
            if (meta.sourceType === 'reference') return 'external reference';
            const midi = meta.sourceType === 'midi';
            if (meta.blobFile) return midi ? 'MIDI ready' : 'local ready';
            if (cachedAudioTrackIds.has(meta.id)) return midi ? 'MIDI cached' : 'local cached';
            if (meta.needsRelink === true) return 'needs relink';
            if (linkedFileTrackIds.has(meta.id)) return midi ? 'MIDI linked' : 'file linked';
            // Do not label the audio missing until BOTH storage inventories have finished.
            return audioCacheIndexState === 'ready' && linkedFileIndexState !== 'pending'
                ? 'needs relink' : 'cache not verified';
        }

        function addTrackToQueueFromLibrary(trackId, playNow = true) {
            const meta = virtualLibrary[trackId];
            if (!meta) return;
            const track = createPlayableTrackFromMeta(meta);
            const existingIndex = playlistTracks.findIndex(item => getTrackId(item) === trackId);
            if (existingIndex === -1) {
                playlistTracks.push(track);
                if (playNow) return switchTrack(playlistTracks.length - 1);
            } else if (playNow) {
                return switchTrack(existingIndex);
            }
            if (!playNow) {
                updateNowPlayingPlaylistPanel();
                if (existingIndex === -1) saveActiveLibraryState('add-to-active-queue');
                showToast(existingIndex === -1
                    ? `Queued: ${getDisplayTitle(meta)}` : 'Already in the current queue.');
            }
        }

        function showSharedTrackInfo(id){
            const meta=virtualLibrary[id];if(!meta)return;
            const body=document.getElementById('onda-track-info-content');body.replaceChildren();
            const title=document.createElement('h3');title.textContent=getDisplayTitle(meta);body.append(title);
            for(const [label,value] of [['File',meta.fileName],['Artist',meta.artist],['Album',meta.album],['Duration',queueDurationLabel(meta)],['Source',sourceStatus(meta)],['Location',meta.localPath],['Playlists',getTrackPlaylistNames(id).join(', ')],['Tags',(meta.tags||[]).join(', ')]]){if(value){const line=document.createElement('p');line.textContent=label+': '+value;body.append(line);}}
            showModal('modal-track-info-shared');
        }
        // Priority requests are queue-local stable IDs, never saved playlist edits.
        function reconcilePlayNext() {
            const ids = new Set(playlistTracks.map(getTrackId));
            pendingPlayNextIds = [...new Set(pendingPlayNextIds.filter(id => ids.has(id) && id !== currentFile?.name && virtualLibrary[id]))];
            return pendingPlayNextIds;
        }

        function getStableShuffleDisplayIds() {
            const ids = playlistTracks.map(getTrackId).filter(Boolean);
            shuffleDisplayIds = [...new Set([...shuffleDisplayIds.filter(id=>ids.includes(id)), ...ids])];
            return shuffleDisplayIds.slice();
        }

        function anchorPlayNextBlock() {
            const priority = reconcilePlayNext();
            if (!priority.length) return;
            const prior = playlistTracks.slice();
            const active = prior[currentTrackIndex];
            const shuffled = isShuffle ? shuffleQueue.map(i=>prior[i]).filter(Boolean).map(getTrackId) : [];
            const block = priority.map(id=>prior.find(t=>getTrackId(t)===id)).filter(Boolean);
            const remaining = prior.filter(t=>!priority.includes(getTrackId(t)));
            const currentId = currentFile?.name;
            const anchor = currentId ? remaining.findIndex(t=>getTrackId(t)===currentId) : -1;
            remaining.splice(anchor+1,0,...block);
            playlistTracks = remaining;
            currentTrackIndex = currentId ? remaining.findIndex(t=>t===active && getTrackId(t)===currentId) : -1;
            if (currentTrackIndex<0 && currentId) currentTrackIndex = remaining.findIndex(t=>getTrackId(t)===currentId);
            if (isShuffle) {
                shuffleQueue = [...new Set([...priority,...shuffled])].map(id=>remaining.findIndex(t=>getTrackId(t)===id)).filter(i=>i>=0 && i!==currentTrackIndex);
                shuffleSignature = getPlaylistSignature();
                const display = getStableShuffleDisplayIds().filter(id=>!priority.includes(id));
                display.splice(display.indexOf(currentId)+1,0,...priority);
                shuffleDisplayIds = display;
            }
        }

        function repositionTrackInQueue(id,next){
            if(!virtualLibrary[id] || id===currentFile?.name || virtualLibrary[id].sourceType==='reference') return;
            reconcilePlayNext();
            if(next && pendingPlayNextIds.includes(id)) { showToast('Already scheduled to play next.'); return; }
            if(isShuffle && shuffleSignature!==getPlaylistSignature()) resetShuffleQueue(currentTrackIndex);
            const prior=playlistTracks.slice(), currentId=currentFile?.name;
            const upcoming=isShuffle?shuffleQueue.map(i=>getTrackId(prior[i])).filter(Boolean):[];
            const item=prior.find(t=>getTrackId(t)===id)||createPlayableTrackFromMeta(virtualLibrary[id]);
            pendingPlayNextIds=pendingPlayNextIds.filter(x=>x!==id);
            playlistTracks=prior.filter(t=>getTrackId(t)!==id);
            if(next) {
                playlistTracks.push(item);
                pendingPlayNextIds.push(id);
            } else {
                playlistTracks.push(item);
            }
            currentTrackIndex=currentId?playlistTracks.findIndex(t=>getTrackId(t)===currentId):-1;
            if(isShuffle){
                shuffleQueue=[...new Set([...upcoming.filter(x=>x!==id),id])].map(x=>playlistTracks.findIndex(t=>getTrackId(t)===x)).filter(i=>i>=0&&i!==currentTrackIndex);
                shuffleSignature=getPlaylistSignature();
                if(!next) shuffleDisplayIds=[...getStableShuffleDisplayIds().filter(x=>x!==id),id];
            }
            anchorPlayNextBlock();
            nextPrefetch=null;
            checkpointPlaybackQueue();
            prefetchNextLocalTrack();
            saveActiveLibraryState(next?'manual-play-next':'manual-queue-end');
            updateNowPlayingPlaylistPanel();
            showToast(next?'Scheduled to play next.':'Moved to end of queue.');
        }

        function removeTrackFromActiveQueue(id){
            const i=playlistTracks.findIndex(t=>getTrackId(t)===id);
            if(i<0||id===currentFile?.name)return;
            const upcoming=isShuffle?shuffleQueue.map(i=>playlistTracks[i]).filter(Boolean):[];
            playlistTracks.splice(i,1);if(i<currentTrackIndex)currentTrackIndex--;
            pendingPlayNextIds=pendingPlayNextIds.filter(x=>x!==id);
            shuffleDisplayIds=shuffleDisplayIds.filter(x=>x!==id);
            if(isShuffle){shuffleQueue=upcoming.map(t=>playlistTracks.indexOf(t)).filter(i=>i>=0&&i!==currentTrackIndex);shuffleSignature=getPlaylistSignature();}
            nextPrefetch=null;checkpointPlaybackQueue();prefetchNextLocalTrack();
            saveActiveLibraryState('remove-from-active-queue');updateNowPlayingPlaylistPanel();showToast('Removed from queue. Library and playlists unchanged.');
        }
        async function downloadSavedTrack(id){
            const meta=virtualLibrary[id];if(!meta)return;let blob=meta.blobFile;
            if(!blob){try{const record=await idbGetAudioFile(id);blob=record?.file||record?.blob;}catch(_){}}
            if(!blob){showToast('No cached audio available to export.');return;}
            const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=meta.fileName||'onda-track';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
        }
        function openTrackActions(id){
            const meta=virtualLibrary[id];if(!meta)return;
            document.getElementById('onda-track-action-title').textContent=getDisplayTitle(meta);
            const list=document.getElementById('onda-track-action-list');list.replaceChildren();
            const current=id===currentFile?.name,queued=playlistTracks.some(t=>getTrackId(t)===id);
            for(const [symbol,label,handler,disabled] of [['⏭','Play Next',()=>repositionTrackInQueue(id,true),current||meta.sourceType==='reference'],['☷','Move to end of queue',()=>repositionTrackInQueue(id,false),current],['↓','Export audio file',()=>downloadSavedTrack(id),meta.sourceType==='stream'||meta.sourceType==='reference'],['×','Remove from queue',()=>removeTrackFromActiveQueue(id),current||!queued]]){
                const b=document.createElement('button');b.type='button';b.className='btn-pill onda-track-menu-action';b.disabled=!!disabled;
                const icon=document.createElement('span');icon.textContent=symbol;icon.setAttribute('aria-hidden','true');const text=document.createElement('span');text.textContent=label;b.append(icon,text);
                b.addEventListener('click',()=>{closeModal('modal-track-actions');handler();});list.append(b);
            }showModal('modal-track-actions');
        }
        function buildTrackRow(trackId, compact = false, syncedMembership = false) {
            const meta = virtualLibrary[trackId];
            if (!meta) return null;
            const row = document.createElement('div');
            row.className = compact ? 'library-mini-row' : 'library-result-row';
            if (!compact && selectedLibraryIds.has(trackId)) row.classList.add('selected');
            row.dataset.trackId = trackId;
            const playlistsForTrack = syncedMembership ? (meta.playlists || []) : getTrackPlaylistNames(trackId);
            const tags = Array.isArray(meta.tags) ? meta.tags.slice(0, compact ? 2 : 6) : [];
            const selectIndicator = (!compact)
                ? `<button type="button" class="selection-indicator" aria-label="Select ${escapeHtml(getDisplayTitle(meta))}" aria-pressed="${selectedLibraryIds.has(trackId)}">${selectedLibraryIds.has(trackId) ? '✓' : ''}</button>`
                : '';
            row.innerHTML = `
                <div class="library-row-main">
                    ${selectIndicator}
                    <div class="library-track-text-wrap">
                        <div class="library-track-title">${escapeHtml(getDisplayTitle(meta))}</div>
                        <div class="library-track-meta library-file-line">${escapeHtml(meta.fileName || meta.id)} · ${escapeHtml(sourceStatus(meta))}</div>
                        ${compact ? '' : `<div class="library-track-meta library-playlist-line">${escapeHtml(playlistsForTrack.length ? playlistsForTrack.join(' / ') : 'No playlist assigned')}</div>`}
                    </div>
                    ${compact ? '' : `<div class="library-row-buttons"><button aria-label="Play" data-onda-action="play" class="btn-pill btn-db-play-track" data-track-id="${trackId}" title="Play"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5v14l12-7z" fill="currentColor" stroke="none"/></svg></button>${sourceStatus(meta) === 'needs relink' ? `<button aria-label="Reconnect saved track" data-onda-action="reconnect" type="button" class="btn-pill btn-db-reconnect-track" data-track-id="${trackId}" title="Reconnect this saved track"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m10 13 4-4M8 16l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0M16 8l1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0" transform="translate(1 0) scale(.92)"/></svg></button>` : ''}<button aria-label="Track information" data-onda-action="info" class="btn-pill btn-db-info-track" data-track-id="${trackId}" title="Info"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="6" r="1.5" fill="currentColor" stroke="none"/><path d="M12 10v8"/></svg></button><button aria-label="Add to playlist" data-onda-action="add" class="btn-pill btn-onda-add-playlist" data-track-id="${trackId}" title="Add to playlist"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg></button><button type="button" data-onda-action="more" class="btn-pill btn-onda-track-more" title="More track actions" aria-label="More track actions"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button></div>`}
                </div>
                ${tags.length ? `<div class="library-row-tags">${tags.map(tag => `<span class="mini-tag">${escapeHtml(tag)}</span>`).join('')}</div>` : ''}
            `;
            return row;
        }

        function escapeHtml(value) {
            return String(value ?? '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }

        function buildHistorySquareCard(trackId, index) {
            const meta = virtualLibrary[trackId];
            if (!meta) return null;
            const playlistsForTrack = getTrackPlaylistNames(trackId);
            const tags = Array.isArray(meta.tags) ? meta.tags.slice(0, 2) : [];
            const card = document.createElement('div');
            card.className = 'history-square-card';
            card.dataset.historyTrackId = trackId;
            card.title = 'Play this recent track';
            card.innerHTML = `
                <div class="history-card-index">${index + 1}</div>
                <div class="history-card-title">${escapeHtml(getDisplayTitle(meta))}</div>
                <div>
                    <div class="history-card-meta library-file-line">${escapeHtml(meta.fileName || meta.id)} · ${escapeHtml(sourceStatus(meta))}</div>
                    ${playlistsForTrack.length ? `<div class="history-card-meta">${escapeHtml(playlistsForTrack.slice(0, 2).join(' / '))}</div>` : ''}
                    ${tags.length ? `<div class="library-row-tags">${tags.map(tag => `<span class="mini-tag">${escapeHtml(tag)}</span>`).join('')}</div>` : ''}
                </div>
            `;
            return card;
        }

        function buildHistoryListRow(trackId, index) {
            const meta = virtualLibrary[trackId];
            if (!meta) return null;
            const row = document.createElement('div');
            row.className = 'library-result-row history-list-row';
            row.dataset.historyTrackId = trackId;
            const tags = Array.isArray(meta.tags) ? meta.tags.slice(0, 4) : [];
            row.innerHTML = `
                <div class="history-list-number">${index + 1}</div>
                <div class="onda-track-text-wrap">
                    <div class="library-track-title">${escapeHtml(getDisplayTitle(meta))}</div>
                    <div class="library-track-meta library-file-line">${escapeHtml(meta.fileName || meta.id)} · ${escapeHtml(sourceStatus(meta))}</div>
                    ${tags.length ? `<div class="library-row-tags">${tags.map(tag => `<span class="mini-tag">${escapeHtml(tag)}</span>`).join('')}</div>` : ''}
                </div>
                <div class="library-row-buttons">
                    <button aria-label="Play" title="Play" data-onda-action="play" class="btn-pill btn-history-play btn-onda-row-play" data-track-id="${trackId}"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5v14l12-7z" fill="currentColor" stroke="none"/></svg></button>
                    <button aria-label="Track information" title="Track information" data-onda-action="info" class="btn-pill btn-history-info" data-track-id="${trackId}"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="6" r="1.5" fill="currentColor" stroke="none"/><path d="M12 10v8"/></svg></button>
                    <button aria-label="Add to playlist" title="Add to playlist" data-onda-action="add" class="btn-pill btn-onda-add-playlist" data-track-id="${trackId}"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg></button><button type="button" data-onda-action="more" class="btn-pill btn-onda-track-more" title="More track actions" aria-label="More track actions"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button>
                </div>
            `;
            return row;
        }

        function renderHistoryTab() {
            const validHistory = recentTrackIds.filter(id => virtualLibrary[id]).slice(0, 50);

            if (historyList) {
                historyList.innerHTML = '';
                if (!validHistory.length) {
                    historyList.innerHTML = '<div class="library-track-meta">No recent tracks yet. Play a file, stream, or playlist track and it will appear here.</div>';
                } else {
                    validHistory.forEach((id, index) => {
                        const row = buildHistoryListRow(id, index);
                        if (row) historyList.appendChild(row);
                    });
                }
            }
        }

        function handleHistoryTrackClick(e) {
            const target = e.target.closest('[data-history-track-id]');
            const trackId = e.target.dataset.trackId || target?.dataset.historyTrackId;
            if (!trackId || !virtualLibrary[trackId]) return;

            if (e.target.classList.contains('btn-history-info')) {
                currentFile = createPlayableTrackFromMeta(virtualLibrary[trackId]);
                currentFile.name = trackId;
                switchWorkspaceTab('tab-library');
                updateMetadataUI();
                return;
            }

            addTrackToQueueFromLibrary(trackId, true);
        }

        function updateBulkActionUI() {
            if (btnDbSelectMode) { btnDbSelectMode.textContent = isLibrarySelectMode ? 'Done' : 'Select'; btnDbSelectMode.setAttribute('aria-pressed', String(isLibrarySelectMode)); }
            const mobileSelectButton = document.getElementById('btn-mobile-select-mode');
            if (mobileSelectButton) {
                mobileSelectButton.setAttribute('aria-pressed', String(isLibrarySelectMode));
                mobileSelectButton.classList.toggle('select-mode-enabled', isLibrarySelectMode);
                mobileSelectButton.title = isLibrarySelectMode ? 'Exit multi-selection' : 'Select multiple tracks';
            }
            if (dbBulkActions) dbBulkActions.classList.toggle('bulk-open', isLibrarySelectMode);
            if (dbSelectionSummary) dbSelectionSummary.textContent = `${selectedLibraryIds.size} selected`;

            const dbPlaylistStrip = document.getElementById('db-playlist-strip');
            if (dbPlaylistStrip) {
                const names = Object.keys(playlists).sort();
                dbPlaylistStrip.innerHTML = `
                    <div class="library-playlist-strip-title">Playlists</div>
                    <div class="library-playlist-strip-grid">
                        ${names.length ? names.map(name => {
                            ensurePlaylistMeta(name);
                            const isActive = activePlaylistView === name;
                            return `<div class="library-playlist-shortcut ${isActive ? 'active' : ''}" data-playlist-name="${escapeHtml(name)}">
                                <div>
                                    <div class="library-track-title">${escapeHtml(name)}</div>
                                    <div class="library-track-meta">${normalisePlaylistToIds(playlists[name] || []).length} tracks</div>
                                </div>
                                <button type="button" class="btn-pill btn-library-view-playlist" data-playlist-name="${escapeHtml(name)}">${isActive ? 'Viewing' : 'View'}</button>
                            </div>`;
                        }).join('') : '<div class="library-track-meta">No playlists yet.</div>'}
                    </div>
                `;
                dbPlaylistStrip.querySelectorAll('[data-playlist-name]').forEach(item => {
                    item.addEventListener('click', () => {
                        const name = item.dataset.playlistName;
                        if (!name) return;
                        activePlaylistView = name;
                        renderPlaylistsList();
                        renderLibraryManager();
                    });
                });
            }

        }

        function toggleLibrarySelectMode(force = null) {
            const next = typeof force === 'boolean' ? force : !isLibrarySelectMode;
            isLibrarySelectMode = next;
            if (!next) selectedLibraryIds.clear();
            if (next) setMobileLibraryView('results');
            setLibraryActionPanel(next ? 'select' : 'none');
            updateBulkActionUI();
            renderLibraryManager();
        }

        function setLibraryActionPanel(action = 'none') {
            const safeAction = ['settings','select'].includes(action) ? action : 'none';
            if (libraryDrawer) libraryDrawer.dataset.drawerAction = safeAction;
            document.getElementById('btn-db-settings-mode')?.setAttribute('aria-expanded', String(safeAction === 'settings'));
            document.querySelectorAll('[data-library-action-panel]').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.libraryActionPanel === safeAction);
            });
            document.querySelectorAll('[data-library-action-section]').forEach(section => {
                section.classList.toggle('active', section.dataset.libraryActionSection === safeAction);
            });
            try { localStorage.setItem('ondaLibraryActionPanel', safeAction); } catch (err) {}
        }

        function toggleSelectedTrack(trackId) {
            if (!trackId || !virtualLibrary[trackId]) return;
            if (selectedLibraryIds.has(trackId)) selectedLibraryIds.delete(trackId);
            else selectedLibraryIds.add(trackId);
            updateBulkActionUI();
            renderLibraryManager();
        }

        function getSelectedTrackIds() {
            return Array.from(selectedLibraryIds).filter(id => virtualLibrary[id]);
        }

        function requireSelection() {
            const ids = getSelectedTrackIds();
            if (!ids.length) {
                showToast('Select at least one library item first.');
                return [];
            }
            return ids;
        }

        function exportSelectedLibraryJson() {
            const ids = requireSelection();
            if (!ids.length) return;
            const tracks = {};
            ids.forEach(id => { tracks[id] = sanitizeTrackForExport(virtualLibrary[id]); });
            const idSet = new Set(ids);
            const selectedPlaylists = {};
            Object.entries(playlists).forEach(([name, value]) => {
                const contained = normalisePlaylistToIds(value).filter(id => idSet.has(id));
                if (contained.length) {
                    selectedPlaylists[name] = { name, ...(playlistMeta[name] || {}), trackIds: contained };
                }
            });
            const data = {
                app: 'Onda Media Player',
                type: 'onda-library',
                version: 1,
                libraryName: `${(libraryNameInput?.value || 'Onda Library').trim() || 'Onda Library'} — selected`,
                libraryKind: 'selected-export',
                exportedAt: new Date().toISOString(),
                tracks,
                playlists: selectedPlaylists,
                playlistMeta,
                visualizerPresets: savedVisualizerPresets
            };
            downloadJsonFile(`${slugifyFileName(data.libraryName)}.json`, data);
            showToast(`Exported ${ids.length} selected tracks.`);
        }

        function openBulkAddPlaylistModal() {
            const ids = requireSelection();
            if (!ids.length) return;
            const count = document.getElementById('bulk-add-count');
            const list = document.getElementById('bulk-playlist-checklist');
            const newInput = document.getElementById('input-bulk-new-playlist');
            if (count) count.textContent = `${ids.length} tracks selected.`;
            if (newInput) newInput.value = '';
            if (list) {
                list.innerHTML = '';
                Object.keys(playlists).sort().forEach(name => {
                    const label = document.createElement('label');
                    label.innerHTML = `<input type="checkbox" value="${escapeHtml(name)}"> <span>${escapeHtml(name)}</span>`;
                    list.appendChild(label);
                });
                if (!Object.keys(playlists).length) list.innerHTML = '<div class="library-track-meta">No playlists yet. Type a new one below.</div>';
            }
            showModal('modal-bulk-add-playlist');
        }

        function applyBulkPlaylistAdd() {
            const ids = requireSelection();
            if (!ids.length) return;
            const checked = Array.from(document.querySelectorAll('#bulk-playlist-checklist input[type="checkbox"]:checked')).map(cb => cb.value);
            const newName = (document.getElementById('input-bulk-new-playlist')?.value || '').trim();
            const targets = [...checked];
            if (newName) {
                if (!playlists[newName]) playlists[newName] = [];
                ensurePlaylistMeta(newName);
                targets.push(newName);
            }
            if (!targets.length) { showToast('Choose or create a playlist first.'); return; }
            let added = 0;
            ids.forEach(id => targets.forEach(name => { if (addTrackIdToPlaylist(id, name)) added++; }));
            syncAllTrackPlaylistMetadata();
            closeModal('modal-bulk-add-playlist');
            renderPlaylistsList();
            renderLibraryManager();
            if (currentFile) updateMetadataUI();
            showToast(`Added ${ids.length} tracks to ${targets.length} playlist(s).`);
        }

        function createPlaylistForSelected() {
            const ids = requireSelection();
            if (!ids.length) return;
            const name = prompt('New playlist name:');
            if (!name || !name.trim()) return;
            const clean = name.trim();
            if (!playlists[clean]) playlists[clean] = [];
            ensurePlaylistMeta(clean);
            ids.forEach(id => addTrackIdToPlaylist(id, clean));
            renderPlaylistsList();
            renderLibraryManager();
            if (currentFile) updateMetadataUI();
            showToast(`Created playlist and added ${ids.length} tracks: ${clean}`);
        }

        function openBulkAttributesModal() {
            const ids = requireSelection();
            if (!ids.length) return;
            const count = document.getElementById('bulk-attribute-count');
            if (count) count.textContent = `${ids.length} tracks selected.`;
            const addInput = document.getElementById('input-bulk-add-tags');
            const removeInput = document.getElementById('input-bulk-remove-tags');
            if (addInput) addInput.value = '';
            if (removeInput) removeInput.value = '';
            showModal('modal-bulk-attributes');
        }

        function parseCommaTags(value) {
            return (value || '').split(',').map(tag => tag.trim()).filter(Boolean);
        }

        function applyBulkAttributes() {
            const ids = requireSelection();
            if (!ids.length) return;
            const addTags = parseCommaTags(document.getElementById('input-bulk-add-tags')?.value || '');
            const removeTags = parseCommaTags(document.getElementById('input-bulk-remove-tags')?.value || '').map(t => t.toLowerCase());
            if (!addTags.length && !removeTags.length) { showToast('No tag changes entered.'); return; }
            ids.forEach(id => {
                const meta = virtualLibrary[id];
                const current = Array.isArray(meta.tags) ? meta.tags.slice() : [];
                const lowerSet = new Set(current.map(tag => tag.toLowerCase()));
                addTags.forEach(tag => { if (!lowerSet.has(tag.toLowerCase())) current.push(tag); });
                const filtered = current.filter(tag => !removeTags.includes(tag.toLowerCase()));
                meta.tags = filtered;
            });
            closeModal('modal-bulk-attributes');
            renderLibraryManager();
            if (currentFile) updateMetadataUI();
            showToast(`Updated tags on ${ids.length} tracks.`);
        }

        function deleteSelectedFromLibrary() {
            const ids = requireSelection();
            if (!ids.length) return;
            const ok = confirm(`Remove ${ids.length} selected track listing(s) from the library JSON? This does not delete actual music files.`);
            if (!ok) return;
            ids.forEach(id => {
                delete virtualLibrary[id];
                removeTrackIdFromAllPlaylists(id);
            });
            playlistTracks = playlistTracks.filter(track => !selectedLibraryIds.has(getTrackId(track)));
            currentTrackIndex=playlistTracks.findIndex(t=>getTrackId(t)===currentFile?.name);
            reconcilePlayNext();nextPrefetch=null;
            recentTrackIds = recentTrackIds.filter(id => !selectedLibraryIds.has(id));
            if (currentFile && selectedLibraryIds.has(currentFile.name)) {
                pauseAudio();
                currentFile = null;
                document.getElementById('now-playing').innerText = 'No Track Loaded';
                document.getElementById('track-nickname-label').innerText = '';
            }
            selectedLibraryIds.clear();
            updateBulkActionUI();
            renderPlaylistsList();
            renderLibraryManager();
            renderHistoryTab();
            showToast('Selected library listing(s) removed.');
        }

        function duplicateStatus(message) {
            const el = document.getElementById('onda-duplicate-status');
            if (el) el.textContent = message;
        }
        function duplicateMetadataScore(meta) {
            return ['nickname','artist','album','genre','year','bpm','key','lyrics','notes','imageData','imageUrl','duration']
                .reduce((score,key)=>score+(meta[key]?1:0),0) + (meta.tags?.length||0);
        }
        async function findExactDuplicateGroups() {
            const byName = new Map();
            for (const meta of Object.values(virtualLibrary)) {
                if (!meta?.id || !meta.fileName || meta.streamUrl || ['stream','reference'].includes(meta.sourceType)) continue;
                const key = meta.fileName;
                if (!byName.has(key)) byName.set(key,[]);
                byName.get(key).push(meta);
            }
            const groups = [];
            let unverified = 0;
            for (const candidates of byName.values()) {
                if (candidates.length<2) continue;
                const clusters=[];
                for (const meta of candidates) {
                    let cached = null;
                    try { const record=await idbGetAudioFile(meta.id); cached=record?.file||record?.blob||null; } catch (_) {}
                    const blob = cached || meta.blobFile;
                    if (!blob || typeof blob.slice!=='function') { unverified++; continue; }
                    let match=null;
                    for (const cluster of clusters) {
                        try { if(await equalImportBytes(blob,cluster[0].blob)) {match=cluster;break;} } catch (_) {}
                    }
                    const entry={meta,blob,cached:Boolean(cached)};
                    if(match) match.push(entry); else clusters.push([entry]);
                }
                for(const cluster of clusters) {
                    if(cluster.length<2) continue;
                    const active=cluster.find(entry=>entry.meta.id===currentFile?.name);
                    const eligible=cluster.filter(entry=>entry.cached);
                    if(!eligible.length || (active && !active.cached)) { unverified+=cluster.length;continue; }
                    const keep=active || eligible.sort((a,b)=>duplicateMetadataScore(b.meta)-duplicateMetadataScore(a.meta))[0];
                    groups.push({keep:keep.meta.id,remove:cluster.filter(entry=>entry!==keep).map(entry=>entry.meta.id),name:keep.meta.fileName,paths:[...new Set(cluster.map(entry=>entry.meta.localPath||entry.meta.fileName))]});
                }
            }
            return {groups,unverified};
        }
        function renderDuplicateReview(groups) {
            const list=document.getElementById('onda-duplicate-results');
            list.replaceChildren();
            groups.forEach((group,index)=>{
                const label=document.createElement('label');
                label.className='onda-duplicate-group';
                const check=document.createElement('input');
                check.type='checkbox';check.checked=true;check.dataset.duplicateGroup=String(index);
                const detail=document.createElement('div');
                const title=document.createElement('strong');title.textContent=group.name;
                const desc=document.createElement('small');desc.textContent=(group.remove.length+1)+' identical copies · keep 1, merge '+group.remove.length;
                const paths=document.createElement('small');paths.textContent=group.paths.join(' | ');
                detail.append(title,desc,paths);label.append(check,detail);list.append(label);
                check.addEventListener('change',syncDuplicateMergeButton);
            });
            syncDuplicateMergeButton();
        }
        function syncDuplicateMergeButton() {
            const selected=[...document.querySelectorAll('#onda-duplicate-results input:checked')].map(el=>duplicateReviewGroups[Number(el.dataset.duplicateGroup)]).filter(Boolean);
            const count=selected.reduce((n,g)=>n+g.remove.length,0);
            const button=document.getElementById('btn-duplicate-merge');
            button.disabled=duplicateReviewBusy||!count;
            button.textContent=count?'Merge '+count+' Duplicate'+(count===1?'':'s'):'Merge Selected';
        }
        async function scanDuplicateLibrary() {
            if(duplicateReviewBusy) return;
            duplicateReviewBusy=true;duplicateReviewGroups=[];renderDuplicateReview([]);
            duplicateStatus('Checking saved file contents…');
            try {
                await localImportChain;
                const result=await findExactDuplicateGroups();
                duplicateReviewGroups=result.groups;
                const count=result.groups.reduce((n,g)=>n+g.remove.length,0);
                duplicateStatus(count+' confirmed duplicate listing(s) in '+result.groups.length+' group(s).'+(result.unverified?' '+result.unverified+' candidate(s) could not be verified and will be kept.':''));
                renderDuplicateReview(result.groups);
            } catch(err) { duplicateStatus('Scan failed. No records changed.'); console.warn(err); }
            finally {duplicateReviewBusy=false;syncDuplicateMergeButton();}
        }
        function remapDuplicateIds(ids,aliases) {
            const seen=new Set();
            const targets=new Set(aliases.values());
            return ids.map(id=>aliases.get(id)||id).filter(id=>{
                if(!targets.has(id)) return true;
                if(seen.has(id)) return false;
                seen.add(id);return true;
            });
        }
        async function mergeReviewedDuplicates(groups) {
            // Re-scan to ensure the review still matches actual bytes and current playback.
            const fresh=(await findExactDuplicateGroups()).groups;
            const aliases=new Map();
            for(const group of groups) {
                const match=fresh.find(g=>g.keep===group.keep && g.remove.length===group.remove.length && group.remove.every(id=>g.remove.includes(id)));
                if(!match) throw Error('Library changed. Scan again before merging.');
                group.remove.forEach(id=>aliases.set(id,group.keep));
            }
            if(!aliases.size)return;
            const backup=buildActiveLibraryAutosavePayload('before-duplicate-cleanup');
            // Persist a separate, non-autorecoverable pre-merge copy before
            // modifying catalogue records. Audio and file handles are untouched.
            const key='duplicate-cleanup-backup-'+Date.now();
            await idbSetState(key,backup);
            await idbSetState('last-duplicate-cleanup-backup',key);
            if(currentFile && aliases.has(currentFile.name)) throw Error('Playing track changed. Scan again.');
            if(pendingActiveLibrarySaveTimer) {clearTimeout(pendingActiveLibrarySaveTimer);pendingActiveLibrarySaveTimer=null;}
            for(const [id,keepId] of aliases) {
                const from=virtualLibrary[id], keep=virtualLibrary[keepId];
                if(!from||!keep) throw Error('Library changed. Scan again.');
                for(const [field,value] of Object.entries(from)) {
                    if(['id','blobFile','fileName','localPath','phonePath','desktopPath','needsRelink','tags','playlists'].includes(field))continue;
                    if((keep[field]===undefined||keep[field]===null||keep[field]==='') && value!=null) keep[field]=value;
                }
                keep.tags=[...new Set([...(Array.isArray(keep.tags)?keep.tags:[]),...(Array.isArray(from.tags)?from.tags:[])])];
                keep.needsRelink=false;
            }
            for(const id of aliases.keys()) delete virtualLibrary[id];
            for(const [name,tracks] of Object.entries(playlists)) {
                playlists[name]=playlistIdsToTrackObjects(remapDuplicateIds(normalisePlaylistToIds(tracks),aliases));
            }
            const oldQueue=playlistTracks, oldCurrent= currentFile;
            const oldIndex=currentTrackIndex;
            const targets=new Set(aliases.values()), seen=new Set();
            pendingPlayNextIds=[...new Set(pendingPlayNextIds.map(id=>aliases.get(id)||id))];
            shuffleDisplayIds=[...new Set(shuffleDisplayIds.map(id=>aliases.get(id)||id))];
            playlistTracks=[];
            oldQueue.forEach((track,index)=>{
                const oldId=getTrackId(track),id=aliases.get(oldId)||oldId;
                if(targets.has(id)) {
                    if(id===oldCurrent?.name && oldIndex>=0 && index!==oldIndex) return;
                    if(seen.has(id)) return;
                    seen.add(id);
                }
                playlistTracks.push(aliases.has(oldId)?createPlayableTrackFromMeta(virtualLibrary[id]):track);
            });
            currentTrackIndex=oldCurrent?playlistTracks.findIndex(track=>track===oldCurrent):-1;
            if(currentTrackIndex<0&&oldCurrent)currentTrackIndex=playlistTracks.findIndex(track=>getTrackId(track)===oldCurrent.name);
            recentTrackIds=[...new Set(recentTrackIds.map(id=>aliases.get(id)||id))].slice(0,50);
            selectedLibraryIds=new Set([...selectedLibraryIds].map(id=>aliases.get(id)||id));
            duplicateCleanupAt=Date.now();
            duplicateCleanupRemovedIds=[...new Set([...duplicateCleanupRemovedIds,...aliases.keys()])];
            syncAllTrackPlaylistMetadata();
            if(isShuffle)resetShuffleQueue(currentTrackIndex);
            saveRecentTrackIds();
            saveActiveLibraryState('manual-duplicate-cleanup');
            await flushActiveLibraryState('manual-duplicate-cleanup');
            renderPlaylistsList();renderLibraryManager();renderHistoryTab();updateNowPlayingPlaylistPanel();
            duplicateReviewGroups=[];renderDuplicateReview([]);
            duplicateStatus('Merged '+aliases.size+' duplicate listing(s). '+Object.keys(virtualLibrary).length+' tracks remain. Cached audio and backup retained.');
            showToast('Merged '+aliases.size+' duplicate listings.');
        }
        function applyDuplicateReview() {
            if(duplicateReviewBusy)return;
            const groups=[...document.querySelectorAll('#onda-duplicate-results input:checked')].map(el=>duplicateReviewGroups[Number(el.dataset.duplicateGroup)]).filter(Boolean);
            if(!groups.length)return;
            duplicateReviewBusy=true;syncDuplicateMergeButton();
            duplicateStatus('Rechecking and saving pre-cleanup backup…');
            const operation=localImportChain.then(()=>mergeReviewedDuplicates(groups));
            localImportChain=operation.catch(()=>{});
            operation.catch(err=>{duplicateStatus(err.message||'Merge could not finish. Check backup and scan again.');console.warn(err);}).finally(()=>{duplicateReviewBusy=false;syncDuplicateMergeButton();});
        }

        function levenshteinDistance(a, b, limit = 2) {
            if (a === b) return 0;
            if (!a || !b) return Math.max(a.length, b.length);
            if (Math.abs(a.length - b.length) > limit) return limit + 1;
            let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
            for (let i = 1; i <= a.length; i++) {
                const curr = [i];
                let rowMin = curr[0];
                for (let j = 1; j <= b.length; j++) {
                    const cost = a[i - 1] === b[j - 1] ? 0 : 1;
                    const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
                    curr[j] = val;
                    rowMin = Math.min(rowMin, val);
                }
                if (rowMin > limit) return limit + 1;
                prev = curr;
            }
            return prev[b.length];
        }

        function matchesLibrarySearch(haystack, search) {
            if (!search) return true;
            if (haystack.includes(search)) return true;
            const fuzz = Math.max(0, Math.min(4, librarySearchFuzziness || 0));
            if (!fuzz) return false;
            const hayTokens = haystack.split(/[^a-z0-9]+/i).filter(Boolean);
            const terms = search.split(/\s+/).filter(Boolean);
            return terms.every(term => {
                if (term.length <= 2) return haystack.includes(term);
                return hayTokens.some(token => {
                    if (token.includes(term) || term.includes(token)) return true;
                    if (Math.abs(token.length - term.length) > fuzz) return false;
                    return levenshteinDistance(token, term, fuzz) <= fuzz;
                });
            });
        }

        const MOBILE_DB_ICON_DEFINITIONS = [
            { key: 'results', icon: '🔎', label: 'Results', description: 'Shows the current library search results.' },
            { key: 'recents', icon: '🕘', label: 'Recents', description: 'Shows the most recently played or loaded tracks.' },
            { key: 'playlists', icon: '📜', label: 'Playlists', description: 'Shows saved playlists and playlist edit controls.' },
            { key: 'help', icon: '?', label: 'Icon Guide', description: 'Explains these mobile buttons and lets you change their display symbols.' },
            { key: 'select', icon: '☑️', label: 'Select Multiple', description: 'Turns on multi-select for bulk playlist/tag/library actions.' },
            { key: 'saveLocal', icon: '💾', label: 'Save Local Now', description: 'Force-saves the current library catalogue and settings to browser storage.' },
            { key: 'exportEverything', icon: '🧰', label: 'Export Everything', description: 'Exports one full backup JSON with library, playlists, history, settings and visualisers.' },
            { key: 'folder', icon: '📁', label: 'Add Folder', description: 'Adds all playable media files from a selected local folder.' },
            { key: 'import', icon: '📥', label: 'Import JSON', description: 'Imports an Onda library, stream add-on, playlist, or presets JSON.' },
            { key: 'export', icon: '📤', label: 'Export Full', description: 'Exports the current full library JSON.' },
            { key: 'streams', icon: '☁️', label: 'Export Streams', description: 'Exports only online stream records as an add-on library.' },
            { key: 'playlistExport', icon: '🧾', label: 'Export Playlist', description: 'Exports a selected playlist JSON.' },
            { key: 'check', icon: '✅', label: 'Check Files', description: 'Checks streams and reports which local files need relinking.' }
        ];

        function getMobileIconDefaults() {
            return Object.fromEntries(MOBILE_DB_ICON_DEFINITIONS.map(item => [item.key, item.icon]));
        }

        function loadMobileIconSettings() {
            try {
                const parsed = JSON.parse(localStorage.getItem(MOBILE_DB_ICON_STORAGE_KEY) || '{}');
                return { ...getMobileIconDefaults(), ...(parsed && typeof parsed === 'object' ? parsed : {}) };
            } catch (err) {
                console.warn('Could not read mobile library icon settings:', err);
                return getMobileIconDefaults();
            }
        }

        function saveMobileIconSettings(settings) {
            try {
                localStorage.setItem(MOBILE_DB_ICON_STORAGE_KEY, JSON.stringify(settings || getMobileIconDefaults()));
                saveLocalUiStateCheckpoint('mobile-icon-settings-save');
            } catch (err) {
                console.warn('Could not save mobile library icon settings:', err);
                showToast('Could not save mobile icon settings.');
            }
        }

        function normalizeMobileIconValue(value, fallback) {
            const clean = String(value || '').trim();
            return clean ? clean.slice(0, 8) : fallback;
        }

        function applyMobileIconSettings() {
            const settings = loadMobileIconSettings();
            MOBILE_DB_ICON_DEFINITIONS.forEach(def => {
                const btn = document.querySelector(`.mobile-db-icon-btn[data-mobile-icon-key="${def.key}"]`);
                if (!btn) return;
                (btn.querySelector('.onda-nav-icon') || btn).textContent = normalizeMobileIconValue(settings[def.key], def.icon);
                btn.title = `${def.label}: ${def.description}`;
            });
            renderMobileIconHelpPanel(settings);
        }

        function renderMobileIconHelpPanel(settings = loadMobileIconSettings()) {
            if (!mobileIconHelpList) return;
            mobileIconHelpList.innerHTML = '';
            MOBILE_DB_ICON_DEFINITIONS.forEach(def => {
                const value = normalizeMobileIconValue(settings[def.key], def.icon);
                const row = document.createElement('div');
                row.className = 'mobile-icon-help-row';
                row.innerHTML = `
                    <div class="mobile-icon-help-preview" data-icon-preview-key="${def.key}">${escapeHtml(value)}</div>
                    <div>
                        <div class="mobile-icon-help-name">${escapeHtml(def.label)}</div>
                        <div class="mobile-icon-help-desc">${escapeHtml(def.description)}</div>
                    </div>
                    <input class="mobile-icon-edit-input" data-icon-edit-key="${def.key}" value="${escapeHtml(value)}" maxlength="8" inputmode="text" aria-label="Change ${escapeHtml(def.label)} icon">
                `;
                mobileIconHelpList.appendChild(row);
            });
        }

        function updateMobileIconSetting(key, value) {
            const def = MOBILE_DB_ICON_DEFINITIONS.find(item => item.key === key);
            if (!def) return;
            const settings = loadMobileIconSettings();
            settings[key] = normalizeMobileIconValue(value, def.icon);
            saveMobileIconSettings(settings);
            applyMobileIconSettings();
            showToast(`${def.label} icon updated.`);
        }

        function resetMobileIconSettings() {
            saveMobileIconSettings(getMobileIconDefaults());
            applyMobileIconSettings();
            showToast('Mobile library icons reset.');
        }

        function isMobileLayoutActive() {
            return document.body.classList.contains('onda-force-mobile-mode') || (window.matchMedia && window.matchMedia('(max-width: 768px)').matches && !document.body.classList.contains('onda-force-desktop-mode'));
        }

        function setMobileLibraryView(view = 'results') {
            if (!libraryDrawer) return;
            const safeView = ['results', 'recents', 'playlists', 'help'].includes(view) ? view : 'results';
            libraryDrawer.dataset.mobileView = safeView;
            libraryDrawer.dataset.drawerWorkspace = 'library';
            libraryDrawer.querySelectorAll('.onda-drawer-pane').forEach(pane => pane.classList.remove('drawer-active'));
            libraryDrawer.querySelectorAll('.onda-drawer-workspaces .mode-tab-btn').forEach(btn => { btn.classList.remove('tab-active'); btn.setAttribute('aria-pressed', 'false'); });
            if (safeView === 'results') { const lib = libraryDrawer.querySelector('.onda-drawer-workspaces [data-mobile-view="results"]'); lib?.classList.add('active-mobile-view'); }
            if (safeView !== 'results') setLibraryActionPanel('none');
            document.querySelectorAll('.mobile-db-icon-btn[data-mobile-view]').forEach(btn => {
                const active = btn.dataset.mobileView === safeView;
                btn.classList.toggle('active-mobile-view', active);
                btn.setAttribute('aria-pressed', String(active));
            });
            try {
                localStorage.setItem(LIBRARY_MOBILE_VIEW_KEY, safeView);
                saveLocalUiStateCheckpoint(`mobile-library-view:${safeView}`);
            } catch (err) {
                console.warn('Could not save mobile library view:', err);
            }
        }

        function promptSearchFuzziness() {
            const current = Math.max(0, Math.min(4, librarySearchFuzziness || 0));
            const raw = prompt('Fuzzy search tolerance: 0 = exact, 1 = small typos, 2+ = looser matches.', String(current));
            if (raw === null) return;
            const next = Math.max(0, Math.min(4, parseInt(raw, 10) || 0));
            librarySearchFuzziness = next;
            localStorage.setItem(FUZZY_SEARCH_STORAGE_KEY, String(next));
            showToast(`Fuzzy search set to ±${next}.`);
            renderLibraryManager();
        }

        function renderLibraryManager() {
            if (!dbLibraryResults) return;
            const finishLibraryRender = window.OndaDiagnostics?.begin('library-render');
            ensureVirtualLibraryRecordsFromPlaylists();
            syncAllTrackPlaylistMetadata();
            updateBulkActionUI();
            const search = (dbLibrarySearch?.value || '').trim().toLowerCase();
            const filter = dbLibraryFilter?.value || 'all';
            const entries = Object.entries(virtualLibrary)
                .filter(([id, meta]) => {
                    const playlistsForTrack = meta.playlists || [];
                    const haystack = [
                        id,
                        meta.fileName,
                        meta.title,
                        meta.nickname,
                        meta.sourceType,
                        meta.streamUrl,
                        meta.localPath,
                        meta.phonePath,
                        meta.desktopPath,
                        ...(Array.isArray(meta.tags) ? meta.tags : []),
                        ...playlistsForTrack
                    ].filter(Boolean).join(' ').toLowerCase();
                    if (search && !matchesLibrarySearch(haystack, search)) return false;
                    if (filter === 'stream') return meta.sourceType === 'stream' || !!meta.streamUrl;
                    if (filter === 'local') return !(meta.sourceType === 'stream' || meta.streamUrl);
                    if (filter === 'missing') return sourceStatus(meta) === 'needs relink';
                    return true;
                })
                .sort((a, b) => getDisplayTitle(a[1]).localeCompare(getDisplayTitle(b[1])));

            const mobileStatus = document.getElementById('onda-library-status');
            if (mobileStatus) {
                const allTracks = Object.values(virtualLibrary);
                const streams = allTracks.filter(meta => meta.sourceType === 'stream' || !!meta.streamUrl).length;
                const cached = allTracks.filter(m => /cached$/.test(sourceStatus(m))).length;
                const relink = allTracks.filter(m => sourceStatus(m)==='needs relink').length;
                mobileStatus.textContent = `${entries.length} shown · ${cached} cached · ${streams} streams · ${relink} relink`;
            }
            visibleLibraryIds = entries.map(([id]) => id);
            selectedLibraryIds = new Set(Array.from(selectedLibraryIds).filter(id => virtualLibrary[id]));
            if (dbSelectionSummary) dbSelectionSummary.textContent = `${selectedLibraryIds.size} selected`;

            dbLibraryResults.innerHTML = entries.length ? '' : '<div class="library-track-meta">No matching tracks in this library yet.</div>';
            const fragment = document.createDocumentFragment();
            entries.forEach(([id]) => {
                const row = buildTrackRow(id, false, true);
                if (row) fragment.appendChild(row);
            });
            dbLibraryResults.appendChild(fragment);

            if (dbRecentList) {
                dbRecentList.innerHTML = '';
                const validRecent = recentTrackIds.filter(id => virtualLibrary[id]).slice(0, 6);
                if (!validRecent.length) dbRecentList.innerHTML = '<div class="library-track-meta">No recent tracks yet.</div>';
                validRecent.forEach(id => {
                    const row = buildTrackRow(id, true, true);
                    if (row) dbRecentList.appendChild(row);
                });
            }

            if (dbPlaylistList) {
                dbPlaylistList.innerHTML = '';
                const names = Object.keys(playlists).sort((a, b) => a.localeCompare(b));
                if (!names.length) {
                    dbPlaylistList.innerHTML = '<div class="library-track-meta">No saved playlists yet.</div>';
                }
                names.forEach(name => {
                    const row = document.createElement('div');
                    row.className = 'library-mini-row onda-drawer-playlist-row';
                    row.dataset.playlistName = name;
                    row.innerHTML = `<div class="library-track-text-wrap"><div class="library-track-title">${escapeHtml(name)}</div><div class="library-track-meta">${normalisePlaylistToIds(playlists[name] || []).length} tracks</div></div><button title="Edit playlist" data-onda-action="edit" type="button" class="btn-pill btn-db-edit-playlist" data-playlist-name="${escapeHtml(name)}" aria-label="Edit ${escapeHtml(name)} playlist"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m4 20 4-.8L20 7l-3-3L5 16zM14 7l3 3"/></svg></button>`;
                    dbPlaylistList.appendChild(row);
                });
            }
            renderHistoryTab();
            finishLibraryRender?.({ trackCount: Object.keys(virtualLibrary).length, visibleCount: entries.length });
        }

        function getLibraryDrawerSavedHeight() {
            try {
                const raw = parseInt(localStorage.getItem(LIBRARY_DRAWER_HEIGHT_KEY) || '', 10);
                return Number.isFinite(raw) && raw > 0 ? raw : null;
            } catch (err) {
                return null;
            }
        }

        function getLibraryDrawerBottomOffset() {
            const bottomPanel = document.getElementById('organon-bottom-panel');
            if (!bottomPanel) return window.matchMedia('(max-width: 768px)').matches ? 62 : 70;
            return Math.max(48, Math.ceil(window.innerHeight - bottomPanel.getBoundingClientRect().top + 8));
        }

        function getLibraryDrawerMinimumTop() {
            const isMobile = window.matchMedia('(max-width: 768px)').matches;
            const topPanel = document.getElementById('organon-top-panel');
            if (!isMobile) return Math.max(28, Math.round(window.innerHeight * 0.08));
            return topPanel ? Math.ceil(topPanel.getBoundingClientRect().bottom + 10) : 178;
        }

        function clampLibraryDrawerHeight(value) {
            const bottomOffset = getLibraryDrawerBottomOffset();
            const minTop = getLibraryDrawerMinimumTop();
            const maxHeight = Math.max(260, window.innerHeight - bottomOffset - minTop);
            const minHeight = Math.min(320, Math.max(220, Math.round(window.innerHeight * 0.28)));
            const fallback = Math.min(Math.round(window.innerHeight * 0.72), 680);
            const raw = Number.isFinite(Number(value)) ? Number(value) : fallback;
            return Math.round(Math.max(minHeight, Math.min(maxHeight, raw)));
        }

        function getCurrentLibraryDrawerHeight() {
            if (!libraryDrawer) return Math.min(Math.round(window.innerHeight * 0.72), 680);
            const rect = libraryDrawer.getBoundingClientRect();
            if (rect.height > 0) return rect.height;
            const saved = getLibraryDrawerSavedHeight();
            return saved || Math.min(Math.round(window.innerHeight * 0.72), 680);
        }

        function getLibraryDrawerSavedWidth() {
            try {
                const raw = parseInt(localStorage.getItem(LIBRARY_DRAWER_WIDTH_KEY) || '', 10);
                return Number.isFinite(raw) && raw > 0 ? raw : null;
            } catch (err) {
                return null;
            }
        }

        function clampLibraryDrawerWidth(value) {
            const minWidth = Math.min(640, Math.max(340, Math.round(window.innerWidth * 0.52)));
            const maxWidth = Math.max(minWidth, window.innerWidth - 80);
            const fallback = Math.min(1320, Math.max(minWidth, window.innerWidth - 280));
            const raw = Number.isFinite(Number(value)) ? Number(value) : fallback;
            return Math.round(Math.max(minWidth, Math.min(maxWidth, raw)));
        }

        function getCurrentLibraryDrawerWidth() {
            if (!libraryDrawer) return Math.min(1320, window.innerWidth - 280);
            const rect = libraryDrawer.getBoundingClientRect();
            if (rect.width > 0) return rect.width;
            const saved = getLibraryDrawerSavedWidth();
            return saved || Math.min(1320, window.innerWidth - 280);
        }

        function applyLibraryDrawerWidth(width, { persist = false } = {}) {
            if (!libraryDrawer) return;
            const isMobile = window.matchMedia('(max-width: 768px)').matches;
            libraryDrawer.classList.toggle('drawer-custom-width', !isMobile);
            if (isMobile) {
                document.documentElement.style.removeProperty('--library-drawer-width');
                document.documentElement.style.removeProperty('--library-drawer-left');
                return;
            }
            const safeWidth = clampLibraryDrawerWidth(width);
            document.documentElement.style.setProperty('--library-drawer-width', `${safeWidth}px`);
            document.documentElement.style.setProperty('--library-drawer-left', `${Math.round((window.innerWidth - safeWidth) / 2)}px`);
            if (persist) {
                try { localStorage.setItem(LIBRARY_DRAWER_WIDTH_KEY, String(safeWidth)); } catch (err) {}
                saveLocalUiStateCheckpoint('library-drawer-corner-resize');
            }
        }

        function applyLibraryDrawerHeight(height, { persist = false } = {}) {
            if (!libraryDrawer) return;
            const safeHeight = clampLibraryDrawerHeight(height);
            const isMobile = window.matchMedia('(max-width: 768px)').matches;
            document.documentElement.style.setProperty('--library-drawer-height', `${safeHeight}px`);

            if (isMobile) {
                const bottomOffset = getLibraryDrawerBottomOffset();
                const minTop = getLibraryDrawerMinimumTop();
                const topEdge = Math.max(minTop, window.innerHeight - bottomOffset - safeHeight);
                document.documentElement.style.setProperty('--mobile-library-drawer-top', `${Math.ceil(topEdge)}px`);
                document.documentElement.style.setProperty('--mobile-library-drawer-bottom', `${bottomOffset}px`);
            }

            if (persist) {
                try { localStorage.setItem(LIBRARY_DRAWER_HEIGHT_KEY, String(safeHeight)); } catch (err) {}
                saveLocalUiStateCheckpoint('library-drawer-resize');
            }
        }

        function syncMobileLibraryDrawerBounds() {
            if (!libraryDrawer) return;
            const savedHeight = getLibraryDrawerSavedHeight();

            if (!isMobileLayoutMode()) {
                document.documentElement.style.removeProperty('--mobile-library-drawer-top');
                document.documentElement.style.removeProperty('--mobile-library-drawer-bottom');
                const savedWidth = getLibraryDrawerSavedWidth();
                if (savedWidth) applyLibraryDrawerWidth(savedWidth, { persist: false });
                if (savedHeight) applyLibraryDrawerHeight(savedHeight, { persist: false });
                return;
            }

            libraryDrawer.classList.remove('drawer-custom-width');
            document.documentElement.style.removeProperty('--library-drawer-width');
            document.documentElement.style.setProperty('--mobile-library-drawer-top', '8px');
            const viewport = window.visualViewport;
            const keyboardInset = viewport && viewport.scale === 1
                ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0;
            const keyboardOpen = keyboardInset > 100;
            libraryDrawer.classList.toggle('onda-keyboard-open', keyboardOpen);
            document.documentElement.style.setProperty('--mobile-library-drawer-bottom', `${keyboardOpen ? keyboardInset + 8 : getLibraryDrawerBottomOffset()}px`);
        }

        function startLibraryDrawerResize(e) {
            if (isMobileLayoutMode()) return;
            if (!libraryDrawer || !libraryDrawer.classList.contains('drawer-open')) return;
            if (e.button !== undefined && e.button !== 0) return;
            isLibraryDrawerResizing = true;
            suppressLibraryDrawerToggleClick = false;
            libraryDrawerResizeStartY = e.clientY || (e.touches && e.touches[0]?.clientY) || 0;
            libraryDrawerResizeStartHeight = getCurrentLibraryDrawerHeight();
            document.body.classList.add('is-resizing-library-drawer');
            try { btnDatabaseEngine?.setPointerCapture?.(e.pointerId); } catch (err) {}
            e.preventDefault();
        }

        function moveLibraryDrawerResize(e) {
            if (!isLibraryDrawerResizing) return;
            const currentY = e.clientY || (e.touches && e.touches[0]?.clientY) || libraryDrawerResizeStartY;
            const distance = libraryDrawerResizeStartY - currentY;
            if (Math.abs(distance) > 4) suppressLibraryDrawerToggleClick = true;
            applyLibraryDrawerHeight(libraryDrawerResizeStartHeight + distance, { persist: false });
            e.preventDefault();
        }

        function endLibraryDrawerResize(e) {
            if (!isLibraryDrawerResizing) return;
            isLibraryDrawerResizing = false;
            document.body.classList.remove('is-resizing-library-drawer');
            applyLibraryDrawerHeight(getCurrentLibraryDrawerHeight(), { persist: true });
            try { btnDatabaseEngine?.releasePointerCapture?.(e.pointerId); } catch (err) {}
            if (suppressLibraryDrawerToggleClick) {
                setTimeout(() => { suppressLibraryDrawerToggleClick = false; }, 80);
            }
        }

        function startLibraryDrawerCornerResize(e) {
            if (isMobileLayoutMode()) return;
            if (!libraryDrawer || !libraryDrawer.classList.contains('drawer-open')) return;
            if (e.button !== undefined && e.button !== 0) return;
            isLibraryDrawerCornerResizing = true;
            suppressLibraryDrawerToggleClick = true;
            libraryDrawerCornerResizeSide = e.currentTarget?.dataset?.resizeCorner === 'left' ? 'left' : 'right';
            libraryDrawerResizeStartX = e.clientX || (e.touches && e.touches[0]?.clientX) || 0;
            libraryDrawerResizeStartY = e.clientY || (e.touches && e.touches[0]?.clientY) || 0;
            libraryDrawerResizeStartWidth = getCurrentLibraryDrawerWidth();
            libraryDrawerResizeStartHeight = getCurrentLibraryDrawerHeight();
            document.body.classList.add('is-resizing-library-drawer-corner');
            try { e.currentTarget?.setPointerCapture?.(e.pointerId); } catch (err) {}
            e.preventDefault();
            e.stopPropagation();
        }

        function moveLibraryDrawerCornerResize(e) {
            if (!isLibraryDrawerCornerResizing) return;
            const currentX = e.clientX || (e.touches && e.touches[0]?.clientX) || libraryDrawerResizeStartX;
            const currentY = e.clientY || (e.touches && e.touches[0]?.clientY) || libraryDrawerResizeStartY;
            const dx = currentX - libraryDrawerResizeStartX;
            const dy = libraryDrawerResizeStartY - currentY;
            const widthDelta = libraryDrawerCornerResizeSide === 'left' ? (-dx * 2) : (dx * 2);
            applyLibraryDrawerWidth(libraryDrawerResizeStartWidth + widthDelta, { persist: false });
            applyLibraryDrawerHeight(libraryDrawerResizeStartHeight + dy, { persist: false });
            e.preventDefault();
        }

        function endLibraryDrawerCornerResize(e) {
            if (!isLibraryDrawerCornerResizing) return;
            isLibraryDrawerCornerResizing = false;
            document.body.classList.remove('is-resizing-library-drawer-corner');
            applyLibraryDrawerWidth(getCurrentLibraryDrawerWidth(), { persist: true });
            applyLibraryDrawerHeight(getCurrentLibraryDrawerHeight(), { persist: true });
            try { e.currentTarget?.releasePointerCapture?.(e.pointerId); } catch (err) {}
            setTimeout(() => { suppressLibraryDrawerToggleClick = false; }, 120);
        }

        function toggleLibraryDrawer(forceOpen = null) {
            if (!libraryDrawer) return;
            const wasOpen = libraryDrawer.classList.contains('drawer-open');
            const shouldOpen = forceOpen === null ? !wasOpen : !!forceOpen;
            // The single checkpoint after toggling below already stores all UI
            // keys; saving again just before close duplicated that write.
            if (shouldOpen) syncMobileLibraryDrawerBounds();
            libraryDrawer.classList.toggle('drawer-open', shouldOpen);
            libraryDrawer.setAttribute('aria-hidden', shouldOpen ? 'false' : 'true');
            if (btnDatabaseEngine) btnDatabaseEngine.classList.toggle('drawer-resize-ready', shouldOpen);
            if (shouldOpen) {
                if (!isMobileLayoutMode()) {
                    const savedHeight = getLibraryDrawerSavedHeight();
                    const savedWidth = getLibraryDrawerSavedWidth();
                    if (savedWidth) applyLibraryDrawerWidth(savedWidth, { persist: false });
                    if (savedHeight) applyLibraryDrawerHeight(savedHeight, { persist: false });
                }
                setMobileLibraryView('results');
                setLibraryActionPanel(isLibrarySelectMode ? 'select' : 'none');
                renderLibraryManager();
            }
            saveLocalUiStateCheckpoint(shouldOpen ? 'library-drawer-open' : 'library-drawer-closed');
        }

        function exportPlaylistJson(playlistName) {
            const name = playlistName || activePlaylistView || prompt('Export which playlist? Type the exact playlist name:');
            if (!name || !playlists[name]) {
                showToast('No matching playlist to export.');
                return;
            }
            const trackIds = normalisePlaylistToIds(playlists[name]);
            const tracks = {};
            trackIds.forEach(id => {
                if (virtualLibrary[id]) tracks[id] = sanitizeTrackForExport(virtualLibrary[id]);
            });
            const data = {
                app: 'Onda Media Player',
                type: 'onda-playlist',
                version: 1,
                playlistName: name,
                requiredLibraryName: (libraryNameInput?.value || 'Onda Library').trim() || 'Onda Library',
                exportedAt: new Date().toISOString(),
                trackIds,
                tracks,
                ...(playlistMeta[name] || {})
            };
            downloadJsonFile(`${slugifyFileName(name)}-playlist.json`, data);
            showToast(`Exported playlist JSON: ${name}`);
        }

        function renderActiveTrackPlaylistEditor() {
            const container = document.getElementById('meta-playlist-membership');
            if (!container) return;
            container.innerHTML = '';
            if (!currentFile) {
                container.innerHTML = '<div class="library-track-meta">No active track.</div>';
                return;
            }
            const trackId = currentFile.name;
            Object.keys(playlists).sort().forEach(name => {
                const checked = playlists[name].some(track => getTrackId(track) === trackId);
                const label = document.createElement('label');
                label.innerHTML = `<input type="checkbox" value="${escapeHtml(name)}" ${checked ? 'checked' : ''}> <span>${escapeHtml(name)}</span>`;
                container.appendChild(label);
            });
            if (!Object.keys(playlists).length) container.innerHTML = '<div class="library-track-meta">No playlists yet. Create one below.</div>';
        }

        function saveActiveTrackPlaylistMembership() {
            if (!currentFile) return;
            const trackId = currentFile.name;
            const checkboxes = document.querySelectorAll('#meta-playlist-membership input[type="checkbox"]');
            checkboxes.forEach(cb => {
                const name = cb.value;
                if (!playlists[name]) playlists[name] = [];
            ensurePlaylistMeta(name);
                const idx = playlists[name].findIndex(track => getTrackId(track) === trackId);
                if (cb.checked && idx === -1) playlists[name].push(createPlayableTrackFromMeta(virtualLibrary[trackId]));
                if (!cb.checked && idx !== -1) playlists[name].splice(idx, 1);
            });
            syncTrackPlaylistMetadata(trackId);
            renderPlaylistsList();
            renderLibraryManager();
            updateMetadataUI();
            saveActiveLibraryState('track-playlist-membership');
            showToast('Track playlist membership saved.');
        }

        function saveActiveTrackInlineTags() {
            if (!currentFile) return;
            const input = document.getElementById('input-inline-tags');
            virtualLibrary[currentFile.name].tags = (input?.value || '').split(',').map(tag => tag.trim()).filter(Boolean);
            updateMetadataUI();
            renderLibraryManager();
            saveActiveLibraryState('track-tags-save');
            showToast('Tags saved.');
        }

        function createPlaylistFromActiveTrack() {
            const input = document.getElementById('input-inline-new-playlist');
            const name = (input?.value || '').trim();
            if (!name) return;
            if (!playlists[name]) playlists[name] = [];
            if (currentFile && !playlists[name].some(track => getTrackId(track) === currentFile.name)) {
                playlists[name].push(createPlayableTrackFromMeta(virtualLibrary[currentFile.name]));
            }
            if (input) input.value = '';
            if (currentFile) syncTrackPlaylistMetadata(currentFile.name);
            saveLastPlayedTrack('metadata-update');
            renderPlaylistsList();
            renderLibraryManager();
            updateMetadataUI();
            saveActiveLibraryState('create-playlist-from-track');
            showToast(`Playlist ready: ${name}`);
        }

        function buildLibraryExport({ streamingOnly = false } = {}) {
            const allTracks = Object.values(virtualLibrary).map(meta => sanitizeTrackForExport(meta));
            const filteredTracks = streamingOnly ? allTracks.filter(meta => meta.sourceType === 'stream' || !!meta.streamUrl) : allTracks;
            const allowedIds = new Set(filteredTracks.map(meta => meta.id));
            const tracksObject = {};
            filteredTracks.forEach(meta => { tracksObject[meta.id] = meta; });

            const playlistsObject = {};
            Object.entries(playlists).forEach(([name, value]) => {
                const ids = normalisePlaylistToIds(value).filter(id => allowedIds.has(id));
                if (!streamingOnly || ids.length > 0) {
                    playlistsObject[name] = {
                        name,
                        ...(playlistMeta[name] || {}),
                        trackIds: ids
                    };
                }
            });

            return {
                app: 'Onda Media Player',
                type: 'onda-library',
                version: 1,
                libraryName: (libraryNameInput?.value || 'Onda Library').trim() || 'Onda Library',
                libraryKind: streamingOnly ? 'streaming-addon' : 'device-library',
                exportedAt: new Date().toISOString(),
                tracks: tracksObject,
                playlists: playlistsObject,
                playlistMeta,
                visualizerPresets: savedVisualizerPresets
            };
        }

        function downloadJsonFile(filename, data) {
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }

        function slugifyFileName(value) {
            return (value || 'onda-library').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'onda-library';
        }

        function serializeVisualizerLayersForJson() {
            return visualizerLayers.map((layer, index) => {
                const normal = normalizeVisualizerLayer(layer, index + 1);
                return {
                    style: normal.style,
                    layer: normal.layer,
                    blend: normal.blend,
                    gradient: normal.gradient,
                    align: normal.align,
                    hPosition: normal.hPosition,
                    vPosition: normal.vPosition,
                    amplitude: normal.amplitude,
                    spacing: normal.spacing,
                    rotate: normal.rotate,
                    flipH: normal.flipH,
                    flipV: normal.flipV,
                    randomize: normal.randomize,
                    mirror: normal.mirror,
                    hidden: normal.hidden,
                    drawMode: normal.drawMode,
                    colors: (normal.colors || []).map(sanitizeHexColor).slice(0, 6)
                };
            });
        }

        function buildSettingsExport({ includePlaylists = false } = {}) {
            saveLocalUiStateCheckpoint(includePlaylists ? 'settings-playlists-backup-export' : 'settings-export');

            const settings = {
                libraryName: (libraryNameInput?.value || 'Onda Library').trim() || 'Onda Library',
                volumeBoost: parseFloat(volSlider?.value || '1') || 1,
                playbackEngine:readPlaybackEnginePreference(),
                keepScreenAwake,
                playbackSpeed: parseFloat(speedSlider?.value || activeAudio?.playbackRate || '1') || 1,
                activeWorkspaceTab: document.querySelector('.viewport-content.active-content')?.id || localStorage.getItem(ACTIVE_WORKSPACE_TAB_KEY) || 'tab-files',
                mobileLibraryView: libraryDrawer?.dataset.mobileView || localStorage.getItem(LIBRARY_MOBILE_VIEW_KEY) || 'results',
                libraryFuzzySearch: librarySearchFuzziness,
                mobileLibraryIcons: loadMobileIconSettings()
            };

            const payload = {
                app: 'Onda Media Player',
                type: includePlaylists ? 'onda-settings-playlists-backup' : 'onda-settings',
                version: 1,
                exportedAt: new Date().toISOString(),
                settings,
                visualizer: {
                    activeStack: serializeVisualizerLayersForJson(),
                    presets: savedVisualizerPresets || {}
                }
            };

            if (includePlaylists) {
                payload.playlists = playlists || {};
                payload.playlistMeta = playlistMeta || {};
            }

            return payload;
        }

        function buildEverythingExport() {
            saveLocalUiStateCheckpoint('export-everything');
            syncAllTrackPlaylistMetadata();
            const settingsBackup = buildSettingsExport({ includePlaylists: true });
            const libraryBackup = buildLibraryExport({ streamingOnly: false });
            return {
                app: 'Onda Media Player',
                type: 'onda-full-backup',
                version: 1,
                exportedAt: new Date().toISOString(),
                note: 'This file saves app data only. It does not contain actual audio/music file data.',
                settings: settingsBackup.settings,
                visualizer: settingsBackup.visualizer,
                library: libraryBackup,
                playlists: libraryBackup.playlists,
                playlistMeta: playlistMeta || {},
                history: { recentTrackIds: recentTrackIds || [] },
                queue: {
                    trackIds: playlistTracks.map(getTrackId).filter(Boolean),
                    currentTrackId: currentFile?.name || null,
                    activePlaylistView: activePlaylistView || null
                },
                mobileLibraryIcons: loadMobileIconSettings()
            };
        }

        function applyImportedSettingsJson(data) {
            if (!data || typeof data !== 'object') {
                showToast('Import failed: invalid settings JSON.');
                return;
            }

            if (data.type === 'onda-full-backup' && data.library) {
                importOndaLibrary(data.library);
                if (data.history && Array.isArray(data.history.recentTrackIds)) {
                    recentTrackIds = data.history.recentTrackIds.filter(id => data.library?.tracks?.[id]).slice(0, 50);
                    saveRecentTrackIds();
                }
                if (data.queue && Array.isArray(data.queue.trackIds)) {
                    pendingPlayNextIds=[];shuffleDisplayIds=[];nextPrefetch=null;
                    playlistTracks = data.queue.trackIds
                        .map(id => virtualLibrary[id] ? createPlayableTrackFromMeta(virtualLibrary[id]) : null)
                        .filter(Boolean);
                    activePlaylistView = data.queue.activePlaylistView || activePlaylistView;
                }
            } else if (data.type === 'onda-library' || data.tracks) {
                importOndaLibrary(data);
                return;
            }

            const settings = data.settings || {};
            if (settings.libraryName && libraryNameInput) libraryNameInput.value = settings.libraryName;

            if(['auto','native','visual'].includes(settings.playbackEngine)){try{localStorage.setItem(PLAYBACK_ENGINE_KEY,settings.playbackEngine);}catch(_){}refreshPlaybackEngineSetting(true);}
            if(typeof settings.keepScreenAwake==='boolean')setScreenWakePreference(settings.keepScreenAwake);
            if (typeof settings.volumeBoost !== 'undefined' && volSlider) {
                const val = Math.max(0, Math.min(2, parseFloat(settings.volumeBoost) || 1));
                volSlider.value = String(val);
                if (gainNode) gainNode.gain.value = val;
                streamAudio.volume = Math.min(1, Math.max(0, val));
                if(nativeLocalPlayback)localAudio.volume=Math.min(1,Math.max(0,val));
                const volReadout = document.getElementById('vol-readout');
                if (volReadout) volReadout.innerText = Math.round(val * 100) + '%';
            }

            if (typeof settings.playbackSpeed !== 'undefined' && speedSlider) {
                const speed = Math.max(0.5, Math.min(3, parseFloat(settings.playbackSpeed) || 1));
                speedSlider.value = String(speed);
                if (activeAudio) activeAudio.playbackRate = speed;
                const speedReadout = document.getElementById('speed-readout');
                if (speedReadout) speedReadout.innerText = speed.toFixed(1) + 'x';
            }


            if (settings.activeWorkspaceTab) localStorage.setItem(ACTIVE_WORKSPACE_TAB_KEY, settings.activeWorkspaceTab);
            if (settings.mobileLibraryView) localStorage.setItem(LIBRARY_MOBILE_VIEW_KEY, settings.mobileLibraryView);

            if (typeof settings.libraryFuzzySearch !== 'undefined') {
                librarySearchFuzziness = Math.max(0, Math.min(4, parseInt(settings.libraryFuzzySearch, 10) || 0));
                localStorage.setItem(FUZZY_SEARCH_STORAGE_KEY, String(librarySearchFuzziness));
            }

            if (settings.mobileLibraryIcons && typeof settings.mobileLibraryIcons === 'object') {
                saveMobileIconSettings({ ...getMobileIconDefaults(), ...settings.mobileLibraryIcons });
            }

            const incomingPresets = data.visualizer?.presets || data.visualizerPresets;
            if (incomingPresets && typeof incomingPresets === 'object') {
                savedVisualizerPresets = { ...savedVisualizerPresets, ...incomingPresets };
                saveVisualizerPresets();
                renderVisualizerPresetSelect();
            }

            const incomingStack = data.visualizer?.activeStack || data.activeStack || data.layers;
            if (Array.isArray(incomingStack) && incomingStack.length) {
                visualizerLayers = incomingStack.map((layer, index) => ({
                    ...normalizeVisualizerLayer(layer, index + 1),
                    id: 'vis_' + Date.now().toString(36) + '_' + index + '_' + Math.random().toString(36).slice(2, 5)
                }));
                saveActiveVisualizerStack();
                renderVisualizerLayerCards();
            }

            if (data.playlists && typeof data.playlists === 'object') {
                Object.entries(data.playlists).forEach(([name, value]) => {
                    const trackIds = Array.isArray(value) ? value : (Array.isArray(value?.trackIds) ? value.trackIds : []);
                    playlists[name] = [...new Set(trackIds.filter(Boolean))];

                    const inlineMeta = (!Array.isArray(value) && typeof value === 'object') ? { ...value } : {};
                    delete inlineMeta.trackIds;
                    delete inlineMeta.name;
                    playlistMeta[name] = {
                        ...(playlistMeta[name] || {}),
                        ...(data.playlistMeta?.[name] || {}),
                        ...inlineMeta
                    };
                });
                renderPlaylistsList();
                renderLibraryManager();
            }

            applyMobileIconSettings();
            restoreLocalUiScreen();
            saveLocalUiStateCheckpoint('settings-json-import');
            saveActiveLibraryState('settings-json-import');
            showToast(data.type === 'onda-full-backup' ? 'Imported full Onda backup.' : (data.playlists ? 'Imported settings and playlists backup.' : 'Imported settings JSON.'));
        }

        function importOndaLibrary(data) {
            if (!data || typeof data !== 'object') throw new Error('JSON is not an object.');

            if (data.type === 'onda-playlist') {
                if (data.tracks && typeof data.tracks === 'object') {
                    Object.entries(data.tracks).forEach(([key, rawMeta]) => {
                        const id = rawMeta.id || key;
                        virtualLibrary[id] = { ...(virtualLibrary[id] || {}), ...rawMeta, id };
                    });
                }
                const name = data.playlistName || data.name || 'Imported Playlist';
                playlists[name] = playlistIdsToTrackObjects(data.trackIds || []);
                playlistMeta[name] = { ...(playlistMeta[name] || {}), imageUrl: data.imageUrl || '', imageData: data.imageData || '', description: data.description || '' };
                renderPlaylistsList();
                renderLibraryManager();
                saveActiveLibraryState('import-playlist-json');
                showToast(`Imported playlist: ${name}`);
                return;
            }

            if (data.type !== 'onda-library') throw new Error('This is not an Onda library JSON file.');

            if (data.libraryName && libraryNameInput) libraryNameInput.value = data.libraryName;

            const importedTracks = data.tracks || {};
            Object.entries(importedTracks).forEach(([key, rawMeta]) => {
                const id = rawMeta.id || key;
                const existing = virtualLibrary[id] || {};
                virtualLibrary[id] = {
                    ...existing,
                    ...rawMeta,
                    id,
                    fileName: rawMeta.fileName || rawMeta.title || existing.fileName || id,
                    nickname: rawMeta.nickname || existing.nickname || '',
                    lyrics: rawMeta.lyrics || existing.lyrics || '',
                    tags: Array.isArray(rawMeta.tags) ? rawMeta.tags : (existing.tags || []),
                    playlists: Array.isArray(rawMeta.playlists) ? rawMeta.playlists : (existing.playlists || []),
                    sourceType: rawMeta.sourceType || (rawMeta.streamUrl ? 'stream' : 'local'),
                    size: rawMeta.size || existing.size || '',
                    streamUrl: rawMeta.streamUrl || existing.streamUrl || null,
                    localPath: rawMeta.localPath || existing.localPath || null,
                    phonePath: rawMeta.phonePath || existing.phonePath || null,
                    desktopPath: rawMeta.desktopPath || existing.desktopPath || null,
                    imageUrl: rawMeta.imageUrl || existing.imageUrl || null,
                    imageData: rawMeta.imageData || existing.imageData || null,
                    notes: rawMeta.notes || existing.notes || ''
                };
            });

            if (data.playlists && typeof data.playlists === 'object') {
                Object.entries(data.playlists).forEach(([name, value]) => {
                    playlists[name] = playlistIdsToTrackObjects(normalisePlaylistToIds(value));
                    playlistMeta[name] = {
                        ...(playlistMeta[name] || {}),
                        ...(value && typeof value === 'object' ? {
                            imageUrl: value.imageUrl || '',
                            imageData: value.imageData || '',
                            description: value.description || ''
                        } : {})
                    };
                });
            }

            if (data.playlistMeta && typeof data.playlistMeta === 'object') {
                playlistMeta = { ...playlistMeta, ...data.playlistMeta };
            }

            purgeEmptyStarterPlaylists();

            if (data.visualizerPresets && typeof data.visualizerPresets === 'object') {
                savedVisualizerPresets = { ...savedVisualizerPresets, ...data.visualizerPresets };
                saveVisualizerPresets();
                renderVisualizerPresetSelect();
            }

            const importedPlayableStreams = Object.values(virtualLibrary)
                .filter(meta => meta.sourceType === 'stream' && meta.streamUrl)
                .map(createPlayableTrackFromMeta);

            if (playlistTracks.length === 0 && importedPlayableStreams.length > 0) {
                playlistTracks = importedPlayableStreams;
                switchTrack(0);
            }

            renderPlaylistsList();
            renderLibraryManager();
            if (currentFile) updateMetadataUI();
            saveActiveLibraryState('import-library-json');
            showToast(`Imported ${Object.keys(importedTracks).length} library tracks.`);
        }

        function getCurrentTrackCountForStorage() {
            return Object.keys(virtualLibrary || {}).length;
        }

        function getPayloadTrackCount(payload) {
            const data = payload?.library || payload;
            return data?.tracks && typeof data.tracks === 'object' ? Object.keys(data.tracks).length : 0;
        }

        function getPayloadSavedAtMs(payload) {
            const stamp = payload?.savedAt || payload?.library?.exportedAt || payload?.exportedAt || '';
            const ms = Date.parse(stamp);
            return Number.isFinite(ms) ? ms : 0;
        }

        function formatBytes(bytes) {
            if (!Number.isFinite(bytes)) return 'unknown size';
            if (bytes < 1024) return `${bytes} B`;
            if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
            return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
        }

        function updateLibrarySaveStatusLine(status = null) {
            const line = document.getElementById('library-save-status-line');
            if (!line) return;
            let data = status;
            if (!data) {
                try { data = JSON.parse(localStorage.getItem(ONDA_LAST_LIBRARY_SAVE_KEY) || 'null'); } catch (err) { data = null; }
            }
            if (!data) {
                line.textContent = 'Last local save: not yet saved in this browser.';
                return;
            }
            const savedAt = data.savedAt ? new Date(data.savedAt) : null;
            const dateLabel = savedAt && !Number.isNaN(savedAt.getTime()) ? savedAt.toLocaleString() : 'unknown time';
            const idbLabel = data.indexedDbSaved ? 'IndexedDB + localStorage' : 'localStorage only';
            const warning = data.warning ? ` · ${data.warning}` : '';
            line.textContent = `Last local save: ${dateLabel} · ${data.trackCount || 0} tracks · ${formatBytes(data.bytes || 0)} · ${idbLabel}${warning}`;
        }

        function recordLibrarySaveStatus({ reason, payloadText = '', indexedDbSaved = false, warning = '' } = {}) {
            const status = {
                reason: reason || 'library-save',
                savedAt: new Date().toISOString(),
                trackCount: getCurrentTrackCountForStorage(),
                bytes: payloadText ? new Blob([payloadText]).size : 0,
                indexedDbSaved,
                warning
            };
            try { localStorage.setItem(ONDA_LAST_LIBRARY_SAVE_KEY, JSON.stringify(status)); } catch (err) {}
            updateLibrarySaveStatusLine(status);
        }

        function safeSetLocalStorage(key, value) {
            try {
                localStorage.setItem(key, value);
                return true;
            } catch (err) {
                console.warn(`Could not write ${key} to localStorage:`, err);
                return false;
            }
        }

        function safeGetLocalStorageJson(key) {
            try {
                const raw = localStorage.getItem(key);
                return raw ? JSON.parse(raw) : null;
            } catch (err) {
                console.warn(`Could not parse ${key} from localStorage:`, err);
                return null;
            }
        }

        function getLibraryPayloadObject(candidate) {
            if (!candidate || typeof candidate !== 'object') return null;
            if (candidate.type === 'onda-active-library-autosave' && candidate.library?.type === 'onda-library') return candidate;
            if (candidate.type === 'onda-full-backup' && candidate.library?.type === 'onda-library') {
                return {
                    app: 'Onda Media Player',
                    type: 'onda-active-library-autosave',
                    version: 2,
                    savedAt: candidate.exportedAt || new Date().toISOString(),
                    reason: 'recovered-from-full-backup',
                    library: candidate.library,
                    queueIds: candidate.queue?.trackIds || [],
                    currentTrackId: candidate.queue?.currentTrackId || null,
                    activePlaylistView: candidate.queue?.activePlaylistView || null,
                    recentTrackIds: candidate.history?.recentTrackIds || []
                };
            }
            if (candidate.type === 'onda-library' && candidate.tracks) {
                return {
                    app: 'Onda Media Player',
                    type: 'onda-active-library-autosave',
                    version: 2,
                    savedAt: candidate.exportedAt || new Date().toISOString(),
                    reason: 'recovered-from-library-json',
                    library: candidate,
                    queueIds: [],
                    currentTrackId: null,
                    activePlaylistView: null,
                    recentTrackIds: []
                };
            }
            return null;
        }

        function findBestLocalStorageLibraryCandidate() {
            const candidates = [];
            const priorityKeys = [LIBRARY_AUTOSAVE_KEY, LIBRARY_AUTOSAVE_BACKUP_KEY, LIBRARY_LAST_GOOD_KEY];

            priorityKeys.forEach((key, index) => {
                const candidate = getLibraryPayloadObject(safeGetLocalStorageJson(key));
                if (candidate) candidates.push({ key, payload: candidate, priority: 100 - index });
            });

            try {
                for (let i = 0; i < localStorage.length; i++) {
                    const key = localStorage.key(i);
                    if (!key || !key.toLowerCase().includes('onda')) continue;
                    if (priorityKeys.includes(key)) continue;
                    const candidate = getLibraryPayloadObject(safeGetLocalStorageJson(key));
                    if (candidate) candidates.push({ key, payload: candidate, priority: 0 });
                }
            } catch (err) {
                console.warn('Could not scan localStorage for Onda library candidates:', err);
            }

            const cleanupCutoff = Math.max(0,...candidates.map(item => Number(item.payload.duplicateCleanupAt)||0));
            const withTracks = candidates
                .filter(item => !cleanupCutoff || getPayloadSavedAtMs(item.payload) >= cleanupCutoff)
                .map(item => ({ ...item, trackCount: getPayloadTrackCount(item.payload), savedAt: getPayloadSavedAtMs(item.payload) }))
                .filter(item => item.trackCount > 0)
                .sort((a, b) => (b.trackCount - a.trackCount) || (b.savedAt - a.savedAt) || (b.priority - a.priority));

            return withTracks[0] || null;
        }

        function writeActiveLibraryPayloadEverywhere(payload, payloadText) {
            let localOk = false;
            localOk = safeSetLocalStorage(LIBRARY_AUTOSAVE_KEY, payloadText) || localOk;
            localOk = safeSetLocalStorage(LIBRARY_AUTOSAVE_BACKUP_KEY, payloadText) || localOk;
            if (getPayloadTrackCount(payload) > 0) {
                localOk = safeSetLocalStorage(LIBRARY_LAST_GOOD_KEY, payloadText) || localOk;
            }
            return localOk;
        }

        function describeStartupStorageState() {
            const primary = safeGetLocalStorageJson(LIBRARY_AUTOSAVE_KEY);
            const backup = safeGetLocalStorageJson(LIBRARY_AUTOSAVE_BACKUP_KEY);
            const lastGood = safeGetLocalStorageJson(LIBRARY_LAST_GOOD_KEY);
            return {
                checkedAt: new Date().toISOString(),
                localStoragePrimaryTracks: getPayloadTrackCount(primary),
                localStorageBackupTracks: getPayloadTrackCount(backup),
                localStorageLastGoodTracks: getPayloadTrackCount(lastGood),
                restoredTracks: getCurrentTrackCountForStorage()
            };
        }

        function openOndaIndexedDb() {
            return new Promise((resolve, reject) => {
                if (!('indexedDB' in window)) {
                    reject(new Error('IndexedDB is not available in this browser/context.'));
                    return;
                }
                const request = indexedDB.open(ONDA_IDB_NAME, ONDA_IDB_VERSION);
                request.onupgradeneeded = () => {
                    const db = request.result;
                    if (!db.objectStoreNames.contains(ONDA_IDB_STORE)) db.createObjectStore(ONDA_IDB_STORE);
                    if (!db.objectStoreNames.contains(ONDA_IDB_AUDIO_STORE)) db.createObjectStore(ONDA_IDB_AUDIO_STORE);
                };
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error || new Error('IndexedDB open failed.'));
                request.onblocked = () => reject(new Error('IndexedDB open was blocked by another tab.'));
            });
        }

        async function idbSetState(key, value) {
            const db = await openOndaIndexedDb();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(ONDA_IDB_STORE, 'readwrite');
                tx.objectStore(ONDA_IDB_STORE).put(value, key);
                tx.oncomplete = () => { db.close(); resolve(true); };
                tx.onerror = () => { db.close(); reject(tx.error || new Error('IndexedDB write failed.')); };
            });
        }

        async function idbGetState(key) {
            const db = await openOndaIndexedDb();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(ONDA_IDB_STORE, 'readonly');
                const request = tx.objectStore(ONDA_IDB_STORE).get(key);
                request.onsuccess = () => resolve(request.result || null);
                request.onerror = () => reject(request.error || new Error('IndexedDB read failed.'));
                tx.oncomplete = () => db.close();
                tx.onerror = () => { db.close(); reject(tx.error || new Error('IndexedDB transaction failed.')); };
            });
        }


        // Inspect cache metadata only, without reading music bytes or mutating existing data.
        async function refreshAudioCacheIndex() {
            if (audioCacheScanPromise) return audioCacheScanPromise;
            const finishCacheInventory = window.OndaDiagnostics?.begin('cache-inventory');
            audioCacheScanPromise = (async () => {
                const db = await openOndaIndexedDb();
                return new Promise((resolve, reject) => {
                    const ids = new Set();
                    let bytes = 0;
                    let closed = false;
                    const close = () => { if (!closed) { closed = true; db.close(); } };
                    try {
                        const tx = db.transaction(ONDA_IDB_AUDIO_STORE, 'readonly');
                        const cursorRequest = tx.objectStore(ONDA_IDB_AUDIO_STORE).openCursor();
                        cursorRequest.onsuccess = () => {
                            const cursor = cursorRequest.result;
                            if (!cursor) return;
                            const record = cursor.value || {};
                            const media = record.file || record.blob || null;
                            // A metadata-only or damaged cache record cannot supply audio.
                            if (media && typeof media.arrayBuffer === 'function') {
                                ids.add(String(cursor.key));
                                if (Number.isFinite(Number(media.size))) bytes += Number(media.size);
                            }
                            cursor.continue();
                        };
                        tx.oncomplete = () => { close(); resolve({ ids, bytes }); };
                        tx.onerror = () => { close(); reject(tx.error || new Error('Cache inventory failed.')); };
                        tx.onabort = () => { close(); reject(tx.error || new Error('Cache inventory aborted.')); };
                    } catch (error) { close(); reject(error); }
                });
            })().then(({ ids, bytes }) => {
                cachedAudioTrackIds = ids;
                cachedAudioBytes = bytes;
                audioCacheIndexState = 'ready';
                return true;
            }).catch(error => {
                audioCacheIndexState = 'unavailable';
                console.warn('Onda audio cache status unavailable:', error);
                return false;
            }).finally(() => {
                audioCacheScanPromise = null;
                finishCacheInventory?.({ cachedCount: cachedAudioTrackIds.size });
            });
            return audioCacheScanPromise;
        }

        async function idbSetAudioFile(trackId, file, meta = {}) {
            if (!trackId || !file) return false;
            const db = await openOndaIndexedDb();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(ONDA_IDB_AUDIO_STORE, 'readwrite');
                tx.objectStore(ONDA_IDB_AUDIO_STORE).put({
                    trackId,
                    file,
                    savedAt: new Date().toISOString(),
                    fileName: meta.fileName || file.name || trackId,
                    localPath: meta.localPath || file.webkitRelativePath || file.name || '',
                    sizeBytes: meta.sizeBytes || file.size || 0,
                    lastModified: file.lastModified || null,
                    type: file.type || ''
                }, trackId);
                tx.oncomplete = () => { db.close(); resolve(true); };
                tx.onerror = () => { db.close(); reject(tx.error || new Error('IndexedDB audio write failed.')); };
            });
        }

        async function idbGetAudioFile(trackId) {
            if (!trackId) return null;
            const db = await openOndaIndexedDb();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(ONDA_IDB_AUDIO_STORE, 'readonly');
                const request = tx.objectStore(ONDA_IDB_AUDIO_STORE).get(trackId);
                request.onsuccess = () => resolve(request.result || null);
                request.onerror = () => reject(request.error || new Error('IndexedDB audio read failed.'));
                tx.oncomplete = () => db.close();
                tx.onerror = () => { db.close(); reject(tx.error || new Error('IndexedDB audio transaction failed.')); };
            });
        }

        async function idbDeleteAudioFile(trackId) {
            if (!trackId) return false;
            const db = await openOndaIndexedDb();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(ONDA_IDB_AUDIO_STORE, 'readwrite');
                tx.objectStore(ONDA_IDB_AUDIO_STORE).delete(trackId);
                tx.oncomplete = () => { db.close(); resolve(true); };
                tx.onerror = () => { db.close(); reject(tx.error || new Error('IndexedDB audio delete failed.')); };
            });
        }

        // Prevent re-importing an identical file from rewriting its entire browser cache.
        // This is an identity check, not a content hash: if any metadata is uncertain,
        // write the file as before rather than risk reusing stale audio.
        function isIdenticalCachedAudio(record, file, meta = {}) {
            const savedFile = record?.file || record?.blob || null;
            if (!savedFile || typeof savedFile.arrayBuffer !== 'function' || !file ||
                !Number.isFinite(savedFile.size) || !Number.isFinite(file.size)) return false;
            const oldModified = Number(record.lastModified || savedFile.lastModified || 0);
            const newModified = Number(file.lastModified || 0);
            if (!oldModified || !newModified || oldModified !== newModified) return false;
            const oldName = String(record.fileName || savedFile.name || '');
            const newName = String(file.name || '');
            const oldPath = String(record.localPath || '');
            const newPath = String(meta.localPath || file.webkitRelativePath || file.name || '');
            // The path and exact filename must agree, including the containing folder.
            if (!oldName || !newName || oldName !== newName ||
                !oldPath || !newPath || oldPath !== newPath) return false;
            if (savedFile.size !== file.size) return false;
            const oldType = String(record.type || savedFile.type || '');
            const newType = String(file.type || '');
            return oldType === newType;
        }

        // Serialise concurrent cache writes for the same track; avoid two imports
        // both concluding that a record is missing and writing duplicate blobs.
        const pendingAudioCacheWrites = new Map();
        function saveAudioFileOnlyIfChanged(trackId, file, meta = {}) {
            const id = String(trackId);
            const previous = pendingAudioCacheWrites.get(id) || Promise.resolve();
            const operation = previous.catch(() => {}).then(async () => {
                const shouldCheckExisting = audioCacheIndexState !== 'ready' || cachedAudioTrackIds.has(id);
                let existing = null;
                if (shouldCheckExisting) {
                    try {
                        existing = await idbGetAudioFile(id);
                    } catch (error) {
                        // A failed optimisation check must never prevent a normal
                        // cache write that may still succeed.
                        console.warn('Audio cache comparison unavailable; writing selected file normally:', error);
                    }
                }
                if (isIdenticalCachedAudio(existing, file, meta)) return 'skipped';
                await idbSetAudioFile(id, file, meta);
                cachedAudioTrackIds.add(id);
                return 'saved';
            });
            pendingAudioCacheWrites.set(id, operation);
            return operation.finally(() => {
                if (pendingAudioCacheWrites.get(id) === operation) pendingAudioCacheWrites.delete(id);
            });
        }

        async function persistLocalAudioFilesToIndexedDb(tracks) {
            const finishCacheWrites = window.OndaDiagnostics?.begin('cache-write-batch');
            const localTracks = (tracks || []).filter(track => track && track.blobFile && (track.sourceType || 'local') !== 'stream');
            if (!localTracks.length) return { saved: 0, skipped: 0, failed: 0 };
            let saved = 0;
            let skipped = 0;
            let failed = 0;
            for (const track of localTracks) {
                const trackId = getTrackId(track);
                const meta = virtualLibrary[trackId] || track;
                try {
                    const result = await saveAudioFileOnlyIfChanged(trackId, track.blobFile, meta);
                    if (result === 'skipped') skipped += 1;
                    else saved += 1;
                } catch (err) {
                    failed += 1;
                    console.warn('Could not persist audio file to IndexedDB:', track.fileName || trackId, err);
                }
            }
            finishCacheWrites?.({ trackCount: localTracks.length, savedCount: saved, skippedCount: skipped, failedCount: failed });
            return { saved, skipped, failed };
        }

        async function hydrateLocalAudioBlob(trackId) {
            const meta = virtualLibrary[trackId];
            if (!meta || meta.sourceType === 'stream' || meta.streamUrl) return null;
            if (meta.blobFile) return meta.blobFile;
            try {
                const record = await idbGetAudioFile(trackId);
                const file = record?.file || record?.blob || null;
                if (file && typeof file.arrayBuffer === 'function') {
                    cachedAudioTrackIds.add(String(trackId));
                    meta.blobFile = file;
                    meta.needsRelink = false;
                    meta.localPath = meta.localPath || record.localPath || record.fileName || meta.fileName || trackId;
                    return file;
                }
            } catch (err) {
                console.warn('Could not hydrate local audio file from IndexedDB:', trackId, err);
            }
            // Cache-first remains the safe default. A remembered handle is a silent
            // fallback only when Chrome still grants read access — no surprise prompt.
            if (window.OndaFileHandles?.readFile) {
                try {
                    const linkedFile = await window.OndaFileHandles.readFile(trackId);
                    if (linkedFile) {
                        meta.blobFile = linkedFile;
                        meta.needsRelink = false;
                        linkedFileTrackIds.add(String(trackId));
                        return linkedFile;
                    }
                } catch (error) {
                    console.warn('Linked file is not currently available:', error);
                }
            }
            return null;
        }

        function buildActiveLibraryAutosavePayload(reason = 'library-autosave') {
            syncAllTrackPlaylistMetadata();
            return {
                app: 'Onda Media Player',
                type: 'onda-active-library-autosave',
                version: 2,
                savedAt: new Date().toISOString(),
                reason,
                duplicateCleanupAt,
                duplicateCleanupRemovedIds: duplicateCleanupRemovedIds.slice(),
                library: buildLibraryExport({ streamingOnly: false }),
                queueIds: playlistTracks.map(getTrackId).filter(Boolean),
                currentTrackId: currentFile?.name || null,
                activePlaylistView: activePlaylistView || null,
                recentTrackIds: recentTrackIds || []
            };
        }

        async function mirrorActiveLibraryPayloadToIndexedDb(payload, payloadText, reason, revision) {
            try {
                await serialLibraryWrite(payload);
                if (revision === libraryRevision) recordLibrarySaveStatus({ reason, payloadText, indexedDbSaved: true });
                return true;
            } catch (err) {
                console.warn('Could not mirror active library to IndexedDB:', err);
                if (revision === libraryRevision) recordLibrarySaveStatus({ reason, payloadText, indexedDbSaved: false, warning: 'IndexedDB mirror failed' });
                return false;
            }
        }

        function saveActiveLibraryState(reason = 'library-autosave') {
            try {
                const isUserLibraryAction = /add|import|playlist|track|tag|lyrics|delete|bulk|folder|stream|manual|export|settings-json-import|modal-tags-save/i.test(reason || '');
                if (libraryRestorePending && !isUserLibraryAction && getCurrentTrackCountForStorage() === 0) {
                    console.warn('Skipped empty library autosave while restore was still pending:', reason);
                    return false;
                }

                if (!libraryRestorePending && playbackQueueSnapshotRestored) checkpointPlaybackQueue();
                const payload = buildActiveLibraryAutosavePayload(reason);
                const serializationStart = performance.now();
                const payloadText = JSON.stringify(payload);
                tracePlayback('library-serialize', activeAudio, { durationMs: performance.now() - serializationStart, payloadChars: payloadText.length });
                lastLibraryPayloadText = payloadText;
                lastActiveLibrarySavePayload = payload;
                const revision = ++libraryRevision;

                const localOk = writeActiveLibraryPayloadEverywhere(payload, payloadText);
                recordLibrarySaveStatus({
                    reason,
                    payloadText,
                    indexedDbSaved: false,
                    warning: localOk ? '' : 'localStorage failed; trying IndexedDB'
                });

                if (pendingActiveLibrarySaveTimer) clearTimeout(pendingActiveLibrarySaveTimer);
                pendingActiveLibrarySaveTimer = setTimeout(() => {
                    mirrorLibraryRevision(payload, payloadText, reason, revision);
                    pendingActiveLibrarySaveTimer = null;
                }, 20);

                return true;
            } catch (err) {
                console.warn('Could not autosave library catalogue:', err);
                recordLibrarySaveStatus({ reason, warning: 'autosave failed before payload was created' });
                return false;
            }
        }

        function mirrorLibraryRevision(payload, payloadText, reason, revision) {
            if (pendingLibraryMirror?.revision === revision) return pendingLibraryMirror.promise;
            const job = { revision };
            pendingLibraryMirror = job;
            job.promise = mirrorActiveLibraryPayloadToIndexedDb(payload, payloadText, reason, revision).then(ok => {
                if (ok) mirroredLibraryRevision = Math.max(mirroredLibraryRevision, revision);
                return ok;
            }).finally(() => { if (pendingLibraryMirror === job) pendingLibraryMirror = null; });
            return job.promise;
        }

        async function flushActiveLibraryState(reason = 'flush-library-autosave') {
            if (libraryRestorePending) return;
            const lifecycleFlush = ['visibility-hidden-flush','pagehide-flush','beforeunload-flush'].includes(reason);
            if (lifecycleFlush && libraryRevision === mirroredLibraryRevision) return;
            if (pendingActiveLibrarySaveTimer) { clearTimeout(pendingActiveLibrarySaveTimer); pendingActiveLibrarySaveTimer = null; }
            if (!lastActiveLibrarySavePayload || !lifecycleFlush) {
                saveActiveLibraryState(reason);
                if (pendingActiveLibrarySaveTimer) { clearTimeout(pendingActiveLibrarySaveTimer); pendingActiveLibrarySaveTimer = null; }
            }
            if (!lastActiveLibrarySavePayload) return;
            return mirrorLibraryRevision(lastActiveLibrarySavePayload, lastLibraryPayloadText, reason, libraryRevision);
        }

        function applyActiveLibraryPayload(saved, source = 'unknown') {
            const data = saved?.library || saved;
            if (!data || data.type !== 'onda-library') return false;

            if (Number(saved?.duplicateCleanupAt) >= duplicateCleanupAt && Number(saved?.duplicateCleanupAt)>0) {
                duplicateCleanupAt = Number(saved.duplicateCleanupAt);
                duplicateCleanupRemovedIds = Array.isArray(saved.duplicateCleanupRemovedIds) ? saved.duplicateCleanupRemovedIds.filter(id=>typeof id==='string') : [];
                // Only an explicitly confirmed cleanup may suppress an old copy
                // resurrected by a stale local/IDB autosave.
                duplicateCleanupRemovedIds.forEach(id=>{ if (!data.tracks?.[id]) delete virtualLibrary[id]; });
            }
            if (data.libraryName && libraryNameInput) libraryNameInput.value = data.libraryName;

            Object.entries(data.tracks || {}).forEach(([key, rawMeta]) => {
                if (!rawMeta || typeof rawMeta !== 'object') return;
                const id = rawMeta.id || key;
                const existing = virtualLibrary[id] || {};
                virtualLibrary[id] = {
                    ...existing,
                    ...rawMeta,
                    id,
                    fileName: rawMeta.fileName || rawMeta.title || existing.fileName || id,
                    nickname: rawMeta.nickname || existing.nickname || '',
                    lyrics: rawMeta.lyrics || existing.lyrics || '',
                    tags: Array.isArray(rawMeta.tags) ? rawMeta.tags : (existing.tags || []),
                    playlists: Array.isArray(rawMeta.playlists) ? rawMeta.playlists : (existing.playlists || []),
                    sourceType: rawMeta.sourceType || (rawMeta.streamUrl ? 'stream' : 'local'),
                    size: rawMeta.size || existing.size || '',
                    streamUrl: rawMeta.streamUrl || existing.streamUrl || null,
                    localPath: rawMeta.localPath || existing.localPath || null,
                    phonePath: rawMeta.phonePath || existing.phonePath || null,
                    desktopPath: rawMeta.desktopPath || existing.desktopPath || null,
                    imageUrl: rawMeta.imageUrl || existing.imageUrl || null,
                    imageData: rawMeta.imageData || existing.imageData || null,
                    notes: rawMeta.notes || existing.notes || '',
                    stats: rawMeta.stats || existing.stats || {}
                };
                delete virtualLibrary[id].blobFile;
            });

            if (data.playlists && typeof data.playlists === 'object') {
                Object.entries(data.playlists).forEach(([name, value]) => {
                    playlists[name] = playlistIdsToTrackObjects(normalisePlaylistToIds(value));
                    if (value && typeof value === 'object') {
                        playlistMeta[name] = {
                            ...(playlistMeta[name] || {}),
                            imageUrl: value.imageUrl || playlistMeta[name]?.imageUrl || '',
                            imageData: value.imageData || playlistMeta[name]?.imageData || '',
                            description: value.description || playlistMeta[name]?.description || ''
                        };
                    }
                });
            }

            if (data.playlistMeta && typeof data.playlistMeta === 'object') {
                playlistMeta = { ...playlistMeta, ...data.playlistMeta };
            }

            purgeEmptyStarterPlaylists();

            if (Array.isArray(saved.recentTrackIds)) {
                recentTrackIds = saved.recentTrackIds.filter(id => virtualLibrary[id]).slice(0, 50);
            }

            if (Array.isArray(saved.queueIds)) {
                playlistTracks = saved.queueIds
                    .map(id => virtualLibrary[id] ? createPlayableTrackFromMeta(virtualLibrary[id]) : null)
                    .filter(Boolean);
            }

            activePlaylistView = saved.activePlaylistView || activePlaylistView;
            syncAllTrackPlaylistMetadata();
            renderPlaylistsList();
            renderLibraryManager();
            if (typeof renderHistoryTab === 'function') renderHistoryTab();
            updateLibrarySaveStatusLine();
            console.info(`Restored Onda library from ${source}: ${getPayloadTrackCount(saved)} tracks.`);
            return true;
        }

        function restoreActiveLibraryState() {
            const finishLocalRestore = window.OndaDiagnostics?.begin('restore-local');
            try {
                const best = findBestLocalStorageLibraryCandidate();
                if (!best) return false;
                const didRestore = applyActiveLibraryPayload(best.payload, `localStorage:${best.key}`);
                if (didRestore) {
                    const text = JSON.stringify(best.payload);
                    writeActiveLibraryPayloadEverywhere(best.payload, text);
                    recordLibrarySaveStatus({ reason: `restore:${best.key}`, payloadText: text, indexedDbSaved: false });
                }
                return didRestore;
            } catch (err) {
                console.warn('Could not restore autosaved library catalogue from localStorage:', err);
                return false;
            } finally {
                finishLocalRestore?.({ trackCount: getCurrentTrackCountForStorage() });
            }
        }

        async function restoreActiveLibraryStateFromIndexedDb() {
            const finishIdbRestore = window.OndaDiagnostics?.begin('restore-indexeddb');
            try {
                const saved = await idbGetState(ONDA_IDB_ACTIVE_LIBRARY_KEY);
                if (!saved) return false;

                const currentCount = getCurrentTrackCountForStorage();
                const storedCount = getPayloadTrackCount(saved);
                const currentLocalRaw = localStorage.getItem(LIBRARY_AUTOSAVE_KEY);
                let localSavedAt = 0;
                try { localSavedAt = currentLocalRaw ? getPayloadSavedAtMs(JSON.parse(currentLocalRaw)) : 0; } catch (err) {}
                const idbSavedAt = getPayloadSavedAtMs(saved);

                if (storedCount > 0 && (currentCount === 0 || idbSavedAt >= localSavedAt)) {
                    const didRestore = applyActiveLibraryPayload(saved, 'IndexedDB');
                    if (didRestore) {
                        writeActiveLibraryPayloadEverywhere(saved, JSON.stringify(saved));
                    }
                    return didRestore;
                }
                return false;
            } catch (err) {
                console.warn('Could not restore autosaved library catalogue from IndexedDB:', err);
                return false;
            } finally {
                finishIdbRestore?.({ trackCount: getCurrentTrackCountForStorage() });
            }
        }

        function normaliseGithubJsonUrl(url) {
            const clean = String(url || '').trim();
            if (!clean) return '';
            const blobMatch = clean.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/i);
            if (blobMatch) {
                return `https://raw.githubusercontent.com/${blobMatch[1]}/${blobMatch[2]}/${blobMatch[3]}/${blobMatch[4]}`;
            }
            return clean;
        }

        function openStartupRecoveryModal(message = '') {
            const detail = document.getElementById('startup-recovery-detail');
            if (detail) {
                const state = describeStartupStorageState();
                detail.textContent = message || `Primary localStorage: ${state.localStoragePrimaryTracks} tracks · Backup key: ${state.localStorageBackupTracks} tracks · Last good key: ${state.localStorageLastGoodTracks} tracks · Restored now: ${state.restoredTracks} tracks`;
            }
            showModal('modal-startup-recovery');
        }

        function closeStartupRecoveryModal() {
            closeModal('modal-startup-recovery');
        }

        async function importOndaJsonFromUrl(url) {
            const fetchUrl = normaliseGithubJsonUrl(url);
            if (!fetchUrl) {
                showToast('Paste a JSON URL first.');
                return false;
            }
            try {
                const response = await fetch(fetchUrl, { cache: 'no-store' });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const data = await response.json();
                applyImportedSettingsJson(data);
                await flushActiveLibraryState('startup-online-json-import');
                closeStartupRecoveryModal();
                showToast('Imported online Onda JSON.');
                return true;
            } catch (err) {
                console.error('Online library import failed:', err);
                showToast('Could not load online JSON. Use a raw/public JSON URL.');
                return false;
            }
        }

        function shouldShowStartupRecovery(restoredFromLocal, restoredFromIdb) {
            if (getCurrentTrackCountForStorage() > 0) return false;
            const state = describeStartupStorageState();
            const previous = safeGetLocalStorageJson(ONDA_LAST_LIBRARY_SAVE_KEY);
            // An empty/new browser is a valid local session, not a recovery failure.
            return Math.max(state.localStoragePrimaryTracks, state.localStorageBackupTracks,
                state.localStorageLastGoodTracks, Number(previous?.trackCount) || 0) > 0;
        }

        async function initialisePersistentLibraryStorage() {
            const finishStorageRestore = window.OndaDiagnostics?.begin('restore-total');
            libraryRestorePending = true;
            const restoredFromLocal = restoreActiveLibraryState();
            const restoredFromIdb = await restoreActiveLibraryStateFromIndexedDb();
            libraryStorageReady = true;
            libraryRestorePending = false;
            restorePlaybackQueueSnapshot();
            updateLibrarySaveStatusLine();

            const report = {
                ...describeStartupStorageState(),
                restoredFromLocal,
                restoredFromIdb
            };
            try { localStorage.setItem(LIBRARY_RESTORE_REPORT_KEY, JSON.stringify(report)); } catch (err) {}

            if ((restoredFromLocal || restoredFromIdb) && getCurrentTrackCountForStorage() > 0) {
                saveActiveLibraryState('post-restore-confirmation');
            } else if (shouldShowStartupRecovery(restoredFromLocal, restoredFromIdb)) {
                setTimeout(() => { if (!getCurrentTrackCountForStorage()) openStartupRecoveryModal('A previously saved library appears to be missing. Restore a backup if needed.'); }, 350);
            }
            finishStorageRestore?.({ trackCount: getCurrentTrackCountForStorage() });
        }

        async function refreshLinkedFileIndex() {
            if (!window.OndaFileHandles?.listTrackIds) {
                linkedFileIndexState = 'unavailable';
                return false;
            }
            try {
                const ids = await window.OndaFileHandles.listTrackIds();
                // Merge because a new import may finish while startup is scanning.
                linkedFileTrackIds = new Set([...linkedFileTrackIds, ...ids]);
                linkedFileIndexState = 'ready';
                return true;
            } catch (error) {
                linkedFileIndexState = 'unavailable';
                console.warn('Saved file handle inventory unavailable:', error);
                return false;
            }
        }

        const persistentLibraryReady = initialisePersistentLibraryStorage();
        // Both inventories are additive read-only checks after catalogue recovery.
        persistentLibraryReady.then(async () => {
            await Promise.all([refreshAudioCacheIndex(), refreshLinkedFileIndex()]);
            renderLibraryManager();
            updateNowPlayingPlaylistPanel();
            if (typeof renderHistoryTab === 'function') renderHistoryTab();
        }).catch(error => console.warn('Audio source inventory unavailable:', error));

        async function probeStreamUrl(url, timeoutMs = 3500) {
            return new Promise(resolve => {
                const probe = new Audio();
                let settled = false;
                const finish = (status) => {
                    if (settled) return;
                    settled = true;
                    probe.removeAttribute('src');
                    probe.load();
                    resolve(status);
                };
                const timer = setTimeout(() => finish('UNKNOWN/TIMEOUT'), timeoutMs);
                probe.addEventListener('canplay', () => { clearTimeout(timer); finish('OK'); }, { once: true });
                probe.addEventListener('loadedmetadata', () => { clearTimeout(timer); finish('OK'); }, { once: true });
                probe.addEventListener('error', () => { clearTimeout(timer); finish('ERROR/UNAVAILABLE'); }, { once: true });
                probe.preload = 'metadata';
                probe.src = url;
                probe.load();
            });
        }

        async function checkLibraryFiles() {
            await refreshAudioCacheIndex();
            const lines = [];
            const tracks = Object.values(virtualLibrary);
            lines.push(`Onda Library Check — ${new Date().toLocaleString()}`);
            lines.push(`Tracks: ${tracks.length}`);
            lines.push('');

            for (const meta of tracks) {
                const label = meta.nickname || meta.fileName || meta.id;
                if (meta.sourceType === 'stream' && meta.streamUrl) {
                    const result = await probeStreamUrl(meta.streamUrl);
                    lines.push(`[STREAM] ${label}`);
                    lines.push(`  URL: ${meta.streamUrl}`);
                    lines.push(`  Check: ${result}`);
                } else {
                    const cachedStatus = sourceStatus(meta);
                    lines.push(`[${meta.sourceType === 'midi' ? 'MIDI' : 'LOCAL'}] ${label}`);
                    lines.push(`  Recorded path/name: ${meta.localPath || meta.desktopPath || meta.phonePath || meta.fileName || 'No path stored'}`);
                    lines.push(`  Check: ${cachedStatus === 'needs relink' ? 'NEEDS RELINK — no current file or saved Onda audio cache' : cachedStatus}`);
                }
                lines.push('');
            }

            document.getElementById('library-report-output').value = lines.join('\n');
            showModal('modal-library-report');
        }

        // --- 1. WEB AUDIO API INIT ---
        async function initAudioEngine() {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (!AudioContext) {
                showToast("WebAudio is not supported in this browser.");
                return null;
            }

            if(nativeLocalPlayback)return null;
            if (!audioCtx) {
                audioCtx = new AudioContext();
                audioCtx.addEventListener('statechange', () => tracePlayback('context-statechange'));
                gainNode = audioCtx.createGain();
                gainNode.gain.value = parseFloat(volSlider.value) || 1;

                analyser = audioCtx.createAnalyser();
                analyser.fftSize = 512;
                analyser.smoothingTimeConstant = 0.78;

                // IMPORTANT: createMediaElementSource can only be called once per element.
                // Keep this attached to local files only. Remote streams often cannot be analysed unless CORS allows it.
                localSource = audioCtx.createMediaElementSource(localAudio);
                localSource.connect(gainNode);
                gainNode.connect(analyser);
                analyser.connect(audioCtx.destination);
            }

            if (audioCtx.state === 'suspended') {
                try {
                    await audioCtx.resume();
                } catch (err) {
                    console.warn('AudioContext resume failed:', err);
                }
            }

            return audioCtx;
        }


        function isMobileLayoutMode() {
            return document.body.classList.contains('onda-force-mobile-mode')
                || (!document.body.classList.contains('onda-force-desktop-mode') && mobileLayoutQuery.matches);
        }

        function getPlaylistSignature() {
            return playlistTracks.map((track, index) => String(getTrackId(track) || index)).join('\u001f');
        }

        function shuffleIndexes(indexes) {
            for (let index = indexes.length - 1; index > 0; index -= 1) {
                const swapIndex = Math.floor(Math.random() * (index + 1));
                [indexes[index], indexes[swapIndex]] = [indexes[swapIndex], indexes[index]];
            }
            return indexes;
        }

        function resetShuffleQueue(excludeIndex = currentTrackIndex) {
            shuffleSignature = getPlaylistSignature();
            const priority = reconcilePlayNext().map(id=>playlistTracks.findIndex(t=>getTrackId(t)===id)).filter(i=>i>=0&&i!==excludeIndex);
            shuffleQueue = [...priority,...shuffleIndexes(
                Array.from({ length: playlistTracks.length }, (_, index) => index)
                    .filter(index => index !== excludeIndex && !priority.includes(index))
            )];
            shuffleDisplayIds = [...(excludeIndex>=0?[getTrackId(playlistTracks[excludeIndex])]:[]),...shuffleQueue.map(i=>getTrackId(playlistTracks[i]))].filter(Boolean);
        }

        function takeNextShuffleIndex(allowWrap = false) {
            if (playlistTracks.length <= 1) return -1;
            const signature = getPlaylistSignature();
            if (signature !== shuffleSignature) resetShuffleQueue(currentTrackIndex);
            shuffleQueue = shuffleQueue.filter(index => index !== currentTrackIndex && index < playlistTracks.length);
            if (shuffleQueue.length === 0) {
                if (!allowWrap) return -1;
                resetShuffleQueue(currentTrackIndex);
            }
            return shuffleQueue.shift() ?? -1;
        }

        function syncPlaybackModeButtons() {
            const repeatOneButton = document.getElementById('btn-repeat-one');
            const repeatAllButton = document.getElementById('btn-repeat-all');
            const shuffleButton = document.getElementById('btn-shuffle');

            if (repeatOneButton) {
                repeatOneButton.textContent = '🔂';
                repeatOneButton.dataset.tooltip = 'Repeat current track';
                repeatOneButton.title = 'Repeat current track';
                repeatOneButton.classList.toggle('active-state', isRepeatOne);
                repeatOneButton.setAttribute('aria-pressed', String(isRepeatOne));
            }
            if (repeatAllButton) {
                repeatAllButton.textContent = '🔁';
                repeatAllButton.dataset.tooltip = 'Repeat entire playlist';
                repeatAllButton.title = 'Repeat entire playlist';
                repeatAllButton.classList.toggle('active-state', isRepeatAll);
                repeatAllButton.setAttribute('aria-pressed', String(isRepeatAll));
            }
            if (shuffleButton) {
                shuffleButton.classList.toggle('active-state', isShuffle);
                shuffleButton.setAttribute('aria-pressed', String(isShuffle));
            }
        }

        function setRepeatMode(mode = 'off') {
            const currentMode = isRepeatOne ? 'one' : (isRepeatAll ? 'all' : 'off');
            const nextMode = mode === currentMode ? 'off' : mode;
            isRepeatOne = nextMode === 'one';
            isRepeatAll = nextMode === 'all';
            persistPlaybackModes();
            nextPrefetch = null;
            checkpointPlaybackQueue();
            prefetchNextLocalTrack();
            syncPlaybackModeButtons();
            updateNowPlayingPlaylistPanel();
        }

        function setShuffleEnabled(enabled, { rebuild = true } = {}) {
            isShuffle = Boolean(enabled);
            if (isShuffle && rebuild) resetShuffleQueue(currentTrackIndex);
            if (!isShuffle) {
                shuffleQueue = [];
                shuffleSignature = '';
                shuffleDisplayIds = [];
            }
            persistPlaybackModes();
            nextPrefetch = null;
            checkpointPlaybackQueue();
            prefetchNextLocalTrack();
            syncPlaybackModeButtons();
            updateNowPlayingPlaylistPanel();
        }

        function restartCurrentTrack(audioObject) {
            if (!audioObject) return;
            audioObject.currentTime = 0;
            playAudio();
        }

        function stopAtPlaylistEnd(audioObject) {
            pauseAudio();
            if (!audioObject) return;
            if (Number.isFinite(audioObject.duration)) audioObject.currentTime = audioObject.duration;
            try { localStorage.removeItem(LAST_POSITION_KEY); } catch (_) {}
        }

        function peekNextTrackIndex({ignoreRepeatOne = false, allowShuffleWrap = true} = {}) {
            if (isRepeatOne && !ignoreRepeatOne) return currentTrackIndex;
            const priority = reconcilePlayNext().map(id=>playlistTracks.findIndex(t=>getTrackId(t)===id)).find(i=>i>=0&&i!==currentTrackIndex);
            if(priority!==undefined) return priority;
            if (isShuffle) {
                if (shuffleSignature !== getPlaylistSignature()) resetShuffleQueue(currentTrackIndex);
                if (!shuffleQueue.length && isRepeatAll && allowShuffleWrap) resetShuffleQueue(currentTrackIndex);
                return shuffleQueue.find(i => i !== currentTrackIndex && i >= 0 && i < playlistTracks.length) ?? -1;
            }
            return currentTrackIndex + 1 < playlistTracks.length ? currentTrackIndex + 1 : isRepeatAll ? 0 : -1;
        }
        function prefetchNextLocalTrack() {
            const index = peekNextTrackIndex();
            const id = getTrackId(playlistTracks[index]);
            const signature = getPlaylistSignature();
            const meta = virtualLibrary[id];
            if (nextPrefetch && (nextPrefetch.id !== id || nextPrefetch.signature !== signature || nextPrefetch.generation !== trackLoadRequestId)) nextPrefetch = null;
            if (isRepeatOne || activeAudio !== localAudio || !currentFile || index === currentTrackIndex || !meta || meta.blobFile || meta.streamUrl || meta.sourceType !== 'local' || nextPrefetch) return;
            const request = { id, signature, generation: trackLoadRequestId, blob: null };
            nextPrefetch = request;
            request.promise = idbGetAudioFile(id).then(record => {
                const blob = record?.file || record?.blob;
                if (blob && typeof blob.arrayBuffer === 'function') {
                    if (nextPrefetch === request && request.generation === trackLoadRequestId && request.signature === getPlaylistSignature() && getTrackId(playlistTracks[peekNextTrackIndex()]) === id) request.blob = blob;
                    return blob;
                }
                return null;
            }).catch(() => null);
        }

        async function advanceAfterEnd(audioObject) {
            const seen = new Set([currentTrackIndex]);
            let cursor = currentTrackIndex;
            while (audioObject === activeAudio && seen.size <= playlistTracks.length) {
                let index = reconcilePlayNext().map(id=>playlistTracks.findIndex(t=>getTrackId(t)===id)).find(i=>i>=0&&!seen.has(i));
                if (index!==undefined) { /* explicit priority precedes ordinary order */ }
                else if (isShuffle) {
                    if (shuffleSignature !== getPlaylistSignature()) resetShuffleQueue(currentTrackIndex);
                    index = shuffleQueue.find(i => i >= 0 && i < playlistTracks.length && !seen.has(i)) ?? -1;
                    if (index < 0 && isRepeatAll) {
                        resetShuffleQueue(currentTrackIndex);
                        index = shuffleQueue.find(i => !seen.has(i)) ?? -1;
                    }
                } else index = cursor + 1 < playlistTracks.length ? cursor + 1 : isRepeatAll ? 0 : -1;
                cursor = index;
                if (index < 0 || seen.has(index)) break;
                seen.add(index);
                const attemptedId = getTrackId(playlistTracks[index]);
                const result = await switchTrack(index, {quiet:true});
                if (result?.status === 'ready' || result?.status === 'blocked' || result?.status === 'stale') return;
                if (isShuffle) shuffleQueue = shuffleQueue.filter(i => i !== index);
                pendingPlayNextIds=pendingPlayNextIds.filter(id=>id!==attemptedId);
                checkpointPlaybackQueue();
            }
            if (audioObject === activeAudio && audioObject.ended !== false) stopAtPlaylistEnd(audioObject);
        }

        function handleTrackEnded(audioObject) {
            if (!audioObject || audioObject !== activeAudio || !playbackIntent) return;
            if (isRepeatOne || (playlistTracks.length === 1 && isRepeatAll)) {
                restartCurrentTrack(audioObject); return;
            }
            try { localStorage.removeItem(LAST_POSITION_KEY); } catch (_) {}
            advanceAfterEnd(audioObject).catch(() => stopAtPlaylistEnd(audioObject));
        }

        // Bind playback timeline events robustly to both dual-engine elements
        function attachAudioEvents(audioObj) {
            audioObj.addEventListener('loadedmetadata', (e) => {
                if (e.target !== activeAudio) return;
                if (pendingResumePosition && currentFile?.name === pendingResumePosition.id) {
                    const pos = pendingResumePosition; pendingResumePosition = null;
                    if (Number.isFinite(audioObj.duration) && audioObj.duration > 0) audioObj.currentTime = Math.max(0, Math.min(pos.time, Math.max(0, audioObj.duration - 1)));
                }
                seekBar.max = audioObj.duration;
                timeTotal.innerText = formatTime(audioObj.duration);
                const meta = virtualLibrary[currentFile?.name];
                if (meta && Number.isFinite(audioObj.duration) && audioObj.duration > 0 && Math.abs((Number(meta.duration)||0)-audioObj.duration) > .1) {
                    meta.duration = audioObj.duration;
                    refreshQueueDurationLabels();
                    saveActiveLibraryState('track-duration-read');
                }
            });

            audioObj.addEventListener('timeupdate', (e) => {
                if (e.target !== activeAudio) return;
                if (!isSeeking) {
                    seekBar.value = audioObj.currentTime;
                    timeCurrent.innerText = formatTime(audioObj.currentTime);
                }
            });

            audioObj.addEventListener('ended', (e) => {
                if (e.target !== activeAudio || !audioObj.ended) return;
                handleTrackEnded(audioObj);
            });
        }
        // Opt-in bounded playback trace; no media URLs or filenames.
        const playbackTrace = [];
        const traceEventPattern = /^(?:play|playing|pause|waiting|stalled|suspend|ended|error|emptied|visibilitychange|freeze|resume|pageshow|pagehide|controllerchange|context-statechange|wake-lock-acquired|wake-lock-released|library-serialize|midi-load-error|app-[a-z-]+|play-rejected:(?:NotAllowedError|NotSupportedError|AbortError|Other))$/;
        function safePlaybackTrace(value) {
            if (!Array.isArray(value)) return [];
            return value.slice(-200).filter(e=>e && typeof e.event==='string' && traceEventPattern.test(e.event)).map(e=>{
                const safe={event:e.event};
                for(const k of ['at','generation','sourceGeneration','volume','time','ready','network','error','durationMs','payloadChars']) if(Number.isFinite(e[k])) safe[k]=e[k];
                for(const k of ['hidden','native','active','wakeLock','muted','intendedPlaying','observedPlaying','paused']) if(typeof e[k]==='boolean') safe[k]=e[k];
                if(['local','stream','midi','preview'].includes(e.sourceType))safe.sourceType=e.sourceType;
                if(['suspended','running','closed','interrupted'].includes(e.engineState))safe.engineState=e.engineState;
                if(['none','paused','playing'].includes(e.mediaSessionState))safe.mediaSessionState=e.mediaSessionState;
                if(typeof e.build==='string'&&/^v\d+\.\d+(?:\.\d+)?$/.test(e.build))safe.build=e.build;
                if(typeof e.buildId==='string'&&/^uat-\d{8}-r\d+$/.test(e.buildId))safe.buildId=e.buildId;
                return safe;
            });
        }
        function tracePlayback(event, audio = activeAudio, metrics = {}) {
            try {
                if (!traceEventPattern.test(event) || (localStorage.getItem('ondaPlaybackTraceEnabled') !== '1' && !window.OndaDiagnostics?.isEnabled?.())) return;
                playbackTrace.push({ event, at: Date.now(), hidden: document.hidden,
                    native: nativeLocalPlayback, generation: trackLoadRequestId,
                    engineState: audioCtx?.state || null, active: audio === activeAudio,
                    mediaSessionState: navigator.mediaSession?.playbackState || null,
                    wakeLock: Boolean(screenWakeLock && !screenWakeLock.released),
                    sourceType: audio === localAudio ? 'local' : audio === streamAudio ? 'stream' : audio === window.OndaMidi?.audio ? 'midi' : 'preview',
                    muted: audio?.muted, volume: audio?.volume, intendedPlaying: playbackIntent, observedPlaying: isPlaying, sourceGeneration: committedSourceGeneration, build: ONDA_VERSION, buildId: ONDA_BUILD_ID,
                    paused: audio?.paused, time: audio?.currentTime,
                    ready: audio?.readyState, network: audio?.networkState,
                    error: audio?.error?.code, durationMs: Number.isFinite(metrics.durationMs) ? Math.round(metrics.durationMs) : undefined, payloadChars: Number.isFinite(metrics.payloadChars) ? metrics.payloadChars : undefined });
                if (playbackTrace.length > 200) playbackTrace.shift();
                if (['visibilitychange','freeze','pagehide','pause','error'].includes(event)) { try { sessionStorage.setItem('ondaPlaybackTraceSnapshotV1', JSON.stringify(playbackTrace)); } catch (_) {} }
            } catch (_) {}
        }
        window.OndaPlaybackTrace = { record: tracePlayback, buildStatus: () => ({...playbackBuildStatus}), read: () => safePlaybackTrace(playbackTrace), previous: () => { try { return safePlaybackTrace(JSON.parse(sessionStorage.getItem('ondaPlaybackTraceSnapshotV1') || '[]')); } catch (_) { return []; } }, clear: () => { playbackTrace.length = 0; try { sessionStorage.removeItem('ondaPlaybackTraceSnapshotV1'); } catch (_) {} }, enable: () => localStorage.setItem('ondaPlaybackTraceEnabled','1'), disable: () => localStorage.removeItem('ondaPlaybackTraceEnabled') };
        for (const audio of [localAudio, streamAudio]) {
            for (const event of ['play','playing','pause','waiting','stalled','suspend','error','emptied','ended']) {
                audio.addEventListener(event, () => tracePlayback(event, audio));
            }
        }
        document.addEventListener('visibilitychange', () => tracePlayback('visibilitychange'));
        window.addEventListener('pageshow', () => tracePlayback('pageshow'));
        navigator.serviceWorker?.addEventListener('controllerchange', () => { tracePlayback('controllerchange'); refreshPlaybackEngineSetting(); });
        document.addEventListener('freeze', () => tracePlayback('freeze'));
        document.addEventListener('resume', () => tracePlayback('resume'));
        window.addEventListener('pagehide', () => tracePlayback('pagehide'));
        localAudio.addEventListener('timeupdate', () => { if (activeAudio === localAudio) { checkpointPlaybackPosition(); if (localAudio.duration - localAudio.currentTime <= 20) prefetchNextLocalTrack(); } });
        attachAudioEvents(localAudio);
        attachAudioEvents(streamAudio);

        [localAudio, streamAudio].forEach(audioObj => {
            audioObj.addEventListener('pause', (e) => {
                if (e.target === activeAudio && audioObj.paused) {
                    checkpointPlaybackPosition(true);
                    isPlaying = false;
                    btnPlay.textContent = '🧿';
                    btnPlay.classList.remove('active-state');
                    startVisualizer();
                }
            });
            audioObj.addEventListener('play', (e) => {
                if (e.target === activeAudio && !audioObj.paused) {
                    isPlaying = true;
                    btnPlay.textContent = '🧿';
                    btnPlay.classList.add('active-state');
                    startVisualizer();
                }
            });
        });

        // --- 2. MULTI-FILE INTAKE LOADING SYSTEM ---
        // Separate reconnect picker: never feed an existing Library track through
        // the ordinary import flow or create a second Library ID.
        const reconnectFileInput = document.createElement('input');
        reconnectFileInput.type = 'file';
        reconnectFileInput.accept = 'audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.mid,.midi';
        reconnectFileInput.hidden = true;
        document.body.appendChild(reconnectFileInput);
        let reconnectTargetId = null;
        const reconnectUsePickerNext = new Set();
        function offerReconnect(trackId) {
            if (!virtualLibrary[trackId]) return;
            const id = String(trackId);
            // Permission requests require the original tap. Previously remembered
            // handles are loaded into memory on startup to avoid awaiting IDB here.
            if (!reconnectUsePickerNext.delete(id) && linkedFileTrackIds.has(id) &&
                window.OndaFileHandles?.requestFile) {
                try {
                    const attempt = window.OndaFileHandles.requestFile(id);
                    if (attempt) {
                        attempt.then(result => {
                            if (result?.file) {
                                applyReconnectedFile(id, result.file, result.handle, result.relativePath)
                                    .catch(error => console.warn('Could not reconnect remembered audio:', error));
                            } else {
                                reconnectUsePickerNext.add(id);
                                showToast('Chrome did not grant file access. Tap Reconnect again to choose the file.');
                            }
                        }).catch(error => {
                            console.warn('Remembered file could not be opened:', error);
                            reconnectUsePickerNext.add(id);
                            showToast('Saved file was unavailable. Tap Reconnect again to choose the file.');
                        });
                        return;
                    }
                } catch (error) {
                    console.warn('Remembered permission request failed:', error);
                }
            }
            reconnectTargetId = id;
            reconnectFileInput.value = '';
            reconnectFileInput.click();
        }

        async function applyReconnectedFile(trackId, file, handle = null, relativePath = '') {
            const meta = virtualLibrary[trackId];
            if (!file || !meta) return;
            const wantsMidi = meta.sourceType === 'midi';
            const selectedMidi = Boolean(window.OndaMidi?.isMidiFile(file)) || /\.(mid|midi)$/i.test(file.name);
            if (wantsMidi !== selectedMidi) {
                showToast(wantsMidi ? 'Please select the original MIDI file.' : 'Please select the original audio file.');
                return;
            }
            if (meta.fileName && file.name.toLowerCase() !== String(meta.fileName).toLowerCase() &&
                !confirm('This filename differs from the saved track. Connect this file to the existing library entry?')) return;
            // Never generate another Library ID or replace saved playlist metadata.
            meta.blobFile = file;
            meta.needsRelink = false;
            meta.localPath = relativePath || file.webkitRelativePath || file.name;
            meta.sizeBytes = file.size;
            meta.size = (file.size / (1024 * 1024)).toFixed(2) + ' MB';
            if (handle?.kind === 'file' && window.OndaFileHandles?.rememberMany) {
                try {
                    await window.OndaFileHandles.rememberMany([{
                        trackId, handle, relativePath: meta.localPath, fileName: file.name
                    }]);
                    linkedFileTrackIds.add(String(trackId));
                    linkedFileIndexState = 'ready';
                } catch (error) {
                    console.warn('Browser could not keep linked file reference:', error);
                }
            }
            let cached = false;
            try {
                await idbSetAudioFile(trackId, file, meta);
                cachedAudioTrackIds.add(String(trackId));
                cached = true;
            } catch (error) {
                console.warn('Reconnected file playable now but not cached:', error);
            }
            playlistTracks = playlistTracks.map(track => getTrackId(track) === trackId
                ? { ...track, blobFile: file, needsRelink: false } : track);
            saveActiveLibraryState('reconnect-existing-track');
            renderLibraryManager();
            if (!cached) showToast('Connected for this session; browser cache could not be saved.');
            const queueIndex = playlistTracks.findIndex(track => getTrackId(track) === trackId);
            if (queueIndex >= 0) switchTrack(queueIndex);
            else addTrackToQueueFromLibrary(trackId, true);
        }

        reconnectFileInput.addEventListener('change', async () => {
            const trackId = reconnectTargetId;
            reconnectTargetId = null;
            const file = reconnectFileInput.files?.[0] || null;
            reconnectFileInput.value = '';
            if (!file || !trackId) return;
            await applyReconnectedFile(trackId, file);
        });
        dropZone.addEventListener('click', () => fileInput.click());
        dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
        dropZone.addEventListener('dragleave', () => { dropZone.classList.remove('dragover'); });
        dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropZone.classList.remove('dragover');
            if (e.dataTransfer.files.length > 0) handleUploadedFiles(e.dataTransfer.files);
        });
        fileInput.addEventListener('change', (e) => {
            if (e.target.files.length > 0) handleUploadedFiles(e.target.files);
            e.target.value = '';
        });
        if (folderInput) {
            folderInput.addEventListener('change', (e) => {
                const files = Array.from(e.target.files || []);
                if (files.length > 0) {
                    handleUploadedFiles(files);
                }
                folderInput.value = '';
            });
        }

        // Optional pickers; current Add/Folder inputs still work unchanged. They
        // must be invoked immediately from button gestures for browser security.
        async function chooseFilesWithRememberedAccess(kind) {
            const provider = window.OndaFileHandles;
            const folder = kind === 'folder';
            if (!provider || (folder ? !provider.supportsDirectoryPicker() : !provider.supportsFilePicker())) {
                showToast('Remembered file access is unavailable here. Use the normal Add Folder / Add action.');
                return;
            }
            try {
                const entries = await (folder ? provider.pickFolder() : provider.pickFiles());
                if (!entries.length) {
                    showToast('No supported audio or MIDI files were selected.');
                    return;
                }
                const handles = new Map(entries.map(entry => [entry.file, entry.handle]));
                const relativePaths = new Map(entries.map(entry => [entry.file, entry.relativePath]));
                await handleUploadedFiles(entries.map(entry => entry.file), {
                    fileHandles: handles, relativePaths
                });
            } catch (error) {
                if (error?.name === 'AbortError') return; // User cancelled picker.
                console.warn('Remember Files / Folder was unavailable:', error);
                showToast('Could not remember that selection. You can still use the normal Add Folder / Add action.');
            }
        }

        // File picker calls can overlap while metadata is being read. Serialize
        // imports so the second selection sees records created by the first.
        let localImportChain = Promise.resolve();
        function handleUploadedFiles(files, options = {}) {
            const selected = Array.from(files || []);
            const pending = localImportChain.then(() => importUniqueLocalFiles(selected, options));
            localImportChain = pending.catch(() => {});
            return pending;
        }

        function normaliseImportPath(path) {
            return String(path || '').replace(/\\/g,'/').replace(/^\.\//,'').replace(/\/+/g,'/');
        }

        function compatibleImportPath(a,b) {
            a = normaliseImportPath(a); b = normaliseImportPath(b);
            // Android/normal file input often exposes only a basename.
            // When both paths are known, do not conflate different locations.
            return !a.includes('/') || !b.includes('/') || a === b;
        }

        async function equalImportBytes(a,b) {
            if (!a || !b || typeof a.slice !== 'function' || typeof b.slice !== 'function') return null;
            if (a.size !== b.size) return false;
            // Bounded memory even for very large audio files.
            const chunkSize = 1024 * 1024;
            for (let offset=0; offset<a.size; offset+=chunkSize) {
                const [left,right] = await Promise.all([a.slice(offset,offset+chunkSize).arrayBuffer(),b.slice(offset,offset+chunkSize).arrayBuffer()]);
                const x=new Uint8Array(left), y=new Uint8Array(right);
                for(let i=0;i<x.length;i++) if(x[i]!==y[i]) return false;
            }
            return true;
        }

        async function matchLocalImport(file, path, candidates, nextId, legacyId) {
            let duration = null;
            let probed = false;
            const isMidi = /\\.(mid|midi)$/i.test(file.name || '');
            const getDuration = async () => {
                if (!probed) {
                    probed = true;
                    if (!isMidi) {
                        try { duration = await probeQueueDuration(file); } catch (_) {}
                    }
                }
                return duration;
            };
            for (const meta of candidates || []) {
                if (!compatibleImportPath(path,meta.localPath || meta.fileName)) continue;
                const storedSize = Number(meta.sizeBytes);
                if (storedSize > 0 && storedSize !== file.size) continue;
                const identityMatch = meta.id === nextId || meta.id === legacyId;
                let existingBlob = meta.blobFile || null;
                if (!existingBlob) {
                    try { const record = await idbGetAudioFile(meta.id); existingBlob = record?.file || record?.blob || null; } catch (_) {}
                }
                let sameBytes = null;
                try { sameBytes = await equalImportBytes(file,existingBlob); } catch (_) {}
                if (sameBytes === false) continue;
                const incomingDuration = await getDuration();
                let oldDuration = Number(meta.duration) || null;
                if (!oldDuration && existingBlob && !isMidi) {
                    try { oldDuration = await probeQueueDuration(existingBlob); } catch (_) {}
                }
                const durationMatch = incomingDuration > 0 && oldDuration > 0 && Math.abs(incomingDuration-oldDuration) <= .15;
                if (incomingDuration > 0 && oldDuration > 0 && !durationMatch && sameBytes !== true) continue;
                // Prefer exact byte comparison. If saved media is unavailable,
                // a known identity or matching path/name/size/duration may relink
                // the existing metadata record, not create a second one.
                if (sameBytes === true || (sameBytes === null && (identityMatch || (storedSize === file.size && durationMatch)))) {
                    return {meta, duration:incomingDuration || oldDuration, existingBlob};
                }
            }
            return {meta:null,duration};
        }

        async function importUniqueLocalFiles(files, options = {}) {
            const finishImportPrepare = window.OndaDiagnostics?.begin('import-prepare');
            const linkedRecords = [];
            const playableFiles = Array.from(files).filter(file => {
                return Boolean(window.OndaMidi?.isMidiFile(file)) || file.type.startsWith('audio/') || file.type.startsWith('video/') || file.name.match(/\.(mp3|wav|ogg|oga|flac|m4a|aac|opus|mp4|webm|mid|midi)$/i);
            });

            if (playableFiles.length === 0) {
                showToast("No playable media files detected.");
                finishImportPrepare?.({ trackCount: 0 });
                return;
            }

            const newTracks = [];
            const refreshedTracks = [];
            let queueDuplicates = 0;
            let skippedDuplicates = 0;
            const candidateIndex = new Map();
            for (const meta of Object.values(virtualLibrary)) {
                if (!meta?.fileName || meta.streamUrl || ['stream','reference'].includes(meta.sourceType)) continue;
                const name = meta.fileName;
                if (!candidateIndex.has(name)) candidateIndex.set(name,[]);
                candidateIndex.get(name).push(meta);
            }

            for (const file of playableFiles) {
                const isMidi = Boolean(window.OndaMidi?.isMidiFile(file)) || /\.(mid|midi)$/i.test(file.name || '');
                const localSourceType = isMidi ? 'midi' : 'local';
                const defaultLocalTag = isMidi ? 'MIDI File' : 'Local File';
                const relativePath = options.relativePaths?.get(file) || file.webkitRelativePath || file.name;
                const handle = options.fileHandles?.get(file) || null;
                const nextId = createTrackIdFromParts(['local', relativePath, file.name, file.size, file.lastModified || '']);
                const legacyId = createTrackIdFromParts(['local', file.name, file.size, file.lastModified || '']);
                const match = await matchLocalImport(file, relativePath, candidateIndex.get(file.name), nextId, legacyId);
                const alreadyInLibrary = Boolean(match.meta);
                let id = match.meta?.id || nextId;
                if (!alreadyInLibrary) {
                    // A distinct file can share old identity inputs. Never overwrite it.
                    let suffix=1;
                    while (virtualLibrary[id]) id = nextId+'_'+suffix++;
                }
                const existing = match.meta || {};
                if (alreadyInLibrary && match.existingBlob) {
                    skippedDuplicates += 1;
                    if (match.duration > 0 && !(Number(existing.duration)>0)) existing.duration = match.duration;
                    if (handle?.kind === 'file') linkedRecords.push({trackId:id,handle,relativePath,fileName:file.name});
                    continue;
                }

                const track = {
                    name: id,
                    libraryId: id,
                    fileName: file.name,
                    sourceType: localSourceType,
                    blobFile: file,
                    sizeBytes: file.size,
                    localPath: relativePath
                };

                virtualLibrary[id] = {
                    ...existing,
                    id,
                    fileName: file.name,
                    title: existing.title || file.name.replace(/\.[^/.]+$/, ''),
                    nickname: existing.nickname || '',
                    lyrics: existing.lyrics || '',
                    tags: Array.isArray(existing.tags) && existing.tags.length ? existing.tags : [defaultLocalTag],
                    playlists: Array.isArray(existing.playlists) ? existing.playlists : [],
                    size: (file.size / (1024 * 1024)).toFixed(2) + ' MB',
                    sizeBytes: file.size,
                    duration: match.duration || existing.duration || null,
                    sourceType: localSourceType,
                    localPath: (alreadyInLibrary && existing.localPath) || relativePath || file.name,
                    streamUrl: null,
                    blobFile: file
                };

                if (handle?.kind === 'file') linkedRecords.push({
                    trackId: id, handle, relativePath, fileName: file.name
                });
                if (alreadyInLibrary) {
                    refreshedTracks.push(track);
                    const candidates = candidateIndex.get(file.name);
                    const candidatePosition = candidates?.findIndex(meta => meta.id === id) ?? -1;
                    if (candidatePosition >= 0) candidates[candidatePosition] = virtualLibrary[id];
                } else {
                    newTracks.push(track);
                    if (!candidateIndex.has(file.name)) candidateIndex.set(file.name,[]);
                    candidateIndex.get(file.name).push(virtualLibrary[id]);
                }
            }

            const wasEmpty = playlistTracks.length === 0;
            const allIncomingTracks = [...newTracks, ...refreshedTracks];
            const queuedIds = new Set(playlistTracks.map(getTrackId).filter(Boolean));
            const tracksToQueue = [];
            newTracks.forEach(track => {
                const trackId = getTrackId(track);
                if (queuedIds.has(trackId)) {
                    queueDuplicates += 1;
                    return;
                }
                queuedIds.add(trackId);
                tracksToQueue.push(track);
            });
            playlistTracks = [...playlistTracks, ...tracksToQueue];

            const summary = `${playableFiles.length} scanned · ${newTracks.length} new · ${skippedDuplicates} duplicate${skippedDuplicates === 1 ? '' : 's'} skipped${refreshedTracks.length ? ` · ${refreshedTracks.length} reconnected` : ''}${queueDuplicates ? ` · ${queueDuplicates} already in queue` : ''}`;
            if (wasEmpty && playlistTracks.length) switchTrack(0);
            updateNowPlayingPlaylistPanel();
            renderLibraryManager();
            // The queue and current track are now set. Save their metadata once;
            // caching only changes IndexedDB audio bytes, not the catalogue JSON.
            // Keep this immediate save before awaiting any large audio writes.
            saveActiveLibraryState('add-local-files');
            showToast(summary);
            finishImportPrepare?.({ trackCount: playableFiles.length, savedCount: newTracks.length, skippedCount: skippedDuplicates + queueDuplicates });

            if (linkedRecords.length && window.OndaFileHandles?.rememberMany) {
                // The handle index is additive: never remove or bypass existing cache.
                window.OndaFileHandles.rememberMany(linkedRecords).then(() => {
                    linkedRecords.forEach(entry => linkedFileTrackIds.add(String(entry.trackId)));
                    linkedFileIndexState = 'ready';
                    renderLibraryManager();
                }).catch(error => {
                    console.warn('Chrome did not retain file handle references:', error);
                    showToast('Files imported, but Chrome cannot remember direct access. Cached audio remains available.');
                });
            }
            persistLocalAudioFilesToIndexedDb(allIncomingTracks).then(async cacheResult => {
                await refreshAudioCacheIndex();
                renderLibraryManager();
                if (cacheResult.failed > 0) {
                    showToast(`${summary} · ${cacheResult.failed} audio cache failures`);
                }
            }).catch(err => {
                console.warn('Folder/audio cache failed after library metadata save:', err);
                showToast(`${summary} · audio cache failed, catalogue saved`);
            });
        }

        function switchTrack(index, options = {}) {
            if (index < 0 || index >= playlistTracks.length) return Promise.resolve({ status: 'empty' });
            return loadTrack(playlistTracks[index], { ...options, index });
        }

        async function prepareTrack(file, generation, prefetched = null) {
            const key = getTrackId(file) || file.name;
            const meta = virtualLibrary[key];
            if (!meta) return { status: 'missing' };
            const midi = meta.sourceType === 'midi' || Boolean(window.OndaMidi?.isMidiTrack(file)) || /\.(mid|midi)$/i.test(String(file.fileName || file.name || ''));
            const stream = !midi && Boolean((file.streamUrl || meta.streamUrl) && (file.sourceType === 'stream' || meta.sourceType === 'stream'));
            let blob = null;
            if (!stream) {
                if (midi && !window.OndaMidi?.audio) return { status: 'missing' };
                blob = file.blobFile || meta.blobFile || prefetched?.blob;
                if (!blob && prefetched?.promise) blob = await prefetched.promise;
                if (generation !== trackLoadRequestId) return { status: 'stale' };
                if (!blob) blob = await hydrateLocalAudioBlob(key);
                if (generation !== trackLoadRequestId) return { status: 'stale' };
                if (!blob) return { status: 'missing' };
            }
            let parsedMidi = null;
            if (midi) {
                try { parsedMidi = await window.OndaMidi.prepare(blob); } catch (_) { return {status:'missing'}; }
                if (generation !== trackLoadRequestId) return {status:'stale'};
            }
            return { status: 'ready', file, key, meta, midi, stream, blob, parsedMidi, generation };
        }

        async function commitPreparedTrack(prepared, { index, autoplay = true, position = 0, manualQueuePlay = false }) {
            const { file, key, meta, midi, stream, blob, parsedMidi, generation } = prepared;
            if (generation !== trackLoadRequestId || playlistTracks[index] !== file) return { status: 'stale' };
            const target = midi ? window.OndaMidi.audio : stream ? streamAudio : localAudio;
            const outgoing = activeAudio;
            const previousUrl = localAudio.src || '';
            if (outgoing !== target) {
                tracePlayback('app-handoff-pause', outgoing);
                outgoing.pause();
                if (outgoing === localAudio) { localAudio.removeAttribute('src'); if (previousUrl.startsWith('blob:')) URL.revokeObjectURL(previousUrl); }
            }
            if (outgoing === window.OndaMidi?.audio && !midi) { tracePlayback('app-midi-stop', outgoing); window.OndaMidi.stopForTrackChange(); }
            if (midi) { tracePlayback('app-midi-commit', target); window.OndaMidi.commitPrepared(parsedMidi, meta); }
            activeAudio = target;
            currentTrackIndex = index;
            currentFile = file;
            currentFile.name = key;
            committedSourceGeneration = generation;
            committedPlaybackMetadata = { ...meta };
            delete committedPlaybackMetadata.blobFile;
            playbackIntent = autoplay;
            if (isShuffle) {
                if(shuffleSignature!==getPlaylistSignature()) resetShuffleQueue(index);
                if(manualQueuePlay) {
                    const order=getStableShuffleDisplayIds();
                    shuffleQueue=order.slice(order.indexOf(key)+1).map(id=>playlistTracks.findIndex(t=>getTrackId(t)===id)).filter(i=>i>=0&&i!==index);
                } else shuffleQueue = shuffleQueue.filter(i => i !== index);
            }
            pendingPlayNextIds=pendingPlayNextIds.filter(id=>id!==key);
            anchorPlayNextBlock();
            pendingResumePosition = Number.isFinite(position) && position > 0 ? { id:key, time:position } : null;
            if (stream) target.src = file.streamUrl || meta.streamUrl;
            else if (midi && pendingResumePosition) { target.currentTime = Math.max(0, Math.min(position, Math.max(0,target.duration - 1))); pendingResumePosition = null; }
            else if (!midi) {
                target.src = URL.createObjectURL(blob);
                if (previousUrl.startsWith('blob:')) URL.revokeObjectURL(previousUrl);
                if (nativeLocalPlayback) target.volume = Math.min(1, Math.max(0, Number(volSlider.value) || 0));
            }
            target.playbackRate = parseFloat(speedSlider.value);
            tracePlayback('app-source-commit', target);
            rememberRecentTrack(key);
            suppressQueueAutoScroll = manualQueuePlay;
            try { updateMetadataUI(); } finally { suppressQueueAutoScroll = false; }
            checkpointPlaybackQueue();
            window.OndaMediaSession?.refresh?.();
            startVisualizer();
            if (autoplay) return { status: await playAudio() ? 'ready' : 'blocked' };
            return { status: 'ready' };
        }

        async function loadTrack(file, options = {}) {
            if (!file) return { status: 'empty' };
            const finish = window.OndaDiagnostics?.begin('track-resolve');
            const prefetch = nextPrefetch?.id === getTrackId(file) && nextPrefetch.signature === getPlaylistSignature() && nextPrefetch.generation === trackLoadRequestId ? nextPrefetch : null;
            const generation = ++trackLoadRequestId;
            nextPrefetch = null;
            try {
                const prepared = await prepareTrack(file, generation, prefetch);
                if (prepared.status !== 'ready') {
                    if (prepared.status === 'missing' && !options.quiet) showToast('Saved audio unavailable. Tap Reconnect to choose the file again.');
                    finish?.({ failedCount: 1 }); return prepared;
                }
                const result = await commitPreparedTrack(prepared, options);
                finish?.(result.status === 'ready' ? {trackCount:1} : {failedCount:1});
                return result;
            } catch (_) { finish?.({failedCount:1}); showToast('Could not prepare audio. Select a track to retry.'); return {status:'missing'}; }
        }

        function getCurrentPlaybackPlaylistName() {
            if (!currentPlaybackPlaylistName || !playlists[currentPlaybackPlaylistName] || !currentFile) return '';
            const ids = normalisePlaylistToIds(playlists[currentPlaybackPlaylistName] || []);
            return ids.includes(currentFile.name) ? currentPlaybackPlaylistName : '';
        }

        function setNowPlayingVisibilityToggle(toggle) {
            if (toggle === 'song-info') {
                nowPlayingHideSongInfo = !nowPlayingHideSongInfo;
                try { localStorage.setItem(NOW_PLAYING_HIDE_SONG_KEY, nowPlayingHideSongInfo ? "1" : "0"); } catch (err) {}
            }
            if (toggle === 'playlist') {
                nowPlayingHidePlaylist = !nowPlayingHidePlaylist;
                try { localStorage.setItem(NOW_PLAYING_HIDE_PLAYLIST_KEY, nowPlayingHidePlaylist ? "1" : "0"); } catch (err) {}
            }
            updateNowPlayingPlaylistPanel();
        }

        function setNowPlayingMode(mode = 'both') {
            if (mode === 'jump') {
                jumpToPlayingSongInPlaylist();
                return;
            }
            nowPlayingHideSongInfo = mode === 'playlist';
            nowPlayingHidePlaylist = mode === 'song';
            try {
                localStorage.setItem(NOW_PLAYING_HIDE_SONG_KEY, nowPlayingHideSongInfo ? "1" : "0");
                localStorage.setItem(NOW_PLAYING_HIDE_PLAYLIST_KEY, nowPlayingHidePlaylist ? "1" : "0");
            } catch (err) {}
            updateNowPlayingPlaylistPanel();
        }

        function scrollCurrentTrackRowsIntoView(reason = 'track-change') {
            if (!currentFile || !currentFile.name) return;
            const safeId = CSS.escape(currentFile.name);
            window.clearTimeout(window.OndaActiveTrackScrollTimer);
            window.OndaActiveTrackScrollTimer = window.setTimeout(() => {
                const selectors = [
                    `#now-playing-playlist-track-list [data-track-id="${safeId}"]`,
                    `#playlist-detail-track-list [data-track-id="${safeId}"]`
                ];
                selectors.forEach(selector => {
                    const row = document.querySelector(selector);
                    if (!row || row.offsetParent === null) return;
                    row.classList.add('jump-focus-pulse');

                    const queueScroller = row.closest('#tab-library[data-playback-view="queue"]');
                    if (queueScroller) {
                        const headerHeight = queueScroller.querySelector('.onda-current-queue-header')?.getBoundingClientRect().height || 0;
                        const rowRect = row.getBoundingClientRect(), viewRect = queueScroller.getBoundingClientRect();
                        const top = queueScroller.scrollTop + rowRect.top - viewRect.top - headerHeight
                            - Math.max(0, (queueScroller.clientHeight - headerHeight - rowRect.height) / 2);
                        queueScroller.scrollTo({top:Math.max(0,top),behavior:'smooth'});
                    } else if (isMobileLayoutMode()) {
                        const scroller = row.closest('#now-playing-playlist-track-list, #playlist-detail-track-list, .now-playing-queue-list, .playlist-detail-track-list');
                        if (scroller && scroller.scrollHeight > scroller.clientHeight) {
                            const rowRect = row.getBoundingClientRect();
                            const scrollerRect = scroller.getBoundingClientRect();
                            const top = scroller.scrollTop
                                + (rowRect.top - scrollerRect.top)
                                - ((scroller.clientHeight - row.clientHeight) / 2);
                            scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
                        }
                    } else {
                        row.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }

                    setTimeout(() => row.classList.remove('jump-focus-pulse'), 1100);
                });
                window.OndaDebug = window.OndaDebug || {};
                window.OndaDebug.activeTrackScroll = {
                    reason,
                    trackId: currentFile.name,
                    matchedRows: selectors.map(selector => document.querySelector(selector)).filter(Boolean).length
                };
                scheduleMobileMarqueeRefresh();
            }, 140);
        }

        function queueDurationLabel(meta) {
            const value = Number(meta?.duration);
            return Number.isFinite(value) && value > 0 ? formatTime(value) : '—';
        }

        function refreshQueueDurationLabels() {
            document.querySelectorAll('#now-playing-playlist-track-list [data-track-id]').forEach(row => {
                const label = row.querySelector('.onda-queue-duration');
                if (label) label.textContent = queueDurationLabel(virtualLibrary[row.dataset.trackId]);
            });
        }

        // Metadata-only, one local file at a time. No network, playback,
        // permission requests or user audio/cache writes.
        function probeQueueDuration(blob) {
            return new Promise(resolve => {
                const audio = document.createElement('audio');
                const url = URL.createObjectURL(blob);
                let timer, done = false;
                const finish = () => {
                    if (done) return;
                    done = true;
                    clearTimeout(timer);
                    const duration = Number(audio.duration);
                    audio.removeAttribute('src');
                    audio.load();
                    URL.revokeObjectURL(url);
                    resolve(Number.isFinite(duration) && duration > 0 ? duration : null);
                };
                audio.preload = 'metadata';
                audio.addEventListener('loadedmetadata',finish,{once:true});
                audio.addEventListener('error',finish,{once:true});
                timer = setTimeout(finish,4500);
                audio.src = url;
            });
        }

        function scheduleQueueDurationScan() {
            const visible = () => !document.hidden && document.getElementById('tab-library')?.dataset.playbackView === 'queue';
            if (durationScanRunning || !visible()) return;
            durationScanRunning = true;
            setTimeout(async () => {
                let changed = false;
                try {
                    for (const track of playlistTracks.slice()) {
                        if (!visible()) break;
                        const id = getTrackId(track), meta = virtualLibrary[id];
                        if (!meta || Number(meta.duration) > 0 || durationScanAttempted.has(meta) ||
                            meta.streamUrl || meta.sourceType === 'stream' || meta.sourceType === 'reference' ||
                            meta.sourceType === 'midi' || /\\.(mid|midi)$/i.test(meta.fileName || '')) continue;
                        try {
                            let blob = track.blobFile || meta.blobFile;
                            if (!blob) { const record = await idbGetAudioFile(id); blob = record?.file || record?.blob; }
                            if (!blob || !visible()) continue;
                            durationScanAttempted.add(meta);
                            const duration = await probeQueueDuration(blob);
                            if (duration && virtualLibrary[id] === meta && !(Number(meta.duration)>0)) {
                                meta.duration = duration; changed = true; refreshQueueDurationLabels();
                            }
                        } catch (err) { console.warn('Queue duration unavailable', err); }
                    }
                } finally {
                    durationScanRunning = false;
                    if (changed) saveActiveLibraryState('queue-duration-metadata');
                }
            },150);
        }

        function clearActiveQueue(keepCurrent) {
            const retained=keepCurrent && currentFile && virtualLibrary[currentFile.name] ? currentFile : null;
            ++trackLoadRequestId;
            nextPrefetch = null;
            const oldCount=playlistTracks.length;
            if(!retained){
                // Cancel a pending asynchronous track load as well as current playback.
                ++trackLoadRequestId;
                nextPrefetch = null;
                pendingResumePosition = null;
                committedPlaybackMetadata = null;
                pauseAudio();
                window.OndaMidi?.stopForTrackChange?.();
                for(const audio of [localAudio,streamAudio]){
                    tracePlayback('app-clear-queue-pause',audio);
                    audio.pause();
                    if(audio.src.startsWith('blob:'))URL.revokeObjectURL(audio.src);
                    audio.removeAttribute('src');audio.load();
                }
                activeAudio=localAudio;currentFile=null;currentTrackIndex=-1;
                document.getElementById('now-playing').textContent='No Track Loaded';
                document.getElementById('track-nickname-label').textContent='';
                for(const id of ['meta-file-size','meta-nickname','meta-original-file','meta-source-type','meta-source-detail','meta-playlists-display','meta-tags-list','lyrics-viewer']){const el=document.getElementById(id);if(el)el.textContent='';}
                for(const id of ['input-inline-tags','input-inline-nickname','input-track-image-url']){const el=document.getElementById(id);if(el)el.value='';}
                const art=document.getElementById('now-playing-art');if(art)art.textContent='NO IMAGE';
                tagsBar.replaceChildren();tagsBar.classList.remove('is-open');
                seekBar.value=0;seekBar.max=0;timeCurrent.textContent='0:00';timeTotal.textContent='0:00';miniMetaSize.textContent='0M';
                try{localStorage.removeItem(LAST_POSITION_KEY);localStorage.removeItem(LAST_PLAYED_TRACK_KEY);localStorage.setItem(PLAYBACK_QUEUE_KEY, JSON.stringify({ids:[],playlist:null}));localStorage.removeItem(LAST_PLAYED_PLAYLIST_KEY);}catch(_){}
                window.OndaMediaSession?.refresh?.();
            }
            pendingPlayNextIds=[];shuffleDisplayIds=[];
            playlistTracks=retained?[retained]:[];
            currentTrackIndex=retained?0:-1;currentPlaybackPlaylistName=null;
            if(isShuffle)resetShuffleQueue(currentTrackIndex);else{shuffleQueue=[];shuffleSignature='';}
            if(retained)updateMetadataUI();else updateNowPlayingPlaylistPanel();
            renderActiveTrackPlaylistEditor();
            saveActiveLibraryState('manual-clear-active-queue');
            closeModal('modal-clear-queue');
            showToast(retained?'Queue cleared. Current track kept.':'Queue cleared. Library and playlists unchanged.');
            return oldCount-playlistTracks.length;
        }

        function updateNowPlayingPlaylistPanel() {
            const card = document.getElementById('metadata-display-card');
            const panel = document.getElementById('now-playing-playlist-panel');
            const pills = document.getElementById('now-playing-mode-pills');
            const name = getCurrentPlaybackPlaylistName();
            if (!card || !panel) return;
        
            card.classList.remove('now-playing-song-only','now-playing-playlist-only','now-playing-basic',
                'lyrics-collapsed','now-playing-hide-song-info','now-playing-hide-playlist','now-playing-no-playlist');
            // Main tabs, not the legacy hide flags, determine the visible panel.
            if (!name) card.classList.add('now-playing-no-playlist');
            card.classList.add('lyrics-collapsed');
        
            const queue = Array.isArray(playlistTracks) ? playlistTracks : [];
            const ids = queue.map(getTrackId);
            const selectedIndex = Number.isInteger(currentTrackIndex) &&
                currentTrackIndex >= 0 && currentTrackIndex < ids.length &&
                ids[currentTrackIndex] === currentFile?.name
                ? currentTrackIndex : ids.indexOf(currentFile?.name);
            const originalOrder = ids.map((_, index) => index);
            if (isShuffle && shuffleSignature !== getPlaylistSignature()) resetShuffleQueue(selectedIndex);
            const upcoming = isShuffle ? shuffleQueue.filter(index => index !== selectedIndex && index >= 0 && index < ids.length) : [];
            const shownOrder = isShuffle ? getStableShuffleDisplayIds().map(id=>ids.indexOf(id)).filter(i=>i>=0) : originalOrder;
            const nextIndex = peekNextTrackIndex({allowShuffleWrap:false});
            const nextMeta = nextIndex >= 0 ? (virtualLibrary[ids[nextIndex]] || queue[nextIndex]) : null;
        
            if (pills) {
                pills.classList.remove('u-hidden');
                pills.classList.add('is-open');
                const songBtn = pills.querySelector('[data-now-toggle="song-info"]');
                const queueBtn = pills.querySelector('[data-now-toggle="playlist"]');
                if (songBtn) {
                    songBtn.textContent = nowPlayingHideSongInfo ? 'Show song info' : 'Hide song info';
                    songBtn.classList.toggle('active-now-mode', nowPlayingHideSongInfo);
                    songBtn.setAttribute('aria-pressed', String(nowPlayingHideSongInfo));
                }
                if (queueBtn) {
                    queueBtn.textContent = nowPlayingHidePlaylist ? 'Show queue' : 'Hide queue';
                    queueBtn.disabled = false; // An ad-hoc queue does not require a named playlist.
                    queueBtn.classList.remove('is-disabled-soft');
                    queueBtn.classList.toggle('active-now-mode', nowPlayingHidePlaylist);
                    queueBtn.setAttribute('aria-pressed', String(nowPlayingHidePlaylist));
                }
            }
        
            const queueScroller = panel.closest('#tab-library[data-playback-view="queue"]');
            const priorScroll = queueScroller?.scrollTop;
            panel.hidden = false;
            panel.replaceChildren();
        
            const header = document.createElement('div');
            header.className = 'playlist-detail-header now-playing-queue-header onda-current-queue-header' + (name ? ' onda-current-queue-has-playlist' : '');
            const playlistArt = name ? getPlaylistArtwork(name) : '';
            const currentLabel = selectedIndex >= 0 ? 'Playing ' + (shownOrder.indexOf(selectedIndex) + 1) + ' of ' + ids.length
                : ids.length + ' in queue';
            const nextLabel = nextMeta ? (isRepeatOne ? 'Repeating: ' : 'Up next: ') + getDisplayTitle(nextMeta)
                : (ids.length ? (isShuffle && isRepeatAll ? 'Shuffle repeats after queue ends' : 'End of queue') : 'Add music using Add or Library');
            header.innerHTML = `
                ${name ? `<div class="playlist-detail-art">${imageHtmlOrFallback(playlistArt || getDefaultArtworkSrc(), name + ' artwork')}</div>` : ''}
                <div class="playlist-detail-title-block">
                    <div class="playlist-detail-title">Queue / Up Next</div>
                    ${name ? `<div class="onda-current-queue-origin">From playlist: ${escapeHtml(name)}</div>` : ''}
                    <div class="onda-current-queue-next" title="${escapeHtml(nextLabel)}">${escapeHtml(nextLabel)}</div>
                </div>
                <div class="playlist-row-tools onda-current-queue-tools">
                    <button data-onda-action="clearqueue" type="button" class="btn-pill btn-now-clear-queue" title="Clear queue" aria-label="Clear queue" ${ids.length ? '' : 'disabled'}><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M7 6l1 14h8l1-14M9 6V3h6v3M10 10v6M14 10v6"/></svg></button>
                    <button data-onda-action="shuffle" type="button" class="btn-pill btn-now-reshuffle" title="Reshuffle upcoming tracks" aria-label="Reshuffle upcoming tracks" ${ids.length < 2 ? 'disabled' : ''}><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h3c5 0 7 12 12 12h3M17 14l4 4-4 4M3 18h3c2 0 3-2 5-5M14 8c1-2 2-2 4-2h3M17 2l4 4-4 4"/></svg></button>
                    <button data-onda-action="jump" type="button" class="btn-pill btn-now-jump-current" title="Find current track in queue" aria-label="Find current track in queue" ${selectedIndex < 0 ? 'disabled' : ''}><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/></svg></button>
                    ${name ? '<button data-onda-action="edit" type="button" class="btn-pill btn-now-edit-source-playlist" title="Edit the source playlist" aria-label="Edit the source playlist"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m4 20 4-.8L20 7l-3-3L5 16zM14 7l3 3"/></svg></button>' : ''}
                </div>
                <div class="playlist-detail-meta-row onda-current-queue-summary">
                    <span class="mini-tag">${escapeHtml(currentLabel)}</span>
                    ${selectedIndex >= 0 ? `<span class="mini-tag">${ids.length} track${ids.length === 1 ? '' : 's'}</span>` : ''}
                    ${isShuffle ? '<span class="mini-tag">Shuffle on</span>' : ''}
                </div>
            `;
            panel.appendChild(header);
        
            header.querySelector('.btn-now-clear-queue')?.addEventListener('click',()=>{
                document.getElementById('btn-clear-upcoming').disabled=!(currentFile&&virtualLibrary[currentFile.name]);
                document.getElementById('onda-clear-queue-message').textContent=ids.length+' track(s) in the active queue. Clear upcoming tracks and keep the current track, or stop and clear everything from the queue. Library, playlists and cached audio are unchanged.';
                showModal('modal-clear-queue');
            });
            header.querySelector('.btn-now-reshuffle')?.addEventListener('click', () => {
                setShuffleEnabled(true);
                showToast('Upcoming tracks reshuffled.');
            });
            header.querySelector('.btn-now-jump-current')?.addEventListener('click', () => {
                scrollCurrentTrackRowsIntoView('manual-queue-jump');
            });
            if (name) header.querySelector('.btn-now-edit-source-playlist')?.addEventListener('click', () => {
                openPlaylistEditModal(name);
            });
        
            const list = document.createElement('div');
            list.id = 'now-playing-playlist-track-list';
            list.className = 'now-playing-queue-list onda-current-queue-list';
            if (!queue.length) {
                const empty = document.createElement('div');
                empty.className = 'onda-current-queue-empty';
                empty.textContent = 'Nothing queued yet. Add a file or press Play on a Library track.';
                list.appendChild(empty);
            } else {
                shownOrder.forEach((idx, displayIndex) => {
                    const item = queue[idx];
                    const id = ids[idx];
                    const meta = virtualLibrary[id] || item;
                    const hasRecord = Boolean(meta);
                    const active = idx === selectedIndex;
                    const upNext = idx === nextIndex && !active;
                    const row = document.createElement('div');
                    row.className = 'now-playing-queue-row library-result-row' +
                        (active ? ' active-track now-playing-current-track' : '') +
                        (upNext ? ' onda-current-queue-next-row' : '');
                    row.dataset.trackId = id || '';
                    row.dataset.queueIndex = String(idx);
                    if (active) row.setAttribute('aria-current', 'true');
                    const statusLabel = active ? 'Now playing' : upNext ? 'Up next' : pendingPlayNextIds.includes(id) ? 'Play Next · '+(pendingPlayNextIds.indexOf(id)+1) : isShuffle && !upcoming.includes(idx) ? 'Outside upcoming order' : 'Queued';
                    row.innerHTML = `
                        <div class="history-list-number">${displayIndex + 1}</div>
                        <div class="onda-track-text-wrap">
                            <div class="library-track-title">${active ? '▶ ' : ''}${escapeHtml(getDisplayTitle(meta))}</div>
                            <div class="library-track-meta library-file-line">
                                <span class="onda-queue-row-status">${statusLabel}</span>

                            </div>
                        </div>
                        <div class="library-row-buttons">
                            <span class="onda-queue-duration" aria-label="Track duration">${escapeHtml(queueDurationLabel(meta))}</span>
                            ${hasRecord ? `<button data-onda-action="play" type="button" class="btn-pill btn-now-play-track btn-onda-row-play" title="Play track" aria-label="Play ${escapeHtml(getDisplayTitle(meta))}"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5v14l12-7z" fill="currentColor" stroke="none"/></svg></button>
                            <button data-onda-action="info" type="button" class="btn-pill btn-now-info-track" title="Track information" aria-label="Track information"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="6" r="1.5" fill="currentColor" stroke="none"/><path d="M12 10v8"/></svg></button>
                            <button data-onda-action="add" type="button" class="btn-pill btn-onda-add-playlist" title="Add to playlist" aria-label="Add to playlist"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg></button><button type="button" data-onda-action="more" class="btn-pill btn-onda-track-more" title="More track actions" aria-label="More track actions"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button>` : ''}
                        </div>`;
                    list.appendChild(row);
                });
            }
        
            list.addEventListener('click', event => {
                const button = event.target.closest('button');
                const row = button?.closest('[data-queue-index]');
                if (!button || !row) return;
                const targetIndex = Number(row.dataset.queueIndex);
                if (row.dataset.trackId !== getTrackId(playlistTracks[targetIndex])) return;
                if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= playlistTracks.length) return;
                const id = getTrackId(playlistTracks[targetIndex]);
                if (!id) return;
                if (button.classList.contains('btn-onda-track-more')) { openTrackActions(id); return; }
                if (button.classList.contains('btn-now-remove-from-queue')) {
                    if (targetIndex === currentTrackIndex || id === currentFile?.name && targetIndex === selectedIndex) {
                        showToast('The playing track stays in the queue.');
                        return;
                    }
                    removeTrackFromActiveQueue(id);
                    return;
                }
                if (button.classList.contains('btn-now-play-track')) {
                    switchTrack(targetIndex, {manualQueuePlay:true}); // Select position in the existing displayed queue.
                    return;
                }
                if (button.classList.contains('btn-now-info-track')) {
                    // Info must not change currentFile while a different song is playing.
                    const oldInfo = row.querySelector('.onda-current-queue-extra');
                    if (oldInfo) { oldInfo.remove(); return; }
                    const track = virtualLibrary[id] || playlistTracks[targetIndex];
                    const info = document.createElement('div');
                    info.className = 'onda-current-queue-extra';
                    const details = [
                        track?.fileName ? 'File: ' + track.fileName : '',
                        track?.artist ? 'Artist: ' + track.artist : '',
                        track?.album ? 'Album: ' + track.album : '',
                        track?.sourceType ? 'Source: ' + track.sourceType : '',
                        track?.localPath ? 'Location: ' + track.localPath : '',
                        Array.isArray(track?.tags) && track.tags.length ? 'Tags: ' + track.tags.join(', ') : ''
                    ].filter(Boolean);
                    info.textContent = details.join(' · ') || 'No further information saved.';
                    row.appendChild(info);
                    return;
                }
                if (button.classList.contains('btn-onda-add-playlist')) {
                    if (!virtualLibrary[id]) return;
                    const chosenName = prompt('Add this track to which playlist? Enter an existing or new playlist name:');
                    if (!chosenName || !chosenName.trim()) return;
                    addTrackIdToPlaylist(id, chosenName.trim());
                    syncAllTrackPlaylistMetadata();
                    renderPlaylistsList();
                    renderLibraryManager();
                    saveActiveLibraryState('current-queue-add-to-playlist');
                    updateNowPlayingPlaylistPanel();
                    showToast('Added to playlist: ' + chosenName.trim());
                }
            });
            panel.appendChild(list);
            if (queueScroller && Number.isFinite(priorScroll)) queueScroller.scrollTop = priorScroll;
            window.OndaDebug = window.OndaDebug || {};
            window.OndaDebug.nowPlayingQueue = {
                playlist: name || null,
                count: ids.length,
                renderedRows: list.querySelectorAll('[data-queue-index]').length,
                activeTrack: currentFile?.name || null
            };
            scheduleQueueDurationScan();
        }

        function setNowPlayingEditMode(on) {
            nowPlayingEditMode = !!on;
            const panel = document.getElementById('now-playing-edit-panel');
            const btn = document.getElementById('btn-now-playing-edit');
            if (panel) panel.classList.toggle('edit-open', nowPlayingEditMode);
            if (btn) btn.textContent = nowPlayingEditMode ? '×' : '✎';
        }

        function updateMetadataUI() {
            if (!currentFile) return;
            const meta = virtualLibrary[currentFile.name];
            if (!meta) return;
            syncTrackPlaylistMetadata(currentFile.name);
            const playlistNames = getTrackPlaylistNames(currentFile.name);
            const displayName = meta.nickname ? meta.nickname : meta.fileName;
            const nowPlayingTitle = document.getElementById('now-playing');
            const activePlName = getCurrentPlaybackPlaylistName();
            if (nowPlayingTitle) {
                nowPlayingTitle.innerHTML = `${escapeHtml(displayName)}${activePlName ? ` <span class="playlist-now-playing-label">| ${escapeHtml(activePlName)}</span>` : ''}`;
            }
            document.getElementById('track-nickname-label').innerText = meta.nickname ? `Original: ${meta.fileName}` : "";

            const sizeInMb = parseFloat(meta.size) || 0.0;
            miniMetaSize.innerText = sizeInMb.toFixed(1) + "M";

            document.getElementById('meta-file-size').innerText = meta.size || '';
            document.getElementById('meta-nickname').innerText = meta.nickname || meta.title || meta.fileName || "No Custom Name Assigned";
            const originalFile = document.getElementById('meta-original-file');
            if (originalFile) originalFile.innerText = meta.fileName || meta.id || '';

            const artBox = document.getElementById('now-playing-art');
            if (artBox) {
                const art = getTrackArtwork(meta);
                artBox.innerHTML = imageHtmlOrFallback(art || getDefaultArtworkSrc(), `${displayName} artwork`);
            }

            const sourceTypeEl = document.getElementById('meta-source-type');
            const sourceDetailEl = document.getElementById('meta-source-detail');
            if (sourceTypeEl) sourceTypeEl.innerText = meta.sourceType === 'stream' || meta.streamUrl ? 'Stream / online source' : (meta.sourceType === 'midi' ? 'MIDI sequence file' : 'Local file metadata');
            if (sourceDetailEl) {
                sourceDetailEl.innerText = meta.streamUrl || meta.localPath || meta.desktopPath || meta.phonePath || meta.fileName || 'No location recorded';
                if (sourceStatus(meta) === 'needs relink') {
                    const reconnect = document.createElement('button');
                    reconnect.type = 'button';
                    reconnect.className = 'btn-pill btn-reconnect-current';
                    reconnect.textContent = '🔗 Reconnect';
                    reconnect.addEventListener('click', () => offerReconnect(currentFile.name));
                    sourceDetailEl.appendChild(document.createTextNode(' '));
                    sourceDetailEl.appendChild(reconnect);
                }
            }
            const playlistsDisplay = document.getElementById('meta-playlists-display');
            if (playlistsDisplay) playlistsDisplay.innerText = playlistNames.length ? playlistNames.join(' / ') : 'No playlists assigned.';

            const tagContainer = document.getElementById('meta-tags-list');
            tagContainer.innerHTML = "";
            if (meta.tags && meta.tags.length) {
                (meta.tags || []).forEach(tag => {
                    const badge = document.createElement('span');
                    badge.className = 'tag-badge';
                    badge.innerText = tag;
                    tagContainer.appendChild(badge);
                });
            } else {
                tagContainer.innerHTML = '<span class="library-track-meta">No tags.</span>';
            }
            const inlineTags = document.getElementById('input-inline-tags');
            if (inlineTags) inlineTags.value = (meta.tags || []).join(', ');
            const inlineName = document.getElementById('input-inline-nickname');
            if (inlineName) inlineName.value = meta.nickname || '';
            const trackImage = document.getElementById('input-track-image-url');
            if (trackImage) trackImage.value = meta.imageUrl || '';

            if (meta.tags && meta.tags.length > 0) {
                tagsBar.classList.add('is-open');
                tagsBar.innerHTML = "";
                meta.tags.forEach(tag => {
                    const badge = document.createElement('span');
                    badge.className = 'tag-badge';
                    badge.innerText = `# ${tag}`;
                    tagsBar.appendChild(badge);
                });
            } else {
                tagsBar.classList.remove('is-open');
            }

            renderActiveTrackPlaylistEditor();

            const lyricsViewer = document.getElementById('lyrics-viewer');
            lyricsViewer.innerText = meta.lyrics || "No lyrics stored yet. Click the ♫ icon on the player utility pill to edit.";
            updateNowPlayingPlaylistPanel();
            renderPlaylistDetailPanel();
            renderLibraryManager();
            if (!suppressQueueAutoScroll) scrollCurrentTrackRowsIntoView('metadata-update');
        }

        // --- 3. WORKSPACE VIEWPORT TABS ROUTER ---
        function switchWorkspaceTab(tabId) {
            if (tabId === 'tab-youtube') tabId = 'tab-library';
            const drawerTabs = ['tab-files','tab-history','tab-playlists'];
            if (drawerTabs.includes(tabId)) {
                const targetTab = document.getElementById(tabId);
                if (!targetTab || !libraryDrawer) return;
                if (tabId !== 'tab-files') window.OndaQuickPlay?.stopForNavigation?.();
                if (!libraryDrawer.classList.contains('drawer-open')) toggleLibraryDrawer(true);
                setMobileLibraryView('results');
                setLibraryActionPanel('none');
                libraryDrawer.dataset.drawerWorkspace = tabId;
                libraryDrawer.querySelectorAll('.onda-drawer-workspaces .mobile-db-icon-btn').forEach(btn => {
                    btn.classList.remove('active-mobile-view'); btn.setAttribute('aria-pressed','false');
                });
                const btn = document.getElementById('tab-btn-' + tabId.slice(4));
                btn?.classList.add('tab-active'); btn?.setAttribute('aria-pressed','true');
                targetTab.classList.add('drawer-active');
                if (tabId === 'tab-playlists') renderPlaylistsList();
                if (tabId === 'tab-history') renderHistoryTab();
                saveLocalUiStateCheckpoint('screen-change-after:' + tabId);
                return;
            }

            if (tabId !== 'tab-library' && tabId !== 'tab-queue') return;
            const main = document.getElementById('tab-library');
            if (!main) return;
            const queueView = tabId === 'tab-queue';
            window.OndaQuickPlay?.stopForNavigation?.();
            if (libraryDrawer?.classList.contains('drawer-open')) toggleLibraryDrawer(false);
            main.dataset.playbackView = queueView ? 'queue' : 'now';
            document.querySelectorAll('.workspace-mode-bar .mode-tab-btn').forEach(btn => {
                const active = btn.id === (queueView ? 'tab-btn-queue' : 'tab-btn-library');
                btn.classList.toggle('tab-active',active);
                btn.setAttribute('aria-pressed',String(active));
            });
            main.classList.add('active-content');
            updateNowPlayingPlaylistPanel();
            try {
                localStorage.setItem(ACTIVE_WORKSPACE_TAB_KEY,'tab-library');
                localStorage.setItem('ondaMainPlaybackViewV1',queueView ? 'queue' : 'now');
            } catch (err) {}
            saveLocalUiStateCheckpoint('screen-change-after:' + tabId);
        }

        window.switchWorkspaceTab = switchWorkspaceTab;

        function saveLastPlayedTrack(reason = 'track-change') {
            if (!currentFile || !currentFile.name || !virtualLibrary[currentFile.name]) return;
            try {
                localStorage.setItem(LAST_PLAYED_TRACK_KEY, currentFile.name);
                checkpointPlaybackQueue();
                const playlistName = getCurrentPlaybackPlaylistName();
                if (playlistName) localStorage.setItem(LAST_PLAYED_PLAYLIST_KEY, playlistName);
                else localStorage.removeItem(LAST_PLAYED_PLAYLIST_KEY);
            } catch (err) {
                console.warn('Could not save last played track:', err);
            }
        }

        let startupPlayPending = false;
        let startupPreparation = null;
        function prepareStartupCandidate() {
            if (startupPreparation) return startupPreparation;
            const generation = trackLoadRequestId;
            startupPreparation = (async () => {
                await persistentLibraryReady;
                if (currentFile || generation !== trackLoadRequestId) return {status:'stale'};
                restorePlaybackQueueSnapshot();
                let lastId, pos;
                try { lastId = localStorage.getItem(LAST_PLAYED_TRACK_KEY); pos = JSON.parse(localStorage.getItem(LAST_POSITION_KEY) || 'null'); } catch (_) {}
                const queued = [...new Set(playlistTracks.map(getTrackId).filter(Boolean))];
                const remaining = Object.keys(virtualLibrary).filter(id => !queued.includes(id));
                const ids = [...new Set([lastId, ...reconcilePlayNext(), ...(isShuffle ? shuffleIndexes(queued) : queued), ...(isShuffle ? shuffleIndexes(remaining) : remaining)])].filter(id => id && virtualLibrary[id] && !virtualLibrary[id].streamUrl && virtualLibrary[id].sourceType !== 'reference');
                for (const id of ids) {
                    if (generation !== trackLoadRequestId || currentFile) return {status:'stale'};
                    const meta = virtualLibrary[id];
                    const file = createPlayableTrackFromMeta(meta);
                    const prepared = await prepareTrack(file, generation);
                    if (prepared.status === 'stale') return prepared;
                    if (prepared.status !== 'ready') continue;
                    let index = playlistTracks.findIndex(t => getTrackId(t) === id);
                    if (index < 0) { playlistTracks.push(file); index = playlistTracks.length - 1; }
                    prepared.file = playlistTracks[index];
                    const result = await commitPreparedTrack(prepared, {index, autoplay:false, position:pos?.id === id ? pos.time : 0});
                    return result;
                }
                return {status:ids.length ? 'missing' : 'empty'};
            })().finally(() => { startupPreparation = null; });
            return startupPreparation;
        }
        persistentLibraryReady.then(() => {
            // Do not repopulate an explicitly cleared queue until the next Play.
            let lastId; try { lastId = localStorage.getItem(LAST_PLAYED_TRACK_KEY); } catch (_) {}
            if (lastId && !currentFile) return prepareStartupCandidate();
        }).catch(() => {});
        async function restoreLastPlayedTrack() {
            if (startupPlayPending) return {status:'loading'};
            startupPlayPending = true;
            try {
                const result = await prepareStartupCandidate();
                if (result.status === 'ready' && currentFile) return {status:await playAudio() ? 'ready' : 'blocked'};
                if (result.status !== 'stale') showToast('No saved local audio available. Select or reconnect a track.');
                return result;
            } catch (_) { showToast('Could not restore playback. Tap Play to retry.'); return {status:'missing'}; }
            finally { startupPlayPending = false; }
        }

        // --- 4. PLAYBACK TRANSPORT DECKS CONTROLS ---
        async function playAudio() {
            if (!currentFile) return false;
            playbackIntent = true;
            window.OndaQuickPlay?.stopForMainPlayback?.();
            const finishPlayResponse = window.OndaDiagnostics?.begin('audio-play');
            const requestedAudio = activeAudio;
            const requestId = trackLoadRequestId;
            // Start AudioContext resume and media.play() in the same gesture.
            // Waiting for AudioContext first can make Chrome discard tap activation.
            const engineReady = requestedAudio === localAudio && !nativeLocalPlayback ? initAudioEngine() : Promise.resolve();
            window.OndaMediaSession?.refresh?.();

            try {
                tracePlayback('app-play', requestedAudio);
                const playbackStarted = requestedAudio.play();
                await Promise.all([engineReady, playbackStarted]);
                window.OndaMediaSession?.refresh?.();
                if (requestedAudio !== activeAudio || requestId !== trackLoadRequestId || requestedAudio.paused) return false;
                isPlaying = true;
                btnPlay.textContent = '🧿';
                btnPlay.classList.add('active-state');
                startVisualizer();
                finishPlayResponse?.({ trackCount: 1 });
                prefetchNextLocalTrack();
                syncScreenWakeLock();
                return true;
            } catch (err) {
                if (requestedAudio !== activeAudio || requestId !== trackLoadRequestId) return false;
                if (err?.name === 'AbortError') { tracePlayback('play-rejected:AbortError', requestedAudio); return false; }
                isPlaying = false;
                btnPlay.textContent = '🧿';
                btnPlay.classList.remove('active-state');
                startVisualizer();
                playbackIntent = false;
                tracePlayback('play-rejected:' + (['NotAllowedError','NotSupportedError','AbortError'].includes(err?.name) ? err.name : 'Other'));
                console.warn('Playback failed:', err);
                finishPlayResponse?.({ failedCount: 1 });
                showToast('Playback was blocked by the browser. Tap Play to retry.');
                return false;
            }
        }

        function pauseAudio() {
            playbackIntent = false;
            if (trackLoadRequestId !== committedSourceGeneration) { ++trackLoadRequestId; nextPrefetch = null; }
            checkpointPlaybackPosition(true);
            tracePlayback('app-pause');
            activeAudio.pause();
            syncScreenWakeLock();
            isPlaying = false;
            btnPlay.textContent = '🧿';
            btnPlay.classList.remove('active-state');
            startVisualizer();
        }

        function togglePrimaryPlayControl() {
            // Restoring a saved track already initiates loading/playback; don't play twice
            // while an IndexedDB audio file is still being read.
            if (startupPlayPending) return;
            if (!currentFile) {
                showToast('Preparing saved audio…');
                restoreLastPlayedTrack();
                return;
            }
            if (ignoreNextPlayClick) {
                ignoreNextPlayClick = false;
                return;
            }
            if (isPlaying && !activeAudio.paused) pauseAudio();
            else playAudio();
        }

        btnPlay.addEventListener('click', togglePrimaryPlayControl);

        if (btnPause) {
            btnPause.addEventListener('click', () => {
                if (!currentFile) return;
                pauseAudio();
            });
        }

        // --- PLAY BUTTON HOLD-TO-FAST-FORWARD LOGIC ---
        function startPlayHold() {
            if (!currentFile) return;
            isHoldingPlay = false;
            preHoldSpeed = parseFloat(speedSlider.value);
            
            playButtonHoldTimeout = setTimeout(() => {
                isHoldingPlay = true;
                activeAudio.playbackRate = 1.5;
                if (!isPlaying) { tracePlayback('app-hold-play'); activeAudio.play()?.catch?.(() => {}); }
                showToast("⚡ Fast Forwarding (1.5x) ⚡");
            }, 300);
        }

        function releasePlayHold() {
            clearTimeout(playButtonHoldTimeout);
            if (isHoldingPlay) {
                activeAudio.playbackRate = preHoldSpeed;
                if (!isPlaying) { tracePlayback('app-hold-release'); activeAudio.pause(); }
                isHoldingPlay = false;
                ignoreNextPlayClick = true;
                setTimeout(() => { ignoreNextPlayClick = false; }, 350);
            }
        }

        btnPlay.addEventListener('mousedown', startPlayHold);
        btnPlay.addEventListener('mouseup', releasePlayHold);
        btnPlay.addEventListener('mouseleave', () => { if (isHoldingPlay) releasePlayHold(); });
        btnPlay.addEventListener('touchstart', (e) => { e.preventDefault(); startPlayHold(); }, { passive: false });
        btnPlay.addEventListener('touchend', (e) => {
            e.preventDefault();
            const wasHolding = isHoldingPlay;
            releasePlayHold();
            if (!wasHolding) togglePrimaryPlayControl();
        }, { passive: false });
        btnPlay.addEventListener('touchcancel', (e) => { e.preventDefault(); releasePlayHold(); }, { passive: false });

        // --- ⏮ SKIP / RESTART NAVIGATION ACTION ---
        btnPrev.addEventListener('click', () => {
            if (!currentFile) return;
            const now = Date.now();
            if (now - lastPrevClickTime < 350) {
                skipToPreviousTrack();
            } else {
                if (activeAudio.currentTime > 3.0) {
                    activeAudio.currentTime = 0;
                    showToast("Restarting Track");
                } else {
                    skipToPreviousTrack();
                }
            }
            lastPrevClickTime = now;
        });

        function skipToPreviousTrack() {
            if (playlistTracks.length <= 1) { activeAudio.currentTime = 0; return; }
            let prevIndex = currentTrackIndex - 1;
            if (prevIndex < 0) prevIndex = isRepeatAll ? playlistTracks.length - 1 : 0;
            switchTrack(prevIndex);
        }

        btnNext.addEventListener('click', skipToNextTrack);

        function skipToNextTrack() {
            if (!playlistTracks.length) return;
            const index=peekNextTrackIndex({ignoreRepeatOne:true});
            if(index>=0 && index!==currentTrackIndex) return switchTrack(index);
            if(currentTrackIndex<0) return switchTrack(0);
        }
        function formatTime(seconds) {
            if (isNaN(seconds)) return "0:00";
            const m = Math.floor(seconds / 60);
            const s = Math.floor(seconds % 60).toString().padStart(2, '0');
            return `${m}:${s}`;
        }

        seekBar.addEventListener('input', () => {
            isSeeking = true;
            timeCurrent.innerText = formatTime(seekBar.value);
        });

        seekBar.addEventListener('change', () => {
            isSeeking = false;
            activeAudio.currentTime = seekBar.value;
            checkpointPlaybackPosition(true);
        });

        // --- 5. DRAGGABLE + RESIZABLE SETTINGS POPUP ENGINE LOGIC ---
        let isDraggingPopup = false;
        let isResizingPopup = false;
        let dragStartX = 0;
        let dragStartY = 0;
        let resizeStartX = 0;
        let resizeStartY = 0;
        let resizeStartWidth = 0;
        let resizeStartHeight = 0;
        const dragHandle = document.getElementById('settings-drag-handle');
        const resizeHandle = document.getElementById('settings-resize-handle');

        function resetSettingsPopupPosition() {
            document.documentElement.style.setProperty('--settings-popup-left', '50%');
            document.documentElement.style.setProperty('--settings-popup-top', '30%');
            document.documentElement.style.setProperty('--settings-popup-transform', 'translate(-50%, -30%)');
            document.documentElement.style.setProperty('--settings-popup-width', '430px');
            document.documentElement.style.setProperty('--settings-popup-height', 'auto');
        }

        function settingsPopupZoom() { return Number(document.documentElement.style.zoom) || 1; }

        function setSettingsPopupPosition(x, y) {
            const scale = settingsPopupZoom();
            x /= scale; y /= scale;
            const maxX = Math.max(8, window.innerWidth / scale - advancedControls.offsetWidth - 8);
            const maxY = Math.max(8, window.innerHeight / scale - 48);
            const safeX = Math.min(Math.max(8, x), maxX);
            const safeY = Math.min(Math.max(8, y), maxY);
            document.documentElement.style.setProperty('--settings-popup-left', `${safeX}px`);
            document.documentElement.style.setProperty('--settings-popup-top', `${safeY}px`);
            document.documentElement.style.setProperty('--settings-popup-transform', 'none');
        }

        function setSettingsPopupSize(width, height) {
            const scale = settingsPopupZoom();
            width /= scale; height /= scale;
            const safeWidth = Math.min(Math.max(360, width), Math.max(360, window.innerWidth / scale - 24));
            const safeHeight = Math.min(Math.max(360, height), Math.max(360, window.innerHeight / scale - 24));
            document.documentElement.style.setProperty('--settings-popup-width', `${safeWidth}px`);
            document.documentElement.style.setProperty('--settings-popup-height', `${safeHeight}px`);
        }

        function beginSettingsPopupDrag(clientX, clientY) {
            const rect = advancedControls.getBoundingClientRect();
            document.documentElement.style.setProperty('--settings-popup-left', `${rect.left / settingsPopupZoom()}px`);
            document.documentElement.style.setProperty('--settings-popup-top', `${rect.top / settingsPopupZoom()}px`);
            document.documentElement.style.setProperty('--settings-popup-transform', 'none');
            isDraggingPopup = true;
            dragStartX = clientX - rect.left;
            dragStartY = clientY - rect.top;
        }

        btnToggleAdvanced.addEventListener('click', () => {
            const willOpen = !advancedControls.classList.contains('is-open');
            advancedControls.classList.toggle('is-open', willOpen);
            btnToggleAdvanced.classList.toggle('active-state', willOpen);
            if (willOpen) { resetSettingsPopupPosition(); refreshPlaybackEngineChoice(); }
        });

        // Bind beside the known-working settings toggle, not after queue/layout startup.
        document.documentElement.dataset.ondaPlaybackEngine=nativeLocalPlayback?'native':'visual';
        refreshPlaybackEngineChoice(true);
        const engineSelect=document.getElementById('onda-background-mode');
        const engineSwitchButton=document.getElementById('onda-apply-background-mode');
        engineSelect?.addEventListener('change',()=>{playbackEngineSwitchMessage='';playbackEngineSwitchConfirmed=false;refreshPlaybackEngineChoice();});
        if (engineSwitchButton) {
            engineSwitchButton.dataset.engineBound='true';
            let lastEnginePointer=0;
            engineSwitchButton.addEventListener('pointerup',event=>{
                if(event.button!==0 || !event.isPrimary) return;
                event.preventDefault();
                lastEnginePointer=Date.now();
                applyPlaybackEngineChoice();
            });
            engineSwitchButton.addEventListener('click',()=>{
                if(Date.now()-lastEnginePointer<500)return;
                applyPlaybackEngineChoice();
            });
        }
        try {
            const receipt=JSON.parse(sessionStorage.getItem(ENGINE_SWITCH_RECEIPT_KEY)||'null');
            if(receipt && Date.now()-receipt.at<120000) {
                sessionStorage.removeItem(ENGINE_SWITCH_RECEIPT_KEY);
                const expectedNative=receipt.mode==='native'||(receipt.mode==='auto'&&(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||matchMedia('(pointer: coarse)').matches));
                playbackEngineSwitchConfirmed=initialPlaybackEngine===receipt.mode && readPlaybackEnginePreference()===receipt.mode && nativeLocalPlayback===expectedNative;
                playbackEngineSwitchMessage=playbackEngineSwitchConfirmed?'✓ Engine switched successfully.':'Engine switch could not be verified.';
                refreshPlaybackEngineChoice(true);
                advancedControls.classList.add('is-open');
                btnToggleAdvanced.classList.add('active-state');
                resetSettingsPopupPosition();
            }
        } catch (_) {}

        btnCloseSettings.addEventListener('click', () => {
            onPopupDragEnd();
            onPopupTouchEnd();
            onSettingsResizeEnd();
            advancedControls.classList.remove('is-open');
            btnToggleAdvanced.classList.remove('active-state');
            saveLocalUiStateCheckpoint('settings-popup-close');
            flushActiveLibraryState('settings-popup-close-flush');
        });

        dragHandle.addEventListener('mousedown', (e) => {
            if (e.button !== 0 || e.target.closest('button, input, select, textarea, a, [role="button"]')) return;
            e.preventDefault();
            beginSettingsPopupDrag(e.clientX, e.clientY);
            document.addEventListener('mousemove', onPopupDragMove);
            document.addEventListener('mouseup', onPopupDragEnd);
        });

        function onPopupDragMove(e) {
            if (!isDraggingPopup) return;
            setSettingsPopupPosition(e.clientX - dragStartX, e.clientY - dragStartY);
        }

        function onPopupDragEnd() {
            isDraggingPopup = false;
            document.removeEventListener('mousemove', onPopupDragMove);
            document.removeEventListener('mouseup', onPopupDragEnd);
        }

        dragHandle.addEventListener('touchstart', (e) => {
            if (e.target.closest('button, input, select, textarea, a, [role="button"]')) return;
            if (!e.touches || !e.touches.length) return;
            const touch = e.touches[0];
            beginSettingsPopupDrag(touch.clientX, touch.clientY);
            document.addEventListener('touchmove', onPopupTouchMove, { passive: false });
            document.addEventListener('touchend', onPopupTouchEnd);
        }, { passive: true });

        function onPopupTouchMove(e) {
            if (!isDraggingPopup || !e.touches || !e.touches.length) return;
            e.preventDefault();
            const touch = e.touches[0];
            setSettingsPopupPosition(touch.clientX - dragStartX, touch.clientY - dragStartY);
        }

        function onPopupTouchEnd() {
            isDraggingPopup = false;
            document.removeEventListener('touchmove', onPopupTouchMove);
            document.removeEventListener('touchend', onPopupTouchEnd);
        }

        if (resizeHandle) {
            resizeHandle.addEventListener('mousedown', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const rect = advancedControls.getBoundingClientRect();
                resizeStartX = e.clientX;
                resizeStartY = e.clientY;
                resizeStartWidth = rect.width;
                resizeStartHeight = rect.height;
                isResizingPopup = true;
                document.body.classList.add('is-resizing-settings-popup');
                document.addEventListener('mousemove', onSettingsResizeMove);
                document.addEventListener('mouseup', onSettingsResizeEnd);
            });
        }

        function onSettingsResizeMove(e) {
            if (!isResizingPopup) return;
            setSettingsPopupSize(resizeStartWidth + (e.clientX - resizeStartX), resizeStartHeight + (e.clientY - resizeStartY));
        }

        function onSettingsResizeEnd() {
            isResizingPopup = false;
            document.body.classList.remove('is-resizing-settings-popup');
            document.removeEventListener('mousemove', onSettingsResizeMove);
            document.removeEventListener('mouseup', onSettingsResizeEnd);
        }

        volSlider.addEventListener('input', (e) => {
            const val = parseFloat(e.target.value) || 1;
            if (gainNode) gainNode.gain.value = val;
            // Streams are not routed through WebAudio by default, so boost is capped to normal HTMLAudio volume.
            streamAudio.volume = Math.min(1, Math.max(0, val));
                if(nativeLocalPlayback)localAudio.volume=Math.min(1,Math.max(0,val));
            document.getElementById('vol-readout').innerText = Math.round(val * 100) + "%";
        });

        if (speedSlider) speedSlider.addEventListener('input', (e) => {
            const val = parseFloat(e.target.value);
            activeAudio.playbackRate = val;
            const speedReadout = document.getElementById('speed-readout');
            if (speedReadout) speedReadout.innerText = val.toFixed(1) + "x";
        });

        initVisualizerComposerUI();
        restoreLocalUiScreen();

        safeBind('btn-export-everything-json', 'click', () => {
            const data = buildEverythingExport();
            downloadJsonFile(`${slugifyFileName(data.settings?.libraryName || 'onda')}-everything-backup.json`, data);
            showToast('Exported everything backup JSON.');
        });



        // --- 5D. MISSING INFO EXPORT / METADATA OVERLAY MERGE ---
        function hasMissingMetadata(meta = {}) { return (!meta.artist && !meta.album && !meta.genre && !meta.year) || (!meta.bpm && !meta.key) || !meta.lyrics; }
        function buildMissingInfoExport() {
            const tracks = Object.values(virtualLibrary || {}).filter(Boolean).filter(hasMissingMetadata).map(meta => ({ id: meta.id || '', fileName: meta.fileName || '', title: meta.title || meta.nickname || meta.fileName || '', nickname: meta.nickname || '', sourceType: meta.sourceType || '', streamUrl: meta.streamUrl || '', referenceUrl: meta.referenceUrl || '', provider: meta.provider || '', duration: meta.duration || '', size: meta.size || '', currentTags: meta.tags || [], missing: { artist: !meta.artist, album: !meta.album, genre: !meta.genre, year: !meta.year, bpm: !meta.bpm, key: !meta.key, lyrics: !meta.lyrics } }));
            return { app: 'Onda Media Player', type: 'onda-missing-info-request', version: 1, exportedAt: new Date().toISOString(), instructions: 'Use this to research/fill missing metadata. Return an onda-metadata-overlay JSON. Do not change local paths, stream URLs, play stats, or playlist membership unless explicitly requested.', tracks };
        }
        function normaliseMatchText(value = '') { return String(value || '').trim().toLowerCase().replace(/\s+/g, ' '); }
        function findTrackForOverlayRecord(record = {}) {
            const match = record.match || record;
            const directIds = [match.id, match.trackId, record.id, record.trackId].filter(Boolean);
            for (const id of directIds) if (virtualLibrary[id]) return id;
            const fileName = normaliseMatchText(match.fileName || record.fileName || '');
            const title = normaliseMatchText(match.title || record.title || '');
            const artist = normaliseMatchText(match.artist || record.artist || '');
            const entries = Object.entries(virtualLibrary || {});
            if (fileName) { const found = entries.find(([, meta]) => normaliseMatchText(meta.fileName) === fileName || normaliseMatchText(meta.localPath).endsWith(fileName)); if (found) return found[0]; }
            if (title) { const found = entries.find(([, meta]) => { const metaTitle = normaliseMatchText(meta.title || meta.nickname || meta.fileName); const metaArtist = normaliseMatchText(meta.artist || ''); return metaTitle === title && (!artist || metaArtist === artist || !metaArtist); }); if (found) return found[0]; }
            return '';
        }
        function mergeMetadataOverlay(data = {}) {
            const records = Array.isArray(data.tracks) ? data.tracks : Array.isArray(data.items) ? data.items : [];
            let matched = 0, unmatched = 0;
            const safeScalarFields = ['artist','album','albumArtist','genre','year','bpm','key','mood','energy','rating','notes','lyrics','imageUrl','visualizerPreset','composer','isrc','musicbrainzId'];
            records.forEach(record => { const id = findTrackForOverlayRecord(record); if (!id || !virtualLibrary[id]) { unmatched++; return; } const details = record.details || record.metadata || record; const meta = virtualLibrary[id]; safeScalarFields.forEach(field => { if (typeof details[field] !== 'undefined' && details[field] !== null && details[field] !== '') meta[field] = details[field]; }); if (Array.isArray(details.tags)) meta.tags = Array.from(new Set([...(meta.tags || []), ...details.tags])); if (Array.isArray(details.moods)) meta.moods = Array.from(new Set([...(meta.moods || []), ...details.moods])); meta.updatedAt = new Date().toISOString(); matched++; });
            syncAllTrackPlaylistMetadata(); renderLibraryManager(); updateMetadataUI(); saveActiveLibraryState('metadata-overlay-import'); showToast(`Metadata overlay merged: ${matched} matched, ${unmatched} unmatched.`);
        }
        function importMetadataOverlayFile(file) { if (!file) return; const reader = new FileReader(); reader.onload = () => { try { mergeMetadataOverlay(JSON.parse(reader.result)); } catch (err) { showToast('Metadata overlay import failed: invalid JSON.'); } }; reader.readAsText(file); }
        async function updateSettingsHealthPanel() {
            const grid = document.getElementById('settings-health-grid');
            if (!grid) return;
            if (audioCacheIndexState === 'pending') {
                grid.textContent = 'Checking Onda audio cache…';
                await refreshAudioCacheIndex();
            }
            const trackCount = Object.keys(virtualLibrary || {}).length;
            const playlistCount = Object.keys(playlists || {}).length;
            const verifiedCache = audioCacheIndexState === 'ready';
            const needsRelink = verifiedCache
                ? Object.values(virtualLibrary || {}).filter(meta => sourceStatus(meta) === 'needs relink').length
                : 'not verified';
            const noLyrics = Object.values(virtualLibrary || {}).filter(meta => meta && !meta.lyrics).length;
            const noTags = Object.values(virtualLibrary || {}).filter(meta => meta && (!meta.tags || !meta.tags.length)).length;
            const device = localStorage.getItem('ondaCloudDeviceIdV1') || localStorage.getItem('onda-cloud-device-id') || 'not set';
            const lastCloud = localStorage.getItem('ondaCloudLastSyncV1') || 'not recorded';
            const referencedCache = verifiedCache
                ? [...cachedAudioTrackIds].filter(id => Boolean(virtualLibrary[id])).length : 0;
            const cachedAudio = verifiedCache
                ? cachedAudioTrackIds.size + ' files · ' + formatBytes(cachedAudioBytes)
                : 'not available';
            let originUsage = 'not available';
            try {
                if (navigator.storage?.estimate) {
                    const estimate = await navigator.storage.estimate();
                    originUsage = formatBytes(estimate.usage || 0) + ' (whole site)';
                }
            } catch (error) {
                console.warn('Onda storage estimate could not be read:', error);
            }
            const rows = [
                ['Tracks', trackCount], ['Playlists', playlistCount],
                ['Cached audio', cachedAudio], ['Unlinked cache records', verifiedCache ? cachedAudioTrackIds.size - referencedCache : 'not verified'],
                ['Remembered file links', linkedFileIndexState === 'ready' ? linkedFileTrackIds.size : 'not available'],
                ['Site storage used', originUsage], ['Needs relink', needsRelink],
                ['Missing lyrics', noLyrics], ['No tags', noTags],
                ['Device profile', device], ['Last cloud sync', lastCloud]
            ];
            grid.innerHTML = rows.map(([label, value]) =>
                '<div class="settings-health-item"><div class="settings-health-label">' +
                escapeHtml(label) + '</div><div class="settings-health-value">' +
                escapeHtml(value) + '</div></div>').join('');
        }

        // Read-only protection set. A cached recording is not an 'unlinked'
        // candidate if any active queue, playlist, history, or local backup
        // still refers to its original ID.
        function collectStorageAuditProtectedIds() {
            const ids = new Set(Object.keys(virtualLibrary || {}));
            const add = value => {
                if (typeof value === 'string' && value) ids.add(value);
            };
            const addMany = value => {
                if (Array.isArray(value)) value.forEach(item => add(getTrackId(item)));
            };
            Object.values(playlists || {}).forEach(value => {
                addMany(normalisePlaylistToIds(value));
            });
            addMany(playlistTracks);
            addMany(recentTrackIds);
            add(getTrackId(currentFile));
            [LIBRARY_AUTOSAVE_KEY, LIBRARY_AUTOSAVE_BACKUP_KEY, LIBRARY_LAST_GOOD_KEY].forEach(key => {
                const backup = safeGetLocalStorageJson(key);
                const library = backup?.library || backup;
                if (Array.isArray(library?.tracks)) {
                    library.tracks.forEach(track => add(track?.id || getTrackId(track)));
                } else if (library?.tracks && typeof library.tracks === 'object') {
                    Object.keys(library.tracks).forEach(add);
                }
                if (library?.playlists && typeof library.playlists === 'object') {
                    Object.values(library.playlists).forEach(value => addMany(normalisePlaylistToIds(value)));
                }
                addMany(backup?.queueIds);
                addMany(backup?.recentTrackIds);
            });
            return ids;
        }

        function renderAudioCacheReview(result) {
            const panel = document.getElementById('storage-audit-report');
            if (!panel) return;
            const metric = (name, value) =>
                '<div class="onda-storage-audit-metric"><strong>' +
                escapeHtml(String(value)) + '</strong><small>' + escapeHtml(name) + '</small></div>';
            const cacheItem = row =>
                '<li><strong>' + escapeHtml(row.fileName || 'Unnamed cached file') +
                '</strong> · ' + escapeHtml(formatBytes(row.sizeBytes)) +
                '<div class="library-track-meta">' +
                escapeHtml(row.relativePath || 'No original folder recorded') +
                ' · ID ' + escapeHtml(String(row.id)) + '</div></li>';
            const list = (rows, limit = 80) =>
                '<ul class="onda-storage-audit-items">' +
                rows.slice(0, limit).map(cacheItem).join('') +
                (rows.length > limit
                    ? '<li>Only the first ' + limit + ' of ' + rows.length +
                    ' records are shown. All entries were counted.</li>' : '') +
                '</ul>';

            let html = '<strong>Local browser audio cache — read-only review</strong>';
            html += '<div class="onda-storage-audit-metrics">' +
                metric('Saved audio records', result.scanned) +
                metric('Playable cache bytes', formatBytes(result.cachedBytes)) +
                metric('Unlinked to active/backup lists', result.unlinked.length) +
                metric('Unlinked cache bytes (NOT safe to delete)', formatBytes(result.unlinkedBytes)) +
                metric('Possible duplicate groups', result.potentialDuplicates.length) +
                metric('Unverified duplicate surplus', formatBytes(result.potentialDuplicateBytes)) +
                '</div>';

            html += '<details><summary>Unlinked cache records (' +
                result.unlinked.length + ' · ' + escapeHtml(formatBytes(result.unlinkedBytes)) +
                ')</summary>' +
                (result.unlinked.length ? list(result.unlinked) :
                    '<p class="onda-storage-audit-note">No unlinked playable audio records detected.</p>') +
                '<p class="onda-storage-audit-note">These entries are not referenced by the currently loaded Library, playlists, queue, history or known local backup IDs. They may still be the only copy of a recording. No deletion is offered.</p></details>';

            const duplicateGroups = result.potentialDuplicates;
            html += '<details><summary>Possible duplicate recordings (' +
                duplicateGroups.length + ' groups)</summary>';
            if (!duplicateGroups.length) {
                html += '<p class="onda-storage-audit-note">No files with the same name, size, timestamp and media type were found under different cache IDs.</p>';
            } else {
                html += '<p class="onda-storage-audit-note">These are metadata matches, NOT verified identical audio. Folder paths may differ. Group bytes are hypothetical and may overlap with unlinked cache bytes.</p>';
                html += '<ul class="onda-storage-audit-items">' +
                    duplicateGroups.slice(0, 60).map(group =>
                        '<li><strong>' + escapeHtml(group.fileName) + '</strong> · ' +
                        group.entries.length + ' copies · possible extra ' +
                        escapeHtml(formatBytes(group.hypotheticalExtraBytes)) +
                        '<div class="library-track-meta">' +
                        group.entries.slice(0, 12).map(row =>
                            escapeHtml(row.relativePath || row.fileName || 'Unknown path') +
                            ' [' + escapeHtml(String(row.id)) + ']' +
                            (row.protected ? ' (referenced)' : ' (unlinked)')
                        ).join('; ') +
                        (group.entries.length > 12 ? '; and more' : '') +
                        '</div></li>'
                    ).join('') +
                    (duplicateGroups.length > 60
                        ? '<li>First 60 groups shown; all groups included in totals.</li>' : '') +
                    '</ul>';
            }
            html += '</details>';

            if (result.damaged) {
                html += '<details><summary>Unreadable or metadata-only cache records (' +
                    result.damaged + ')</summary>' +
                    '<p class="onda-storage-audit-note">No playable File/Blob was detected for these records. Their true storage footprint cannot be calculated from the available metadata.</p>' +
                    list(result.damagedEntries, 70) + '</details>';
            }
            html += '<p class="onda-storage-audit-note"><strong>Cleanup preview only:</strong> the unlinked and potential-duplicate amounts are separate, unverified candidates — never add them together as guaranteed savings. There are no delete controls in v3.14. Browser site-wide storage may include additional non-audio data, and JSON exports do not back up actual music.</p>';
            html += '<p class="onda-storage-audit-note">Snapshot: ' +
                escapeHtml(new Date(result.evaluatedAt).toLocaleString()) +
                '. Use Review Cached Audio again after importing or changing the Library.</p>';
            panel.innerHTML = html;
        }

        let audioCacheReviewBusy = false;
        async function runAudioCacheReview() {
            const panel = document.getElementById('storage-audit-report');
            const button = document.getElementById('btn-review-audio-cache');
            if (!panel || audioCacheReviewBusy) return;
            audioCacheReviewBusy = true;
            if (button) button.disabled = true;
            panel.hidden = false;
            panel.textContent = 'Checking saved audio records… nothing will be changed.';
            try {
                await persistentLibraryReady;
                if (libraryRestorePending) throw new Error('The Library is still restoring. Please retry.');
                if (!window.OndaStorageAudit?.scanAudioRecords || !window.OndaStorageAudit?.analyse) {
                    throw new Error('The storage-review module did not load.');
                }
                const db = await openOndaIndexedDb();
                const records = await window.OndaStorageAudit.scanAudioRecords(db);
                const report = window.OndaStorageAudit.analyse(records, collectStorageAuditProtectedIds());
                renderAudioCacheReview(report);
            } catch (error) {
                console.warn('Onda read-only cache review failed:', error);
                panel.textContent = 'Could not review browser audio cache: ' +
                    (error?.message || 'Storage access unavailable') +
                    '. No files were changed.';
            } finally {
                audioCacheReviewBusy = false;
                if (button) button.disabled = false;
            }
        }

        safeBind('btn-review-audio-cache', 'click', runAudioCacheReview);

        function exportMissingInfoJson() { const data = buildMissingInfoExport(); downloadJsonFile(`onda-missing-info-${new Date().toISOString().slice(0,10)}.json`, data); showToast(`Exported ${data.tracks.length} tracks with missing info.`); }
        safeBind('btn-export-missing-info','click',exportMissingInfoJson);
        safeBind('btn-db-export-missing-info','click',exportMissingInfoJson);
        safeBind('btn-import-metadata-overlay-settings','click',() => document.getElementById('metadata-overlay-file-input')?.click());
        safeBind('btn-db-import-metadata-overlay','click',() => document.getElementById('metadata-overlay-file-input')?.click());
        document.getElementById('metadata-overlay-file-input')?.addEventListener('change', e => { importMetadataOverlayFile(e.target.files?.[0]); e.target.value = ''; });

        safeBind('btn-save-local-now', 'click', async () => {
            await flushActiveLibraryState('manual-settings-save-local-now');
            showToast('Saved local library now.');
        });

        safeBind('btn-export-settings-json', 'click', () => {
            const data = buildSettingsExport({ includePlaylists: false });
            downloadJsonFile(`${slugifyFileName(data.settings?.libraryName || 'onda-settings')}-settings.json`, data);
            showToast('Exported settings JSON.');
        });

        safeBind('btn-backup-settings-playlists', 'click', () => {
            const data = buildSettingsExport({ includePlaylists: true });
            downloadJsonFile(`${slugifyFileName(data.settings?.libraryName || 'onda')}-settings-playlists-backup.json`, data);
            showToast('Exported settings + playlists backup.');
        });

        safeBind('btn-import-settings-json', 'click', () => {
            document.getElementById('settings-json-file-input')?.click();
        });

        document.getElementById('settings-json-file-input')?.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            try {
                const raw = await file.text();
                const data = JSON.parse(raw);
                applyImportedSettingsJson(data);
            } catch (err) {
                console.error(err);
                showToast('Import failed: invalid settings/backup JSON.');
            }
            e.target.value = '';
        });

        safeBind('btn-startup-upload-backup', 'click', () => document.getElementById('startup-backup-file-input')?.click());
        safeBind('btn-startup-use-online', 'click', () => importOndaJsonFromUrl(document.getElementById('startup-online-library-url')?.value || ''));
        safeBind('btn-db-recovery', 'click', () => openStartupRecoveryModal());
        safeBind('btn-startup-continue-empty', 'click', closeStartupRecoveryModal);
        safeBind('btn-startup-recovery-close', 'click', closeStartupRecoveryModal);

        document.getElementById('startup-backup-file-input')?.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            try {
                const raw = await file.text();
                const data = JSON.parse(raw);
                applyImportedSettingsJson(data);
                await flushActiveLibraryState('startup-backup-json-import');
                closeStartupRecoveryModal();
                showToast('Imported backup JSON.');
            } catch (err) {
                console.error(err);
                showToast('Import failed: invalid backup JSON.');
            }
            e.target.value = '';
        });

        document.getElementById('btn-import-json').addEventListener('click', () => {
            document.getElementById('json-file-input').click();
        });

        document.getElementById('json-file-input').addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            try {
                const raw = await file.text();
                const data = JSON.parse(raw);
                importOndaLibrary(data);
            } catch (err) {
                console.error(err);
                showToast('Import failed: invalid or unsupported JSON.');
            }
            e.target.value = "";
        });

        document.getElementById('btn-export-library').addEventListener('click', () => {
            const data = buildLibraryExport({ streamingOnly: false });
            downloadJsonFile(`${slugifyFileName(data.libraryName)}.json`, data);
            showToast('Exported full library JSON.');
        });

        document.getElementById('btn-export-streams').addEventListener('click', () => {
            const data = buildLibraryExport({ streamingOnly: true });
            downloadJsonFile(`${slugifyFileName(data.libraryName)}-streams.json`, data);
            showToast('Exported streaming add-on library JSON.');
        });

        document.getElementById('btn-check-library').addEventListener('click', () => {
            checkLibraryFiles();
        });

        safeBind('btn-db-add-folder', 'click', () => {
            if (!folderInput) {
                showToast('Folder picker is not available in this browser.');
                return;
            }
            folderInput.click();
        });
        safeBind('btn-db-link-files', 'click', () => chooseFilesWithRememberedAccess('files'));
        safeBind('btn-db-link-folder', 'click', () => chooseFilesWithRememberedAccess('folder'));
        const rememberFilesBtn = document.getElementById('btn-db-link-files');
        const rememberFolderBtn = document.getElementById('btn-db-link-folder');
        if (rememberFilesBtn && !window.OndaFileHandles?.supportsFilePicker()) rememberFilesBtn.style.display = 'none';
        if (rememberFolderBtn && !window.OndaFileHandles?.supportsDirectoryPicker()) rememberFolderBtn.style.display = 'none';
        safeBind('btn-db-save-local-now', 'click', async () => {
            await flushActiveLibraryState('manual-library-drawer-save');
            showToast('Saved local library now.');
        });
        safeBind('btn-db-export-everything', 'click', () => {
            const data = buildEverythingExport();
            downloadJsonFile(`${slugifyFileName(data.settings?.libraryName || 'onda')}-everything-backup.json`, data);
            showToast('Exported everything backup JSON.');
        });
        safeBind('btn-db-import-json', 'click', () => document.getElementById('json-file-input').click());
        safeBind('btn-db-export-library', 'click', () => {
            const data = buildLibraryExport({ streamingOnly: false });
            downloadJsonFile(`${slugifyFileName(data.libraryName)}.json`, data);
            showToast('Exported full library JSON.');
        });
        safeBind('btn-db-export-streams', 'click', () => {
            const data = buildLibraryExport({ streamingOnly: true });
            downloadJsonFile(`${slugifyFileName(data.libraryName)}-streams.json`, data);
            showToast('Exported streaming add-on library JSON.');
        });
        safeBind('btn-db-export-playlist', 'click', () => exportPlaylistJson());
        safeBind('btn-db-check-library', 'click', () => checkLibraryFiles());
        safeBind('btn-database-engine', 'click', () => {
            if (suppressLibraryDrawerToggleClick) return;
            toggleLibraryDrawer();
        });
        if (btnDatabaseEngine) {
            btnDatabaseEngine.addEventListener('pointerdown', startLibraryDrawerResize);
            window.addEventListener('pointermove', moveLibraryDrawerResize, { passive: false });
            window.addEventListener('pointerup', endLibraryDrawerResize);
            window.addEventListener('pointercancel', endLibraryDrawerResize);
        }
        document.querySelectorAll('.library-drawer-resize-handle').forEach(handle => {
            handle.addEventListener('pointerdown', startLibraryDrawerCornerResize);
        });
        window.addEventListener('pointermove', moveLibraryDrawerCornerResize, { passive: false });
        window.addEventListener('pointerup', endLibraryDrawerCornerResize);
        window.addEventListener('pointercancel', endLibraryDrawerCornerResize);
        safeBind('btn-close-library-manager', 'click', () => toggleLibraryDrawer(false));
        const interfaceZoom = document.getElementById('onda-interface-zoom');
        function applyInterfaceZoom(value, persist = true) {
            const zoom = Math.max(70, Math.min(130, Number(value) || 100));
            document.documentElement.style.zoom = String(zoom / 100);
            document.documentElement.style.setProperty('--onda-inverse-zoom', String(100 / zoom));
            if (interfaceZoom) interfaceZoom.value = String(zoom);
            const readout = document.getElementById('onda-zoom-readout');
            if (readout) readout.textContent = zoom + '%';
            if (persist) { try { localStorage.setItem('onda-interface-zoom', String(zoom)); } catch {} }
            requestAnimationFrame(() => { syncMobileLibraryDrawerBounds(); resizeCanvas(); });
        }
        try { applyInterfaceZoom(localStorage.getItem('onda-interface-zoom'), false); } catch {}
        interfaceZoom?.addEventListener('input', () => applyInterfaceZoom(interfaceZoom.value));
        safeBind('onda-reset-zoom', 'click', () => applyInterfaceZoom(100));

        // Bulk metadata editor: stage changes by stable track ID, never touch audio.
        safeBind('btn-db-travel-check', 'click', () => {
            const groups = [
                ['Cached audio (offline candidate)',s=>/cached$/.test(s)],
                ['Loaded in memory (not confirmed saved)',s=>/ready$/.test(s)],
                ['Linked files (permission may be needed)',s=>/linked$/.test(s)],
                ['Needs reconnection',s=>s==='needs relink'],
                ['Internet-dependent streams',s=>s==='stream'],
                ['External references',s=>s==='external reference'],
                ['Not verified',s=>!(/cached$|ready$|linked$/.test(s)||['needs relink','stream','external reference'].includes(s))]
            ];
            const dialog=document.createElement('dialog');dialog.className='onda-bulk-grid onda-travel-check';
            const heading=document.createElement('header');heading.textContent='🧳 Travel Check';dialog.append(heading);
            const note=document.createElement('p');note.textContent='Library inventory only. Cached audio is not a guarantee of offline playback. Test in airplane mode after closing and reopening Onda. Do not clear site data.';dialog.append(note);
            const summary=document.createElement('p');summary.textContent='Network hint: '+(navigator.onLine?'online':'offline')+' · Service worker: '+(navigator.serviceWorker?.controller?'controlling this page':'not controlling this page')+' · Offline startup and background playback: manual test required.';dialog.append(summary);
            const scroll=document.createElement('div');scroll.className='bulk-scroll';dialog.append(scroll);
            const records=Object.values(virtualLibrary).filter(Boolean);
            groups.forEach(([label,test])=>{const matches=records.filter(m=>test(sourceStatus(m)));const details=document.createElement('details');const title=document.createElement('summary');title.textContent=label+' — '+matches.length;details.append(title);const list=document.createElement('ul');matches.forEach(m=>{const li=document.createElement('li');li.textContent=getDisplayTitle(m);list.append(li);});details.append(list);scroll.append(details);});
            const close=document.createElement('button');close.textContent='Close';close.onclick=()=>dialog.close();dialog.append(close);dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();
        });
        safeBind('btn-db-spreadsheet', 'click', () => {
            const fields = ['nickname','artist','album','genre','year','bpm','key','tags','playlists'];
            const labels = ['Display name','Artist','Album','Genre','Year','BPM','Key','Tags','Playlists'];
            const rows = Object.entries(virtualLibrary).filter(([,m])=>m).map(([id,m])=>({id,fileName:m.fileName||id,values:fields.map(f=>f==='playlists'?getTrackPlaylistNames(id).join('; '):Array.isArray(m[f])?m[f].join('; '):String(m[f]??''))}));
            const original = new Map(rows.map(r=>[r.id,r.values.slice()]));
            const dialog = document.createElement('dialog');
            dialog.className='onda-bulk-grid';
            dialog.innerHTML='<header><strong>▦ Bulk Library Editor</strong><button type="button" data-close>✕</button></header><div class="bulk-tools"><input type="search" placeholder="Search tracks..." aria-label="Search tracks"><button data-undo>Undo</button><button data-redo>Redo</button><button data-fill>↓ Fill down</button><button data-replace>Find &amp; Replace</button><details class="bulk-columns"><summary>Columns</summary>'+labels.map((l,i)=>'<label><input type="checkbox" data-column="'+i+'" checked>'+l+'</label>').join('')+'</details><span>Separate tags and playlists with semicolons</span></div><div class="bulk-scroll"><table><thead><tr><th>Filename 🔒</th>'+labels.map(l=>'<th>'+l+'</th>').join('')+'</tr></thead><tbody></tbody></table></div><footer><span data-status></span><button data-close>Cancel</button><button data-save>Save changes</button></footer>';
            document.body.append(dialog);
            const tbody=dialog.querySelector('tbody'), search=dialog.querySelector('input'), status=dialog.querySelector('[data-status]');
            let sortColumn=-2, sortDirection=1; const hiddenColumns=new Set();
            let visible=rows, anchor=null, end=null, undo=[], redo=[], dragging=false;
            const snapshot=()=>rows.map(r=>r.values.slice());
            const checkpoint=()=>{undo.push(snapshot());if(undo.length>30)undo.shift();redo=[];};
            const changed=()=>rows.filter(r=>r.values.some((v,i)=>v!==original.get(r.id)[i]));
            const update=()=>{status.textContent=changed().length+' changed tracks · '+rows.length+' total';};
            const restore=s=>{rows.forEach((r,i)=>r.values=s[i].slice());render();};
            const paint=()=>{tbody.querySelectorAll('td[data-r]').forEach(td=>{const r=+td.dataset.r,c=+td.dataset.c;td.classList.toggle('bulk-selected',!!anchor&&!!end&&r>=Math.min(anchor.r,end.r)&&r<=Math.max(anchor.r,end.r)&&c>=Math.min(anchor.c,end.c)&&c<=Math.max(anchor.c,end.c));});};
            function render(){
                visible=rows.filter(r=>[r.fileName,...r.values].join(' ').toLowerCase().includes(search.value.toLowerCase()));
                if(sortColumn!==-2) visible=visible.slice().sort((a,b)=>sortDirection*(sortColumn===-1?a.fileName.localeCompare(b.fileName,undefined,{numeric:true}):a.values[sortColumn].localeCompare(b.values[sortColumn],undefined,{numeric:true})));
                tbody.replaceChildren();anchor=end=null;
                const frag=document.createDocumentFragment();
                visible.forEach((row,r)=>{const tr=document.createElement('tr');const name=document.createElement('td');name.textContent=row.fileName;tr.append(name);
                    row.values.forEach((value,c)=>{const td=document.createElement('td');td.dataset.r=r;td.dataset.c=c;const input=document.createElement('input');input.value=value;input.setAttribute('aria-label',labels[c]+' '+row.fileName);input.addEventListener('change',()=>{if(row.values[c]!==input.value){checkpoint();row.values[c]=input.value;update();}});td.append(input);tr.append(td);});frag.append(tr);});
                tbody.append(frag);dialog.querySelectorAll('thead th').forEach((th,i)=>{th.hidden=hiddenColumns.has(i-1);});tbody.querySelectorAll('td[data-c]').forEach(td=>td.hidden=hiddenColumns.has(+td.dataset.c));update();
            }
            const cell=e=>{const td=e.target.closest('td[data-r]');return td?{r:+td.dataset.r,c:+td.dataset.c}:null;};
            tbody.addEventListener('pointerdown',e=>{const p=cell(e);if(!p)return;if(!e.shiftKey||!anchor)anchor=p;end=p;dragging=true;paint();});
            tbody.addEventListener('pointerover',e=>{if(!dragging||!e.buttons)return;const p=cell(e);if(p){end=p;paint();}});
            dialog.addEventListener('pointerup',()=>dragging=false);dialog.addEventListener('pointercancel',()=>dragging=false);
            tbody.addEventListener('focusin',e=>{const p=cell(e);if(p&&!dragging){anchor=end=p;paint();}});
            search.addEventListener('input',render);
            dialog.querySelectorAll('thead th').forEach((th,i)=>{th.tabIndex=0;th.title='Sort column';const sort=()=>{const c=i-1;sortDirection=sortColumn===c?-sortDirection:1;sortColumn=c;render();};th.onclick=sort;th.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();sort();}};});
            dialog.querySelectorAll('[data-column]').forEach(cb=>cb.onchange=()=>{const c=+cb.dataset.column;if(cb.checked)hiddenColumns.delete(c);else hiddenColumns.add(c);render();});
            dialog.querySelector('[data-replace]').onclick=()=>{if(!anchor||!end){alert('Select the cells to search first.');return;}const find=prompt('Find text in selected cells:');if(!find)return;const replacement=prompt('Replace with (blank removes text):','');if(replacement===null)return;checkpoint();for(let r=Math.min(anchor.r,end.r);r<=Math.max(anchor.r,end.r);r++)for(let c=Math.min(anchor.c,end.c);c<=Math.max(anchor.c,end.c);c++)if(!hiddenColumns.has(c))visible[r].values[c]=visible[r].values[c].split(find).join(replacement);render();};
            dialog.querySelector('[data-undo]').onclick=()=>{if(undo.length){redo.push(snapshot());restore(undo.pop());}};
            dialog.querySelector('[data-redo]').onclick=()=>{if(redo.length){undo.push(snapshot());restore(redo.pop());}};
            dialog.querySelector('[data-fill]').onclick=()=>{if(!anchor||!end)return;checkpoint();for(let c=Math.min(anchor.c,end.c);c<=Math.max(anchor.c,end.c);c++){if(hiddenColumns.has(c))continue;const first=Math.min(anchor.r,end.r);for(let r=first+1;r<=Math.max(anchor.r,end.r);r++)visible[r].values[c]=visible[first].values[c];}render();};
            dialog.addEventListener('paste',e=>{if(!anchor||!tbody.contains(e.target))return;const t=e.clipboardData.getData('text/plain');if(!t.includes('\t')&&!t.includes('\n'))return;e.preventDefault();checkpoint();t.replace(/\r/g,'').replace(/\n$/,'').split('\n').forEach((line,i)=>line.split('\t').forEach((v,j)=>{const cols=fields.map((_,c)=>c).filter(c=>c>=anchor.c&&!hiddenColumns.has(c));if(visible[anchor.r+i]&&cols[j]!==undefined)visible[anchor.r+i].values[cols[j]]=v;}));render();});
            dialog.addEventListener('copy',e=>{if(!anchor||!end||!tbody.contains(e.target)||(anchor.r===end.r&&anchor.c===end.c))return;e.preventDefault();const lines=[];for(let r=Math.min(anchor.r,end.r);r<=Math.max(anchor.r,end.r);r++)lines.push(visible[r].values.filter((_,c)=>c>=Math.min(anchor.c,end.c)&&c<=Math.max(anchor.c,end.c)&&!hiddenColumns.has(c)).join('\t'));e.clipboardData.setData('text/plain',lines.join('\n'));});
            const close=()=>{if(changed().length&&!confirm('Discard unsaved bulk edits?'))return;dialog.close();dialog.remove();};
            dialog.querySelectorAll('[data-close]').forEach(b=>b.onclick=close);
            dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
            dialog.querySelector('[data-save]').onclick=async()=>{
                const edits=changed();const split=v=>[...new Set(v.split(';').map(s=>s.trim()).filter(Boolean))];
                for(const r of edits){if(!virtualLibrary[r.id]){alert('A track changed outside the editor. Reopen the editor.');return;}if(r.values[8]!==original.get(r.id)[8]&&split(r.values[8]).some(n=>!Object.prototype.hasOwnProperty.call(playlists,n))){alert('Unknown playlist. Create it first: '+split(r.values[8]).filter(n=>!Object.prototype.hasOwnProperty.call(playlists,n)).join(', '));return;}}
                if(!edits.length){dialog.close();dialog.remove();return;}
                if(!confirm('Save metadata changes to '+edits.length+' tracks?'))return;
                for(const r of edits){const m=virtualLibrary[r.id];fields.forEach((f,i)=>{if(r.values[i]===original.get(r.id)[i])return;if(f==='playlists'){const wanted=split(r.values[i]);Object.keys(playlists).forEach(n=>{if(!wanted.includes(n))playlists[n]=playlists[n].filter(t=>getTrackId(t)!==r.id);});wanted.forEach(n=>addTrackIdToPlaylist(r.id,n));syncTrackPlaylistMetadata(r.id);}else m[f]=f==='tags'?split(r.values[i]):r.values[i];});m.updatedAt=new Date().toISOString();}
                renderPlaylistsList();saveActiveLibraryState('bulk-grid-edit');await flushActiveLibraryState('bulk-grid-edit');dialog.close();dialog.remove();showToast('Bulk metadata saved for '+edits.length+' tracks.');
            };
            render();dialog.showModal();
        });

        safeBind('btn-mobile-import-audio', 'click', () => {
            if (fileInput) fileInput.click();
        });
        safeBind('btn-mobile-storage-health', 'click', () => {
            toggleLibraryDrawer(false);
            setSettingsTab('storage');
            if (advancedControls && !advancedControls.classList.contains('is-open')) {
                btnToggleAdvanced.click();
            }
        });

        safeBind('btn-db-clear-search', 'click', () => {
            if (!dbLibrarySearch) return;
            clearLibrarySearchValue('clear-button');
            renderLibraryManager();
            dbLibrarySearch.focus();
        });
        document.querySelectorAll('.mobile-db-icon-btn[data-mobile-view]').forEach(btn => {
            btn.addEventListener('click', () => {
                setMobileLibraryView(btn.dataset.mobileView || 'results');
                if (btn.dataset.mobileView === 'results') setLibraryActionPanel(isLibrarySelectMode ? 'select' : 'none');
            });
        });
        document.querySelectorAll('.mobile-db-icon-btn[data-proxy-click]').forEach(btn => {
            btn.addEventListener('click', () => {
                const target = document.getElementById(btn.dataset.proxyClick);
                if (target) target.click();
            });
        });
        if (mobileIconHelpList) {
            mobileIconHelpList.addEventListener('change', (e) => {
                if (!e.target.matches('.mobile-icon-edit-input')) return;
                updateMobileIconSetting(e.target.dataset.iconEditKey, e.target.value);
            });
            mobileIconHelpList.addEventListener('keydown', (e) => {
                if (!e.target.matches('.mobile-icon-edit-input')) return;
                if (e.key === 'Enter') {
                    e.preventDefault();
                    updateMobileIconSetting(e.target.dataset.iconEditKey, e.target.value);
                    e.target.blur();
                }
            });
        }
        safeBind('btn-reset-mobile-icons', 'click', resetMobileIconSettings);
        applyMobileIconSettings();
        if (dbLibrarySearch) {
            const startSearchHold = () => {
                searchHoldTriggered = false;
                clearTimeout(searchHoldTimer);
                searchHoldTimer = setTimeout(() => {
                    searchHoldTriggered = true;
                    promptSearchFuzziness();
                }, 650);
            };
            const cancelSearchHold = () => clearTimeout(searchHoldTimer);
            dbLibrarySearch.addEventListener('touchstart', startSearchHold, { passive: true });
            dbLibrarySearch.addEventListener('mousedown', startSearchHold);
            ['touchend', 'touchcancel', 'mouseup', 'mouseleave', 'blur'].forEach(evt => dbLibrarySearch.addEventListener(evt, cancelSearchHold));
            dbLibrarySearch.addEventListener('contextmenu', (e) => {
                if (searchHoldTriggered) e.preventDefault();
            });
        }
        safeBind('btn-db-select-mode', 'click', () => toggleLibrarySelectMode());
        safeBind('btn-db-settings-mode', 'click', () => {
            const opening = libraryDrawer?.dataset.drawerAction !== 'settings';
            setMobileLibraryView('results');
            setLibraryActionPanel(opening ? 'settings' : (isLibrarySelectMode ? 'select' : 'none'));
        });
        safeBind('btn-mobile-select-mode', 'click', () => toggleLibrarySelectMode());
        safeBind('btn-mobile-settings-mode', 'click', () => setLibraryActionPanel('settings'));
        setLibraryActionPanel('none');
        safeBind('btn-db-select-visible', 'click', () => {
            visibleLibraryIds.forEach(id => selectedLibraryIds.add(id));
            updateBulkActionUI();
            renderLibraryManager();
        });
        safeBind('btn-db-clear-selection', 'click', () => {
            selectedLibraryIds.clear();
            updateBulkActionUI();
            renderLibraryManager();
        });
        safeBind('btn-db-invert-selection', 'click', () => {
            visibleLibraryIds.forEach(id => {
                if (selectedLibraryIds.has(id)) selectedLibraryIds.delete(id);
                else selectedLibraryIds.add(id);
            });
            updateBulkActionUI();
            renderLibraryManager();
        });
        safeBind('btn-db-bulk-add-playlist', 'click', openBulkAddPlaylistModal);
        safeBind('btn-db-bulk-create-playlist', 'click', createPlaylistForSelected);
        safeBind('btn-db-bulk-attributes', 'click', openBulkAttributesModal);
        safeBind('btn-db-bulk-export', 'click', exportSelectedLibraryJson);
        safeBind('btn-db-bulk-delete', 'click', deleteSelectedFromLibrary);
        safeBind('btn-db-deduplicate','click',()=>{showModal('modal-duplicate-review');scanDuplicateLibrary();});
        safeBind('btn-duplicate-rescan','click',scanDuplicateLibrary);
        safeBind('btn-duplicate-merge','click',applyDuplicateReview);
        safeBind('btn-duplicate-backup','click',async()=>{
            try {
                const key=await idbGetState('last-duplicate-cleanup-backup');
                const backup=key?await idbGetState(key):null;
                downloadJsonFile('onda-before-duplicate-cleanup.json',backup?.library||buildLibraryExport({streamingOnly:false}));
            }catch(err){duplicateStatus('Backup download unavailable: '+err.message);}
        });
        safeBind('btn-apply-bulk-playlists', 'click', applyBulkPlaylistAdd);
        safeBind('btn-apply-bulk-attributes', 'click', applyBulkAttributes);
        safeBind('btn-save-playlist-edit', 'click', savePlaylistEdit);
        safeBind('btn-playlist-remove-selected', 'click', removeSelectedTracksFromEditingPlaylist);
        safeBind('btn-playlist-clear-tracks', 'click', clearEditingPlaylistTracks);
        const playlistEditTrackList = document.getElementById('playlist-edit-track-list');
        if (playlistEditTrackList) {
            playlistEditTrackList.addEventListener('click', (e) => {
                const removeBtn = e.target.closest('.btn-playlist-edit-remove');
                if (removeBtn) {
                    const id = removeBtn.dataset.trackId;
                    if (removeTrackIdFromPlaylistOnly(editingPlaylistName, id)) {
                        renderPlaylistEditTracks(editingPlaylistName);
                        renderPlaylistsList();
                        renderLibraryManager();
                        if (currentFile) updateMetadataUI();
                        saveActiveLibraryState('playlist-edit-remove-one');
                        showToast('Track removed from playlist.');
                    }
                    return;
                }
                const playBtn = e.target.closest('.btn-playlist-edit-play');
                if (playBtn) {
                    addTrackToQueueFromLibrary(playBtn.dataset.trackId, true);
                }
            });
        }
        const playlistImageFileInput = document.getElementById('input-playlist-image-file');
        if (playlistImageFileInput) {
            playlistImageFileInput.addEventListener('change', () => {
                const file = playlistImageFileInput.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => updatePlaylistImagePreview(reader.result);
                reader.readAsDataURL(file);
            });
        }
        const playlistImageUrlInput = document.getElementById('input-playlist-image-url');
        if (playlistImageUrlInput) playlistImageUrlInput.addEventListener('input', () => updatePlaylistImagePreview(playlistImageUrlInput.value.trim()));
        if (dbLibrarySearch) {
            dbLibrarySearch.addEventListener('input', () => {
                const finishSearch = window.OndaDiagnostics?.begin('search-render');
                userTypedLibrarySearch = true;
                if (isMobileLayoutActive() && libraryDrawer?.dataset.mobileView !== 'results') setMobileLibraryView('results');
                renderLibraryManager();
                finishSearch?.({ trackCount: Object.keys(virtualLibrary).length, visibleCount: visibleLibraryIds.length });
            });
        }
        if (dbLibraryFilter) dbLibraryFilter.addEventListener('change', renderLibraryManager);
        if (dbLibraryResults) {
            dbLibraryResults.addEventListener('click', (e) => {
                const trackId = e.target.dataset.trackId || e.target.closest('[data-track-id]')?.dataset.trackId || e.target.closest('.library-result-row')?.dataset.trackId;
                if (!trackId) return;

                if (e.target.closest('.btn-db-reconnect-track')) {
                    offerReconnect(trackId);
                    return;
                }
                if (e.target.closest('.btn-db-play-track')) {
                    addTrackToQueueFromLibrary(trackId, true);
                    return;
                }

                if (e.target.closest('.btn-db-info-track')) {
                    currentFile = createPlayableTrackFromMeta(virtualLibrary[trackId]);
                    currentFile.name = trackId;
                    switchWorkspaceTab('tab-library');
                    updateMetadataUI();
                    return;
                }

                if (e.target.closest('.btn-onda-add-playlist')) {
                    const playlistName = prompt('Add this track to which playlist? Type an existing or new playlist name:');
                    if (playlistName && playlistName.trim()) {
                        addTrackIdToPlaylist(trackId, playlistName.trim());
                        syncAllTrackPlaylistMetadata();
                        renderPlaylistsList();
                        renderLibraryManager();
                        updateMetadataUI();
                        saveActiveLibraryState('library-row-add-to-playlist');
                        showToast(`Added to playlist: ${playlistName.trim()}`);
                    }
                    return;
                }

                if (e.target.closest('button') && !e.target.closest('.selection-indicator')) return;
                toggleSelectedTrack(trackId);
            });
        }
        if (dbRecentList) {
            dbRecentList.addEventListener('click', (e) => {
                const trackId = e.target.closest('.library-mini-row')?.dataset.trackId;
                if (trackId) addTrackToQueueFromLibrary(trackId, true);
            });
        }
        if (historyCardGrid) historyCardGrid.addEventListener('click', handleHistoryTrackClick);
        if (historyList) historyList.addEventListener('click', handleHistoryTrackClick);
        if (dbPlaylistList) {
            dbPlaylistList.addEventListener('click', (e) => {
                const editBtn = e.target.closest('.btn-db-edit-playlist');
                if (editBtn) {
                    openPlaylistEditModal(editBtn.dataset.playlistName);
                    return;
                }
                const name = e.target.closest('.library-mini-row')?.dataset.playlistName;
                if (!name) return;
                activePlaylistView = name;
                switchWorkspaceTab('tab-playlists');
                renderPlaylistsList();
                renderLibraryManager();
            });
        }
        safeBind('btn-inline-tags-save', 'click', saveActiveTrackInlineTags);
        safeBind('btn-inline-playlists-save', 'click', saveActiveTrackPlaylistMembership);
        safeBind('btn-inline-create-playlist', 'click', createPlaylistFromActiveTrack);

        const nowPlayingModePills = document.getElementById('now-playing-mode-pills');
        if (nowPlayingModePills) {
            nowPlayingModePills.addEventListener('click', (e) => {
                const btn = e.target.closest('[data-now-toggle]');
                if (!btn || btn.disabled) return;
                setNowPlayingVisibilityToggle(btn.dataset.nowToggle);
            });
        }

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') closeAllModals();
        });

        document.addEventListener('click', (e) => {
            const btn = e.target.closest('.organon-modal .btn-pill');
            if (!btn) return;
            if ((btn.textContent || '').trim().toLowerCase() === 'cancel') {
                closeAllModals();
            }
        }, true);

        // --- 6. LOAD FROM URL / GOOGLE DRIVE LINK CONVERTER (TAB 2) ---
        const urlInputBox = document.getElementById('url-input-box');
        const btnLoadUrl = document.getElementById('btn-load-url');

        function convertDriveLinkToStream(driveUrl) {
            if (driveUrl.includes('uc?export=download')) return driveUrl;
            const regex = /\/d\/([a-zA-Z0-9_-]+)/;
            const match = driveUrl.match(regex);
            if (match && match[1]) return `https://drive.google.com/uc?export=download&id=${match[1]}`;
            const idRegex = /[?&]id=([a-zA-Z0-9_-]+)/;
            const idMatch = driveUrl.match(idRegex);
            if (idMatch && idMatch[1]) return `https://drive.google.com/uc?export=download&id=${idMatch[1]}`;
            return driveUrl; 
        }

        if (btnLoadUrl) btnLoadUrl.addEventListener('click', () => {
            const rawUrl = urlInputBox.value.trim();
            if (!rawUrl) { showToast("Please enter a valid URL stream!"); return; }

            const streamUrl = convertDriveLinkToStream(rawUrl);
            let parsedName = "Remote Stream";
            try {
                const urlObj = new URL(rawUrl);
                const pathParts = urlObj.pathname.split('/');
                const lastPart = pathParts[pathParts.length - 1];
                if (lastPart && lastPart.includes('.')) parsedName = decodeURIComponent(lastPart);
                else if (rawUrl.includes("drive.google.com")) parsedName = "Google Drive Stream File";
            } catch (err) {}

            const id = createTrackIdFromParts(['stream', streamUrl]);
            const newTrackFile = {
                name: id,
                libraryId: id,
                fileName: parsedName,
                sourceType: 'stream',
                streamUrl
            };

            if (!virtualLibrary[id]) {
                virtualLibrary[id] = {
                    id,
                    fileName: parsedName,
                    title: parsedName,
                    nickname: parsedName,
                    lyrics: "",
                    tags: ["URL Stream"],
                    playlists: [],
                    size: "URL Stream",
                    sourceType: "stream",
                    streamUrl,
                    localPath: null,
                    phonePath: null,
                    desktopPath: null,
                    imageUrl: null,
                    imageData: null
                };
                playlistTracks.push(newTrackFile);
            } else {
                virtualLibrary[id].streamUrl = streamUrl;
                if (!playlistTracks.some(track => track.name === id)) playlistTracks.push(newTrackFile);
            }

            urlInputBox.value = "";
            renderLibraryManager();
            saveActiveLibraryState('add-url-stream');
            showToast("Direct URL saved to library.");
            if (playlistTracks.length === 1) switchTrack(0);
        });



        // --- 6B. SIMPLE YOUTUBE SEARCH / EMBED PANEL ---
        const youtubeSearchBox = document.getElementById('youtube-search-box');
        const youtubeUrlBox = document.getElementById('youtube-url-box');
        const youtubeFrame = document.getElementById('youtube-frame');

        function extractYouTubeVideoId(value = '') {
            try {
                const url = new URL(value.trim());
                if (url.hostname.includes('youtu.be')) return url.pathname.split('/').filter(Boolean)[0] || '';
                if (url.searchParams.get('v')) return url.searchParams.get('v');
                const parts = url.pathname.split('/').filter(Boolean);
                const embedIndex = parts.indexOf('embed');
                if (embedIndex !== -1 && parts[embedIndex + 1]) return parts[embedIndex + 1];
                const shortsIndex = parts.indexOf('shorts');
                if (shortsIndex !== -1 && parts[shortsIndex + 1]) return parts[shortsIndex + 1];
                const liveIndex = parts.indexOf('live');
                if (liveIndex !== -1 && parts[liveIndex + 1]) return parts[liveIndex + 1];
            } catch (err) {}
            return '';
        }

        function setYouTubeFrame(src) {
            if (!youtubeFrame) return;
            youtubeFrame.src = src || 'about:blank';
        }

        function searchYouTubeInPanel() {
            const query = (youtubeSearchBox?.value || '').trim();
            if (!query) { showToast('Type a YouTube search first.'); return; }
            window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`, '_blank', 'noopener');
            showToast('Opened YouTube search results. Paste a specific video URL to embed it.');
        }

        function openYouTubeResults() {
            const query = (youtubeSearchBox?.value || '').trim();
            if (!query) { showToast('Type a YouTube search first.'); return; }
            window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`, '_blank', 'noopener');
        }

        function playYouTubeUrlInPanel() {
            const raw = (youtubeUrlBox?.value || '').trim();
            const id = extractYouTubeVideoId(raw);
            if (!id) { showToast('Paste a valid YouTube video URL.'); return; }
            setYouTubeFrame(`https://www.youtube.com/embed/${encodeURIComponent(id)}?autoplay=1`);
        }

        safeBind('btn-youtube-search', 'click', searchYouTubeInPanel);
        safeBind('btn-youtube-open-results', 'click', openYouTubeResults);
        safeBind('btn-youtube-load-url', 'click', playYouTubeUrlInPanel);
        safeBind('btn-youtube-clear', 'click', () => setYouTubeFrame('about:blank'));


        // --- 6C. STREAMING PROVIDER CLEANUP / DIRECT URL / REFERENCES ---
        const streamingProviderSelect = document.getElementById('streaming-provider-select');
        const streamingProviderStatus = document.getElementById('streaming-provider-status');
        const streamingProviderMessages = {
            direct: 'Playable in Onda when the URL is a direct audio file or stream.',
            soundcloud: 'Embedded player. Save as a library reference; SoundCloud controls playback inside its own widget.',
            youtube: 'Search opens YouTube results. Specific videos embed only if the uploader allows embedding.',
            spotify: 'Embed/reference only for now. Full browser playback requires Spotify account/Premium work later.',
            apple: 'Reference only for now. Full playback needs MusicKit/account/developer-token work later.'
        };
        function setStreamingProvider(provider = 'direct') {
            document.querySelectorAll('.streaming-provider-card').forEach(card => card.classList.toggle('active', card.dataset.streamProvider === provider));
            if (streamingProviderStatus) streamingProviderStatus.textContent = streamingProviderMessages[provider] || '';
        }
        function normaliseStreamingReferenceTitle(url, fallback = 'Streaming Reference') {
            try { const u = new URL(url); const last = decodeURIComponent((u.pathname.split('/').filter(Boolean).pop() || '').replace(/[-_]+/g, ' ')); return last || u.hostname || fallback; } catch (err) { return fallback; }
        }
        function addReferenceToLibrary(provider, url, title = '') {
            const cleanUrl = (url || '').trim();
            if (!cleanUrl) { showToast('Paste a URL first.'); return; }
            const id = createTrackIdFromParts(['reference', provider, cleanUrl]);
            const displayTitle = title || normaliseStreamingReferenceTitle(cleanUrl, `${provider} reference`);
            virtualLibrary[id] = { ...(virtualLibrary[id] || {}), id, fileName: displayTitle, title: displayTitle, nickname: displayTitle, lyrics: virtualLibrary[id]?.lyrics || '', tags: Array.from(new Set([...(virtualLibrary[id]?.tags || []), 'Streaming Reference', provider])), playlists: virtualLibrary[id]?.playlists || [], size: 'Reference only', sourceType: 'reference', streamUrl: null, referenceUrl: cleanUrl, provider, localPath: null, phonePath: null, desktopPath: null, imageUrl: virtualLibrary[id]?.imageUrl || null, imageData: virtualLibrary[id]?.imageData || null, updatedAt: new Date().toISOString() };
            if (!playlistTracks.some(track => track.name === id)) playlistTracks.push({ name: id, libraryId: id, fileName: displayTitle, sourceType: 'reference', referenceUrl: cleanUrl });
            renderLibraryManager(); saveActiveLibraryState(`add-${provider}-reference`); showToast(`Saved ${provider} reference to library.`);
        }
        function previewDirectStreamUrl() {
            const rawUrl = (urlInputBox?.value || '').trim();
            if (!rawUrl) { showToast('Paste a direct audio URL first.'); return; }
            const streamUrl = convertDriveLinkToStream(rawUrl);
            ++trackLoadRequestId;
            nextPrefetch = null;
            if (activeAudio !== streamAudio) { tracePlayback('app-stream-preview-handoff',activeAudio); activeAudio.pause(); }
            if (activeAudio === window.OndaMidi?.audio) { tracePlayback('app-midi-stop',activeAudio); window.OndaMidi.stopForTrackChange(); }
            activeAudio = streamAudio;
            committedSourceGeneration = trackLoadRequestId;
            streamAudio.src = streamUrl;
            tracePlayback('app-stream-preview',streamAudio);
            currentFile = { name: '__preview_stream__', fileName: normaliseStreamingReferenceTitle(rawUrl, 'Direct URL Preview'), sourceType: 'stream', streamUrl };
            committedPlaybackMetadata = { id:currentFile.name, fileName:currentFile.fileName, sourceType:'stream' };
            currentTrackIndex = -1;
            updateMetadataUI(); startVisualizer(); playAudio(); showToast('Previewing direct URL. Use Add to Library to save it.');
        }
        function embedSoundCloudUrl() { const url = (document.getElementById('soundcloud-url-box')?.value || '').trim(); if (!url) { showToast('Paste a SoundCloud URL first.'); return; } setYouTubeFrame(`https://w.soundcloud.com/player/?url=${encodeURIComponent(url)}&auto_play=true&show_teaser=false`); }
        function spotifyEmbedUrl(url = '') { try { const u = new URL(url.trim()); if (!u.hostname.includes('spotify.com')) return ''; const parts = u.pathname.split('/').filter(Boolean); const type = parts[0]; const id = parts[1]; if (!type || !id) return ''; return `https://open.spotify.com/embed/${encodeURIComponent(type)}/${encodeURIComponent(id)}`; } catch (err) { return ''; } }
        function embedSpotifyUrl() { const url = (document.getElementById('spotify-url-box')?.value || '').trim(); const embed = spotifyEmbedUrl(url); if (!embed) { showToast('Paste a valid Spotify URL.'); return; } setYouTubeFrame(embed); }
        function openAppleMusicUrl() { const url = (document.getElementById('apple-url-box')?.value || '').trim(); if (!url) { showToast('Paste an Apple Music URL first.'); return; } window.open(url, '_blank', 'noopener'); }
        streamingProviderSelect?.addEventListener('change', () => setStreamingProvider(streamingProviderSelect.value));
        safeBind('btn-stream-preview-url', 'click', previewDirectStreamUrl);
        safeBind('btn-soundcloud-embed', 'click', embedSoundCloudUrl);
        safeBind('btn-soundcloud-add-reference', 'click', () => addReferenceToLibrary('soundcloud', document.getElementById('soundcloud-url-box')?.value || ''));
        safeBind('btn-youtube-add-reference', 'click', () => addReferenceToLibrary('youtube', document.getElementById('youtube-url-box')?.value || document.getElementById('youtube-search-box')?.value || ''));
        safeBind('btn-spotify-embed', 'click', embedSpotifyUrl);
        safeBind('btn-spotify-add-reference', 'click', () => addReferenceToLibrary('spotify', document.getElementById('spotify-url-box')?.value || ''));
        safeBind('btn-apple-open', 'click', openAppleMusicUrl);
        safeBind('btn-apple-add-reference', 'click', () => addReferenceToLibrary('apple', document.getElementById('apple-url-box')?.value || ''));
        setStreamingProvider('direct');

        if (youtubeSearchBox) {
            youtubeSearchBox.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') searchYouTubeInPanel();
            });
        }
        if (youtubeUrlBox) {
            youtubeUrlBox.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') playYouTubeUrlInPanel();
            });
        }

        // --- 7. VIRTUAL PLAYLIST MANAGEMENT SYSTEM (TAB 3) ---
        const btnCreatePlaylistTrigger = document.getElementById('btn-create-playlist-trigger');
        const btnDeletePlaylistTrigger = document.getElementById('btn-delete-playlist-trigger');
        const playlistChecklistContainer = document.getElementById('playlists-checklist');

        function updatePlaylistImagePreview(src = '') {
            const preview = document.getElementById('playlist-image-preview');
            if (!preview) return;
            preview.innerHTML = src ? `<img src="${escapeHtml(src)}" alt="Playlist preview">` : 'No playlist image';
        }

        function openPlaylistEditModal(name) {
            if (!name || !playlists[name]) return;
            editingPlaylistName = name;
            const meta = ensurePlaylistMeta(name);
            document.getElementById('input-playlist-edit-original-name').value = name;
            document.getElementById('input-playlist-edit-name').value = name;
            document.getElementById('input-playlist-image-url').value = meta.imageUrl || '';
            document.getElementById('input-playlist-image-file').value = '';
            updatePlaylistImagePreview(meta.imageData || meta.imageUrl || '');
            renderPlaylistEditTracks(name);
            showModal('modal-playlist-edit');
        }

        function renderPlaylistEditTracks(name = editingPlaylistName) {
            const list = document.getElementById('playlist-edit-track-list');
            const count = document.getElementById('playlist-edit-track-count');
            if (!list || !count) return;
            if (!name || !playlists[name]) {
                count.textContent = '0 tracks';
                list.innerHTML = '<div class="library-track-meta">Playlist not found.</div>';
                return;
            }
            const ids = normalisePlaylistToIds(playlists[name]).filter(Boolean);
            count.textContent = `${ids.length} track${ids.length === 1 ? '' : 's'}`;
            if (!ids.length) {
                list.innerHTML = '<div class="library-track-meta">No tracks in this playlist.</div>';
                return;
            }
            list.innerHTML = '';
            ids.forEach((trackId, index) => {
                const meta = virtualLibrary[trackId];
                const row = document.createElement('div');
                row.className = 'library-result-row playlist-edit-row';
                row.dataset.trackId = trackId;
                row.innerHTML = `
                    <div class="library-row-main playlist-edit-row-main">
                            <input type="checkbox" class="playlist-edit-track-check" data-track-id="${escapeHtml(trackId)}">
                            <div>
                                <div class="library-track-title">${index + 1}. ${escapeHtml(meta ? getDisplayTitle(meta) : trackId)}</div>
                                <div class="library-track-meta library-file-line">${escapeHtml(meta?.fileName || 'Missing library record')} · ${escapeHtml(meta ? sourceStatus(meta) : 'missing')}</div>
                            </div>
                        <div class="library-row-buttons">
                            ${meta ? `<button aria-label="Play" title="Play" data-onda-action="play" type="button" class="btn-pill btn-playlist-edit-play" data-track-id="${escapeHtml(trackId)}"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5v14l12-7z" fill="currentColor" stroke="none"/></svg></button>` : ''}
                            <button aria-label="Remove track" title="Remove track" data-onda-action="remove" type="button" class="btn-pill btn-playlist-edit-remove btn-danger" data-track-id="${escapeHtml(trackId)}"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
                        </div>`;
                list.appendChild(row);
            });
        }

        function removeTrackIdFromPlaylistOnly(playlistName, trackId) {
            if (!playlistName || !playlists[playlistName] || !trackId) return false;
            const before = normalisePlaylistToIds(playlists[playlistName]);
            const after = before.filter(id => id !== trackId);
            playlists[playlistName] = after.map(id => virtualLibrary[id] ? createPlayableTrackFromMeta(virtualLibrary[id]) : id);
            if (virtualLibrary[trackId]) syncTrackPlaylistMetadata(trackId);
            return after.length !== before.length;
        }

        function removeSelectedTracksFromEditingPlaylist() {
            if (!editingPlaylistName || !playlists[editingPlaylistName]) return;
            const selected = Array.from(document.querySelectorAll('#playlist-edit-track-list .playlist-edit-track-check:checked')).map(cb => cb.dataset.trackId).filter(Boolean);
            if (!selected.length) {
                showToast('Select playlist tracks to remove first.');
                return;
            }
            selected.forEach(id => removeTrackIdFromPlaylistOnly(editingPlaylistName, id));
            renderPlaylistEditTracks(editingPlaylistName);
            renderPlaylistsList();
            renderLibraryManager();
            if (currentFile) updateMetadataUI();
            saveActiveLibraryState('playlist-edit-remove-selected');
            showToast(`Removed ${selected.length} track${selected.length === 1 ? '' : 's'} from ${editingPlaylistName}.`);
        }

        function clearEditingPlaylistTracks() {
            if (!editingPlaylistName || !playlists[editingPlaylistName]) return;
            const ids = normalisePlaylistToIds(playlists[editingPlaylistName]);
            if (!ids.length) {
                showToast('This playlist is already empty.');
                return;
            }
            const ok = confirm(`Remove all ${ids.length} track${ids.length === 1 ? '' : 's'} from "${editingPlaylistName}"? The playlist itself and the library tracks will stay.`);
            if (!ok) return;
            playlists[editingPlaylistName] = [];
            ensurePlaylistMeta(editingPlaylistName).updatedAt = new Date().toISOString();
            ids.forEach(id => { if (virtualLibrary[id]) syncTrackPlaylistMetadata(id); });
            renderPlaylistEditTracks(editingPlaylistName);
            renderPlaylistsList();
            renderLibraryManager();
            if (currentFile) updateMetadataUI();
            saveActiveLibraryState('playlist-edit-clear-tracks');
            showToast(`Cleared tracks from ${editingPlaylistName}.`);
        }

        function savePlaylistEdit() {
            const original = document.getElementById('input-playlist-edit-original-name')?.value || editingPlaylistName;
            const newName = (document.getElementById('input-playlist-edit-name')?.value || '').trim();
            if (!original || !playlists[original]) { showToast('Playlist not found.'); return; }
            if (!newName) { showToast('Playlist name cannot be blank.'); return; }
            if (newName !== original && playlists[newName]) { showToast('A playlist with that name already exists.'); return; }
            const oldMeta = ensurePlaylistMeta(original);
            const imageUrl = (document.getElementById('input-playlist-image-url')?.value || '').trim();
            const fileInput = document.getElementById('input-playlist-image-file');
            const commit = (imageDataValue = oldMeta.imageData || '') => {
                const newMeta = { ...oldMeta, imageUrl, imageData: imageDataValue, updatedAt: new Date().toISOString() };
                if (newName !== original) {
                    playlists[newName] = playlists[original];
                    delete playlists[original];
                    playlistMeta[newName] = newMeta;
                    delete playlistMeta[original];
                    Object.values(virtualLibrary).forEach(track => {
                        if (Array.isArray(track.playlists)) track.playlists = track.playlists.map(n => n === original ? newName : n);
                    });
                    if (activePlaylistView === original) activePlaylistView = newName;
                } else {
                    playlistMeta[original] = newMeta;
                }
                closeModal('modal-playlist-edit');
                editingPlaylistName = null;
                renderPlaylistsList();
                renderLibraryManager();
                if (currentFile) updateMetadataUI();
                saveActiveLibraryState('playlist-edit');
                showToast('Playlist updated.');
            };
            const file = fileInput?.files?.[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = () => commit(reader.result);
                reader.onerror = () => { showToast('Could not read playlist image.'); };
                reader.readAsDataURL(file);
            } else {
                commit(oldMeta.imageData || '');
            }
        }

        function renderPlaylistsList() {
            syncAllTrackPlaylistMetadata();
            const removedStarterPlaylists = purgeEmptyStarterPlaylists();
            if (removedStarterPlaylists && typeof saveActiveLibraryState === 'function') {
                saveActiveLibraryState('purge-empty-starter-playlists');
            }
            const container = document.getElementById('playlists-explorer-group');
            if (!container) return;
            container.innerHTML = "";

            Object.keys(playlists).sort().forEach(plName => {
                ensurePlaylistMeta(plName);
                const row = document.createElement('div');
                row.className = "playlist-row";
                row.classList.toggle("is-active", activePlaylistView === plName);
                row.dataset.playlistName = plName;
                row.innerHTML = `
                    <div class="playlist-row-content">
                        ${playlistThumbHtml(plName, false)}
                        <div>
                            <div class="playlist-row-title">▤ ${escapeHtml(plName)}</div>
                            <div class="playlist-row-count">${normalisePlaylistToIds(playlists[plName] || []).length} tracks</div>
                        </div>
                    </div>
                    <div class="playlist-row-tools">
                        <button type="button" class="btn-pill btn-view-playlist${activePlaylistView === plName ? ' is-active' : ''}">
                            ${activePlaylistView === plName ? 'Viewing' : 'View'}
                        </button>
                    </div>
                `;

                row.addEventListener('click', (e) => {
                    activePlaylistView = plName;
                    renderPlaylistsList();
                });
                container.appendChild(row);
            });
            renderPlaylistDetailPanel();
            renderActiveTrackPlaylistEditor();
            renderLibraryManager();
        }

        function getPlaylistCreatedLabel(name) {
            const meta = ensurePlaylistMeta(name);
            return meta.createdAt ? new Date(meta.createdAt).toLocaleString() : 'Not stored yet';
        }

        function getPlaylistUpdatedLabel(name) {
            const meta = ensurePlaylistMeta(name);
            return meta.updatedAt ? new Date(meta.updatedAt).toLocaleString() : 'Not stored yet';
        }

        function getPlaylistTotalDurationLabel(name) {
            const ids = normalisePlaylistToIds(playlists[name] || []);
            const totalSeconds = ids.reduce((sum, id) => sum + (Number(virtualLibrary[id]?.duration) || 0), 0);
            return totalSeconds > 0 ? formatTime(totalSeconds) : 'Unknown';
        }

        function renderPlaylistDetailPanel() {
            const panel = document.getElementById('playlist-detail-panel');
            if (!panel) return;
            const name = activePlaylistView;
            if (!name || !playlists[name]) {
                panel.classList.remove('is-open');
                panel.innerHTML = '';
                return;
            }
            ensurePlaylistMeta(name);
            const ids = normalisePlaylistToIds(playlists[name] || []);
            const meta = playlistMeta[name] || {};
            const art = getPlaylistArtwork(name);
            const initials = name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase() || '▤';
            panel.classList.add('is-open');
            panel.innerHTML = `
                <div class="playlist-detail-header">
                    <div class="playlist-detail-art">${imageHtmlOrFallback(art || getDefaultArtworkSrc(), `${name} artwork`) }</div>
                    <div class="playlist-detail-title-block">
                        <div class="playlist-detail-title">${escapeHtml(name)}</div>
                    </div>
                    <div class="playlist-row-tools">
                        <button aria-label="Play" data-onda-action="play" type="button" class="btn-pill btn-play-playlist" id="btn-detail-play-playlist" title="Play playlist"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5v14l12-7z" fill="currentColor" stroke="none"/></svg></button>
                        <button aria-label="Shuffle playlist" data-onda-action="shuffle" type="button" class="btn-pill btn-shuffle-playlist" id="btn-detail-shuffle-playlist" title="Shuffle playlist"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h3c5 0 7 12 12 12h3M17 14l4 4-4 4M3 18h3c2 0 3-2 5-5M14 8c1-2 2-2 4-2h3M17 2l4 4-4 4"/></svg></button>
                        <button aria-label="Edit playlist" data-onda-action="edit" type="button" class="btn-pill btn-edit-playlist" id="btn-detail-edit-playlist" title="Edit playlist"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m4 20 4-.8L20 7l-3-3L5 16zM14 7l3 3"/></svg></button><button data-onda-action="duplicate" type="button" class="btn-pill" id="btn-detail-duplicate-playlist" title="Duplicate playlist" aria-label="Duplicate playlist"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg></button><button aria-label="Reorder tracks" data-onda-action="reorder" type="button" class="btn-pill" id="btn-detail-reorder-playlist" title="Reorder tracks"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 20V4M4 8l4-4 4 4M16 4v16M12 16l4 4 4-4"/></svg></button>
                    </div>
                    <div class="playlist-detail-meta-row">
                        <span class="mini-tag">${ids.length} track${ids.length === 1 ? '' : 's'}</span>
                        <span class="mini-tag">Created: ${escapeHtml(getPlaylistCreatedLabel(name))}</span>
                        <span class="mini-tag">Updated: ${escapeHtml(getPlaylistUpdatedLabel(name))}</span>
                        <span class="mini-tag">Duration: ${escapeHtml(getPlaylistTotalDurationLabel(name))}</span>
                    </div>
                    ${meta.description ? `<div class="library-track-meta playlist-detail-description">${escapeHtml(meta.description)}</div>` : ''}
                </div>
                <div class="playlist-detail-track-list" id="playlist-detail-track-list">
                    ${ids.length ? ids.map((id, index) => {
                        const track = virtualLibrary[id];
                        const isCurrent = currentFile?.name === id;
                        return `<div class="library-result-row playlist-detail-track-row${isCurrent ? ' active-track now-playing-current-track' : ''}" data-track-id="${escapeHtml(id)}">
                            <div class="history-list-number">${index + 1}</div>
                            <div class="onda-track-text-wrap">
                                <div class="library-track-title">${isCurrent ? '▶ ' : ''}${escapeHtml(track ? getDisplayTitle(track) : id)}</div>
                                <div class="library-track-meta library-file-line">${escapeHtml(track?.fileName || 'Missing library record')} · ${escapeHtml(track ? sourceStatus(track) : 'missing')}</div>
                            </div>
                            <div class="library-row-buttons">
                                ${track ? `<button aria-label="Play" data-onda-action="play" type="button" class="btn-pill btn-detail-play-track" data-track-id="${escapeHtml(id)}" title="Play"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5v14l12-7z" fill="currentColor" stroke="none"/></svg></button>` : ''}
                                <button aria-label="Track information" data-onda-action="info" type="button" class="btn-pill btn-detail-info-track" data-track-id="${escapeHtml(id)}" title="Info"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="6" r="1.5" fill="currentColor" stroke="none"/><path d="M12 10v8"/></svg></button>
                                ${track ? `<button aria-label="Add to playlist" data-onda-action="add" type="button" class="btn-pill btn-onda-add-playlist" data-track-id="${escapeHtml(id)}" title="Add to playlist"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg></button><button type="button" data-onda-action="more" class="btn-pill btn-onda-track-more" title="More track actions" aria-label="More track actions"><svg class="onda-action-glyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button>` : ''}
                            </div>
                        </div>`;
                    }).join('') : '<div class="library-track-meta">This playlist has no tracks yet.</div>'}
                </div>
            `;
            const playBtn = document.getElementById('btn-detail-play-playlist');
            if (playBtn) playBtn.addEventListener('click', () => loadPlaylistQueue(name));
            const shuffleBtn = document.getElementById('btn-detail-shuffle-playlist');
            if (shuffleBtn) shuffleBtn.addEventListener('click', () => {
                setShuffleEnabled(true, { rebuild: false });
                loadPlaylistQueue(name);
                syncPlaybackModeButtons();
                updateNowPlayingPlaylistPanel();
                showToast(`Shuffle play: ${name}`);
            });
            const editBtn = document.getElementById('btn-detail-edit-playlist');
            if (editBtn) editBtn.addEventListener('click', () => openPlaylistEditModal(name));
            document.getElementById('btn-detail-duplicate-playlist')?.addEventListener('click',()=>{
                const copy=prompt('Name for duplicate playlist',name+' copy')?.trim();
                if(!copy)return;
                if(copy in playlists || ['__proto__','constructor','prototype'].includes(copy)){showToast('Choose a different playlist name.');return;}
                playlists[copy]=playlists[name].slice();
                playlistMeta[copy]={...ensurePlaylistMeta(name),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
                activePlaylistView=copy;renderPlaylistsList();saveActiveLibraryState('duplicate-playlist');showToast('Playlist duplicated.');
            });
            document.getElementById('btn-detail-reorder-playlist')?.addEventListener('click',()=>{
                const original=playlists[name].slice(), order=original.map((_,i)=>i);
                const dialog=document.createElement('dialog');dialog.className='onda-bulk-grid onda-travel-check';
                const heading=document.createElement('header');heading.textContent='↕ Reorder '+name;dialog.append(heading);
                const list=document.createElement('div');list.className='bulk-scroll';dialog.append(list);
                let dragged=null;
                const move=(from,to)=>{if(from===to||to<0||to>=order.length)return;order.splice(to,0,order.splice(from,1)[0]);render();};
                function render(){list.replaceChildren();order.forEach((idx,i)=>{const row=document.createElement('div');row.className='onda-reorder-row';row.draggable=true;
                    const label=document.createElement('span');const id=getTrackId(original[idx]);label.textContent=(i+1)+'. '+(virtualLibrary[id]?getDisplayTitle(virtualLibrary[id]):id);row.append(label);
                    for(const [symbol,offset] of [['↑',-1],['↓',1]]){const button=document.createElement('button');button.textContent=symbol;button.setAttribute('aria-label',offset<0?'Move up':'Move down');button.disabled=i+offset<0||i+offset>=order.length;button.onclick=()=>move(i,i+offset);row.append(button);}
                    row.ondragstart=e=>{dragged=i;e.dataTransfer.setData('text/plain',String(i));};row.ondragover=e=>e.preventDefault();row.ondrop=e=>{e.preventDefault();if(dragged!==null)move(dragged,i);dragged=null;};row.ondragend=()=>dragged=null;list.append(row);});}
                const footer=document.createElement('footer');for(const label of ['Cancel','Save order']){const button=document.createElement('button');button.textContent=label;button.onclick=()=>{if(label==='Save order'){if(!playlists[name]||playlists[name].length!==original.length||playlists[name].some((t,i)=>getTrackId(t)!==getTrackId(original[i]))){showToast('Playlist changed. Reopen reorder.');return;}playlists[name]=order.map(i=>original[i]);ensurePlaylistMeta(name).updatedAt=new Date().toISOString();saveActiveLibraryState('playlist-reorder');renderPlaylistsList();}dialog.close();};footer.append(button);}dialog.append(footer);dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);render();dialog.showModal();
            });
            const list = document.getElementById('playlist-detail-track-list');
            if (list) list.addEventListener('click', (e) => {
                const id = e.target.dataset.trackId || e.target.closest('[data-track-id]')?.dataset.trackId;
                if (!id) return;
                if (e.target.classList.contains('btn-detail-info-track')) {
                    currentFile = createPlayableTrackFromMeta(virtualLibrary[id] || { id, fileName: id });
                    currentFile.name = id;
                    switchWorkspaceTab('tab-library');
                    updateMetadataUI();
                    return;
                }
                if (e.target.classList.contains('btn-detail-play-track')) {
                    const ids = normalisePlaylistToIds(playlists[name] || []);
                    pendingPlayNextIds=[];shuffleDisplayIds=[];nextPrefetch=null;
                    playlistTracks = ids.map(trackId => virtualLibrary[trackId] ? createPlayableTrackFromMeta(virtualLibrary[trackId]) : null).filter(Boolean);
                    currentPlaybackPlaylistName = name;
                    const targetIndex = playlistTracks.findIndex(track => getTrackId(track) === id);
                    switchTrack(targetIndex >= 0 ? targetIndex : 0);
                }
            });
            scrollCurrentTrackRowsIntoView('playlist-detail-render');
        }

        function loadPlaylistQueue(playlistName) {
            const ids = normalisePlaylistToIds(playlists[playlistName] || []);
            const tracksInPl = ids.map(id => virtualLibrary[id] ? createPlayableTrackFromMeta(virtualLibrary[id]) : null).filter(Boolean);
            if (tracksInPl.length === 0) { showToast(`Playlist ${playlistName} is empty or needs relink!`); return; }
            activePlaylistView = playlistName;
            currentPlaybackPlaylistName = playlistName;
            pendingPlayNextIds=[];shuffleDisplayIds=[];nextPrefetch=null;
            playlistTracks = tracksInPl;
            if (isShuffle) resetShuffleQueue(0);
            switchTrack(0);
            renderPlaylistDetailPanel();
            showToast(`Loaded ${playlistName} playlist queue.`);
        }

        btnCreatePlaylistTrigger.addEventListener('click', () => showModal('modal-playlist-create'));
        
        function createPlaylistAction() {
            const plInput = document.getElementById('input-playlist-name').value.trim();
            if (!plInput) return;
            if (playlists[plInput]) { showToast("Playlist folder already exists!"); return; }
            playlists[plInput] = [];
            ensurePlaylistMeta(plInput);
            closeModal('modal-playlist-create');
            document.getElementById('input-playlist-name').value = "";
            renderPlaylistsList();
            renderLibraryManager();
            showToast(`Created folder directory: ${plInput}`);
        }

        btnDeletePlaylistTrigger.addEventListener('click', () => {
            if (!activePlaylistView) { showToast("Please open a playlist folder to delete first."); return; }
            delete playlists[activePlaylistView];
            delete playlistMeta[activePlaylistView];
            activePlaylistView = null;
            syncAllTrackPlaylistMetadata();
            renderPlaylistsList();
            renderLibraryManager();
            if (currentFile) updateMetadataUI();
            showToast("Playlist folder deleted.");
        });

        // --- 8. DIRECT INLINE DISPLAY NAME TYPE-OVER (TAB 4) ---
        const btnInlineEdit = document.getElementById('btn-inline-nickname-edit');
        const nicknameDisplayMode = document.getElementById('nickname-display-mode');
        const nicknameEditMode = document.getElementById('nickname-edit-mode');
        const inputInlineNickname = document.getElementById('input-inline-nickname');
        const btnInlineSave = document.getElementById('btn-inline-save');
        const btnInlineCancel = document.getElementById('btn-inline-cancel');

        function activateInlineRename() {
            if (!currentFile) return;
            setNowPlayingEditMode(true);
            inputInlineNickname.value = virtualLibrary[currentFile.name].nickname || "";
            inputInlineNickname.focus();
        }

        if (btnInlineEdit) btnInlineEdit.addEventListener('click', activateInlineRename);

        btnInlineCancel.addEventListener('click', () => setNowPlayingEditMode(false));

        function saveInlineNickname() {
            if (!currentFile) return;
            const meta = virtualLibrary[currentFile.name];
            meta.nickname = inputInlineNickname.value.trim();
            const trackImageInput = document.getElementById('input-track-image-url');
            if (trackImageInput) meta.imageUrl = trackImageInput.value.trim();
            const inlineTags = document.getElementById('input-inline-tags');
            if (inlineTags) meta.tags = parseCommaTags(inlineTags.value);
            saveActiveTrackPlaylistMembership();
            updateMetadataUI();
            renderLibraryManager();
            saveActiveLibraryState('track-info-save');
            showToast("Track info saved!");
        }

        btnInlineSave.addEventListener('click', saveInlineNickname);
        inputInlineNickname.addEventListener('keypress', (e) => { if (e.key === 'Enter') saveInlineNickname(); });
        safeBind('btn-now-playing-edit', 'click', () => {
            if (!currentFile) { showToast('No active track to edit.'); return; }
            setNowPlayingEditMode(!nowPlayingEditMode);
        });

        function triggerMetaEdit() {
            if (!currentFile) return;
            switchWorkspaceTab('tab-library');

            if (isMobileLayoutMode()) {
                const middlePanel = document.getElementById('organon-middle-panel');
                if (middlePanel && middlePanel.scrollHeight > middlePanel.clientHeight) {
                    middlePanel.scrollTo({ top: 0, behavior: 'smooth' });
                }
                activateInlineRename();
                return;
            }

            const metadataCard = document.getElementById('metadata-display-card') || document.getElementById('tab-library');
            if (metadataCard) metadataCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
            activateInlineRename();
        }

        // --- 9. MINI METADATA BOX ACTION ENGINE ---
        miniMetaBox.addEventListener('click', (e) => {
            e.preventDefault();
            if (!currentFile) { showToast("No active track loaded to copy metadata."); return; }
            const meta = virtualLibrary[currentFile.name];
            const cleanMetaString = `[Onda Player Metadata]\nFilename: ${meta.fileName}\nNickname: ${meta.nickname || 'None'}\nTrack Size: ${meta.size}\nTags: ${meta.tags.join(', ')}\nPlaylists: ${meta.playlists.join(', ') || 'None'}`;
            copyToClipboard(cleanMetaString);
        });

        miniMetaBox.addEventListener('contextmenu', (e) => {
            e.preventDefault(); 
            triggerMetaEdit();
        });

        let metaTouchTimer;
        let isMetaTouchDragging = false;

        miniMetaBox.addEventListener('touchstart', (e) => {
            isMetaTouchDragging = false;
            metaTouchTimer = setTimeout(() => {
                triggerMetaEdit();
                isMetaTouchDragging = true; 
            }, 500); 
        });
        miniMetaBox.addEventListener('touchmove', () => {
            clearTimeout(metaTouchTimer);
            isMetaTouchDragging = true;
        });
        miniMetaBox.addEventListener('touchend', (e) => {
            clearTimeout(metaTouchTimer);
            if (!isMetaTouchDragging) {
                e.preventDefault(); 
                if (!currentFile) { showToast("No active track loaded to copy metadata."); return; }
                const meta = virtualLibrary[currentFile.name];
                copyToClipboard(`[Onda Player Metadata]\nFilename: ${meta.fileName}\nNickname: ${meta.nickname || 'None'}\nTrack Size: ${meta.size}\nTags: ${meta.tags.join(', ')}\nPlaylists: ${meta.playlists.join(', ') || 'None'}`);
            }
        });


        function safeBind(id, eventName, handler) {
            const el = document.getElementById(id);
            if (!el) {
                console.warn(`Missing element #${id}; skipped ${eventName} binding.`);
                return null;
            }
            el.addEventListener(eventName, handler);
            return el;
        }

        // --- 10. PLAYBACK MODE CONTROLS ---
        document.getElementById('btn-repeat-one').addEventListener('click', () => setRepeatMode('one'));
        document.getElementById('btn-repeat-all').addEventListener('click', () => setRepeatMode('all'));
        document.getElementById('btn-shuffle').addEventListener('click', () => setShuffleEnabled(!isShuffle));
        syncPlaybackModeButtons();

        safeBind('btn-lyrics-modal', 'click', () => {
            if (!currentFile) return;
            document.getElementById('input-lyrics').value = virtualLibrary[currentFile.name].lyrics || "";
            showModal('modal-lyrics');
        });

        safeBind('btn-playlist', 'click', () => {
            if (!currentFile) return;
            playlistChecklistContainer.innerHTML = "";
            Object.keys(playlists).forEach(pl => {
                const isAssigned = playlists[pl].some(track => track.name === currentFile.name);
                const label = document.createElement('label');
                label.className = "playlist-check-label";
                label.innerHTML = `<input type="checkbox" class="playlist-check-input" value="${pl}" ${isAssigned ? 'checked' : ''}> ⭐ ${pl}`;
                playlistChecklistContainer.appendChild(label);
            });
            showModal('modal-playlist');
        });

        safeBind('btn-tags', 'click', () => {
            if (!currentFile) return;
            document.getElementById('input-tags').value = virtualLibrary[currentFile.name].tags.join(', ');
            showModal('modal-tags');
        });

        function showModal(id) {
            overlay.classList.add('is-open');
            const modal = document.getElementById(id);
            if (modal) {
                modal.classList.add('is-open');
                const body = modal.querySelector('.modal-body');
                if (body) body.scrollTop = 0;
            }
        }
        function closeModal(id) {
            saveLocalUiStateCheckpoint(`modal-close:${id}`);
            const modal = document.getElementById(id);
            if (modal) modal.classList.remove('is-open');
            if (!document.querySelector('.organon-modal.is-open')) overlay.classList.remove('is-open');
            saveLocalUiStateCheckpoint(`modal-closed:${id}`);
        }
        function closeAllModals() {
            saveLocalUiStateCheckpoint('modal-close-all');
            document.querySelectorAll('.organon-modal').forEach(m => m.classList.remove('is-open'));
            overlay.classList.remove('is-open');
            saveLocalUiStateCheckpoint('modal-closed-all');
        }

        function saveLyrics() {
            if (!currentFile) return;
            virtualLibrary[currentFile.name].lyrics = document.getElementById('input-lyrics').value.trim();
            updateMetadataUI();
            renderLibraryManager();
            closeModal('modal-lyrics');
            showToast("Lyrics updated.");
        }

        function saveTags() {
            if (!currentFile) return;
            const tagsRaw = document.getElementById('input-tags').value;
            virtualLibrary[currentFile.name].tags = tagsRaw.split(',').map(t => t.trim()).filter(t => t.length > 0);
            updateMetadataUI();
            renderLibraryManager();
            closeModal('modal-tags');
            saveActiveLibraryState('modal-tags-save');
            showToast("Tags updated.");
        }

        function savePlaylists() {
            if (!currentFile) return;
            const checkBoxes = playlistChecklistContainer.querySelectorAll('input[type="checkbox"]');
            checkBoxes.forEach(cb => {
                const plName = cb.value;
                const inListIdx = playlists[plName].findIndex(track => track.name === currentFile.name);
                if (cb.checked) {
                    if (inListIdx === -1) playlists[plName].push(currentFile);
                } else {
                    if (inListIdx !== -1) playlists[plName].splice(inListIdx, 1);
                }
            });
            syncTrackPlaylistMetadata(currentFile.name);
            updateMetadataUI();
            renderPlaylistsList();
            renderLibraryManager();
            closeModal('modal-playlist');
            showToast("Saved track playlists mapping.");
        }

        function copyToClipboard(text) {
            const clipboardArea = document.createElement('textarea');
            clipboardArea.value = text;
            clipboardArea.classList.add('offscreen-copy-field');
            document.body.appendChild(clipboardArea);
            clipboardArea.select();
            try { document.execCommand('copy'); showToast("Copied to clipboard!"); } catch (err) {}
            document.body.removeChild(clipboardArea);
        }

        function showToast(message) {
            const toast = document.getElementById('toast-notice');
            toast.innerText = message;
            toast.classList.add('is-open');
            clearTimeout(showToast.hideTimer);
            showToast.hideTimer = setTimeout(() => { toast.classList.remove('is-open'); }, 2200);
        }

        // --- 11. DYNAMIC VISUALIZER OPTIONS SYSTEM ---
        const canvas = document.getElementById('audio-visualizer');
        const canvasCtx = canvas.getContext('2d');

        function resizeCanvas() {
            const rect = canvas.parentElement.getBoundingClientRect();
            const width = Math.max(1, Math.floor(rect.width));
            const height = Math.max(1, Math.floor(rect.height));
            if (canvas.width !== width || canvas.height !== height) {
                canvas.width = width;
                canvas.height = height;
            }
        }
        window.addEventListener('resize', () => {
            resizeCanvas();
            startVisualizer();
        });
        resizeCanvas();

        let dragScrollDown = false;
        let dragScrollStartX;
        let scrollLeftTags;

        tagsBar.addEventListener('mousedown', (e) => {
            dragScrollDown = true;
            tagsBar.classList.add('is-dragging');
            dragScrollStartX = e.pageX - tagsBar.offsetLeft;
            scrollLeftTags = tagsBar.scrollLeft;
        });
        tagsBar.addEventListener('mouseleave', () => { dragScrollDown = false; tagsBar.classList.remove('is-dragging'); });
        tagsBar.addEventListener('mouseup', () => { dragScrollDown = false; tagsBar.classList.remove('is-dragging'); });
        tagsBar.addEventListener('mousemove', (e) => {
            if (!dragScrollDown) return;
            e.preventDefault();
            const x = e.pageX - tagsBar.offsetLeft;
            const walk = (x - dragScrollStartX) * 2;
            tagsBar.scrollLeft = scrollLeftTags - walk;
        });

        // Schedule only visible canvas frames; never pause the audio engine for battery savings.
        function visualizerShouldAnimate() {
            return document.visibilityState !== 'hidden' && isPlaying && activeAudio && !activeAudio.paused && !(nativeLocalPlayback&&activeAudio===localAudio);
        }

        function stopVisualizerFrames() {
            if (visualizerFrameId) cancelAnimationFrame(visualizerFrameId);
            visualizerFrameId = 0;
            visualizerRunning = false;
        }

        let ondaDiagnosticFrameCount = 0;
        function startVisualizer() {
            if (document.visibilityState === 'hidden') {
                stopVisualizerFrames();
                return;
            }
            if (visualizerFrameId) return; // Coalesce redraws and avoid duplicate loops.
            visualizerRunning = true;
            visualizerFrameId = requestAnimationFrame(() => {
                visualizerFrameId = 0;
                // Sampling only one in 60 frames avoids adding diagnostic cost
                // to each animation while capturing real draw-time examples.
                const sampleDraw = window.OndaDiagnostics?.isEnabled() &&
                    (++ondaDiagnosticFrameCount % 60 === 0);
                const finishDraw = sampleDraw ? window.OndaDiagnostics.begin('visualizer-frame') : null;
                try {
                    drawVisualizer();
                } finally {
                    finishDraw?.();
                }
                if (visualizerShouldAnimate()) startVisualizer();
                else visualizerRunning = false;
            });
        }

        // MIDI uses a separate playback adapter with no native HTML audio events.
        window.OndaVisualizerRefresh = startVisualizer;

        function drawIdleOrStreamVisualizer(label = '') {
            const t = performance.now() / 1000;
            canvasCtx.clearRect(0, 0, canvas.width, canvas.height);

            const layer = visualizerLayers[0] || createDefaultVisualizerLayer(1);
            const colors = getLayerColors(layer);
            const centerX = canvas.width / 2;
            const centerY = canvas.height / 2;
            const sideCount = 18;
            const laneWidth = (canvas.width / 2) / sideCount;
            const pulse = isPlaying ? ((Math.sin(t * 3.2) + 1) * 0.5) : 0.22;
            const amp = isPlaying ? 10 + (pulse * 22) : 8;

            canvasCtx.shadowBlur = 16;
            canvasCtx.shadowColor = hexToRgba(pickColor(colors, 0), 0.72);
            canvasCtx.fillStyle = hexToRgba(pickColor(colors, 0), 0.58);

            for (let i = 0; i < sideCount; i++) {
                const height = (Math.sin((i * 0.7) + (t * 2.4)) * 0.5 + 0.5) * amp + 4;
                const slot = laneWidth * 0.58;
                const leftX = centerX - ((i + 1) * laneWidth) + (laneWidth - slot) / 2;
                const rightX = centerX + (i * laneWidth) + (laneWidth - slot) / 2;
                canvasCtx.fillRect(leftX, centerY - height / 2, slot, height);
                canvasCtx.fillRect(rightX, centerY - height / 2, slot, height);
            }

            canvasCtx.shadowBlur = 0;

            if (label) {
                canvasCtx.font = 'bold 11px system-ui, -apple-system, sans-serif';
                canvasCtx.fillStyle = hexToRgba(pickColor(colors, 1), 0.82);
                canvasCtx.textAlign = 'right';
                canvasCtx.fillText(label, canvas.width - 18, canvas.height - 18);
            }
        }

        function getFrequencyData() {
            if (!analyser) return null;
            const bufferLength = analyser.frequencyBinCount;
            const dataArray = new Uint8Array(bufferLength);
            analyser.getByteFrequencyData(dataArray);
            return dataArray;
        }

        function getMirroredSideSamples(dataArray, sideCount = 32) {
            const samples = [];
            if (!dataArray || dataArray.length === 0) return Array(sideCount).fill(0);
            const maxIndex = Math.max(8, Math.floor(dataArray.length * 0.85));
            for (let i = 0; i < sideCount; i++) {
                const pos = i / Math.max(1, sideCount - 1);
                const idx = Math.min(maxIndex - 1, Math.floor(Math.pow(pos, 1.15) * maxIndex));
                const normalized = dataArray[idx] / 255;
                samples.push(Math.pow(normalized, 0.86));
            }
            return samples;
        }

        function buildMirroredLinePoints(sideSamples, totalPoints = 120) {
            const centerOut = [];
            for (let i = 0; i < totalPoints / 2; i++) {
                const idx = Math.min(sideSamples.length - 1, Math.floor((i / Math.max(1, (totalPoints / 2) - 1)) * sideSamples.length));
                centerOut.push(sideSamples[idx]);
            }
            const leftHalf = [...centerOut].reverse();
            return [...leftHalf, ...centerOut];
        }

        function applyAmplitudeToSamples(samples, layer) {
            const amp = clampNumber(layer?.amplitude, 0.25, 5, 1);
            return samples.map(value => Math.max(0, value * amp));
        }

        function buildMirroredSamples(samples, totalPoints = 120, mirror = true) {
            if (!mirror) {
                const points = [];
                for (let i = 0; i < totalPoints; i++) {
                    const idx = Math.min(samples.length - 1, Math.floor((i / Math.max(1, totalPoints - 1)) * samples.length));
                    points.push(samples[idx] || 0);
                }
                return points;
            }
            return buildMirroredLinePoints(samples, totalPoints);
        }

        function setupGlowForLayer(colors, index = 0, alpha = 0.92, blur = 16, sample = null) {
            const c = pickColor(colors, index, sample);
            canvasCtx.shadowBlur = blur;
            canvasCtx.shadowColor = hexToRgba(c, Math.min(1, alpha));
            canvasCtx.strokeStyle = hexToRgba(c, alpha);
            canvasCtx.fillStyle = hexToRgba(c, alpha * 0.78);
        }

        function applyLayerCanvasTransform(layer) {
            const w = canvas.width;
            const h = canvas.height;
            const align = layer?.align || 'center';
            if (align === 'left') canvasCtx.translate(-w * 0.16, 0);
            if (align === 'right') canvasCtx.translate(w * 0.16, 0);
            const hPos = clampNumber(layer?.hPosition, -5, 5, 0);
            const vPos = clampNumber(layer?.vPosition, -5, 5, 0);
            canvasCtx.translate(hPos * w * 0.055, vPos * h * 0.055);

            canvasCtx.translate(w / 2, h / 2);
            const rotate = parseInt(layer?.rotate, 10) || 0;
            if (rotate) canvasCtx.rotate((rotate * Math.PI) / 180);
            if (rotate === 90 || rotate === 270) {
                const ratio = Math.min(1.65, Math.max(0.55, h / Math.max(1, w)));
                canvasCtx.scale(ratio, 1 / ratio);
            }
            canvasCtx.scale(layer?.flipH ? -1 : 1, layer?.flipV ? -1 : 1);
            canvasCtx.translate(-w / 2, -h / 2);
        }

        function drawVisualRect(x, y, w, h) {
            const mode = activeVisualLayerForDraw?.drawMode || 'fill';
            if (mode === 'outline') {
                canvasCtx.lineWidth = Math.max(1.2, Math.min(3, Math.abs(w) * 0.16));
                canvasCtx.strokeRect(x, y, w, h);
            } else if (mode === 'line') {
                canvasCtx.lineWidth = 1.4;
                canvasCtx.beginPath();
                canvasCtx.moveTo(x + w / 2, y);
                canvasCtx.lineTo(x + w / 2, y + h);
                canvasCtx.stroke();
            } else {
                canvasCtx.fillRect(x, y, w, h);
            }
        }

        function drawVisualPath() {
            const mode = activeVisualLayerForDraw?.drawMode || 'fill';
            if (mode === 'outline' || mode === 'line') {
                canvasCtx.lineWidth = mode === 'line' ? 1.4 : 2.2;
                canvasCtx.stroke();
            } else {
                canvasCtx.fill();
            }
        }

        function drawVisualCircle(x, y, radius) {
            const mode = activeVisualLayerForDraw?.drawMode || 'fill';
            canvasCtx.beginPath();
            canvasCtx.arc(x, y, radius, 0, Math.PI * 2);
            if (mode === 'outline' || mode === 'line') {
                canvasCtx.lineWidth = mode === 'line' ? 1.2 : 2;
                canvasCtx.stroke();
            } else {
                canvasCtx.fill();
            }
        }

        function drawMirroredBars(sideSamples, colors) {
            const mirror = activeVisualLayerForDraw?.mirror !== false;
            const centerX = canvas.width / 2;
            const maxBarHeight = canvas.height * 0.80;
            const totalWidth = mirror ? canvas.width / 2 : canvas.width;
            const laneWidth = totalWidth / sideSamples.length;
            const spacing = getVisualSpacing(activeVisualLayerForDraw);
            const barWidth = Math.max(1.5, laneWidth * Math.max(0.16, 0.68 - spacing * 0.14));

            sideSamples.forEach((sample, i) => {
                const color = pickColor(colors, i, Math.min(1, sample));
                canvasCtx.shadowBlur = 14;
                canvasCtx.shadowColor = hexToRgba(color, 0.82);
                canvasCtx.fillStyle = hexToRgba(color, 0.72);
                canvasCtx.strokeStyle = hexToRgba(color, 0.9);
                const barHeight = Math.max(5, sample * maxBarHeight);
                if (mirror) {
                    const leftX = centerX - ((i + 1) * laneWidth) + (laneWidth - barWidth) / 2;
                    const rightX = centerX + (i * laneWidth) + (laneWidth - barWidth) / 2;
                    drawVisualRect(leftX, canvas.height - barHeight, barWidth, barHeight);
                    drawVisualRect(rightX, canvas.height - barHeight, barWidth, barHeight);
                } else {
                    const x = (i * laneWidth) + (laneWidth - barWidth) / 2;
                    drawVisualRect(x, canvas.height - barHeight, barWidth, barHeight);
                }
            });
            canvasCtx.shadowBlur = 0;
        }

        function drawMirroredMountain(sideSamples, colors) {
            const mirror = activeVisualLayerForDraw?.mirror !== false;
            const points = buildMirroredSamples(sideSamples, 140, mirror);
            const step = canvas.width / (points.length - 1);
            const baseY = canvas.height * 0.88;
            const maxHeight = canvas.height * 0.72;

            canvasCtx.beginPath();
            canvasCtx.moveTo(0, baseY);
            for (let i = 0; i < points.length; i++) {
                const x = i * step;
                const y = baseY - (points[i] * maxHeight);
                canvasCtx.lineTo(x, y);
            }
            canvasCtx.lineTo(canvas.width, baseY);
            canvasCtx.closePath();

            const grad = createVisualizerGradient(colors, activeVisualLayerForDraw, 0.86, 0.24);
            canvasCtx.shadowBlur = 18;
            canvasCtx.shadowColor = hexToRgba(pickColor(colors, 0), 0.72);
            canvasCtx.fillStyle = grad;
            canvasCtx.strokeStyle = hexToRgba(pickColor(colors, 0), 0.92);
            drawVisualPath();
            canvasCtx.shadowBlur = 0;
        }

        function createVisualizerGradient(colors, layer, alphaTop = 0.86, alphaBottom = 0.28) {
            let grad;
            const direction = layer?.gradient || 'horizontal';
            if (direction === 'vertical') grad = canvasCtx.createLinearGradient(0, 0, 0, canvas.height);
            else if (direction === 'radial') grad = canvasCtx.createRadialGradient(canvas.width / 2, canvas.height / 2, 4, canvas.width / 2, canvas.height / 2, Math.max(canvas.width, canvas.height) * 0.55);
            else grad = canvasCtx.createLinearGradient(0, 0, canvas.width, 0);

            if (direction === 'random') {
                colors.forEach((color, i) => grad.addColorStop(i / Math.max(1, colors.length - 1), hexToRgba(color, i % 2 ? alphaBottom : alphaTop)));
            } else if (colors.length === 1) {
                grad.addColorStop(0, hexToRgba(colors[0], alphaTop));
                grad.addColorStop(1, hexToRgba(colors[0], alphaBottom));
            } else {
                colors.forEach((color, i) => {
                    const t = i / Math.max(1, colors.length - 1);
                    const alpha = alphaTop - ((alphaTop - alphaBottom) * t);
                    grad.addColorStop(t, hexToRgba(color, alpha));
                });
            }
            return grad;
        }

        function drawMirroredLed(sideSamples, colors) {
            const mirror = activeVisualLayerForDraw?.mirror !== false;
            const centerX = canvas.width / 2;
            const centerY = canvas.height / 2;
            const totalWidth = mirror ? canvas.width / 2 : canvas.width;
            const laneWidth = totalWidth / sideSamples.length;
            const columnWidth = Math.max(3, laneWidth * 0.62);
            const blockHeight = activeVisualLayerForDraw?.drawMode === 'line' ? 3 : 6;
            const blockGap = 2;
            const halfHeight = canvas.height * 0.34;

            canvasCtx.shadowBlur = 12;

            sideSamples.forEach((sample, i) => {
                const blocks = Math.max(1, Math.floor((sample * halfHeight) / (blockHeight + blockGap)));
                const leftX = centerX - ((i + 1) * laneWidth) + (laneWidth - columnWidth) / 2;
                const rightX = centerX + (i * laneWidth) + (laneWidth - columnWidth) / 2;
                const singleX = (i * laneWidth) + (laneWidth - columnWidth) / 2;

                for (let j = 0; j < blocks; j++) {
                    const color = pickColor(colors, j > 9 ? 2 : j > 5 ? 1 : 0, sample);
                    canvasCtx.shadowColor = hexToRgba(color, 0.72);
                    canvasCtx.fillStyle = hexToRgba(color, 0.76);
                    canvasCtx.strokeStyle = hexToRgba(color, 0.92);
                    const yUp = centerY - ((j + 1) * (blockHeight + blockGap));
                    const yDown = centerY + (j * (blockHeight + blockGap));
                    if (mirror) {
                        drawVisualRect(leftX, yUp, columnWidth, blockHeight);
                        drawVisualRect(rightX, yUp, columnWidth, blockHeight);
                        drawVisualRect(leftX, yDown, columnWidth, blockHeight);
                        drawVisualRect(rightX, yDown, columnWidth, blockHeight);
                    } else {
                        drawVisualRect(singleX, canvas.height - ((j + 1) * (blockHeight + blockGap)), columnWidth, blockHeight);
                    }
                }
            });
            canvasCtx.shadowBlur = 0;
        }

        function drawPulseBurst(sideSamples, colors) {
            const mirror = activeVisualLayerForDraw?.mirror !== false;
            const centerX = canvas.width / 2;
            const centerY = canvas.height / 2;
            const totalWidth = mirror ? canvas.width / 2 : canvas.width;
            const laneWidth = totalWidth / sideSamples.length;
            const barWidth = Math.max(2, laneWidth * 0.6);
            const maxAmp = canvas.height * 0.35;

            sideSamples.forEach((sample, i) => {
                const color = pickColor(colors, i, sample);
                canvasCtx.shadowBlur = 16;
                canvasCtx.shadowColor = hexToRgba(color, 0.8);
                canvasCtx.fillStyle = hexToRgba(color, 0.72);
                canvasCtx.strokeStyle = hexToRgba(color, 0.95);
                const amplitude = Math.max(4, sample * maxAmp);
                if (mirror) {
                    const leftX = centerX - ((i + 1) * laneWidth) + (laneWidth - barWidth) / 2;
                    const rightX = centerX + (i * laneWidth) + (laneWidth - barWidth) / 2;
                    drawVisualRect(leftX, centerY - amplitude, barWidth, amplitude * 2);
                    drawVisualRect(rightX, centerY - amplitude, barWidth, amplitude * 2);
                } else {
                    const x = (i * laneWidth) + (laneWidth - barWidth) / 2;
                    drawVisualRect(x, centerY - amplitude, barWidth, amplitude * 2);
                }
            });

            canvasCtx.strokeStyle = hexToRgba(pickColor(colors, 1), 0.82);
            canvasCtx.lineWidth = 1.4;
            canvasCtx.beginPath();
            canvasCtx.moveTo(0, centerY);
            canvasCtx.lineTo(canvas.width, centerY);
            canvasCtx.stroke();
            canvasCtx.shadowBlur = 0;
        }

        function drawWaveLine(sideSamples, colors) {
            const mirror = activeVisualLayerForDraw?.mirror !== false;
            const points = buildMirroredSamples(sideSamples, 150, mirror);
            const step = canvas.width / (points.length - 1);
            const centerY = canvas.height / 2;
            const maxAmp = canvas.height * 0.29;

            setupGlowForLayer(colors, 0, 0.95, 22);
            canvasCtx.lineWidth = activeVisualLayerForDraw?.drawMode === 'line' ? 1.5 : 4;
            canvasCtx.beginPath();
            for (let i = 0; i < points.length; i++) {
                const x = i * step;
                const y = centerY + (Math.sin(i * 0.18) * 0.18 + (points[i] * 2 - 1)) * maxAmp;
                if (i === 0) canvasCtx.moveTo(x, y);
                else canvasCtx.lineTo(x, y);
            }
            canvasCtx.stroke();
            canvasCtx.shadowBlur = 0;
        }

        function drawOrbChain(sideSamples, colors) {
            const mirror = activeVisualLayerForDraw?.mirror !== false;
            const centerX = canvas.width / 2;
            const centerY = canvas.height / 2;
            const totalWidth = mirror ? canvas.width / 2 : canvas.width;
            const laneWidth = totalWidth / sideSamples.length;

            sideSamples.forEach((sample, i) => {
                const color = pickColor(colors, i, sample);
                const radius = Math.max(3, sample * 31);
                const offset = sample * canvas.height * 0.18;
                const leftX = centerX - ((i + 0.5) * laneWidth);
                const rightX = centerX + ((i + 0.5) * laneWidth);
                const singleX = (i + 0.5) * laneWidth;
                canvasCtx.shadowBlur = 17;
                canvasCtx.shadowColor = hexToRgba(color, 0.78);
                canvasCtx.fillStyle = hexToRgba(color, 0.78);
                canvasCtx.strokeStyle = hexToRgba(color, 0.95);

                const xs = mirror ? [leftX, rightX] : [singleX];
                xs.forEach(x => {
                    drawVisualCircle(x, centerY - offset, radius);
                    drawVisualCircle(x, centerY + offset, Math.max(2, radius * 0.55));
                });
            });
            canvasCtx.shadowBlur = 0;
        }

        function drawRibbon(sideSamples, colors) {
            const mirror = activeVisualLayerForDraw?.mirror !== false;
            const points = buildMirroredSamples(sideSamples, 120, mirror);
            const step = canvas.width / (points.length - 1);
            const centerY = canvas.height / 2;
            const maxAmp = canvas.height * 0.24;

            canvasCtx.beginPath();
            for (let i = 0; i < points.length; i++) {
                const x = i * step;
                const y = centerY - (points[i] * maxAmp) - (Math.cos(i * 0.22) * 6);
                if (i === 0) canvasCtx.moveTo(x, y);
                else canvasCtx.lineTo(x, y);
            }
            for (let i = points.length - 1; i >= 0; i--) {
                const x = i * step;
                const y = centerY + (points[i] * maxAmp) + (Math.cos(i * 0.22) * 6);
                canvasCtx.lineTo(x, y);
            }
            canvasCtx.closePath();

            const grad = createVisualizerGradient(colors, activeVisualLayerForDraw, 0.88, 0.46);
            canvasCtx.shadowBlur = 18;
            canvasCtx.shadowColor = hexToRgba(pickColor(colors, 1), 0.72);
            canvasCtx.fillStyle = grad;
            canvasCtx.strokeStyle = hexToRgba(pickColor(colors, 0), 0.95);
            drawVisualPath();
            canvasCtx.shadowBlur = 0;
        }

        function drawHeartbeat(sideSamples, colors) {
            const mirror = activeVisualLayerForDraw?.mirror !== false;
            const points = buildMirroredSamples(sideSamples, 96, mirror);
            const step = canvas.width / (points.length - 1);
            const centerY = canvas.height / 2;
            const maxAmp = canvas.height * 0.27;

            setupGlowForLayer(colors, 0, 0.98, 20);
            canvasCtx.lineWidth = activeVisualLayerForDraw?.drawMode === 'line' ? 1.5 : 5;
            canvasCtx.lineJoin = 'round';
            canvasCtx.lineCap = 'round';
            canvasCtx.beginPath();
            for (let i = 0; i < points.length; i++) {
                const x = i * step;
                const spike = (i % 6 === 0) ? 1.0 : 0.45;
                const y = centerY - ((points[i] * 2 - 1) * maxAmp * spike);
                if (i === 0) canvasCtx.moveTo(x, y);
                else canvasCtx.lineTo(x, y);
            }
            canvasCtx.stroke();
            canvasCtx.shadowBlur = 0;
        }

        function drawPixelWave(sideSamples, colors) {
            const mirror = activeVisualLayerForDraw?.mirror !== false;
            const centerX = canvas.width / 2;
            const centerY = canvas.height / 2;
            const totalWidth = mirror ? canvas.width / 2 : canvas.width;
            const laneWidth = totalWidth / sideSamples.length;
            const cellSize = Math.max(4, laneWidth * 0.44);
            const cellGap = 2;
            const maxRows = Math.max(4, Math.floor((canvas.height * 0.34) / (cellSize + cellGap)));

            sideSamples.forEach((sample, i) => {
                const rows = Math.max(1, Math.floor(sample * maxRows));
                const leftX = centerX - ((i + 1) * laneWidth) + (laneWidth - cellSize) / 2;
                const rightX = centerX + (i * laneWidth) + (laneWidth - cellSize) / 2;
                const singleX = (i * laneWidth) + (laneWidth - cellSize) / 2;
                for (let j = 0; j < rows; j++) {
                    const color = pickColor(colors, i + j, sample);
                    canvasCtx.shadowBlur = 12;
                    canvasCtx.shadowColor = hexToRgba(color, 0.7);
                    canvasCtx.fillStyle = hexToRgba(color, Math.max(0.28, 0.86 - (j * 0.035)));
                    canvasCtx.strokeStyle = hexToRgba(color, 0.92);
                    if (mirror) {
                        const yUp = centerY - ((j + 1) * (cellSize + cellGap));
                        const yDown = centerY + (j * (cellSize + cellGap));
                        drawVisualRect(leftX, yUp, cellSize, cellSize);
                        drawVisualRect(rightX, yUp, cellSize, cellSize);
                        drawVisualRect(leftX, yDown, cellSize, cellSize);
                        drawVisualRect(rightX, yDown, cellSize, cellSize);
                    } else {
                        const y = canvas.height - ((j + 1) * (cellSize + cellGap));
                        drawVisualRect(singleX, y, cellSize, cellSize);
                    }
                }
            });
            canvasCtx.shadowBlur = 0;
        }

        function drawFloatingIslands(sideSamples, colors) {
            const mirror = activeVisualLayerForDraw?.mirror !== false;
            const points = buildMirroredSamples(sideSamples, 110, mirror);
            const step = canvas.width / (points.length - 1);
            const baseY = canvas.height * 0.86;

            const layers = [
                { scale: 0.95, color: pickColor(colors, 0), offset: 0, alpha: 0.84 },
                { scale: 0.62, color: pickColor(colors, 1), offset: 16, alpha: 0.60 },
                { scale: 0.42, color: pickColor(colors, 2), offset: 28, alpha: 0.48 }
            ];

            layers.forEach(layer => {
                canvasCtx.beginPath();
                canvasCtx.moveTo(0, baseY);
                for (let i = 0; i < points.length; i++) {
                    const x = i * step;
                    const shaped = Math.max(0, points[i] - 0.1);
                    const y = baseY - (shaped * canvas.height * 0.38 * layer.scale) - layer.offset - Math.sin(i * 0.35) * 2;
                    canvasCtx.lineTo(x, y);
                }
                canvasCtx.lineTo(canvas.width, baseY);
                canvasCtx.closePath();
                canvasCtx.shadowBlur = 12;
                canvasCtx.shadowColor = hexToRgba(layer.color, 0.62);
                canvasCtx.fillStyle = hexToRgba(layer.color, layer.alpha);
                canvasCtx.strokeStyle = hexToRgba(layer.color, 0.82);
                drawVisualPath();
            });
            canvasCtx.shadowBlur = 0;
        }

        function getMatrixGlyphs(layer) {
            const key = layer?.matrixCharacters || 'japanese';
            return MATRIX_CHARACTER_SETS[key] || MATRIX_CHARACTER_SETS.japanese;
        }

        function drawMatrixGlyph(char, x, y, color, alpha = 0.9) {
            canvasCtx.shadowBlur = 10;
            canvasCtx.shadowColor = hexToRgba(color, 0.85);
            canvasCtx.fillStyle = hexToRgba(color, Math.max(0.18, alpha));
            canvasCtx.strokeStyle = hexToRgba(color, 0.82);
            if (activeVisualLayerForDraw?.drawMode === 'outline') canvasCtx.strokeText(char, x, y);
            else canvasCtx.fillText(char, x, y);
        }

        function drawMatrixCode(sideSamples, colors) {
            const layer = activeVisualLayerForDraw || {};
            const mirror = layer.mirror !== false;
            const glyphs = getMatrixGlyphs(layer);
            const spawn = layer.matrixSpawn || 'default';
            const centerX = canvas.width / 2;
            const centerY = canvas.height / 2;
            const totalWidth = mirror ? canvas.width / 2 : canvas.width;
            const laneWidth = totalWidth / Math.max(1, sideSamples.length);
            const fontSize = Math.max(8, Math.min(18, laneWidth * 1.3));
            const rowStep = fontSize * 1.05;
            const t = Math.floor(performance.now() / 120);
            canvasCtx.font = `900 ${fontSize}px ui-monospace, SFMono-Regular, Consolas, monospace`;
            canvasCtx.textAlign = 'center';
            canvasCtx.textBaseline = 'middle';

            if (spawn === 'center' || spawn === 'semi' || spawn === 'random') {
                sideSamples.forEach((sample, i) => {
                    const bursts = Math.max(1, Math.floor(1 + sample * 9));
                    for (let j = 0; j < bursts; j++) {
                        const color = pickColor(colors, i + j, sample);
                        const char = glyphs[Math.abs((i * 7 + j * 5 + t) % glyphs.length)];
                        let x = centerX;
                        let y = centerY;
                        const scalar = (j + 1) / Math.max(1, bursts);
                        const radius = Math.max(10, sample * scalar * Math.min(canvas.width, canvas.height) * 0.62);

                        if (spawn === 'center') {
                            const angle = ((i / Math.max(1, sideSamples.length)) * Math.PI * 2) + (j * 0.41) + (t * 0.025);
                            x = centerX + Math.cos(angle) * radius;
                            y = centerY + Math.sin(angle) * radius;
                        } else if (spawn === 'semi') {
                            const angle = Math.PI + ((i / Math.max(1, sideSamples.length - 1)) * Math.PI) + (j * 0.08);
                            x = centerX + Math.cos(angle) * radius;
                            y = canvas.height - 18 + Math.sin(angle) * radius;
                        } else {
                            const edge = Math.abs((i + j + t) % 4);
                            const drift = sample * Math.max(canvas.width, canvas.height) * (0.18 + scalar * 0.62);
                            const pos = ((i * 37 + j * 19 + t * 3) % 1000) / 1000;
                            if (edge === 0) { x = pos * canvas.width; y = -fontSize + drift; }
                            if (edge === 1) { x = canvas.width + fontSize - drift; y = pos * canvas.height; }
                            if (edge === 2) { x = pos * canvas.width; y = canvas.height + fontSize - drift; }
                            if (edge === 3) { x = -fontSize + drift; y = pos * canvas.height; }
                        }
                        if (x > -fontSize && x < canvas.width + fontSize && y > -fontSize && y < canvas.height + fontSize) {
                            drawMatrixGlyph(char, x, y, color, Math.max(0.24, 0.96 - j * 0.055));
                        }
                    }
                });
                canvasCtx.shadowBlur = 0;
                return;
            }

            sideSamples.forEach((sample, i) => {
                const rows = Math.max(1, Math.floor(sample * canvas.height * 0.86 / rowStep));
                const xs = mirror
                    ? [centerX - ((i + 0.5) * laneWidth), centerX + ((i + 0.5) * laneWidth)]
                    : [(i + 0.5) * laneWidth];
                for (let j = 0; j < rows; j++) {
                    const color = pickColor(colors, i + j, sample);
                    const char = glyphs[Math.abs((i * 7 + j * 3 + t) % glyphs.length)];
                    xs.forEach(x => {
                        const y = canvas.height - (j + 1) * rowStep;
                        drawMatrixGlyph(char, x, y, color, Math.max(0.25, 0.92 - j * 0.035));
                    });
                }
            });
            canvasCtx.shadowBlur = 0;
        }

        function drawCombTeeth(sideSamples, colors) {
            const mirror = activeVisualLayerForDraw?.mirror !== false;
            const centerX = canvas.width / 2;
            const centerY = canvas.height / 2;
            const totalWidth = mirror ? canvas.width / 2 : canvas.width;
            const laneWidth = totalWidth / sideSamples.length;
            const toothGap = Math.max(3, laneWidth * 0.45);
            sideSamples.forEach((sample, i) => {
                const color = pickColor(colors, i, sample);
                const height = Math.max(6, sample * canvas.height * 0.82);
                const xs = mirror
                    ? [centerX - ((i + 0.5) * laneWidth), centerX + ((i + 0.5) * laneWidth)]
                    : [(i + 0.5) * laneWidth];
                canvasCtx.shadowBlur = 10;
                canvasCtx.shadowColor = hexToRgba(color, 0.78);
                canvasCtx.strokeStyle = hexToRgba(color, 0.88);
                canvasCtx.lineWidth = activeVisualLayerForDraw?.drawMode === 'outline' ? 2.2 : 1.2;
                xs.forEach(x => {
                    canvasCtx.beginPath();
                    for (let y = canvas.height - height; y < canvas.height; y += toothGap) {
                        canvasCtx.moveTo(x, y);
                        canvasCtx.lineTo(x, y + toothGap * 0.55);
                    }
                    if (mirror) {
                        for (let y = centerY - height / 2; y < centerY + height / 2; y += toothGap) {
                            canvasCtx.moveTo(x + laneWidth * 0.2, y);
                            canvasCtx.lineTo(x + laneWidth * 0.2, y + toothGap * 0.5);
                        }
                    }
                    canvasCtx.stroke();
                });
            });
            canvasCtx.shadowBlur = 0;
        }

        function drawWarpedGrid(sideSamples, colors) {
            const points = buildMirroredSamples(sideSamples, 80, activeVisualLayerForDraw?.mirror !== false);
            const cols = 22;
            const rows = 12;
            const cellW = canvas.width / cols;
            const cellH = canvas.height / rows;
            canvasCtx.shadowBlur = 8;
            canvasCtx.lineWidth = activeVisualLayerForDraw?.drawMode === 'line' ? 0.8 : 1.4;
            for (let r = 0; r <= rows; r++) {
                const color = pickColor(colors, r, r / rows);
                canvasCtx.strokeStyle = hexToRgba(color, 0.55);
                canvasCtx.shadowColor = hexToRgba(color, 0.5);
                canvasCtx.beginPath();
                for (let c = 0; c <= cols; c++) {
                    const idx = Math.min(points.length - 1, Math.floor((c / cols) * points.length));
                    const bend = (points[idx] || 0) * canvas.height * 0.14 * Math.sin((r / rows) * Math.PI);
                    const x = c * cellW;
                    const y = r * cellH + Math.sin(c * 0.7 + performance.now() / 340) * bend;
                    if (c === 0) canvasCtx.moveTo(x, y);
                    else canvasCtx.lineTo(x, y);
                }
                canvasCtx.stroke();
            }
            for (let c = 0; c <= cols; c++) {
                const color = pickColor(colors, c, c / cols);
                canvasCtx.strokeStyle = hexToRgba(color, 0.45);
                canvasCtx.beginPath();
                for (let r = 0; r <= rows; r++) {
                    const idx = Math.min(points.length - 1, Math.floor((c / cols) * points.length));
                    const bend = (points[idx] || 0) * canvas.width * 0.055 * Math.cos((r / rows) * Math.PI);
                    const x = c * cellW + bend;
                    const y = r * cellH;
                    if (r === 0) canvasCtx.moveTo(x, y);
                    else canvasCtx.lineTo(x, y);
                }
                canvasCtx.stroke();
            }
            canvasCtx.shadowBlur = 0;
        }

        function getVisualSpacing(layer) {
            return clampNumber(layer?.spacing, 0, 3, 0);
        }

        function applySpacingToSamples(samples, layer) {
            const spacing = getVisualSpacing(layer);
            if (spacing <= 0.02 || !samples || samples.length < 8) return samples;
            const targetLen = Math.max(6, Math.round(samples.length / (1 + spacing * 0.32)));
            const spaced = [];
            for (let i = 0; i < targetLen; i++) {
                const idx = Math.min(samples.length - 1, Math.round((i / Math.max(1, targetLen - 1)) * (samples.length - 1)));
                spaced.push(samples[idx]);
            }
            return spaced;
        }

        function applyRandomizeToSamples(samples, layer) {
            if (!layer?.randomize || !samples || samples.length < 2) return samples;
            const t = Math.floor(performance.now() / 135);
            return samples.map((value, i) => {
                const noise = Math.sin((i + 1) * 12.9898 + t * 0.73) * 43758.5453;
                const pick = Math.abs(Math.floor(noise)) % samples.length;
                const jitter = (Math.abs(noise) % 1) * 0.28;
                return Math.max(0, Math.min(5, (value * 0.58) + ((samples[pick] || 0) * 0.34) + jitter));
            });
        }

        function processLayerSamples(sideSamples, layer) {
            const amplified = applyAmplitudeToSamples(sideSamples, layer);
            const randomized = applyRandomizeToSamples(amplified, layer);
            return applySpacingToSamples(randomized, layer);
        }

        function drawLayerByStyle(style, sideSamples, colors, layer) {
            const processedSamples = processLayerSamples(sideSamples, layer);
            if (style === "bars") drawMirroredBars(processedSamples, colors);
            else if (style === "mountain") drawMirroredMountain(processedSamples, colors);
            else if (style === "led") drawMirroredLed(processedSamples, colors);
            else if (style === "symmetric") drawPulseBurst(processedSamples, colors);
            else if (style === "waveline") drawWaveLine(processedSamples, colors);
            else if (style === "orbs") drawOrbChain(processedSamples, colors);
            else if (style === "ribbon") drawRibbon(processedSamples, colors);
            else if (style === "heartbeat") drawHeartbeat(processedSamples, colors);
            else if (style === "pixelwave") drawPixelWave(processedSamples, colors);
            else if (style === "islands") drawFloatingIslands(processedSamples, colors);
            else if (style === "matrixcode") drawMatrixCode(processedSamples, colors);
            else if (style === "comb") drawCombTeeth(processedSamples, colors);
            else if (style === "gridwarp") drawWarpedGrid(processedSamples, colors);
            else drawMirroredBars(processedSamples, colors);
        }

        function drawVisualizer() {
            // draw only the requested frame; startVisualizer owns all scheduling.
            if (document.visibilityState === 'hidden') return;
            resizeCanvas();
            canvasCtx.clearRect(0, 0, canvas.width, canvas.height);

            if (activeAudio === streamAudio) {
                drawIdleOrStreamVisualizer('URL STREAM');
                return;
            }

            if(nativeLocalPlayback&&activeAudio===localAudio){drawIdleOrStreamVisualizer(isPlaying?'BACKGROUND PLAYBACK':'READY');return;}
            if (!analyser) {
                drawIdleOrStreamVisualizer('READY');
                return;
            }

            const dataArray = getFrequencyData();
            const peak = dataArray ? dataArray.reduce((max, value) => Math.max(max, value), 0) : 0;
            if (!isPlaying || peak < 2) {
                drawIdleOrStreamVisualizer(isPlaying ? 'LISTENING' : 'PAUSED');
                return;
            }

            const sideSamples = getMirroredSideSamples(dataArray, 32);
            const orderedLayers = visualizerLayers
                .map((layer, index) => normalizeVisualizerLayer(layer, index + 1))
                .filter(layer => !layer.hidden)
                .sort((a, b) => (parseInt(a.layer, 10) || 1) - (parseInt(b.layer, 10) || 1));

            orderedLayers.forEach(layer => {
                canvasCtx.save();
                applyLayerCanvasTransform(layer);
                canvasCtx.globalCompositeOperation = layer.blend || 'source-over';
                activeVisualLayerForDraw = layer;
                drawLayerByStyle(layer.style || 'bars', sideSamples, getLayerColors(layer), layer);
                activeVisualLayerForDraw = null;
                canvasCtx.restore();
            });

            canvasCtx.globalCompositeOperation = 'source-over';
            canvasCtx.shadowBlur = 0;
            activeVisualLayerForDraw = null;
        }

        startVisualizer();
        // Settings changes must redraw a paused visualiser once without a perpetual loop.
        visualizerLayerList?.addEventListener('input', startVisualizer);
        visualizerLayerList?.addEventListener('change', startVisualizer);
        visualizerPresetSelect?.addEventListener('change', startVisualizer);

        // --- 8B. SETTINGS, LAYOUT MODE, FULLSCREEN, AND CURRENT-TRACK MARQUEE ---
        function wakeLockWanted(){
            return keepScreenAwake && document.visibilityState==='visible' && !!currentFile && !!activeAudio && !activeAudio.paused && !activeAudio.ended;
        }
        function refreshWakeStatus(){
            const input=document.getElementById('onda-keep-screen-awake'),status=document.getElementById('onda-wake-status');
            if(input)input.checked=keepScreenAwake;
            if(status)status.textContent=!keepScreenAwake?'Off — phone can lock normally.':
                !navigator.wakeLock?.request?'Not supported by this browser.':
                screenWakeLock&&!screenWakeLock.released?'Active — screen kept awake.':
                screenWakePending?'Requesting screen wake lock…':
                screenWakeError||'On — activates while playing with Onda visible.';
        }
        async function syncScreenWakeLock(){
            if(!wakeLockWanted()){
                const lock=screenWakeLock;screenWakeLock=null;screenWakeError='';
                if(lock&&!lock.released)try{await lock.release();tracePlayback('wake-lock-released');}catch(_){}
                refreshWakeStatus();return;
            }
            if(!navigator.wakeLock?.request||screenWakePending||(screenWakeLock&&!screenWakeLock.released)){refreshWakeStatus();return;}
            screenWakePending=true;screenWakeError='';refreshWakeStatus();
            try{
                const lock=await navigator.wakeLock.request('screen');
                if(!wakeLockWanted()){await lock.release();return;}
                screenWakeLock=lock;tracePlayback('wake-lock-acquired');
                lock.addEventListener('release',()=>{if(screenWakeLock===lock){screenWakeLock=null;tracePlayback('wake-lock-released');refreshWakeStatus();}},{once:true});
            }catch(_){screenWakeError='Screen wake lock unavailable; playback is unaffected.';}
            finally{screenWakePending=false;refreshWakeStatus();}
        }
        function setScreenWakePreference(enabled){
            keepScreenAwake=Boolean(enabled);
            try{localStorage.setItem(SCREEN_WAKE_KEY,keepScreenAwake?'1':'0');}catch(_){}
            refreshWakeStatus();syncScreenWakeLock();
        }
        function refreshPlaybackEngineChoice(resetSelection = false) {
            const select=document.getElementById('onda-background-mode'),status=document.getElementById('onda-background-mode-status'),button=document.getElementById('onda-apply-background-mode');
            if (select && resetSelection) select.value=readPlaybackEnginePreference();
            const selected=select?.value || readPlaybackEnginePreference();
            const needsSwitch=selected!==initialPlaybackEngine || selected!==readPlaybackEnginePreference();
            if (button) { button.disabled=playbackEngineSwitchPending; button.textContent=playbackEngineSwitchPending?'Switching…':playbackEngineSwitchConfirmed?'✓ Engine switched successfully':'Save & switch engine'; button.classList.toggle('onda-engine-confirmed',playbackEngineSwitchConfirmed); }
            if (select) select.disabled=playbackEngineSwitchPending;
            if (status) status.textContent=(nativeLocalPlayback?'Active: native audio.':'Active: full visualiser engine.')+' '+(playbackEngineSwitchMessage || (needsSwitch?'Press Save & switch engine to apply.':'Selected engine is already active.'));
        }
        async function applyPlaybackEngineChoice() {
            if (playbackEngineSwitchPending) return;
            const selected=document.getElementById('onda-background-mode')?.value;
            if (!['auto','native','visual'].includes(selected)) return;
            if (selected===initialPlaybackEngine && selected===readPlaybackEnginePreference()) {
                playbackEngineSwitchConfirmed=true;
                playbackEngineSwitchMessage='✓ This engine is already active.';
                refreshPlaybackEngineChoice();
                return;
            }
            if (libraryRestorePending) {
                playbackEngineSwitchMessage='Library is still loading. Tap again when it is ready.';
                refreshPlaybackEngineChoice();
                return;
            }
            playbackEngineSwitchPending=true;
            playbackEngineSwitchConfirmed=false;
            playbackEngineSwitchMessage='Switching engine…';
            refreshPlaybackEngineChoice();
            try {
                // Do not generate a new catalogue save just to change a device preference.
                // A dirty catalogue is already synchronously autosaved locally. Only wait
                // for its existing IDB mirror if no durable local copy can be verified.
                if (libraryRevision!==mirroredLibraryRevision) {
                    const localSaved=lastLibraryPayloadText && [LIBRARY_AUTOSAVE_KEY,LIBRARY_AUTOSAVE_BACKUP_KEY,LIBRARY_LAST_GOOD_KEY].some(key=>{
                        try { return localStorage.getItem(key)===lastLibraryPayloadText; } catch (_) { return false; }
                    });
                    if (!localSaved) {
                        playbackEngineSwitchMessage='Finishing existing library save before switching…';
                        refreshPlaybackEngineChoice();
                        let timeout;
                        try {
                            const saved=await Promise.race([flushActiveLibraryState('pagehide-flush'),new Promise(resolve=>{timeout=setTimeout(()=>resolve(false),5000);})]);
                            if (saved!==true) throw new Error('Existing library save could not be verified. No restart performed.');
                        } finally { clearTimeout(timeout); }
                    }
                }
                localStorage.setItem(PLAYBACK_ENGINE_KEY,selected);
                if (localStorage.getItem(PLAYBACK_ENGINE_KEY)!==selected) throw new Error('Engine preference could not be saved.');
                window.OndaQuickPlay?.stopForMainPlayback?.();
                pauseAudio();
                checkpointPlaybackPosition(true);
                checkpointPlaybackQueue();
                try { sessionStorage.setItem(ENGINE_SWITCH_RECEIPT_KEY,JSON.stringify({mode:selected,at:Date.now()})); } catch (_) {}
                playbackEngineSwitchMessage='Saved. Restarting Onda…';
                refreshPlaybackEngineChoice();
                // Recreate the media element and graph once, without autoplay.
                window.location.reload();
            } catch (error) {
                console.warn('Could not apply playback engine:',error);
                playbackEngineSwitchPending=false;
                playbackEngineSwitchConfirmed=false;
                playbackEngineSwitchMessage=error?.message || 'Could not switch engine. Please try again.';
                refreshPlaybackEngineChoice();
                showToast(playbackEngineSwitchMessage);
            }
        }
        function refreshPlaybackEngineSetting(resetSelection = false){
            refreshPlaybackEngineChoice(resetSelection);
            const build=document.getElementById('onda-playback-build-status');
            if (build) {
                build.textContent = 'Page '+ONDA_VERSION+' / '+ONDA_BUILD_ID+' · '+(navigator.serviceWorker?.controller?'worker controlled':'no controlling worker');
                navigator.serviceWorker?.getRegistration?.().then(async reg => {
                    if (!reg) return;
                    const worker = navigator.serviceWorker.controller;
                    let workerBuild = 'unreported';
                    if (worker && typeof MessageChannel === 'function') workerBuild = await new Promise(resolve => {
                        const channel = new MessageChannel();
                        const timer = setTimeout(()=>{channel.port1.close();resolve('unreported');},800);
                        channel.port1.onmessage = event => {clearTimeout(timer);channel.port1.close();resolve(event.data?.build || 'unreported');};
                        worker.postMessage({type:'ONDA_BUILD_STATUS'},[channel.port2]);
                    });
                    const shellCaches = typeof caches !== 'undefined' ? (await caches.keys().catch(()=>[])).filter(name=>/^onda-(?:static|staged)-shell-v\d+\.\d+(?:\.\d+)?$/.test(name)) : [];
                    playbackBuildStatus = {...playbackBuildStatus, shellCaches, worker:/^v\d+\.\d+(?:\.\d+)?(?: \/ uat-\d{8}-r\d+)?$/.test(workerBuild)?workerBuild:'unreported', pending:reg.waiting?'waiting':reg.installing?'installing':'none'};
                    build.textContent = 'Page '+ONDA_VERSION+' / '+ONDA_BUILD_ID+' · worker '+playbackBuildStatus.worker+' · '+playbackBuildStatus.pending;
                }).catch(()=>{});
            }
        }
        function setSettingsTab(tab = 'audio') {
            const tabs = Array.from(document.querySelectorAll('.settings-tab-btn[data-settings-tab]'));
            const cards = Array.from(document.querySelectorAll('.settings-card[data-settings-card]'));
            const knownTab = tabs.some(button => button.dataset.settingsTab === tab) ? tab : 'audio';

            tabs.forEach(button => {
                const active = button.dataset.settingsTab === knownTab;
                button.classList.toggle('active', active);
                button.setAttribute('aria-selected', String(active));
            });

            cards.forEach(card => {
                const active = card.dataset.settingsCard === knownTab;
                card.classList.toggle('active', active);
                card.hidden = !active;
                card.style.display = active
                    ? (card.classList.contains('control-row') ? 'flex' : 'block')
                    : 'none';
            });

            if (knownTab === 'storage') updateSettingsHealthPanel();
        }

        function isNaturallyMobile() {
            return mobileLayoutQuery.matches;
        }

        function applySavedLayoutMode() {
            const desktopForced = localStorage.getItem(DESKTOP_MODE_KEY) === '1';
            const mobileActive = !desktopForced && isNaturallyMobile();
            document.body.classList.toggle('onda-force-desktop-mode', desktopForced);
            document.body.classList.toggle('onda-force-mobile-mode', mobileActive);

            const button = document.getElementById('btn-toggle-layout-mode');
            if (button) {
                button.classList.toggle('active', desktopForced);
                button.textContent = desktopForced ? '💻' : '📱';
                button.title = desktopForced
                    ? 'Desktop layout forced. Tap for normal responsive layout.'
                    : 'Responsive layout active. Tap to force desktop layout.';
            }
            scheduleMobileMarqueeRefresh();
        }

        function toggleDesktopMode() {
            const next = !document.body.classList.contains('onda-force-desktop-mode');
            localStorage.setItem(DESKTOP_MODE_KEY, next ? '1' : '0');
            applySavedLayoutMode();
            showToast(next ? 'Desktop layout mode on.' : 'Responsive layout restored.');
        }

        async function toggleFullscreenMode() {
            try {
                if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
                else await document.exitFullscreen();
            } catch (error) {
                showToast('Fullscreen was blocked by this browser.');
            }
            updateFullscreenButton();
        }

        function updateFullscreenButton() {
            const enabled = Boolean(document.fullscreenElement);
            document.body.classList.toggle('onda-app-fullscreen', enabled);
            const button = document.getElementById('btn-toggle-fullscreen');
            if (button) {
                button.classList.toggle('active', enabled);
                button.textContent = enabled ? '↙' : '⛶';
                button.title = enabled ? 'Exit fullscreen' : 'Enter fullscreen';
            }
        }

        function bindOnceElement(element, eventName, handler, bindingName) {
            if (!element || element.dataset[bindingName] === '1') return;
            element.addEventListener(eventName, handler);
            element.dataset[bindingName] = '1';
        }

        function initLayoutControls() {
            const transport = document.getElementById('start-controls-pill');
            if (transport) transport.classList.add('onda-transport-pill');

            bindOnceElement(document.getElementById('btn-toggle-layout-mode'), 'click', toggleDesktopMode, 'ondaLayoutBound');
            bindOnceElement(document.getElementById('btn-toggle-fullscreen'), 'click', toggleFullscreenMode, 'ondaFullscreenBound');

            applySavedLayoutMode();
            updateFullscreenButton();
        }

        function clearMobileMarqueeState(element, { keepMobileClass = false } = {}) {
            if (!element) return;
            const track = element.querySelector(':scope > .onda-marquee-track');
            const sourceText = element.dataset.ondaMarqueeText || (track?.querySelector(':scope > .onda-marquee-segment:not([data-marquee-copy])')?.textContent || element.textContent || '').trim();
            if (track && sourceText) element.textContent = sourceText;
            element.classList.remove('is-marquee-overflowing');
            if (!keepMobileClass) element.classList.remove('onda-mobile-marquee');
            element.style.removeProperty('--onda-marquee-distance');
            element.style.removeProperty('--onda-marquee-duration');
            element.style.removeProperty('--onda-marquee-gap');
            delete element.dataset.ondaMarqueeSignature;
        }

        function prepareMobileMarqueeText(element) {
            if (!element) return;

            let track = element.querySelector(':scope > .onda-marquee-track');
            let sourceText = element.dataset.ondaMarqueeText || '';
            if (!sourceText) {
                sourceText = (track?.querySelector(':scope > .onda-marquee-segment:not([data-marquee-copy])')?.textContent || element.textContent || '').trim();
            }
            if (!sourceText) return;

            element.dataset.ondaMarqueeText = sourceText;
            const mobileMode = isMobileLayoutMode();
            element.classList.toggle('onda-mobile-marquee', mobileMode);

            if (!mobileMode) {
                clearMobileMarqueeState(element);
                return;
            }

            if (reducedMotionQuery.matches || element.clientWidth <= 0) {
                clearMobileMarqueeState(element, { keepMobileClass: true });
                element.classList.add('onda-mobile-marquee');
                element.dataset.ondaMarqueeText = sourceText;
                return;
            }

            if (!track) {
                track = document.createElement('span');
                track.className = 'onda-marquee-track';
                const firstSegment = document.createElement('span');
                firstSegment.className = 'onda-marquee-segment';
                firstSegment.textContent = sourceText;
                track.appendChild(firstSegment);
                element.replaceChildren(track);
            }

            let firstSegment = track.querySelector(':scope > .onda-marquee-segment:not([data-marquee-copy])');
            if (!firstSegment) {
                firstSegment = document.createElement('span');
                firstSegment.className = 'onda-marquee-segment';
                track.prepend(firstSegment);
            }
            if (firstSegment.textContent !== sourceText) firstSegment.textContent = sourceText;

            const contentWidth = Math.ceil(firstSegment.getBoundingClientRect().width || firstSegment.scrollWidth || 0);
            const availableWidth = Math.floor(element.clientWidth);
            let gap = track.querySelector(':scope > .onda-marquee-gap');
            let copy = track.querySelector(':scope > .onda-marquee-segment[data-marquee-copy]');

            if (contentWidth <= availableWidth + 2) {
                if (gap) gap.remove();
                if (copy) copy.remove();
                element.classList.remove('is-marquee-overflowing');
                element.style.removeProperty('--onda-marquee-distance');
                element.style.removeProperty('--onda-marquee-duration');
                element.style.setProperty('--onda-marquee-gap', `${MOBILE_MARQUEE_GAP_PX}px`);
                element.dataset.ondaMarqueeSignature = `static:${sourceText}:${availableWidth}:${contentWidth}`;
                return;
            }

            if (!gap) {
                gap = document.createElement('span');
                gap.className = 'onda-marquee-gap';
                gap.setAttribute('aria-hidden', 'true');
                track.appendChild(gap);
            }
            if (!copy) {
                copy = document.createElement('span');
                copy.className = 'onda-marquee-segment';
                copy.dataset.marqueeCopy = 'true';
                copy.setAttribute('aria-hidden', 'true');
                track.appendChild(copy);
            }
            if (copy.textContent !== sourceText) copy.textContent = sourceText;

            const characterCount = Math.max(1, Array.from(sourceText).length);
            const durationSeconds = Math.max(4, (characterCount + 6) / 3);
            const marqueeDistance = contentWidth + MOBILE_MARQUEE_GAP_PX;
            const signature = `scroll:${sourceText}:${availableWidth}:${contentWidth}:${marqueeDistance}:${durationSeconds.toFixed(2)}`;

            if (element.dataset.ondaMarqueeSignature === signature && element.classList.contains('is-marquee-overflowing')) {
                return;
            }

            element.style.setProperty('--onda-marquee-gap', `${MOBILE_MARQUEE_GAP_PX}px`);
            element.style.setProperty('--onda-marquee-distance', `${marqueeDistance}px`);
            element.style.setProperty('--onda-marquee-duration', `${durationSeconds.toFixed(2)}s`);
            element.dataset.ondaMarqueeSignature = signature;
            element.classList.add('is-marquee-overflowing');
        }

        function refreshMobileMarquees() {
            document.querySelectorAll(MOBILE_MARQUEE_SELECTOR).forEach(prepareMobileMarqueeText);
        }

        function scheduleMobileMarqueeRefresh() {
            if (marqueeFrame) cancelAnimationFrame(marqueeFrame);
            marqueeFrame = requestAnimationFrame(() => {
                marqueeFrame = 0;
                refreshMobileMarquees();
            });
        }

        function installMobileMarqueeObserver() {
            const marqueeRoots = [
                '#history-list',
                '#history-card-grid',
                '#db-library-results',
                '#db-recent-list',
                '#playlist-detail-panel',
                '#playlist-edit-track-list',
                '#now-playing-playlist-panel'
            ].map(selector => document.querySelector(selector)).filter(Boolean);

            const observer = new MutationObserver((mutations) => {
                const hasRelevantMutation = mutations.some((mutation) => {
                    const target = mutation.target?.nodeType === 1 ? mutation.target : mutation.target?.parentElement;
                    return target && !target.closest('.onda-mobile-marquee');
                });
                if (hasRelevantMutation) scheduleMobileMarqueeRefresh();
            });

            marqueeRoots.forEach(root => observer.observe(root, { childList: true, subtree: true }));

            window.addEventListener('resize', () => {
                window.clearTimeout(marqueeResizeTimer);
                marqueeResizeTimer = window.setTimeout(scheduleMobileMarqueeRefresh, 120);
            });
            window.visualViewport?.addEventListener('resize', () => {
            if (libraryDrawer?.classList.contains('drawer-open') && isMobileLayoutMode()) syncMobileLibraryDrawerBounds();
        });
        window.visualViewport?.addEventListener('scroll', () => {
            if (libraryDrawer?.classList.contains('drawer-open') && isMobileLayoutMode()) syncMobileLibraryDrawerBounds();
        });
        window.addEventListener('orientationchange', () => {
                window.setTimeout(scheduleMobileMarqueeRefresh, 180);
            });
            if (typeof reducedMotionQuery.addEventListener === 'function') {
                reducedMotionQuery.addEventListener('change', scheduleMobileMarqueeRefresh);
            }
            if (document.fonts?.ready) document.fonts.ready.then(scheduleMobileMarqueeRefresh).catch(() => {});
            scheduleMobileMarqueeRefresh();
        }

        function announceOndaVersion() {
            window.ONDA_VERSION = ONDA_VERSION;
            document.documentElement.dataset.ondaVersion = ONDA_VERSION;
            console.info(`Onda ${ONDA_VERSION} loaded`);
            window.setTimeout(() => showToast(`Onda ${ONDA_VERSION} loaded`), 260);
        }

        // Workspace mode buttons are bound here as the canonical mobile/desktop tab controls.
        // This keeps mobile tab switching reliable even when labels are visually hidden
        // and prevents the active viewport from stealing tap focus.
        function bindWorkspaceModeButtons() {
            document.querySelectorAll('.mode-tab-btn[id^="tab-btn-"]').forEach((btn) => {
                if (btn.dataset.ondaBoundWorkspaceTab === '1') return;
                btn.dataset.ondaBoundWorkspaceTab = '1';
                btn.type = 'button';
                const tabId = btn.dataset.workspaceTab || ('tab-' + btn.id.replace(/^tab-btn-/, ''));
                let lastPointerActivation = 0;
                const activate = (event) => {
                    if (tabId !== 'tab-queue' && !document.getElementById(tabId)) return;
                    event.preventDefault();
                    event.stopPropagation();
                    lastPointerActivation = Date.now();
                    switchWorkspaceTab(tabId);
                };
                btn.addEventListener('pointerup', activate, { capture: true, passive: false });
                btn.addEventListener('click', (event) => {
                    if (Date.now() - lastPointerActivation < 500) {
                        event.preventDefault();
                        event.stopPropagation();
                        return;
                    }
                    activate(event);
                }, true);
            });
        }
        bindWorkspaceModeButtons();

        document.querySelectorAll('.settings-tab-btn[data-settings-tab]').forEach(button => {
            bindOnceElement(button, 'click', () => setSettingsTab(button.dataset.settingsTab || 'audio'), 'ondaSettingsTabBound');
        });
        initLayoutControls();
        setSettingsTab(document.querySelector('.settings-tab-btn.active')?.dataset.settingsTab || 'audio');
        installMobileMarqueeObserver();
        updateNowPlayingPlaylistPanel(); // Show empty/up-next queue on Current at startup.
        announceOndaVersion();
        refreshWakeStatus();
        safeBind('onda-keep-screen-awake','change',event=>setScreenWakePreference(event.target.checked));
        safeBind('btn-clear-upcoming','click',()=>clearActiveQueue(true));
        safeBind('btn-clear-all-queue','click',()=>clearActiveQueue(false));
        [localAudio,streamAudio,window.OndaMidi?.audio].forEach(audio=>{if(typeof audio?.addEventListener!=='function')return;for(const event of ['playing','play','pause','ended','error'])audio.addEventListener(event,()=>syncScreenWakeLock());});
        window.addEventListener('pageshow',()=>syncScreenWakeLock());
        window.addEventListener('pagehide',()=>{const lock=screenWakeLock;screenWakeLock=null;if(lock&&!lock.released)lock.release().catch(()=>{});});
        document.documentElement.dataset.ondaPlaybackEngine=nativeLocalPlayback?'native':'visual';
        refreshPlaybackEngineSetting();
        document.addEventListener('click', (e) => { document.querySelectorAll('.library-action-group[open]').forEach(menu => { if (!menu.contains(e.target)) menu.removeAttribute('open'); }); }, true);

        document.addEventListener('click',event=>{
            const button=event.target.closest?.('.btn-onda-track-more,[data-onda-action="info"]');
            if(!button)return;
            const row=button.closest('[data-track-id],[data-history-track-id]');
            const id=button.dataset.trackId||row?.dataset.trackId||row?.dataset.historyTrackId;
            if(!id||!virtualLibrary[id])return;
            event.preventDefault();event.stopImmediatePropagation();
            if(button.classList.contains('btn-onda-track-more'))openTrackActions(id);else showSharedTrackInfo(id);
        },true);
        document.addEventListener('fullscreenchange', updateFullscreenButton);
        if (typeof mobileLayoutQuery.addEventListener === 'function') {
            mobileLayoutQuery.addEventListener('change', applySavedLayoutMode);
        } else if (typeof mobileLayoutQuery.addListener === 'function') {
            mobileLayoutQuery.addListener(applySavedLayoutMode);
        }

        // Quick Play's only bridge into the permanent player. It can pause
        // existing playback or hand off to the *unchanged* import pipeline;
        // the temporary file itself is never added to app state.
        window.OndaQuickPlayBridge = Object.freeze({
            pauseMain: () => {
                if (currentFile && activeAudio && !activeAudio.paused) { tracePlayback('app-quick-play-handoff'); pauseAudio(); }
            },
            addToLibrary: file => handleUploadedFiles([file]),
            addFilesToLibrary: files => handleUploadedFiles(files),
            notify: message => showToast(String(message || 'Quick Play unavailable.')),
            onMainPlayback: callback => {
                if (typeof callback !== 'function') return;
                [localAudio, streamAudio, window.OndaMidi?.audio].forEach(audio => {
                    audio?.addEventListener?.('play', callback);
                });
            }
        });

        window.OndaLayoutControls = {
            applySavedLayoutMode,
            toggleDesktopMode,
            toggleFullscreenMode,
            activateSettingsTab: setSettingsTab
        };

        window.addEventListener('resize', () => {
            saveLocalUiStateCheckpoint('screen-resize');
            if (libraryDrawer?.classList.contains('drawer-open')) syncMobileLibraryDrawerBounds();
        });
        window.addEventListener('orientationchange', () => {
            saveLocalUiStateCheckpoint('screen-orientation-change');
            setTimeout(() => {
                if (libraryDrawer?.classList.contains('drawer-open')) syncMobileLibraryDrawerBounds();
                saveLocalUiStateCheckpoint('screen-orientation-change-settled');
            }, 180);
        });
        window.addEventListener('pagehide', () => {
            checkpointPlaybackPosition(true);
            if (!libraryRestorePending && currentFile) checkpointPlaybackQueue();
            saveLocalUiStateCheckpoint('pagehide');
            flushActiveLibraryState('pagehide-flush');
        });
        window.addEventListener('beforeunload', () => {
            checkpointPlaybackPosition(true);
            if (!libraryRestorePending && currentFile) checkpointPlaybackQueue();
            saveLocalUiStateCheckpoint('beforeunload');
            flushActiveLibraryState('beforeunload-flush');
        });
        document.addEventListener('visibilitychange', () => {
            syncScreenWakeLock();
            if (document.visibilityState === 'hidden') {
                checkpointPlaybackPosition(true);
                if (!libraryRestorePending && currentFile) checkpointPlaybackQueue();
                stopVisualizerFrames(); // Audio and lock-screen controls continue.
                window.OndaMediaSession?.refresh?.();
                saveLocalUiStateCheckpoint('visibility-hidden');
                flushActiveLibraryState('visibility-hidden-flush');
            } else {
                startVisualizer();
            }
        });
        finishOndaCoreInit?.({ trackCount: Object.keys(virtualLibrary).length });
