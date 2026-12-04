# Organon — Project Master Document

Last updated: 2026-12-03 (Berlin)
Status: living project handover; documentation baseline, not a new software release.
Owner: CINAEDVS Studios

## 1. Start here

Organon is a unified suite of practical productivity and creative-production tools. Its purpose is to make common image, video, audio, code, asset-management and file workflows accessible from one consistent, lightweight interface, with local-first processing wherever practical. It is not a single monolithic editor. Individual tools can grow independently while sharing navigation, branding and conventions.

Website repository: https://github.com/cinaedvsstudios/Organon
Published site: https://cinaedvsstudios.github.io/Organon/
Local website checkout: `F:\GITHUB\Organon`
The local checkout is the preferred working location for this project when direct access is available. The website is a static GitHub Pages application; do not confuse it with Organon Local Access, the separately maintained desktop/MCP connector (section 8).

### How to resume any session

1. Read this file first, then the relevant module's existing requirements, change log and tests.
2. Inspect the actual local files and current entry point before editing. The root `tools.json` is the current navigation manifest; old documentation is not proof of implementation.
3. Identify the latest user request, existing working behaviour, current build/version and any unresolved test failures. Do not restart completed work.
4. Explain the targeted change briefly. For the Code Writer's locked iteration workflow, do not implement until the user explicitly authorises it ("MAKE IT SO", or an explicitly equivalent instruction). A continuation instruction for an already authorised checklist is sufficient to continue that checklist.
5. Edit the appropriate local files directly, preserving unrelated changes and existing features. Do not overwrite an entire project to fix one control.
6. Verify changed files, run relevant tests where available, and distinguish implemented, tested, independently accepted, deployed and user-confirmed. If a test cannot run, say so.
7. Update the existing module checklist after each independently verified item. At the end of the session update this master if the overall status, rules, architecture or next steps changed. Do not create competing checklists.
8. Report what actually changed, exact paths, version, tests, outstanding items and any limitations. Do not claim a GitHub commit, deployment, local write or browser test without evidence. Local edit does not imply remote publication.

### Standing implementation rules

- Preserve working functionality; no unsolicited cleanup, optimisation, restructuring, redesign or removal. Change the requested area only. Optimisation is appropriate when explicitly requested.
- Keep filenames and new folder names lowercase, except existing names/external paths whose case is meaningful. Respect GitHub Pages case sensitivity. Do not rename established paths solely for consistency.
- Prefer small separate HTML/CSS/JS modules and clear responsibilities rather than one oversized source file; preserve established module architecture when changing it.
- Consider both desktop and mobile. Document MOBILE and DESKTOP differences; for the Code Writer specifically, ask before implementing a feature that cannot work acceptably in both.
- Preserve user files, settings, projects, media, bookmarks and local working state. Never use blanket storage clearing as a fix.
- File access must be real and permission-aware, not a simulated success. Show useful progress and errors for expensive operations. Avoid blocking the interface for large files.
- Keep browser apps local-first. Use the browser File System Access API for user-selected folders where supported, with explicit save/export and clear compatibility handling. This is different from the AI's Local Access MCP.
- Verify visual behaviour with actual output and media when relevant; control existence, compilation or changed pixels alone are not acceptance.
- Use current module version conventions. Website manifest, individual app versions and Local Access versions are independent.
- Do not commit/push or change the deployment unless requested; if working in GitHub/PRs is requested, inspect current branch and changes and preserve existing local edits. No secrets, account tokens, personal inventory or media should be committed to this public-facing project.
- Update the existing requirements file rather than making a parallel tracker when a module already has a canonical checklist.

## 2. Website architecture and authoritative sources

| Location | Role |
|---|---|
| `index.html` | Main website shell, menu hierarchy, basin iframe, settings, status and navigation |
| `tools.json` | Current category/tool routing manifest; observed version v1.56-alpha |
| `images/` | Shared brand assets (actual directory is lowercase) |
| `tools/` | Individual tool apps, templates and tool-specific documentation |
| `tools/boilerplate/` | Reusable starting template |
| `tools/info/` | System information and design manual |
| `tools/storage-manager/` | Origin-safe Organon storage inspection and cleanup |
| `Organon Site Working Document.html` | Original interactive blueprint/design manual (v1.08-alpha; historical, not current inventory) |
| `PATCH_NOTES.txt` | Force Mobile View patch description |
| `updates/` | Earlier patch/debug files |
| `README.md` | Existing short repository description |
| `sitemap.xml`, Google verification HTML | Separate site SEO/search verification |
| `.github/` | Repository automation configuration; inspect relevant workflows before changing CI |

