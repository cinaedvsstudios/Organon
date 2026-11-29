# Onda — playback regression investigation and UAT resolution plan
Date: 2026-11-29 | Status: OPEN | Source baseline: v3.55 (4ee0a38af40a7f564c90a261bec7150bf2eef17d)
Owner: Onda development. No production fixes are implied by this document.

## Evidence and scope
Android Pixel 7 / Chrome, user reports 27–29 November: local music stops 3–4 seconds after locking or switching apps, resumes automatically when Chrome returns. Screenshot 29 Nov 10:49 Berlin confirms Chrome media card initially shows track title, artwork, pause, seek, previous/next and Bluetooth TWS output; user reports card disappears when audio stops. Thus initial Media Session registration works; disappearance may be consequence, not cause. Shuffle and repeat reset on reopening; primary Play does nothing until manual track selection. Offline dependency suspected by user, not established. Do not require battery setting changes, clearing site data, or keeping screen on. Preserve library, playlists, cached blobs, handles and user settings.

## Source audit and historical comparison
Paths below relative to tools/Onda; line numbers refer to v3.55.
- v3.53 b96eddf77ca5569548c84d7e33a739b099225e66: app-core.js lacks nativeLocalPlayback switch; visibility handler already exists (7434); restoreLastPlayedTrack exists (4490).
- v3.54 fb92d317ee2ec371be46cd9eae69a6cb13efb18f (26 Nov 05:42 Berlin): introduced native mobile background playback. Compared historical app-core.js: native detection line 7, engine guard 3356, native volume 4028, play guard 4558, visualizer gating 6374. This is a relevant change, not proof of regression.
- v3.55 4ee0a38af40a7f564c90a261bec7150bf2eef17d (05:50): adds optional screen wake lock and clear queue. Clear queue removes last-played keys (4212). Wake lock lifecycle now called on visibility changes (7597). Compare v3.54 without wake lock against v3.55.
- index.html 786–797 references v3.55 assets and registers onda-sw.js. Actual deployed and cached version on user's device unverified.
- app-core.js 4–20: saved engine preference auto/native/visual; Android auto selects native, but explicit visual preference overrides it. Hidden DOM audio elements. 3355–3388 and 4030–4041: native branch bypasses createMediaElementSource; visual branch permanently routes element through AudioContext. Do not assume native branch active on device.
- app-core.js 6426–6437: stopping visualizer cancels animation only, not audio. 7596–7606: hidden event stops frames, refreshes Media Session, checkpoints and flushes library; visible restarts frames. No explicit pause in this handler.
- app-core.js 298–322 and 3064–3068: hidden checkpoint takes full-save path; flush serializes payload, writes storage and IndexedDB. Potential unnecessary main-thread work, not confirmed audio cause.
- media-session.js 68–108: metadata and position sync, playback state based on audio.paused; 114–130 binds events; 245–252 refreshes on visibility, attempts AudioContext resume without checking visible, and polls every second. Review inactive audio events and duplicate refreshes; no evidence initial registration is broken.
- onda-sw.js 48–90: stages shell, skips waiting only on first install, claims on activation; 94–128 fetch handling. Existing design intends not to replace active playback; verify lifecycle, do not disable offline cache. Local blob URLs in app-core.js 4033 should not require network.
- quick-play.js is temporary file audition, not startup resume; pagehide stops preview (200–202). Distinguish preview from main player in diagnostics.

## P0 UAT-PLAY-001: background playback and disappearing media card
Root cause OPEN. Candidate hypotheses: visual engine persisted or stale shell; Chromium/Android suspension of native or WebAudio path; lifecycle side effects; audio source/session switching; OS battery/audio focus. Do not claim a fix from desktop tests.
1. Verify deployed HTML and asset versions, SW active/waiting/cache version, and actual engine in a small visible diagnostics panel. Never clear user data. Compare v3.53/54/55 in isolated test pages with synthetic audio, not production database.
2. Build minimal same-origin HTML audio test with user-initiated play of local File/blob and optional Media Session metadata. Compare plain audio, hidden DOM audio, WebAudio-routed audio, then add Onda lifecycle handlers one at a time. Test screen lock and app switch separately, Bluetooth and speaker, online and airplane mode. Record Chrome/Android version, engine and elapsed time. If minimal native fails, investigate browser/OS audio focus and battery policies; do not promise web code can override OS.
3. Add opt-in bounded event ring buffer (e.g. 200 entries), persist small snapshots on events, no constant disk polling. Capture timestamps, visibility/pagehide/pageshow/freeze/resume, audio play/playing/pause/waiting/stalled/suspend/ended/error, paused/currentTime/readyState/networkState, source type (not URL), engine, AudioContext statechange, Media Session playbackState, wake lock state, SW controllerchange. Export locally; no track names, paths, files or telemetry. Compare elapsed wall time and media time after return; frozen JS may not log during suspension. Record media card externally during UAT.
4. Conditional fixes based on evidence: keep native audio as mobile default, expose active engine, use separate audio element if switching from WebAudio (disconnecting nodes does not restore direct output). Never suspend or recreate active native audio on visibility. Restrict AudioContext resume to visible and visual-engine cases; keep event-driven Media Session sync tied to active element, guard stale events, remove/reduce polling only after testing. Do not force playbackState playing when audio is paused. Wake lock optional and independent of playback, no keep-awake workaround. Replace hidden full-library checkpoint with small session checkpoint and dirty-only coalesced library flush, retaining durable saves on actual edits. Test each change separately.
5. For track transitions, retain native element where possible; only investigate preloading a second element if transition gaps are reproduced. Do not use silent audio, fake media state or background timer hacks.
Acceptance: 30 minutes locked, 30 minutes other apps, five consecutive tracks including transitions, media card stays available and controls work, Bluetooth controls work, no unexpected restart on unlock, same tests offline. Record pass/fail on physical Android, not just desktop emulation.

