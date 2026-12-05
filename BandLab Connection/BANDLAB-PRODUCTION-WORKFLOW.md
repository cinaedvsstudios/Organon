# BandLab — personal music production workflow
**Recorded:** 2026-12-05, Berlin
**Status:** Firsthand production interview, questions 1–10 and five follow-ups complete. Approximate working settings and local sound library identified; exact UI controls and comparative song examples remain unverified.
**Scope:** Christina Dior and Forever Bound; BandLab Studio Web, free account.
**Source:** Creator's numbered answers in the Bandlab Research continuation conversation, 2026-12-05. Descriptions below are organized from those answers, not a reconstruction of actual project metadata.

Companion references: FREE_INSTRUMENTS_AND_EFFECTS.md (technical capabilities and access), BPM_SPEED_REFERENCE.md (tempo matching), BANDLAB_CONNECTION_DEVELOPMENT_PLAN.md (future connector development). The separate Suno production references are under F:\Forever Bound\Connectors\Suno. This document describes the creator's personal working practice; it is not an approved fixed template for every song, a claim of live Studio testing, or authorization to change existing projects.

## 1. Starting a project and default working layout

The creator normally establishes the intended BPM in Suno before bringing music into BandLab, so tempo correction is not routinely necessary. A cover sometimes changes tempo, especially when making alternative instrumentals; handle these cases individually using the existing BPM reference. Do not treat prompted BPM as a guarantee of actual measured tempo.

Typical sequence:
1. Prepare empty tracks to provide room for later editing; establish the main vocal and main instrumental lanes.
2. Enable BandLab's mastering early, before assembling the final arrangement.
3. Add secondary instrumental and vocal lanes. These make overlapping repairs and individual fades easy without disturbing the primary material.
4. Import reusable sound effects to one or two dedicated FX lanes; apply an echo/reverb-like effect appropriate to the sound.
5. Play the main track and determine which passages actually require work.

Typical inferred working layout (six or five tracks when all four audio lanes and one/two FX lanes are used; not an audited average or maximum):
| Lane | Function |
|---|---|
| Main vocals | Primary vocal performance |
| Main instruments | Primary backing arrangement |
| Secondary instruments | Alternate instrumental passages, repairs and fades |
| Secondary vocals | Alternate vocal passages, repairs and fades |
| FX 1 | Reusable effects and transition sounds |
| FX 2 (optional) | Separate effects processing or overlap |

The creator also reports preferring to preserve a good full mix when separation is unnecessary, as established in the previous Suno interview. For an already satisfactory full mix, do not create empty repair tracks unnecessarily; FX tracks are still normally needed. Most songs require some editing, although the creator reports that newer Suno results have improved considerably. The lanes above are working roles, not exact confirmed track names, routing, or fixed order after the first two lanes.

## 2. Vocal and instrumental processing

- Vocals: generally minimal processing, approximately 15% Mix of Studio Reverb (previously called Studio Echo, exact effect confirmed 2026-12-05). Particular words may receive a repeating delay effect ("go go go go ..."). Studio Reverb label and Mix control confirmed; exact repeating-delay device, feedback, delay time and implementation of isolated word echoes remain unverified.
- Instruments: generally minimal processing, similarly a low Studio Reverb Mix, with extra echo on a specific passage or ending where appropriate.
- FX lanes: Studio Reverb or Univerb according to the intended sound. Creator confirmed Univerb for long echoes, usually around 30%, with the longest/largest space setting, recalled as Hall or Church. Mix control confirmed; all eight available Type options now documented in section 14 and technical reference, but exact preferred environment not confirmed. Treat these as approximate personal working values, not verified UI defaults. Reverb-like ambience and rhythmic repeating delay are distinct effects.
- No habitual EQ, compression, pitch correction, stereo widening, octave doubling or harmony preset was identified. Do not insert generic vocal chains by default or conclude these effects are never used.
- Routine vocal layering is uncommon. Creator is open to exploring it, but has not approved any particular layering recipe.

## 3. Additional singers, duets and ensemble voices

Only used occasionally (approximately two songs reported).
1. Cover the existing song in Suno, changing the style prompt to request a different voice.
2. Separate the resulting cover and retain the vocal stem.
3. Import that vocal into BandLab and match timing against the primary arrangement.
4. Use it for the intended duet or group/townspeople singing rather than automatically doubling every vocal.

For new Forever Bound vocal generations, use the matching saved character voice under the established Suno rules. No new generation requested by this interview. Actual alignment technique, vocal overlap, pitch matching and levels remain to clarify.