The hub's original architecture uses a crown/header (L1), category folders (L2), contextual tools (L3), and a central basin iframe. Current category labels and links come from tools.json, including split controls, external links and intentional new-tab actions. Preserve route IDs/hash behaviour, cache-busting query strings and existing openMode when making unrelated changes. Onda intentionally offers both embedded and new-tab options; Quicksheet is configured for new tab. Do not apply a blanket new-tab rule to every tool.

The Force Mobile View patch adds a Settings toggle, persistent key `organon_force_mobile_view`, body class `force-mobile-view` and phone-width rendering including the iframe to trigger mini-app mobile layouts. Preserve this alongside normal responsiveness.

### Sources and precedence

Current user decisions and the latest verified local source take precedence over old roadmap descriptions; a requirements document governs intended behaviour, not necessarily what already works. Read original sources for exact detail. The project attachments include the original site working document, standalone boilerplate.html and Code editor requirements.docx (805 extracted lines). The local copy of the site blueprint is present. The original code-editor DOCX and standalone boilerplate were available as project attachments; their presence at a particular local path was not independently established.

## 3. Visual identity and UI framework

Classical Roman/Greco-Roman sandstone, carved bronze/iron, dark charcoal workspace and restrained glowing accents. Keep the existing visual language; do not replace it with a generic modern dashboard. Typography: Cinzel headings, Inter body, Geist Mono or equivalent monospace for code. Use the existing assets instead of arbitrary replacements.

Original blueprint palette:
| Token | Hex / value | Application |
|---|---|---|
| stone-ochre | #e0a360 | sandstone headers, highlights |
| chiseled-bronze | #896b49 | borders, dividers |
| white-accent | #ffffff | selective high contrast |
| water-blue | #4b84bf | selected/focus/secondary actions |
| water-spray | #75b2de | links, hover, status |
| forest-teal | #26615c | action pills |
| light-teal | #449e92 | active highlights |
| burgundy | #4a1525 | warnings/destructive states |
| brand-red | #9a2f4f | ruby slider progress |
| terracotta-peach | #d27d6c | warning accents |
| alabaster-paper | #f5f0db | primary text |
| bg-nightsky | #1e201c (swatch), #181919 (CSS) | dark canvas |
| bg-card | #292a24 | charcoal card |
| slider-track | #61112e | inactive slider track |

Historical boilerplate variants use #E5A862 ochre, #79B4E3 sky blue, #F2ECE0 paper and #181919 background. The original blueprint inconsistently references both Images/ and images/; the local directory is images/. These differences are recorded, not silently "fixed". Follow the live app's existing tokens and verified paths unless explicitly harmonising branding.

Shared assets (original reference native dimensions): button.png 500×129, button2.png 484×87, divide line.png 2920×79, divide line2.png 200×10, divide line3.png 800×5, logoemoji.png and logosolid.png 2304×1842, title.png 965×293, scroll1.png 218×245, stonetext.jpg 1000×1000, leftarrow.png and rightarrow.png 200×200, palette.jpg 715×210. These are blueprint dimensions, not a fresh pixel audit.

### Standard compact module

- Centered .app-wrapper, nominal max width 540px, dark background. Wide workstations (Code Writer, audio/video editors, file manager etc.) may need more space; do not force the compact layout onto them.
- Sticky sandstone top panel with title pill, controls and five-second countdown. Hover/click expands; mouse leaving restarts countdown; double-click countdown locks/unlocks. Hub trigger historically uses a two-second hover delay and five-second persistence; click/tap toggles immediately.
- Black scrollable middle workspace, rounded charcoal config cards, 120px lower padding; fixed/sticky bottom action area.
- Rounded pill controls, visible keyboard focus, readable text, ruby active slider fill; avoid hiding important controls behind hover-only interaction on mobile.
- Historical iframe guard redirects direct subtool launch to ../../index.html. Do not add it to modules that intentionally support standalone or new-tab operation.
- Existing hub communication: window.parent.postMessage({type:'set-status',text:...}, ...), and {type:'clear-status'}. Hover descriptions use these messages to update status. Existing code may use wildcard target origin; verify message origins and source appropriately for new privileged functionality, and never put sensitive data into status messages.