## P1 UAT-PLAY-002: shuffle/repeat persistence (confirmed code defect)
app-core.js 81–83 initializes all flags false; setters 3454–3472 do not persist. Proposed single versioned localStorage key ondaPlaybackModesV1 with JSON {shuffle:boolean, repeat:"off"|"one"|"all"}. Read defensively before initial button sync (6274); validate values and default safely. Assign flags directly on hydration, not through toggle setter (which toggles current mode off). Save immediately from both setters, including playlist shuffle actions. Rebuild shuffle queue once restored queue is ready; preserve upcoming order if session snapshot contains valid IDs. Catch storage errors without breaking playback. Test all three repeat modes, shuffle on/off, playlist shuffle, reload, browser close/reopen, offline, malformed storage and empty queue.

## P1 UAT-PLAY-003: startup Play (confirmed missing fallback)
app-core.js 4578–4594 saves last track ID and optional playlist but restore only checks ID and calls addTrackToQueueFromLibrary; 4640–4645 ignores false result. No fallback in this path. 4597–4598 playAudio returns if no currentFile. A missing blob can also fail at 4021–4028. Actual failing branch on device not yet known.
Proposed implementation: versioned lightweight session snapshot with track ID, queue IDs, playlist identity, position, shuffle upcoming IDs; checkpoint on track change, pause, seek, throttled timeupdate and hide. Clear stale playlist identity when not applicable; respect explicit clear queue and never resurrect it. Await library hydration or expose loading state before accepting Play; avoid double loads with existing trackLoadRequestId. Resolve saved track and cached blob/authorized handle, reconstruct queue, load without autoplay, seek after metadata and clamp position. On explicit Play, resume saved track; if unavailable choose playable cached track from saved queue or library (respect shuffle), skip missing entries with bounded attempts, show actionable message if none. Avoid streams as offline fallback. Keep temporary Quick Play separate. Handle browser user activation: preload source before tap where possible, call play synchronously in gesture when ready, surface retry if rejected; never autoplay on open. Refactor loadTrack to accept explicit autoplay/position options and preserve existing manual selection behavior. Verify previous session, missing ID, missing blob, empty library, cleared queue, deleted playlist, rapid taps, slow IndexedDB, airplane mode and native media Play action. No duplicate queue entries or data loss.

## P1 UAT-PLAY-004: offline and release integrity
Check live deployment against source, SW staged update and old shell consistency, cached local blob playback without network, cold restart offline, session restore and five transitions. Test update while playing, failed install and next restart. Do not force skipWaiting during playback or delete IndexedDB. Keep old shell until safe activation. Bump all asset versions together only after tests. Confirm actual served build and active cached build separately.

## Research references / interpretation
MDN Media Session API https://developer.mozilla.org/en-US/docs/Web/API/Media_Session_API ; HTMLMediaElement.play https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/play ; Chrome page lifecycle https://developer.chrome.com/docs/web-platform/page-lifecycle-api ; MDN AudioContext state https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/state . These are technical reference links for implementation; this document does not assert a verified Chromium bug ID or that community battery workarounds fix Onda. Earlier discussion reported similar community symptoms; reproduce before attribution.

## Execution and progress log
- [x] Record user symptoms and screenshot evidence.
- [x] Inspect current core, media-session, quick-play, HTML and SW relevant sections.
- [x] Compare targeted historical core sections v3.53/54/55.
- [ ] Verify deployed/cached versions and inspect full historical diffs and lifecycle call graph. **Partial:** repository compare statistics and main/preview source call-site audit complete; device/cache and historical runtime comparison open.
- [ ] Build isolated reproduction and diagnostic logging; capture Android failure. **Implementation complete; physical capture open.**
- [ ] Implement and test mode persistence. **Implementation and isolated mode/queue tests passed; actual browser reopen/offline acceptance open.**
- [ ] Implement and test startup resume/fallback. **Implementation and isolated startup/source tests passed; browser acceptance open.**
- [ ] Apply evidence-based background fix; validate physical Android. **Candidate architecture implemented; causal evidence and independent physical A/B validation open.**
- [ ] Verify offline/update regression suite and data preservation. **Source allowlist and manifest tests passed; actual Chromium cold restart/staged update and Android open.**
- [ ] Release, verify deployed build, record commit and UAT results.
Next task (supersedes initial entry): execute existing Chromium CI and isolated fixture, verify served/cached candidate and capture the physical Android mid-track failure; no release approval until acceptance passes. Update this document after each task with commit, evidence, test result, remaining blocker and next action. No new unrelated features until P0 passes.