## 4. Virtual instruments and reusable effects

BandLab instruments are primarily used to compose a starting melody to provide to Suno. The creator does not usually add much extra instrumentation over an acceptable Suno arrangement. No preferred instrument presets were named in this answer.
Reusable transition effects are imported as WAV audio, including cymbals, rises and crashes. These are placed manually at musically appropriate moments. Creator supplied F:\Forever Bound\Sound as the source folder. The reusable music FX and orchestral sample libraries were located by read-only directory inspection; see section 10. Individual durations, gain, preferred samples and actual use in specific songs remain unverified.

## 5. Arrangement reconstruction and targeted repairs

The work is driven by what is wrong or missing in the generated song, not by a predetermined sequence of processing effects.
- Generate alternate covers/takes when the desired verse, chorus or bridge is missing, changed or unsuitable. Keep useful takes identified by their strongest section (examples of names: "good verse 1", "good chorus", "good bridge").
- Assemble the useful parts of multiple recordings on the working lanes. Cut the parts needed and overlap/fade on the secondary lanes to repair sections and transitions.
- If the backing is right but the voice is wrong, use the good instrumental for the entire song and substitute vocal sections from other generations (for example verse 2 or the bridge). Only separate stems as necessary; use the cleanest source available.
- Sometimes, particularly when building a new song from scratch, generate several versions, assemble the preferred sections into a rough composite in BandLab, export it, upload to Suno and create a cover intended to smooth the transitions. This composite-to-cover technique does not always work; the cover can change material the creator wanted to keep. Preserve the composite and source versions rather than assume the regenerated cover is superior.
- Previous workflow of remastering separated vocal and instrumental stems in Suno is no longer preferred because the creator reports increased separation artifacts. The current strategy is to preserve the original mix where possible, splitting for targeted repairs. See Suno research documentation for details.

No universal fade length, exact tempo tolerances or accepted stutter recipe provided yet. Do not assume every song requires this repair process.

### Manual DJ-style beat and phrase alignment (creator-confirmed)
- Play the reference material, tap the beat with a finger, and listen for whether the replacement needs moving earlier or later.
- Replay and pause at the intended entry, using the playhead/vertical waveform timeline indicator as a visual reference. Drag the other region to begin at that point.
- Replay the overlap and count beats 1 through 8 while tapping. Repeat position adjustments until the entry and rhythm sound natural.
- Preserve even musical phrase lengths and gaps, generally 4, 8 or 16 counts, so the transitions do not sound awkward. In 4/4 these correspond to 1, 2 and 4 bars; do not assume all Forever Bound songs are in 4/4 or that every counted pulse is a quarter note.
- This is manual auditory beat alignment with a playhead reference, not a confirmed use of snap-to-grid, automatic beat detection or a specific time-stretch algorithm. Future suggested automation should preserve phrase length and downbeat alignment, provide candidate offsets, and let the creator audition the result. Do not blindly quantize expressively timed orchestral performances.

## 6. Automation

The creator generally edits manually: assemble audio, apply fades and position sound effects, then use automated mastering. No regular envelope automation of volume, pan, filters, delay or reverb was identified. Automatic mastering is not the same as DAW parameter automation. Keep this distinction in future workflow research; automation is an opportunity to explore, not an existing habit or compulsory production change.

## 7. Mastering, listening and final approval

Mastering is enabled from the start and the creator normally uses BandLab mastering presets. Tape is the most frequently selected free mastering preset because the creator often likes its sound. Other presets may suit individual songs; no fixed project-specific mapping was confirmed. Mastering is a listening decision rather than a compulsory Tape setting. The creator watches the volume indicator and listens to the result rather than relying solely on numeric measurements.

There are distinct stages:
- Audition/work-in-progress copy: save to listen later; no need to perform exhaustive final checks on every intermediate version.
- Iterative listening: repeatedly audition the assembled track (often 50–100 listens) on phone/headphones while out, and during ordinary activities. Background listening reveals unnatural passages that may be missed during concentrated editing.
- Final-copy check: listen through a large speaker and headphones, identify problems, and revise before deciding the track is finished.

No confirmed LUFS, true-peak or gain targets; no final export format, distribution workflow or exact master-preset comparison established. Listening is a creator-controlled approval process, not an automatic numerical threshold.

## 8. Project differences

| Christina Dior | Forever Bound |
|---|---|
| Modern electronic/dance production, more stylistic variation acceptable. | Cinematic orchestral/Disney-like soundtrack, greater precision and attention to consistency required. |
| More freedom in how sounds and arrangements vary. | More care with orchestral character and accurate performance. |