## 4. Current website tool register

Snapshot from actual root tools.json v1.56-alpha (read 3 December). Listed means configured in navigation, not independently tested. Query strings below are important where used; consult the manifest for exact links.

| Category | Tool | Path / function |
|---|---|---|
| Audio | Onda | https://ondaplayer.netlify.app/ — local music player; embedded/new-tab split; source also under tools/Onda/ |
| Audio | IHY | tools/ihy/index.html — sound effects, editable music grid, audio references, project JSON |
| Audio | Orgavox | tools/simple-edit/index.html?v=1.12 — ten-track audio workstation, effects, trimming, stretching, WAV/MP3 |
| Audio | Audio2MIDI | tools/audio2midi/index.html?v=0.04 — audio-to-note data |
| Video | Credits Roll | tools/credits-roll/index.html?v=0.02 — scrolling credits, MP4/WebM |
| Video | Animation Maker | tools/animation-maker-standard/index.html?v=0.10 — timed frame capture, alpha/chroma cleanup, ordered export |
| Video | Artifex FX | external Forever-Bound-Game/artifex/apps/effect-editor/index.html — layered visual effects |
| Video | MotoriClip | tools/audio-timeline/index.html?v=0.25 — multitrack video, image/audio clips, transitions and layers |
| Video | Frame Extractor | tools/frame-extractor/index.html — local video stills |
| Video | VidCompressor | tools/vidcompressor/index.html — MP4/OGV, batch queue, estimates and folder saving |
| Video | Bubble Riser | tools/bubble-riser/index-v11.html — loopable bubble fields, MP4/animated WebP |
| Image | Alpha Isolator | tools/alpha-isolator/index.html — alpha refinement |
| Image | Multi Edit | tools/multi-edit/index-v3.html?v=0.04 — shared crop/resize/color/chromakey, batch erase and transparent output |
| Image | Tile Image | tools/image-tile/index.html — grid slicing/tiling |
| Image | Img2Normal | tools/img2normal/index.html — normal maps |
| Image | JPEG Compress | tools/jpeg-compress/index.html — compression |
| Image | Icon Slicer | tools/icon-slicer/index.html — individual icon assets |
| Image | Auto Cut | tools/imgautocut/index.html?v=0.03 — transparency islands, detection/outline editing, numbered PNG/WebP |
| Image | SimpleSprite | tools/simplesprite/index.html — crop canvas, center alignment, sprite sets and overlay reference |
| Image | Bulk Convert | tools/bulk-convert/index-fixed.html — batch conversion, transparency, folder save |
| Utilities | Simple Preview | tools/simple-preview/index.html — universal local 2D/3D/media viewer |
| Utilities | Image Calculator | tools/image-calculator/index-v2.html?v=0.02 — dimensions, palette and picker |
| Utilities | Bulk Download | tools/bulk-download/index.html — batch download |
| Utilities | FileScan | tools/filescan/index.html?v=0.03 — folder filenames and File Rename |
| Utilities | Contact Sheet Thumbs | tools/contactsheetthumbnails/index.html?v=0.01 — JPEG contact sheets and filename keys |
| Utilities | Filedeletr | tools/filedeletr/index.html?v=0.01 — pasted names matched to local files, archive/delete |
| Utilities | Loca Date Calc | tools/locadate-calc/index.html — date offsets |
| Utilities | Info | tools/info/index.html — manual |
| Workspace | Capsularius | tools/capsularius/index.html — local-first project/file workspace |
| Workspace | Code Editor | tools/code-writer/index.html — code writer |
| Workspace | Repository | tools/repository/index.html — UI component repository and builder |
| Workspace | Quicksheet | tools/quicksheet/index.html — CSV/XLSX/XLS editor, new-tab routing |
| Workspace | Character Library | tools/character-library/index.html — character sheet metadata |