## Investigation addendum — 29 November, second pass
### Historical Media Session regression candidates
Direct file retrieval confirms identical media-session.js blob 79579a35b141c4fc047b53e09ecdd7398ee8da2e at 6cba17beb88de2b290e520922600ad9d42ee0e39 (real Chromium test commit), 03aaa961ea05ef50258ecd66c034abc4b21fc373 (v3.43), and 469ba00b9e141178730279e71b518fb96071ae6c (v3.45). v3.55 blob 40afb784a0576a9286b33f01ae13158c01911abe differs. Current lines 68–71 clear metadata/position if currentFile cannot resolve in virtualLibrary, whereas earlier version did not contain that clearing statement. Current 245–248 attempts resume on either visibility transition, whereas earlier implementation resumed suspended context on return. Current 114–128 already guards stale audio events by comparing active element, so do not claim missing stale-event guard. Preserve that guard. Metadata resolution currently depends on mutable library state; use stable playback metadata snapshot tied to active source generation, clear only on explicit unload/terminal session as appropriate, not transient lookup failure. Metadata removal alone is not proof of OS media session destruction. Test separately from resume guard. Polling existed in earlier versions so is not a newly introduced regression.
### Chromium implementation evidence
- https://chromium.googlesource.com/chromium/src/+/HEAD/third_party/blink/renderer/platform/media/web_media_player_impl.cc : ShouldPausePlaybackWhenHidden allows audible audio-only media in background; background auto-suspension logic principally targets paused players; delegate state depends on data availability, errors and suspension. Capture muted, volume, audio-only codec/container, readyState, error, source generation and paused state in diagnostic traces. HEAD may differ from installed version; not proof of actual device branch.
- https://chromium.googlesource.com/chromium/src/+/HEAD/services/media_session/controlling_media_playback.md : active session depends on browser audio focus and controllability; metadata and JS playbackState are not an OS wake lock. Test other audio app interruptions separately from plain screen lock.
- https://issuetracker.google.com/issues/406162248 comment 8 (16 Sep 2025): Google tester verified sample audio continued on Pixel 7 with screen locked, while microphone capture stopped. This is WebRTC capture bug, not an Onda playback bug; do not apply capture workarounds.
- https://issues.chromium.org/issues/41132724 : obsolete historical MSE buffering/timer issue, not direct match for local blob playback. Avoid conflating MSE or WebRTC with Onda local HTML audio.
### Controlled rollback and isolation
Use separate test origin/path and synthetic media, never downgrade production storage or replace current user's library. Test v3.53 visual baseline, v3.54 automatic native, v3.55 native, and v3.55 with only historical visibility resume guard restored; independently test retaining stable metadata during transient lookup. Compare exact engine/source and actual media time before/after 10 seconds hidden. If only visual fails, prioritize native and leave desktop visual mode. If native minimal works but full app fails, bisect application lifecycle and storage work. If both fail, investigate browser/OS with reproducible case. If audio continues but card vanishes, isolate Media Session separately. If media time advances silently, investigate output route/volume/audio focus rather than queue or buffering. If time freezes with paused=false, investigate pipeline/context suspension. If paused=true, capture pause event and instrument app pause call sites with reason codes in test build. Do not equate any single diagnostic with definitive cause.
### Existing regression infrastructure
Historical commits 6cba17b (real Chromium Media Session tests), f80ac5c (Node regression suite and scoped CI), e97a5ae (real Chromium smoke), 202e4f0 (offline cold restart) and f3ca2dc (staged offline upgrades) establish prior test infrastructure. Extend these tests rather than replace them; physical Android remains mandatory. Quick Play originated as temporary audition in v3.19 (4e7b3df), separate from primary Play restore. Verify no regressions to either feature.
### Release verification blocker
Attempted to open public GitHub Pages Onda URL; web retrieval returned an internal error. Repository source version is verified, live/cached device version remains unverified. No runtime reproduction or full historical bisect has been performed. Next: isolated reproduction fixture and bounded diagnostics, then execute Android tests; confirmed persistence/fallback fixes can be made independently. No production edits in this investigation.

## External reports and revised solution priorities — 29 November, 11:08 Berlin
### Evidence from community and browser developers
- Reddit, March 2025, Chrome audio player stops when screen sleeps: reported stuttering then stopping after 5–7 seconds and resuming when screen wakes. One user reported disabling Adaptive Battery helped; another reported it did not. Close symptom match, anecdotal, not a proven Onda fix. Search locator: https://www.reddit.com/search/?q=Chrome%20audio%20player%20stops%20when%20screen%20goes%20to%20sleep
- Reddit, 2026, Pixel 9 web music player stops on lock/app switch despite battery and background settings changes. Search locator: https://www.reddit.com/search/?q=Pixel%209%20web%20music%20player%20background%20audio
- Reddit, July 2025, Brave Android background audio glitch on YouTube/Spotify Web Player, battery optimization changes reportedly ineffective. Search locator: https://www.reddit.com/search/?q=Brave%20Android%20background%20audio%20glitch
- Mozilla Bug 2081009: https://bugzilla.mozilla.org/show_bug.cgi?id=2081009 — developer reports playback stopping shortly after automatic track transition and returning on unlock; Media Session alone did not resolve it. Investigation suggests a temporary pause can cause loss of foreground media service and Android may reject background service restart. Proposed browser-side mitigation retains service across short interruptions. Firefox-specific evidence, not proof Chrome has identical behavior.
- Brave issue 55063: https://github.com/brave/brave-browser/issues/55063 — Spotify next track starts then stops with screen locked; reported fix verified on Pixel 9a / Android 16 / Chromium 150 in July 2026. Exact patch not retrieved; do not claim its mechanism or apply it blindly to Onda.
- Stack Overflow / Howler.js reports: native HTML audio (html5 mode) still encounters background play rejection when previous object is unloaded and next source retrieved asynchronously; separate looping reports describe resumption on foreground. Search locator: https://stackoverflow.com/search?q=howler+chrome+background+audio+play . These are analogous reports, not direct reproductions. Exact Reddit and Stack Overflow thread URLs were not retained in the research transcript; search locators are provided instead of invented permalinks.
- Android official native background playback architecture: https://developer.android.com/media/media3/session/background-playback — MediaSessionService is a native app facility, not available directly to a web page. Chrome controls its own Android media service.