The broad construction/editing method is essentially the same for both. The creator may choose different mastering presets, but no specific mapping was given; Tape is the overall frequent preference. Do not impose identical stylistic processing or invent a separate fixed mix recipe for each project.

## 9. Implications for future Organon development (derived suggestions, not implementation authorization)

The interview suggests a useful candidate workflow: a reusable five/six-lane working layout with optional secondary lanes; section/take comparison and precise overlap/fade editing; source-aware vocal replacement; quick access to the creator's reusable WAV transitions; optional assembly/export for a Suno cover; non-destructive manual audition and revision; free mastering preset access. MIDI melody sketching remains relevant for originating material, not obligatory overdubbing of every completed Suno song. Prioritize operations that reduce repetitive manual editing, without replacing the creator's judgment or introducing paid-only features. Verify actual Studio capability before calling any suggested operation implemented.

## 10. Local reusable sound library — inspected 2026-12-05

Source: F:\Forever Bound\Sound (creator-confirmed path). Read-only directory inspection; no files moved, renamed, auditioned or altered. File names indicate likely musical roles, not verified acoustic content, licensing, or proof of use in particular songs.

### Main music transitions
Path: F:\Forever Bound\Sound\Music\Music fx
All nine files listed below (eight WAV, one MP3).
| Exact filename | Likely role based on name |
|---|---|
| CFX2_Impact_Unity.wav | Impact |
| Crash_81BPM_Parade.wav | Crash; 81 BPM label |
| Cymbal swell.wav | Cymbal swell |
| DJ Shadow Dubai Impact 03.wav | Impact |
| ELFTMP_Cymbal_Swell_Sample.wav.wav | Cymbal swell; preserve double extension |
| extended twinkle.wav | Sparkling transition |
| Glitter Sound Effect for Music or Editing .mp3 | Glitter/sparkle |
| Impact_120BPM_Fight.wav | Impact; 120 BPM label |
| Low Getting Lower.wav | Descending low-frequency effect |

### Symphony library
Path: F:\Forever Bound\Sound\Music\Symphony
45 WAV files in five named subfolders, plus six MP3 orchestral percussion files at the Symphony root (51 audio files). Melody Loops also contains a MIDI subfolder, not inspected in this pass.
| Subfolder | Audio count | Filename-derived contents |
|---|---:|---|
| Drones | 5 | WADOT_Drone_01–05; G, D, D#, A, C |
| Low Impacts | 10 | WACFX_Low_Impact_01–10; bass, French horn, high drum, cello, brass, woodblock, harp, tuba; some keys labelled |
| Melody Loops | 10 | WADOT_Melody_Loop_01–06 at 120 BPM/F#m (cello, string tremolo, brass/cello/viola staccato, sustained horns); 07–10 at 80 BPM/Em (string drone, pizzicato, sustained bass/cello) |
| Risers | 10 | WACFX_Risers_01–10; violin, viola, cello; forward, reverse and FX variants; Dm, Am, Bm, Fmaj, Bmaj, Amaj, Emaj, Cmaj, Gmaj, Dmin labels |
| Tonal Loops | 10 | WA_Tonal_Loop_01–10; choir/drone at 75 BPM/Dm, sine at 130 BPM/Dm, drones at 80 or 130 BPM/A#m |
| Symphony root | 6 | Two Piatti Crash, two Suspended Cymbal Roll and two Timpani Crescendo Roll MP3 files |