Additional folders exist outside the current menu: animation-maker variants, speechviewer, storage-manager, boilerplate and local Onda source. Directory presence does not establish a public menu route. The historical roadmap listed character map, contrast checker, batch conversion, frame extraction, collage, code editor, spritesheet animator, audio cutter, synth, palette swapping and font atlas packing. Some evolved into current modules; check actual code before treating any as absent or done. YouTube downloader, transcript generator and GIF-to-MP4 were historically parked for CORS/backend/WASM constraints; newer tools do not automatically resolve those original constraints.

## 5. Main active development and acceptance

### MotoriClip (November 2026)

Canonical checklist: `tools/audio-timeline/MOTORICLIP_VISUAL_REBUILD_REQUIREMENTS.md`. This is the ONE active consolidated list, not this master. Read full latest checklist and QA evidence before continuing. Other references: MOTORICLIP_STABILISATION_PLAN.md and per-phase QA files in the same folder.

Local checklist header (26 November): 85/87 independently accepted, including all 41/41 original GL Transitions and all 43 procedural effects and 12 legacy still overlays audited. #79 endurance remains open; #83 is an unchecked continuation item, with a long historical update chain containing older counts. Do not confuse historical 102/102 technical implementation items with visual fidelity. The header supersedes earlier counts; inspect exact current #79/#83 status and evidence before changing any checkmark. The user explicitly requested on 26 November to continue and update the same list after each completed item.

Reason: original 2D Canvas approximations were not faithful to selected GLSL transitions; fake sliding rectangles or named effects do not qualify. Use original shader reference, native parameters, real source textures, independent visual evaluation, deterministic seek, persistence and actual decoded export/preview parity. Long-form 1080p/4K endurance is separate from individual effect acceptance. Preserve names BokehDissolve, WhipSpin, ColorCoords. Upstream: https://gl-transitions.com/gallery?page=1 and https://github.com/gl-transitions/gl-transitions/tree/master/transitions.

### Onda (late November 2026)

Source directory has uppercase Onda. Follow `tools/Onda/UAT_PLAYBACK_BUGS_2026-11-29.md`, the development/ implementation blueprint, mobile action list, UAT register, migration matrix, releases and tests/README.md. The private hub and published Netlify Onda may have different deployment states; confirm actual assets on device.

Latest local UAT register tail describes candidate v3.67 (floating player button reordered: Menu/Library, Floating player, Mobile/Desktop, Fullscreen). v3.66 introduced experimental native video PiP with title and Media Session transport, no separate audio stream, no playback changes and no automatic pause/play. v3.65 track menu bottom-row layout user-confirmed. Physical Android acceptance still pending.

P0 remains OPEN: Android Pixel 7/Chrome, music stops after 3–4 seconds on lock/app switch, resumes on return; initially visible media card disappears. Shuffle/repeat reset on reopening and main Play required manual selection; queue improvement at v3.61 only provisional. User does not want clearing site data, battery-setting changes or keeping screen on as a workaround. Preserve library/playlists/cache/handles/settings. Engine switch v3.62/v3.63 failed on device; v3.64+ targeted touch test passed in a later browser run but full suite/startup failures and physical acceptance remain unresolved. Verify actual served/cached version and native versus visual engine; no desktop-only claim of P0 closure. Tests: 30 minutes screen locked and 30 minutes other app, five track transitions, Media Session/Bluetooth, offline, no unexpected unlock restart. PiP is not a proven background playback fix.

### Code Writer / HTML Editor

Current route tools/code-writer/ (old roadmap name tools/code-editor/ is not current). Source: attached Code editor requirements.docx, plus debug-code-writer-v0.01.md and v0.03.md in the local module. Version rules: start 0.01, increase 0.01 per iteration, clearly identify the version. No unrequested refactors; "MAKE IT SO" authorises code after exact change summary.

Workflow: UI Repository component selection → Builder Basket / Shopping Basket → UI Builder structured spec → Gemini/GPT generates HTML → Code Writer paste/open, edit, preview, refine and explicitly save.