### Revised P0 solution and execution order
1. Establish whether failure happens mid-track without any source change, at track boundary, or both. User's reported lock/app-switch failure is mid-playback; transition reports are supporting analogies only. Capture actual deployed/cached version, engine and event trace first.
2. Prioritize uninterrupted native HTML audio with a persistent element and stable source ownership. Audit all pause(), load(), src replacement, URL revocation, Quick Play handoff and Media Session refresh paths. Do not pause/reload on hide; do not clear metadata for transient library lookup failures. Keep explicit user pause and terminal queue behavior intact. Existing native mode and persistent element are already present, so verify rather than duplicate them.
3. For automatic transitions, inspect app-core loadTrack's unconditional pauses and asynchronous blob hydration. Pre-resolve next cached blob while current track plays; use generation tokens and bounded memory (one next track), discard stale preload on queue/shuffle changes. Avoid unnecessary pause calls and avoid unloading the current source prematurely. Compare same-element source handoff against optional second-element preload only if transition failure reproduced; never introduce overlapping playback or fake audio. Handle play() rejection explicitly and log error name. Preserve offline operation and revoke object URLs only when no longer used.
4. Isolate background checkpoint/flush and Media Session visibility changes individually. Restore foreground-only AudioContext resume guard in test variant; keep native path independent. Use stable metadata snapshot and truthful playbackState. Reduce unnecessary polling and synchronous storage work only after measuring. Do not assume metadata alone keeps Android service alive.
5. Compare minimal native fixture, Onda native, Onda visual, and historical variants with screen locked mid-song and across five transitions. Include Bluetooth/speaker, app switching without competing audio, competing audio focus separately, airplane mode, and actual Chrome version. If minimal native also fails, reproduce on another browser/device and file a minimal Chromium report; battery optimization may be a diagnostic comparison only, not a required user workaround.
6. If web platform limitations remain reproducible after app-side fixes, evaluate native Android Onda using Media3 ExoPlayer + MediaSessionService, with explicit migration/data portability plan. Do not start a rewrite without user approval. No screen wake lock requirement, silent audio hacks or forced background timers.
7. Independently implement confirmed shuffle/repeat persistence and startup Play fallback as specified above. Keep release gates: physical Android mid-track and transition tests, media controls, offline restart, data preservation and staged updates.

### Progress and limitations
- [x] External symptom and browser-developer research reviewed; revised priorities recorded.
- [ ] Retrieve exact community permalinks and Brave fix patch if needed for deeper attribution.
- [ ] Implement diagnostic fixture and run controlled reproduction; root cause remains open.
No production playback changes made. External reports strengthen the continuity/audio-focus hypothesis but do not establish that Onda's mid-track failure is caused by track transitions or Android foreground service loss.

## File-by-file implementation specification — 29 November, third source pass
Baseline v3.55; line numbers will shift after edits. Use function names as anchors. These are proposed changes, not applied patches. Separate confirmed fixes from experimental P0 changes.

### A. app-core.js — confirmed persistence and startup fixes
**81–85, 3454–3472, 6270–6274:** introduce readPlaybackModes()/persistPlaybackModes(). Example:
```js
const PLAYBACK_MODES_KEY = 'ondaPlaybackModesV1';
function readPlaybackModes() {
  try {
    const p = JSON.parse(localStorage.getItem(PLAYBACK_MODES_KEY) || '{}');
    return {shuffle: p?.shuffle === true,
      repeat: ['off','one','all'].includes(p?.repeat) ? p.repeat : 'off'};
  } catch (_) { return {shuffle:false, repeat:'off'}; }
}
const savedModes = readPlaybackModes();
let isRepeatOne = savedModes.repeat === 'one';
let isRepeatAll = savedModes.repeat === 'all';
let isShuffle = savedModes.shuffle;
function persistPlaybackModes() {
  try { localStorage.setItem(PLAYBACK_MODES_KEY, JSON.stringify({
    shuffle:isShuffle, repeat:isRepeatOne?'one':isRepeatAll?'all':'off'
  })); } catch (_) { /* playback must still work */ }
}
```
Call persistPlaybackModes after mutations in both setters, before rendering. Do not call toggle setter during restore. Rebuild queue after hydration. Test malformed/null storage and mutual exclusion.

**3254–3296, 4578–4594, 4640–4655:** existing persistentLibraryReady promise is the correct readiness barrier. Primary Play currently ignores restoreLastPlayedTrack false. Make startup preparation await this promise, then resolve cached playable session candidate without autoplay. Keep Play enabled when prepared; while loading show status and coalesce repeated taps. On explicit Play use prepared source synchronously where possible. If no source, resolve bounded candidate list from restored queue then library, respect shuffle and offline availability; if none show actionable toast. Do not claim asynchronous play always retains gesture activation. Return structured outcome (ready/missing/blocked/empty) instead of silent boolean. Route Media Session play through same transport where applicable.
**1137–1154, 3927–3932, 3934–4042:** addTrackToQueueFromLibrary and switchTrack currently do not return/await loadTrack; introduce return promises and explicit options {autoplay:true, position:0}, preserving defaults for existing callers. Startup uses autoplay:false, seek after loadedmetadata, then user Play. Avoid unhandled promise rejections at existing event call sites. Do not append duplicate queue entries.
**3516–3534, 4631–4638, 4578–4587, 7588–7606:** save lightweight session position on seek/pause/track change and throttled timeupdate (e.g. 10 seconds), hide/pagehide. Save queue IDs and playlist identity on queue changes, not every tick. Use existing active library queue persistence where compatible, not conflicting duplicate authorities. Clear stale playlist key when no playlist. Restore only valid IDs; position clamp and reset on ended. Explicit queue clear 4194–4223 cancels pending loads and removes last-played keys; also clear session/preload state, or retain only current track when requested. A later explicit Play may select a new library track but must not resurrect cleared queue.
**2965–2998:** reuse cache-first hydrateLocalAudioBlob; already falls back to authorized handles silently. Do not prompt or delete audio on background restore. Missing blob branch 4021–4028 should return failure to startup candidate resolver; distinguish absent from transient read failure before changing relink flags.