Root percussion exact names:
- 11L-Piatti_Crash_(Orches-1751897734220.mp3
- 11L-Piatti_Crash_(Orches-1751897741051.mp3
- 11L-Suspended_Cymbal_Rol-1751897621807.mp3
- 11L-Suspended_Cymbal_Rol-1751897635755.mp3
- 11L-Timpani_Crescendo_Ro-1751897579027.mp3
- 11L-Timpani_Crescendo_Ro-1751897586777.mp3

Together the Music fx and Symphony folders contain 60 directly inspected audio files (53 WAV, seven MP3). A reasonable first source for music transition searches; not all are confirmed frequently used. Filename BPM/key labels must be checked against actual audio when musically important.

### Other inspected folders
- Sound\FX: 121 audio files, predominantly scene-oriented effects (magic, crowds, creatures, footsteps, environmental sounds), including glitter effects named for music/editing. Not automatically treated as musical transitions.
- Sound\Ambience: four MP3 files.
- Sound\Music\midi: ten MIDI files, mostly named soundtrack transcriptions or theme sketches. Existing reference material, not proof of BandLab instrument use or approval for new MIDI generation in Suno.
- Sound\Music\Editing: one "one sweet charm" subfolder (not expanded).
- Sound\Tracks and Sound\Voice exist but were not inspected for this music-FX inventory.

## 11. Interview completion and next research

All ten initial questions and five follow-ups answered on 2026-12-05. Creator reports newer Suno recordings are considerably better than older ones and offers to show old-versus-new examples. A useful next step is to compare selected actual audio/project examples when provided, document which changes were genuinely necessary, and verify exact Studio effect controls, room names and sample choices against the free account. No new questioning required to repeat the completed interview. Remaining exact settings: exact personal Studio Reverb Size/Tone settings, preferred Univerb environment, word-specific repeating delay setup, actual clip fade lengths/overlap, exact mastering choices for individual songs, and source-matched final export settings. The technical catalogue and browser inspection blocker remain separate outstanding work.

**Changes in this step:** personal guide updated and sound-library filenames inspected. No audio processing, new generations, account access, integration implementation or changes to existing assets.

## 12. Christina Dior historical production archive — 2026-12-05

Creator explicitly identified F:\Christina Dior\Music as a source of historical and new music information and requested local review while Playwright is being repaired. A directory tree through depth three returned 373 nodes without entry-limit truncation; root has 65 entries (34 folders and 31 files). This is a bounded inventory, not proof every deeper file was examined. Sixteen relevant album/song folders were inspected in detail, plus the Sonu Help production notes. No source audio was changed, transferred, uploaded, generated or published.

### Existing firsthand methodology — authoritative companion

Read F:\Christina Dior\Music\Sonu Help\AI-Assisted Music Production Methodology.docx, version 1.0, dated 2026-12-03. It covers both Christina Dïor and Forever Bound, and is the existing overarching personal methodology/creative authorship reference. Do not duplicate or overwrite it. It explicitly states:
- Creator writes all lyrics, directs concept, theme, intended sound and requirements. Initial melodies can come from Midify-assisted sketches, singing, or playing the creator's digital keyboard web app and exporting WAV. These are historical/reported options, not instructions to spend Midify credits.
- Lock an acceptable melody as master reference; make subsequent covers to preserve song identity while improving production.
- Vocals use own voice model or designed ElevenLabs voices; matching speech recordings establish corresponding Suno character voices. For incorrect phrasing, timing or sustained notes, first adjust the text. Historically sang desired lines with Auto-Tune over exported instrumental and uploaded composite for cover using intended voice model. No longer reliably works in all cases.
- Generate an extended instrumental as reserve material and additional vocal fragments for repairs. Select takes by melody, arrangement, phrasing and sound.
- Manual stem reconstruction is comparable to comping multiple takes. DAW and own audio web applications including Orgavox are used. Principal instruments generally come from Suno. Add cymbals, glitter transitions, breathing, laughter and spoken dialogue as needed; direct their timing and placement.
- Final export after post-production is normally NOT sent back through Suno, as it can remove/alter intentional effects, breathing and laughter. The rough-composite-to-cover method described in section 5 is earlier in production.
- Older releases were largely Model 4. Rebuild with V6 and improved voice models for polished radio-quality sound while retaining original lyrics/melody and broadly similar arrangement. This is creator-stated objective, not a measured improvement claim.
- The Dec 3 document says normally separate vocal and instrumental. The Dec 5 interview clarifies current preference to preserve good full mixes and split only as needed because stem remastering has degraded. Read these as historical/general practice and newer qualified preference, respectively, not a universal rule that every song requires separation.
- Retain dated lyrics, melody refs, source generations/model metadata, vocal references and permissions, stems/alternate takes, DAW project data, effects, final masters and release IDs when available. It is not proof every old song has complete lineage.
Distribution/authorship statements in the document are outside the present technical review, not legal determinations.

Other notes: Sonu Help\Suno guide.txt is a historical prompt-tag/arrangement cue notebook (intros, hooks, interludes, builds, bass drops, endings, voice tags). Sonu Help\chord progressions.txt is a list of example progressions and keys, not evidence that these exact progressions occur in specific Christina songs. Credits - Attributes.txt records video assets, not a comprehensive music sample licence register. Preserve them as historical references rather than treating older model prompting conventions or song/chord attributions as verified V6 behavior.

### Local historical archive structure and candidate comparison groups

All paths below relative to F:\Christina Dior\Music. Dates are filesystem modification dates, not confirmed creation, recording, release or mastering dates. File labels indicate intended roles, not proof of actual source lineage or audible content.
- 02 Chasing the glow album\archive: fourteen audio files, dates Dec 2024–Mar 2025, including eight numbered album entries plus six other tracks. Useful historical master candidates; archive status does not establish released version.
- 02 Chasing the glow album\edits: sixteen audio files and one shortcut, all audio dated Nov 25–26 2026. Contemporary effects, short vocal segments, region exports and transition assets. Do not follow the shortcut.
- 2026 alum: five audio files with 2024/25 modification dates despite folder label; includes MORE MAKEUP (Bit Crusher Mix), Steal the night (Instrumental Remix), Dance_Storm (Rock mix), Luv Urself and Tonight_the_night_will_remember-mastered. Do not treat folder name as verified year of production.
- In the darkroom: ten audio files spanning Jun 2024–Jan 2025, original, remaster, covers and 2025 track; plus peak-cache files named darkroom chorus to change and darkroom sample.
- caughrt in a loop: 26 audio files (plus three videos), dated Mar 3–7 2025, full song, remaster, numerous Temptation cover and instrumental candidates, and two full WAV versions. Useful for investigating comping/reconstruction. Relationship between Temptation and Caught in a Loop not established solely by co-location.
- u r the problem: 12 audio files dated Feb 16 2025; short Bass, Drums and Others WAV extracts, complete mixes and several instrumental/vocal cover variants. This is historical evidence of retaining more than just two stem types on at least this song, not a current preference for routine multistem splitting.
- Stealing the night: nine root audio files (2024 radio/remix/acoustic/extended mixes and 2025 WAV), plus Acoustic subfolder containing three MP3s. The archive's Cologne Remix is another candidate. Remix names alone do not prove these versions are separate compositions.
- Tonight Tonight Tonight: seven drink-named remix WAVs (Absinthe, Cosmo, Daiquiri, Highball, Malibu, Schnapps, Vodka), final mixdown and whole-song MP3; also New folder with a whole-song WAV and peak-cache names such as awesome intro, cool music break, intro hook, talking drink, outro and music only. These filenames support section-specific editing organization, but .pkf files are cache artifacts rather than playable audio or editable DAW sessions.
- bbc: ten audio files dated Feb 23 2025, including a labelled cover, final MP3, two final edit WAVs and alternatives.
- bhf: rail/UBahn song variants, vocal WAV, station/train announcements, train audio clips, departure signal and ElevenLabs recording. These establish available thematic source assets, not that every file appears in a finished mix.
- makeup: church bell, single_churchbell.wav, heaven noise sample.wav and mixdowns; Dancestorm and Leave U on read also retain mixdowns/peak-cache names. Historical examples of bespoke assets and post-production.
- Where has it all gone, Youll Pay, Why cant you see me, May day: candidate original/mastered/version files; recent V6 comparisons available separately in Suno research.

### Measured metadata — selected sample, not listening analysis

18 local files inspected with inspect_media_batch: 12 successful WAV metadata records, five MP3 records with unsupported metadata, and one WAV error (Tonight Tonight Tonight final mixdown). Successful WAVs are uncompressed stereo 44.1 kHz 16-bit. No generalized format claim for all files; no waveform, loudness, BPM, spectral, timbre or listening assessment provided by this tool.

| Exact file (relative path) | Duration (s) | Observation |
|---|---:|---|
| 02 Chasing the glow album\archive\3 Caught_in_a_loop (1) (1).wav | 225.396 | 2025 archive; matches duration of Nov 2026 Suno source clip to within metadata rounding, candidate lineage only |
| 02 Chasing the glow album\edits\Caught_in_a_loop -Vocals (Remastered).mp.wav | 15.667 | Nov 26 2026, short vocal repair asset |
| 02 Chasing the glow album\archive\5 where_has_it_all_gone (mastered).wav | 227.708 | Historical candidate |
| 02 Chasing the glow album\archive\Mayday_Mayday.wav | 218.215 | Historical candidate |
| Youll Pay\youll_pay.wav | 209.469 | Unmastered-labelled file |
| Youll Pay\youll_pay (mastered).wav | 209.469 | Same sample-duration as preceding; different byte length; audible changes not measured |
| Why cant you see me\Why_cant_you_see_me.wav | 339.442 | Unmastered-labelled file |
| Why cant you see me\Why_cant_you_see_me (mastered).wav | 339.442 | Same sample-duration as preceding; different byte length; audible changes not measured |
| Stealing the night\Stealing_the_night_2025.wav | 209.187 | 2025 candidate |
| u r the problem\Bass - You are the Problem (Remastered x2) (Cov.wav | 3.512 | Short bass extract |
| u r the problem\Drums - You are the Problem (Remastered x2) (Cov (2).wav | 1.623 | Short drums extract |
| u r the problem\Others - You are the Problem (Remastered x2) (Cov.wav | 65.532 | Longer extracted section |

MP3 metadata unavailable for original/2025 In the Darkroom, Radio1 Steal the night, recent Caught in a Loop vocal MP3, and where_has_it_all_gone_2027_.mp3-Vocals-segment-0.00-29.39.mp3 (filename indicates intended 0–29.39-second segment, not measured). No conclusion on actual quality or fidelity from size or extension. No arbitrary local execution available through the approved command recipes; they are fixed development validation commands. Do not infer the contents of .pkf or claim the local audio was auditioned.

### Additional Christina transition library

F:\Christina Dior\Music\02 Chasing the glow album\edits contains the following ten obvious named FX assets, all WAV:
DJDB_OneShot_Crash_01.wav; DJP_Noise_Sweep_Down.wav; EC1_FX_CinematicImpact.wav; FX_SweepDown.wav; KPOP_Sweep-Down_SFX.wav; KPOP_Transition_SFX.wav; KPOP_Watery_SFX_Downlifter.wav; Party blowers sound effect stereo HQ 96k.wav; Rewind Sound Effect [ ezmp3.cc ].mp3.wav; TW1_Impact.wav.
Other files: [00_00.0 - 00_18.6] Tonight the night wi.wav, three Caught_in_a_loop files (vocal extraction, remastered vocals, short MP3), Region.wav, and where_has_it_all_gone_2027_.mp3-Vocals-segment-0.00-29.39.mp3. Exact audio roles beyond filename and licence eligibility remain unverified. These are separate from Forever Bound Sound\Music\Music fx and Symphony inventory in section 10; duplicates may exist, not deduplicated.

### Link to existing V6 evidence

Reopened F:\Forever Bound\Connectors\Suno\SUNO-FUNCTIONS-AND-SETTINGS.md section 13. Previously verified online source/cover pairs:
| Song | Source to liked recent Custom-labelled cover (duration s; BPM) | Existing analysis |
|---|---|---|
| Caught in a Loop | 225.40 → 238.80; 158 → 143.9 | Source ID 6b3f800d-8763-4b8c-8d08-73fabef8f4a0, cover 1ed93a59-31fc-4462-a688-19c2311d6fb0; B minor, broad electronic contour retained; lyrics/ad-libs and ending changed. Historical local WAV duration agrees with source; exact file identity unproven. |
| Mayday | 244.52 → 218; 125 → 130.2 | v4 source 98122ef1-95a4-4312-af9d-ce94fe04ced9, cover 4eb2e3f2-a03a-451d-86b9-f985b0ca8591; D minor; substantial lyric restructuring. Local historical WAV duration 218.215 is close to cover but date and duration alone cannot establish identity or lineage. |
| Where Has It All Gone | 249.32 → 240; 144.1 → 144.8 | v6 source 658ca28a-8e36-42f0-b7e3-3cc13ab6ef7f, cover 016482c2-201a-4e1f-9c71-a274e936c93b; Ab major; small lyric correction and similar section timings. Old local archive WAV duration 227.708 differs from both. |

These are earlier Suno analyses, not fresh local listening or necessarily final BandLab masters. The archive plus recent segment files and user's firsthand account support continued targeted editing and improved generation goals. They do not quantify fewer repairs, better radio quality, improved vocal fidelity, or the actual reduction in artifact rate. Historical model labels cannot be inferred from local filenames.

### Resume when browser connection is restored

First compare same-song historical and contemporary revisions, preferably Caught in a Loop (direct local duration evidence and 2026 vocal segments), Where Has It All Gone (archive and current isolated vocal segment), Mayday (known v4 to newer cover), then You Are the Problem (historical multistem examples). Confirm actual BandLab project identity, revision dates, source lineage and audio before comparing. Record track/region counts, effect chain and values, selected samples, clip offsets/fades, mastering preset, and distinguish imported Suno improvements from manual edits. Compare like-for-like final masters and audition opening/middle/ending; do not assume alternate genre remixes represent quality improvement. Read-only inspection first, no new generation, subscription, upload or mutation.

No edits to source music, production methodology docx, or development plan. Exact live Studio evidence and local audio audition remain outstanding.

## 13. Historical master identity and measured transition inventory — 2026-12-05

Read-only continuation while Playwright is under repair. Browser tab discovery attempted again; returned "Browser access requires the originating browser context. Open ChatGPT in the browser with the connected extension and try again." No actual Studio tab, account, controls or revisions inspected. This is the current observed error, distinct from the earlier CODEX_CLI_PATH initialization error; neither establishes the status of the underlying Playwright repair.

### Archive matching: use one reference per identical file

Compared 13 pairs by SHA-256 using the local connector, from F:\Christina Dior\Music\02 Chasing the glow album\archive to candidate files in individual song directories. Twelve pairs are byte-for-byte identical; one pair differs, and the archive's remaining You Are the Problem entry has no established equivalent among the previously inventoried song-folder files. File modification dates and names are not reliable unique identifiers; these matches confirm identical files, not a particular release, generation or DAW revision. No deduplication, deletion, copying or renaming was performed.

Paths in the left column are relative to the archive folder; paths in the right column are relative to F:\Christina Dior\Music.

| Archive filename | Identical file in song folder | SHA-256 (both files) |
|---|---|---|
| 2 BBC tonight final.mp3 | bbc\BBC tonight final.mp3 | 2523ceb63254897407c4cc1a10edf3dda182ec0b3b03ab32d505ba464da05c5d |
| 3 Caught_in_a_loop (1) (1).wav | caughrt in a loop\Caught_in_a_loop (1).wav | 491cad766a07718637427f33e84de09465c1d6c2ec930c534a25f05181cf20ad |
| 4 In_the_Darkroom (1) (1).mp3 | In the darkroom\In_the_Darkroom (track 2025).mp3 | d4556a81e5c88e6b95c7f6e8efb0b64d2714ee04c7d1f9e013088d5a54be7ca3 |
| 5 where_has_it_all_gone (mastered).wav | Where has it all gone\where_has_it_al_gone (mastered).wav | b696bb72bf2aae317689de05e7c3944d46aa6d810d209cf109c55c42ed1117bb |
| 6 youll_pay (mastered).wav | Youll Pay\youll_pay (mastered).wav | 9d20b4a06bbb70c10ec86a7207680dad4702b778b73f79b8cc46190abb9d934f |
| 8 Why_cant_you_see_me (mastered).mp3 | Why cant you see me\Why_cant_you_see_me (mastered).mp3 | 487f85c655cb571305831d7964e7d73bde387519dcc472543015d9709b4e8e86 |
| BHF single.mp3 | bhf\BHF single.mp3 | 7f4527d8668d16cef30a3f0fb698a1f443a7aaa8fc792c546d5823ba6e10e73b |
| Its my Birthday.wav | Birthday\Its my Birthday.wav | 1db0bc479143a26a63f3170a14f0c8177a5e7a65df22792f01d27bcedcad1d76 |
| Mayday_Mayday.wav | May day\Mayday_Mayday.wav | dc5e0d77acbe5e4abe76afab6a50e53fc241486d77bd24dbfcf26959999ed246 |
| Midnight glow (5).mp3 | Midnight Glow\Midnight glow (5).mp3 | bcb8c868b3cfbce7e2c4143855d2045c0b01e505cbeb9bdc03958a6e7a6a19de |
| One_Day_Lover.mp3 | One Day Lover\One_Day_Lover.mp3 | 6b9f0da3e39ee7d497e56d32d4133cd459a5c50906df07b460b35ee32380f37c |
| Tonight_the_night_will_remember.mp3 | Tonight the night will remember\Tonight_the_night_will_remember.mp3 | a5dafb8fcfeeea419b2678b157c8cb2a90dac7445a36faa262002d0b410dd99b |

Non-identical comparison: archive 1 Christina Dior - Steal the night (Cologne Remix).wav (36,900,580 bytes, SHA-256 592b273b3f190531be0ac3fb50b2342f6d0dfc427f956eb50bfb44cd799879f5) versus Stealing the night\Stealing_the_night_2025.wav (36,900,614 bytes, SHA-256 9c5024c941e7e57046eb8bb0ee836b2471db65605336d5c9d3dd41365e04bb3b). Both 209.186712 seconds, stereo 44.1 kHz 16-bit. Different bytes could be metadata/container differences or different audio; cannot establish audible change without comparing decoded samples.

Unresolved: archive 7 You_are_the_problem.mp3 (8,706,133 bytes) has no exact match established in the inspected song directory. Keep as an independent historical reference.

### Measured transition durations, November 2026 editing assets

All ten listed files in F:\Christina Dior\Music\02 Chasing the glow album\edits successfully inspected with local media metadata. All are uncompressed stereo 44.1 kHz 16-bit WAV, including the Party blowers file whose name says 96k. The following durations are measured file lengths, including any silence/tails; audible attack/transient location and intended synchronization point are not known.

| Exact filename | Duration (seconds) |
|---|---:|
| DJDB_OneShot_Crash_01.wav | 1.875 |
| DJP_Noise_Sweep_Down.wav | 10.428 |
| EC1_FX_CinematicImpact.wav | 6.682 |
| FX_SweepDown.wav | 6.363 |
| KPOP_Sweep-Down_SFX.wav | 8.801 |
| KPOP_Transition_SFX.wav | 14.240 |
| KPOP_Watery_SFX_Downlifter.wav | 9.078 |
| Party blowers sound effect stereo HQ 96k.wav | 5.683 |
| Rewind Sound Effect [ ezmp3.cc ].mp3.wav | 2.717 |
| TW1_Impact.wav | 11.124 |

Additional measured files: [00_00.0 - 00_18.6] Tonight the night wi.wav = 11.662 s (not 18.6 s despite filename); Region.wav = 7.755 s. Both same WAV format. The May day\EC1_FX_CinematicImpact.wav measures 4.324 s, distinct from the identically named 6.682 s album-edits asset; never identify a sample by basename alone. These findings are useful for choosing candidates for the creator's 4/8/16-count transitions, but do not assume entire sample lengths need stretching to fit a phrase or that the impact occurs at the first/last sample.

Other metadata: caughrt in a loop\Caught_in_a_loop.wav and Caught_in_a_loop (1).wav have equal duration 225.395782 s, same stereo 44.1 kHz 16-bit format, but different file sizes (39,759,894 vs 39,759,860 bytes); PCM equivalence untested. 17 WAV metadata inspections completed successfully in this continuation.

### Remaining next step

Local historical reference identity and the recent transition sample durations are now established. Actual old/new audio quality comparison, exact effects values and full free-account instrument/effect catalogue still require audio audition and/or restored authorized Studio access. When available, inspect the candidate songs and revisions from section 12, use these known historical reference files without counting duplicate copies, and link assets by full path plus hash rather than guessing by name. Do not start a new Suno experiment or change source music. No need to repeat the local archive checks unless files change.

## 14. Confirmed Studio Reverb, Univerb and priority free-account controls — 2026-12-05

Creator confirmed Studio Reverb and Univerb in response to targeted follow-up. Supplied nine screenshots showing filter types, Noise Gate, Filter Echo +, Univerb environments, Studio Reverb and automation. Technical details recorded in FREE_INSTRUMENTS_AND_EFFECTS.md under Creator-verified priority effects.

- Studio Reverb: correct effect name, previously described as Studio Echo. Usual vocal Mix approximately 15%; also used sparingly on instruments. The screenshot displays Mix 50%, Size 25%, Tone 90%; these are observed panel settings, NOT the creator's usual recipe or proven factory defaults. Personal Size and Tone values remain unknown.
- Univerb: correct effect name for longer reverb around 30% Mix. Eight environments available: Atrium, Classroom, Campus Steps, Rhythm Chamber, Innovation Hall, Dorm Hall, Union Stairwell, Women's Institute. Screenshot selects Women's Institute. The recalled large hall/church sound is not assigned to a specific preset yet; no Church option is listed. Innovation Hall is a candidate based on description only.
- Studio Reverb automation selector explicitly includes Mix, Tone, Size, in addition to track Pan and Volume. This provides a future optional way to vary reverb across a section, not evidence that the creator habitually uses automation.
- Multi Filter has all eight confirmed types: Lowpass, Highpass, Bandpass, Lowshelf, Highshelf, Peaking, Notch, Allpass. Exact ranges remain unknown.
- Noise Gate is confirmed usable; Gater is paid. Noise Gate observed Threshold −30.0 dB, Attack 5 ms, Release 200 ms. Different functions; do not treat Noise Gate as a substitute for rhythmic stutter. For free workflow, preserve manual split/repetition options rather than assuming Gater access.
- Filter Echo + observed Feedback 24%, Time 1/4 beat, Cut off 12000 Hz, Mix 40%; candidate for word-specific repetitions, not a confirmed personal preset. Access and full beat divisions not explicitly verified.

No source project or audio was modified. Do not repeat already answered interview questions or these screenshot checks. Outstanding: preferred Univerb Type, numerical bounds/defaults, individual entitlements, exact word-repeat technique and historical/current project comparison.