Locked concepts:
- Raw View: plain text, persistent line numbers, character/line counts, cursor position when feasible, Notepad-style context menu, find/replace, visual markers.
- Extended Raw View: raw-side overlay with logical collapsible cards for document head, headers/nav, sections, repeated groups, styles/scripts; preserve exact order/content and line ranges, permit manual grouping.
- Preview/WYSIWYG is one editable visual view, shared live document state with Raw and Extended Raw. Phase 1 text/basic formatting, not destructive structural rewrite. Desktop split with drag splitter, per-file remembered hidden preview. Mobile toggles raw/visual; no split.
- Projects: coloured collapsible groups of tabs; nicknames do not rename disk files. Per-file unsaved indicator and view preference. Save All lists files, changed/unchanged and byte differences, asks before overwriting (original spec includes this safeguard).
- Local Working Save is automatic cache/localStorage working state; Source File Save is explicit disk write through browser permission. Never conflate them.
- Bookmarks are overlays, not HTML; line + nearby-text fingerprint; recover unresolved anchors with user-provided text; floating page up/bookmark toggle/page down.
- Building Blocks are reusable text/code loaded from site JSON, imported/merged/deduplicated by fuzzy matching, side-by-side keep/edit/confirm, downloadable merged JSON; not UI Repository components.
- Markers are editor-only: title bold/red, table, hr, image source, CSS/script, comment/section, bookmark, unsaved and red/amber issue markers.
- Scoped Replace categories: text, images, text/border/background colours, classes, URLs. Do not replace every occurrence of a colour across unrelated properties.
- Check Code: practical structural checker (tags/brackets/quotes/duplicate IDs), error/warning sections in one report, line and start-of-line quote, clickable jump, Copy Report; not a full JavaScript validator.
- Phase 2: smarter card grouping/folding, stronger scoped/project replace, diff, deeper safe visual editing. Phase 3: readability cleanup (indent, blank lines, comments; destructive operations optional), theme/document scan and insertion templates, conversion, JSON tree, CSV/JSON grid, project intelligence, better validation. Do not silently move future roadmap work into Phase 1.

Earlier user-reported issues: large files slow to open, app stalls/Chrome wait/end-task, Find did nothing, hide-preview fixed in supplied ZIP according to user. Requested Find/Replace like Docs/WordPad plus fuzzy settings; direct repository edits preferred over repeated ZIP deliveries. Current resolution not verified. Open original spec questions: exact Extended Raw fullscreen scope, visible vs attribute text replacement, comment style, fuzzy threshold. Save-all confirmation appears both required and listed as an open question; preserve confirmation pending clarification.

### UI Repository / Builder

`tools/repository/requirements-reconstruction.md` is the detailed recovery specification. Component glossary/training tool, live sandbox, prompt helper, Builder Basket and floating/dockable UI Builder. Component data drives sidebar and cards; export uses builder state, not scraped DOM. Include IDs, terminology, examples/use cases, modifications, Code Risk, live sandbox, prompt customizer and copy, basket badge. Duplicate components are allowed in builder; UI starts empty, template on explicit action, clear confirmed, free-text pills commit on blur/Enter, line numbers. Groups/subsections with mobile/desktop flags, alignment, colors, behaviours, interactions, content and links. Colors: group #4b84bf, top #449e92, middle #d27d6c, bottom #9a2f4f; blue metadata, gold sandbox; green active basket, red active builder. Reconstructed v2.4 source and split v0.02 architecture documented; do not infer this is latest shipped version.

### Orgavox

Original August development separated creation/wiring of visible Edit/Effects controls into simple-edit.js and removed duplicated static buttons from index.html while preserving layout. Preserve menu order and single control ownership, idempotent wireAllVisibleUiActions(), import/save/transport, gate/stretch/fades/normalize/transpose/EQ/drive/dynamics/stereo/lo-fi/effects/reverse/snip/delete. PR #7 was reviewed in prior chat; final merge state not independently checked here. Requested audio bulk conversion UI: Import multiple files on left, conversion options middle, output list right, prefix/bulk rename and Populate, save to HDD API chosen output folder; bulk convert button left of Import. Do not assume complete based on separate image Bulk Convert tool.

### Utilities and other projects in the website