### B. app-core.js — source handoff, experimental P0
**3934–3943:** current implementation sets currentFile, revokes old blob URL, removes src, stops MIDI and pauses both audio elements BEFORE resolving target. **4010–4042:** awaits blob hydration only after teardown; second revoke check at 4030; then starts playback. This creates a real avoidable gap, not proven mid-track cause.
Refactor into prepareTrack(file, generation) and commitPreparedTrack(prepared, options). Prepare resolves metadata and source/blob without modifying activeAudio/currentFile or pausing old source. Check generation after every await; only commit if still latest. Commit updates currentFile/index/source generation together, pauses only outgoing element if different, assigns new source once, calls play promptly if requested, revokes old object URL after detachment and no other owner. Keep MIDI/stream-specific paths and error handling. On preparation failure keep old playback intact where possible; report missing target and allow bounded skip on automatic advance. Avoid setting currentTrackIndex before successful commit (3929); use pending index separately. Preserve manual stop, clear queue and Quick Play mutual exclusion.
**3486–3512, 3409–3427:** implement non-consuming peekNextTrackIndex consistent with repeat-one, shuffle queue, repeat-all and normal order; pre-resolve one next local blob before end (e.g. when remaining time <= 20s, or after current playing for short tracks). Do not consume shuffle index until actual transition; invalidate on queue/repeat/shuffle change, skip, clear or new source. Reuse prepared blob at ended; no forced early playback or overlapping audio. Repeat-one restarts current element without reload. If native same-element transition still fails on physical Android, test second-element preload as isolated variant, not default.
**3515–3561, 4597–4628:** existing active-element guards are useful; add generation-aware instrumentation for playing, waiting, stalled, suspend, error, emptied, pause, ended. Track play intent separately from observed isPlaying, but never override explicit user pause or auto-resume after competing audio focus without user intent. Record play rejection name and source generation. Add reason labels to app pause call sites (loadTrack, pauseAudio, clear queue, stream preview 5779, Quick Play bridge 7555 onward). Do not treat browser pause event as proof app called pause.

### C. app-core.js — visibility and storage, experimental P0
**298–322, 3030–3069, 7588–7606:** hide currently invokes full visualizer/library checkpoint then flush, which serializes/writes again and may duplicate scheduled IDB mirror. Introduce lightweight playback/UI checkpoint path and explicit library dirty revision. Mark dirty at actual mutation, persist normal edits immediately as existing durability contract requires; on hide flush only outstanding latest revision, coalesce timer and IDB write, guard stale completion. Do not write empty catalogue while restore pending. Keep pagehide/beforeunload safety; do not rely on asynchronous completion after process termination. Measure serialization duration and payload size before/after. Do not remove library durability to fix audio.
**6426–6437:** stopVisualizerFrames already only cancels RAF; retain. **7198–7227, 7528–7533, 7597:** wake lock is optional screen feature; existing function releases when not wanted and guards late requests. Test v3.55 with feature off and isolated no-wake-lock variant; do not replace with forced wake lock or assume release pauses audio.
**4–20, 3355–3388, 4034, 4605:** native guard already exists. Verify active engine and actual AudioContext creation in diagnostic output; preserve desktop visual mode. No new audio graph unless evidence requires it.

### D. media-session.js — experimental P0
**15–29, 68–89:** getCurrentTrackMeta depends on mutable virtualLibrary lookup. Snapshot metadata when source successfully commits; use it for active source until explicit unload, not stale previous track. On transient lookup miss retain current valid snapshot; clear metadata/position only when no active source or explicit terminal unload. Preserve temporary preview metadata precedence. Do not fake playing state.
**91–145:** existing event guard ignores inactive elements; retain. Add playing/ended/error/emptied events where needed, synchronize on source commit and actual state transitions; measure whether 1000ms polling is needed before removing. Avoid repeated metadata/artwork reconstruction on visibility.
**245–252:** restore visible-only context resume, and only for active visual local engine. Example test variant:
```js
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    try {
      const audio = getActiveAudioElement();
      if (!nativeLocalPlayback && audio === localAudio && !audio.paused &&
          audioCtx && ['suspended','interrupted'].includes(audioCtx.state)) {
        audioCtx.resume().catch(() => {});
      }
    } catch (_) {}
  }
  bindCurrentAudio();
});
```
This is a testable regression reversal, not a confirmed fix. Native mode should not require any AudioContext resume.

### E. quick-play.js, diagnostics.js, index.html, onda-sw.js
**quick-play.js 58–63, 198–202, 203–230:** preview stop removes src and calls load; pagehide intentionally ends temporary preview. Verify main playback never routes to preview when inactive; distinguish preview-only behavior in UAT. Do not change temporary file persistence contract.
**diagnostics.js / device-qa.js:** extend existing opt-in diagnostics and export, rather than duplicate infrastructure. Inspect exact module interfaces before implementation. Add bounded redacted event buffer described above, record media time vs wall time and actual engine/version. No URLs, filenames, library data or upload.
**index.html 430–432, 786–797:** expose actual active engine and build/worker status in Settings; distinguish requested engine requiring reopen. Keep versioned asset references synchronized with worker allowlist.
**onda-sw.js 48–90, 94–129:** current worker restricts cache to static shell, first-install skipWaiting only; no direct local blob interception. Preserve staging. Additional release risk: network-first navigation may return newer HTML while old worker controls page; newer exact assets go to network, potentially mixed availability offline. Test online new navigation followed by offline restart and failed asset fetch; consider serving matching complete shell while old worker active if reproduced, without breaking staged upgrade. No evidence SW directly stops loaded local audio.
### Implementation sequence and gates
1. Add isolated fixture/diagnostics and capture baseline before P0 changes.
2. Commit A persistence and startup fixes independently with regression tests.
3. Test D visibility/metadata changes separately; compare traces.
4. Test C dirty-only checkpoint separately; verify storage durability.
5. Implement B prepare/commit and preload if transition gap reproduced; regression-test MIDI, streams, preview, manual skip, clear queue, shuffle/repeat.
6. Verify E offline/update integrity and physical Android acceptance. Record each commit and results in this document. Do not label P0 resolved without device evidence.
Source inspection completed for listed core ranges, current media-session and full SW; diagnostics module interfaces and complete pause call graph still require review during implementation. No production code changed.

## Independent Gemini review — 29 November 11:14 Berlin
User supplied Gemini report "Onda Android Chrome Background Audio Investigation.txt". Gemini explicitly could not access repository or existing UAT; its recommendations are independent architecture/symptom analysis, not a source audit. It corroborates persistent native element, stable blob ownership, event-driven transport, avoiding background pause/load/play loops, truthful Media Session state, and no mandatory wake lock/network/battery workaround. Correct its classification: native mode exists in source but actual device engine remains unverified. Recent worsening is temporal association, not proof of client-side cause.
### Additional leads (reported by Gemini; not independently verified)
- https://issues.chromium.org/issues/40743064 MediaSession state/position issues.
- https://issues.chromium.org/issues/40946745 WebView audio focus; distinguish WebView/video from Chrome local audio.
- https://issuetracker.google.com/issues/514442557 lock-screen media session persistence.
- 41132724 already recorded; MSE-specific historical issue, not direct match.
- Experience-Monks/web-audio-player: reported RAF timing and load-after-play pitfalls.
- BookOrbit #2124: reported Web Audio vs native element media notification distinction; repository identity needs verification.
- https://github.com/advplyr/audiobookshelf-app/issues/1800 : reported stop/disconnect teardown vs pause behavior; native app analogy, not direct browser evidence.
### Changes to implementation specification
- app-core attachAudioEvents 3515–3561 and playAudio/pauseAudio 4597–4638: add explicit pause reason and source generation, intent state and event timing; an intentionalPause boolean alone cannot reliably attribute browser pauses (async events, stale intent, source swaps). Instrument every application pause/stop/load/src mutation, then correlate with events. Capture paused, currentTime, readyState, networkState, muted, volume, error code and visibility. Do not log src or error messages containing private paths/URLs. Include freeze/resume/pagehide events, no periodic background watchdog.
- Prioritize a single long cached track with no queue transition, no competing audio and no user pause, lock/switch after stable playing. Compare before/after elapsed wall time and media time, event order and app pause reason. Track transition refactor remains a separate test, not primary explanation for mid-song stop.
- Gemini's sample OndaAudioController is illustrative, not drop-in: Onda already has persistent local/stream elements and Media Session handlers; replacing controller would risk MIDI, preview, queue and storage regressions. Sample lacks async generation guard, robust play rejection in playBlob, full transport handlers, and logs raw src; do not copy wholesale. preload=auto is a browser hint, not a guarantee or background fix. Keep existing native path and integrate only targeted improvements.
- Notification disappearance may be downstream of playback interruption, not cause. Metadata alone does not maintain OS foreground service. Do not infer pause=true for every pipeline stall; measure.
- Permanent web solution is an objective, not guaranteed by sample code. Physical Android gate remains open.
No production changes. Independent review integrated; additional issue links are research leads pending verification.

## Implementation log — 29 November 11:16 Berlin
- UAT-PLAY-002: Shuffle/repeat persistence implemented in app-core.js, commit d436499a20024854cf285e7e99e6fd88afd5c78f. Added validated localStorage read before control initialization and writes in both setters; invalid/unavailable storage falls back safely. Exact source readback verified. Runtime/browser tests and coordinated shell version bump pending; not yet marked UAT passed. No background playback changes in this commit.

- 11:17: Media Session foreground-only visual context resume and transient metadata guard committed 3dbe3152edf3259e179c932e2a1326810f6e81dd; startup Play readiness barrier, cached local fallback, concurrent request guard and stale playlist key cleanup committed 808f70e47d68b5352926937528e9c1280930807e. Partial UAT-003 only: position restoration, shuffle fallback, gesture pre-preparation and runtime tests pending. Media Session change experimental, Android untested.

- 11:19: Local source preparation before teardown and bounded opt-in playback trace implemented in a608d6815b175ff2991b74e8f0b94dd01ab0e6d1. Local blob resolved before old source removal; same-element handoff avoids explicit local pause; old URL revoked after assignment. Trace enabled via localStorage ondaPlaybackTraceEnabled=1; window.OndaPlaybackTrace.read() exports in-memory records. Partial implementation: queue index still changes before preparation, next-track prefetch, full pause attribution, persistent trace, position restoration, dirty-only storage and physical testing pending. Experimental P0 not resolved.

- 11:20: v3.56 lifecycle-only checkpoint skips full catalogue/visualizer serialization; lifecycle flush only when a mirror timer is pending and never during initial restoration. Local track position checkpoint every five seconds and on pause/hide; restore matching track position on metadata, clear on explicit queue clear. Shell versions synchronized. Commits: [{"path":"tools/Onda/js/app-core.js","commit":"bdec4d7e55026c45daccb8b4744146b5b5b652fc","verified":true},{"path":"tools/Onda/index.html","commit":"2096f6a20fc02c98dff85eb47e4293a19305f59a","verified":true},{"path":"tools/Onda/onda-sw.js","commit":"ec59c276362cb8b02b21775bfcb2bf740c71b50b","verified":true}]. Remaining: next-track prefetch, full queue restoration verification, trace completeness, JS/runtime and physical Android tests. No UAT pass claimed.

- 11:22: Next-track cache-only prefetch added (4113b28e29aa28c451d5b8fd95dc0d7c2b03c74c); non-consuming shuffle peek, one in-flight request, generation guard, no file permission prompts. Added app-play trace and stale resume guard. Source readback verified. Prefetch does not cover shuffle wrap or all queue mutations; physical and runtime tests still required.