- Contact Sheet Thumbs: September user confirmed working. JPEG sheets, selectable files per sheet, estimates of dimensions and size, adaptive thumbnail size, clickable ignored-file count showing names, full filename or numbered label with accompanying TXT key (both options), small legible monospaced font distinguishing 0/O and 1/I, selectable background; direct folder export.
- Filedeletr: mount real directory; parse pasted filename list intelligently; exact match waiting hourglass, absent red X, similar question mark/bold with manual resolution; selected matches only; archive into archive folder or delete with appropriate safeguards. Filename spaces must not cause accidental splitting.
- Capsularius: `tools/capsularius/Capsularius readme.md` detailed design. Local-first real mounted folders; multiple draggable/resizable snap-to-grid windows, list/grid, Library and Recents (10), nicknames/colors without physical rename, fuzzy filtering/deep search, standard keyboard shortcuts, floating preview, confirmed drag/drop copies/moves, copy-verify-remove for physical move, permission-checked IndexedDB handles, PWA standalone. No server upload for routine file management. Requirements are not a full implementation audit.
- Storage Manager: `tools/storage-manager/README.md` governs safety. Browser origin is shared across GitHub Pages repo paths; only audited Organon keys/db names may be touched. Unknown localStorage/IndexedDB/cache/OPFS/cookies untouched. Quick Clean/Clear Selected disposable approved records only. Clear Everything typed CLEAR ORGANON; text storage backup does NOT include media blobs/IndexedDB/cache/OPFS. Register new storage namespaces; no server mappings default, exact content verification plus opt-in for automatic removal.
- Animation Maker, Multi Edit, Auto Cut, SimpleSprite and VidCompressor have current manifest descriptions; consult specific files before extending. Preserve alpha, aspect ratios, actual timing, output quality and local saving as appropriate.

## 6. Related local applications (separate source locations)

These are part of the wider Organon workflow but not necessarily in this website repository. Paths and statuses below come from recent project conversations, not a fresh audit of every folder.

- Organon Packing Manifest — `F:\My Documents\PackingManifest`. Fully local browser viewer with Organon palette; v0.3 reported 2 December with five display modes, manual editing/snapshots, category/subcategory filters and fallback icons. Later decisions: each item/box has own folder, photos directly in that folder (no redundant photos subfolder); photos JPEG for size; edits immediate local working storage, explicit Backup tracking records; multiple images in item/box viewer cycle via hover back/forward; open item in same tab, not another window. Verify latest implementation/backup state before real packing. Do not assume real inventory already exists.
- Organon HDD Review — `F:\OLD\HDD REVIEW`. Local app and audit records MASTER-PLAN.md, DATA-SCHEMA.md, PROGRESS.md, FINDINGS.md, QUESTIONS.md. Audit one folder at a time (selected folder, compare OLD folders, update manifest, recommendations), Google Drive last. User reviews decisions, then execute only approved relocations; TRASH CAN safety folder, not irreversible deletion. Scanner/CSV import earlier reported pending.
- Blender Connector Asset Library — `F:\AI Connectors\BlenderConnector`. Packing Manifest visual template adapted into local asset catalogue (index.html, library.css, library.js, catalogue-data.js, catalogue-interface.md); real/example libraries, no server, v0.04 reported 3 December. Simple Preview reported integrated locally later that morning; check actual files for final state.
- Private personal hub — separate `cinaedvsstudios/cinaedvshub` repository and local checkout, automatic Cloudflare deployment. Prior instruction update GitHub main only, not Cloudflare manually. Onda added before Organon, Organon Gallery after Work, per 23 November chat. Do not confuse private hub with this public productivity website.

## 7. SEO and deployment conventions

Separate website-specific title, description, canonical URL, index/follow, Open Graph/Twitter and WebSite JSON-LD. Each GitHub Pages repository has its own sitemap.xml and separate Search Console URL-prefix property; never reuse unrelated site's metadata. Organon local root has sitemap.xml and Google verification HTML. Verify actual deployment and indexing separately; presence of these files is not proof of search indexing.

## 8. Organon Local Access — separate desktop/MCP product

Product name accepted 1 December: Organon Local Access. Tagline: "Connecting AI to your local workspace." Separate source/workspace under `F:\AI Connectors` (not website checkout). Public Release Plan.md and development subfolders are maintained there; inspect their current contents and master plan before changing connector code. Do not copy private connector data into the website.

Verified 3 December by actual server_info call: version 1.4.8, local stdio, root F:, write enabled, project-permission enforcement reported false; portal http://127.0.0.1:8081/ui. Read/write tools currently exposed in this conversation include listing/tree/search/read/metadata, write/copy/rename/move, queued downloads, document inspection/editing, batch operations and attachment queue. Server also reports registered productivity, operation journal/undo, project configuration and ZIP tools; server registration does NOT guarantee all are exposed to the current ChatGPT client. Discover actual callable schemas before use. Current live write enabled confirmed; this is not blanket permission to operate outside the requested project.