- 11:23: Expanded main audio pause/source attribution, engine and media state trace, shuffle-aware startup fallback (3bc8a3883b3f25ffb2e3cb442b58a076a09159e5). JavaScript parser checks passed for tools/Onda/js/app-core.js, tools/Onda/js/media-session.js, tools/Onda/onda-sw.js, tools/Onda/js/quick-play.js; four isolated preference hydration cases passed (repeat one/all, malformed JSON, invalid values). These are not browser integration tests. Enable trace via window.OndaPlaybackTrace.enable(), reproduce, then read via window.OndaPlaybackTrace.read(). Remaining limitations: no physical Android or browser integration run, no proof of mid-track fix, no full queue snapshot restoration or complete MIDI/preview instrumentation. v3.56 is an experimental candidate, not UAT-approved.

- 11:24: Lightweight queue snapshot and playlist identity restoration added (36866ebaa1a2254ab4edfae5dfb24be2e80f06f8); validates IDs against restored library, preserves order, honors explicit queue clear, resets shuffle ordering on restore. Syntax and exact readback passed. No autoplay. Browser integration, offline deployment and physical Android tests remain open; exact prior shuffle sequence not persisted.

## Specification reconciliation — 29 November 11:26 Berlin
- [x] Isolated synthetic audio fixture created: qa/background-audio-fixture.html (40471ecd81910f4781d924344e3bcb87307f3830); native visible/hidden and WebAudio variants, optional Media Session, export trace. No production library access. Physical execution pending.
- [x] Deferred queue index commit and saved upcoming shuffle indexes, generation and queue identity guard: 76c2eb3c0574f06f036a74ca06c9c3da60a72a45.
- [x] Existing diagnostics export integration and sessionStorage event snapshots: ce836c5575db3fb225760367ff2aa8a09181e352.
- [ ] Startup pre-preparation before explicit gesture; structured outcomes and MIDI preparation remain incomplete.
- [ ] Full dirty revision tracking, source metadata snapshot, diagnostic coverage and browser integration tests remain incomplete.
- [ ] Physical Android baseline/variant comparison, live/cached deployment and offline release gate remain open. Version was bumped prematurely; v3.56 is not UAT approved.

- 11:27: Added startup cached blob preparation before explicit Play, revision counters for pending library mirrors, pageshow/controllerchange and media-session/source-type trace fields (af5346ea3b6974df18bc45a5385d92344da9f3ab); active-track/element metadata snapshot (ec2737b816e99962dc6fc3869a32fd4f8546840e). Syntax checks passed. Still not full specification compliance: pre-preparation does not assign src before gesture; revision counters do not serialize concurrent writes; complete context/wake-lock trace and runtime tests pending. Physical Android gate remains open.

- 11:28: Startup saved local source now loaded with autoplay:false before explicit Play, position restored on metadata; serialized catalogue IDB writes and context/wake-lock trace events added (4cd85ad8fe4f6efaef48b44459c76b0b86a613c3). Syntax and readback passed. Runtime validation still required, including startup race, queue snapshot precedence, MIDI and fallback behavior. No Android acceptance or release approval.


## Explicit specification implementation reconciliation — 29 November, final source pass
Candidate remains v3.56 / uat-20261129-r2. The original A–E requirements remain authoritative. Earlier incremental implementations were insufficient and have now been replaced by the named architecture, not additional approximations.

| Original requirement | Implemented source and evidence | Gate |
|---|---|---|
| A: validated mode persistence and queue restoration | readPlaybackModes/persistPlaybackModes; one-time restorePlaybackQueueSnapshot before post-restore catalogue save; upcoming shuffle stored by stable track ID, filtered against surviving queue; mode changes checkpoint immediately | Implemented; isolated tests pass |
| A: readiness barrier, paused source, position, explicit Play, fallback | prepareStartupCandidate uses persistentLibraryReady, coalesces taps, resolves saved then queue then library, excludes streams/references, returns structured outcomes; commitPreparedTrack autoplay:false; seeks/clamps on metadata, checkpoints pause/seek/timeupdate/hide/pagehide; clear invalidates pending requests and does not resurrect queue | Implemented; isolated tests pass; real browser/offline acceptance open |
| B: prepareTrack and commitPreparedTrack | Actual separate functions; prepare metadata/blob and parsed MIDI before touching transport; generation check after awaits, identity guard, index/source committed together, only outgoing different element paused, old local URL revoked after detach or replacement; explicit autoplay/position, structured outcome; bounded automatic skip and same-element repeat-one | Implemented; isolated tests pass |
| B: bounded non-consuming preload | peekNextTrackIndex, single temporary nextPrefetch object, no library blob mutation by prefetch, queue signature/source generation guards, invalidation on mode/queue/clear/skip, reuse prepared promise, manual Next ignores repeat-one | Implemented; integration test open |
| B: intent and source diagnostics | Separate playbackIntent and observed isPlaying, committedSourceGeneration, active element guards, reason-coded pause/handoff/clear/preview, redacted play rejection names, explicit pause invalidates pending loads | Implemented; physical correlation open |
| C: dirty-only lifecycle saves | Lightweight playback/UI keys; libraryRevision and mirroredLibraryRevision, single serialized IDB write chain, coalesced in-flight revision, no reserialization on hide, stale status guard and timing/payload measurements; explicit mutation/recovery/export saves retained | Implemented; isolated coalescing and existing lifecycle tests pass |
| D: stable metadata and visible-only visual engine resume | committedPlaybackMetadata tied to generation; live metadata preferred and committed snapshot used for transient miss; active element/source guard, truthful none/paused/playing, explicit system seek/stop checkpoints, preview precedence retained; polling retained pending measurement as required | Implemented; existing Media Session routing test passes |
| E: diagnostics and device QA | Existing diagnostic export includes current/prior bounded whitelisted trace, engine/context, page/worker/cache identifiers, redacted Chrome/Android version; lifecycle, source, wake-lock, Media Session and storage events; device QA manual list expanded to 17 | Implemented; existing device QA test passes |
| E: fixture, offline shell and release | Same-origin synthetic fixture accepts disposable local File, visible/hidden/native/WebAudio, optional Media Session, independent checkpoint/historical resume switches and wall/media time comparison; manifest icons aligned; staging/first-install policy preserved; existing Chromium suite extended for paused startup/queue/position/mode/offline Play | Implemented candidate test infrastructure; exact historical builds and real device execution open |

### Verified commits (source readback)
- 21a139bbea1c7b5d14edc9a765b3b6c2e9b86c3b: actual prepare/commit, bounded preload, startup and intent architecture.
- 0a16993220f597a672e8c5c6c0b79a9ea8cd747a / b748af7498a53d6db8debc4dcbf0c2adf3dae96b: coalesced mirrors and generation-bound metadata.
- 9e068451750aa5e83d982e51df2f6d2b972ee3ae: MIDI preparation before handoff, lifecycle checkpoints (MIDI module was updated separately before core).
- 27db94c6676b2ad4857327a0218c1e18fd8972e2 / 0f288ffe8ec751cb4fff0ef4edca7e6095e44d71: candidate identity and preview diagnostics; device QA and SW status added in accompanying commits.
- 6a2f975f8c0aefc0859f6bc74ee401cd7be84a50: extend existing actual Chromium suite; adjust current candidate version checks.
- 57170e6391dfac559ca82e440bd5eae85c1dbb1d: fix post-restore overwrite of saved shuffle sequence and stale IDB status.
- 8e7dd3d7ee8ac5dedb6093559068570a5f11e8cc / 5aadf4e2839db206a8fc246ed564326daa9b66bd: queue-first fallback, manual Next, redacted build/browser identifiers.
- af684daaa7d0732f8ebdbe592aeff9e1a401c70f / 3a995c9d0a4a5cc7427a425356ab7de67b296901: diagnostic whitelist, pause/position guards, shell status.
- 135cdfd1809b54d7f208fe07c86290502a377788: enhanced isolated fixture; 07769753064ceaa1cd67797e86256eb374c09dfa: manifest asset alignment.
- dea2e15136776aded6c50b62b90a37890e60c9ce / a7633d955b3ce88e7d1f7e017e098dc9d57fc15d: bounded automatic skip across shuffle repeat-all and final source test.

### Actual test results and limits
- [x] 29 assertions in tests/playback-specification.test.mjs executed against retrieved current app-core functions using an isolated JavaScript runner. All passed, including startup, modes, exact surviving shuffle IDs, missing target retention, stale generation, MIDI prep/commit, no autoplay, coalesced mirror, clear and bounded skip.
- [x] All six existing onda-regression.test.mjs test bodies executed with in-memory Node/browser API substitutes in the isolated JS runner; passed. This is not a literal npm test invocation or real Chromium execution. The lifecycle and device checklist expectations were updated to match the original specification, not weakened. Ten JavaScript source/fixture files and isolated HTML fixture script parsed.
- [x] Existing .github/workflows/onda-regression.yml found: runs npm test and actual Chromium smoke on main pushes and PRs. New tests are included via existing glob. Current combined commit statuses returned: []. No successful CI run is claimed from this result.
- [x] GitHub compare confirms v3.53→v3.54 app-core +83/-9, media-session +1/-6; v3.54→v3.55 core +91/-1, media-session +4/-1; relevant source paths audited, not a complete historical runtime bisect.
- [ ] Actual Chromium regression job results, failed install, cold restart and staged upgrade must be verified. Local environment has Node/Chromium but getent hosts github.com returned no address; cannot clone full source. No physical Android or live deployment evidence.
- [ ] Execute exact historical v3.53/54/55 and independent P0 variant tests, then physical mid-track lock/app-switch (30 minutes each), five transitions, Bluetooth and speaker, media card, offline and competing audio focus cases. Fixture offers component variants; it does not claim to run exact historical full apps.

### Deviations and release decision
The original sequence required a baseline capture and separate P0 A/B tests before combining changes. Earlier commits applied experimental fixes and bumped v3.56 before that gate. That sequence cannot be retrospectively satisfied; this remains a documented deviation, not an approved release. Do not equate 29 isolated assertions with phone acceptance. No second-element preload, forced wake lock, silent audio, OS/battery workaround or native rewrite was introduced; these remain conditional/forbidden per the original plan. Main contains candidate source; do not make further release version bump or mark P0 resolved until real-browser and physical gates pass. No user's library, cached audio or browser profile was accessed or deleted.


## Candidate version update — 29 November 12:00 Berlin
At user request, the current candidate is now v3.60 / uat-20261129-r2. Page, worker, manifest, diagnostics and applicable test version references updated and verified. Outstanding Chromium and physical Android acceptance gates remain open.


## Physical device feedback — 29 November 13:17–13:19 Berlin
User reports v3.60 still stops when Onda is not open/foreground, apparently coinciding with background app sleep, and resumes on foreground (prior report). User says it was less severe before recent changes. Treat UAT-PLAY-001 as FAIL on reported current candidate, not resolved. Actual active engine/worker and trace not yet supplied; OS suspension versus application regression remains undetermined. Prioritize controlled comparison of earlier working build, v3.53 visual, v3.54 native, v3.55 and current native/visual paths on isolated synthetic media, preserving current library and independent confirmed fixes. Do not layer a keep-alive hack on top before isolation. Current source inspection confirms the implemented architecture and foreground-only visual resume guard; neither establishes Android background continuity. No production code change in this review.