Development history: v1.3.6 document/binary transfer work; 1.4.3 combined productivity/history/backup/undo candidate; later project-configuration package; live 1.4.8 now reported. Parallel development under development/documents, transfers, infrastructure, integration and project-configuration; isolate packages, avoid simultaneous edits to live files, integrate/test before installation. Exact destination paths; no redundant manual transfer workflow if supported; automatic placement or one batch approval, File Queue/Transfer Centre, verify completed transfers; distinguish MCP from GPT Actions.

### Next proposed connector work: 1.4.9 binary upload

User requested a dedicated binary upload function to bridge local files to external generation connectors without Google Drive, Base64 or extra apps for the Leonardo workflow. Leonardo AI–Custom remote HTTP MCP and Organon local stdio are separate. Earlier schema investigation reported create_upload(file,mimeType,originalFilename), get_upload_status(uploadId,waitSeconds), get_model_schema(modelId) and generate; upload negotiation may supply a presigned multipart POST URL, form fields and upload ID, then binary transfer and assetId polling. Exact authenticated payload, fields, supported keyframes and credit usage still need live verification. Prior authenticated custom Leonardo tools unavailable in the relevant session; no live presigned result or asset ID, no generation, no credits spent. Do not treat schema descriptions or plugin creation as successful connection. Use a no-generation/no-credit test first; never upload private data to an arbitrary host. Keep binary transfer targeted to intended authorized service and redact presigned URLs/credentials from logs. This is a proposed connector release, not website v1.56-alpha.

## 9. Development chronology and priorities

- Original project: shared hub, Roman visual system, simple browser tools, design manual and boilerplate.
- May 2026: UI Repository/Code Writer iterative design and large-file/find issues.
- June–July: local image/audio/video utilities, Filedeletr, mobile support, Capsularius and Onda development.
- August: expanded audio/video/image features, Orgavox controls, Artifex FX link and separate SEO setup.
- September: contact sheet utility validated by user.
- November: MotoriClip original GLSL/effect visual overhaul; Onda mobile playback regression/real-device UAT; storage manager safety; private hub continuation.
- December: expanded separate Local Access connector, local Packing Manifest, HDD Review and Blender catalogue. Master documentation added to website checkout 3 December.

### Suggested next-session routing (not a new authorised implementation list)

- If continuing MotoriClip: start from its canonical #79/#83 outstanding status; update only after acceptance.
- If continuing Onda: read latest UAT candidate and device feedback; prioritize open background playback/engine acceptance without destroying user data.
- If continuing Local Access: work in its own development directory and latest release plan; investigate 1.4.9 upload handshake and authenticated provider availability, no generation during verification.
- If continuing Code Writer: verify current Find and large-file performance before altering architecture.
- If continuing Packing Manifest or HDD Review: open their local project files and inspect pending items rather than modifying the website.
- If adding a website module: inspect live entry points and current boilerplate, use lowercase directory/paths, register route in tools.json and storage namespaces if applicable, test both mobile and desktop.

## 10. Documentation maintenance and known gaps

This is a consolidated orientation document, not a replacement for existing detailed module specs. Keep major decisions, locations, module versions and current next actions here; store technical evidence in existing module docs. For a new session the user can simply say "Read the Organon project master and continue [module/task]."

Initial evidence: direct local root/tools listing, tools.json, README, PATCH_NOTES, MotoriClip checklist header and late section, Onda UAT opening and latest tail, Storage Manager README, relevant sections of Capsularius/UI Repository docs; full three original project attachments and available project chat summaries. Some older chats are represented by summaries rather than complete transcripts. No comprehensive source-code, Git status/remote, deployment, device test or every historical QA file was audited for this documentation pass. No code change or version bump required. Recheck uncertain items when they become the active task rather than assuming old status is current.

2026-12-03 — Initial master created; website manifest and live Local Access versions separated; existing canonical MotoriClip/Onda trackers retained; recent related projects and original rules captured. Keep this entry current after substantive work.
