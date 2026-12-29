# MerryConnect · Holiday Wishes

Christmas trees that two people make for each other: start from a template, hang cards on a 3D tree, send it, open the cards one by one, answer invites, and make a tree back. English and Vietnamese (toggle at the top of the sidebar).

## Setup

Requires Node.js 20.19+ (22 LTS recommended).

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests
npm run build      # type-check + production build into dist/
npm run preview    # serve the build
```

`dist/` is a static site; any static host works. Serve it over **HTTPS**: the clipboard is blocked on plain HTTP (except `localhost`). To try it on a phone on your Wi-Fi, run `npm run dev -- --host`.

## Using it

The app has two spaces, switched with the tabs at the top. The sidebar keeps a small playback bar (play, mute); everything else about sound is in Settings. Each keeps its own tree, saved list and progress.

- **My Tree** (gold): building and sending. Templates, editing, Save, Share, JSON and 3D picture export.
- **Received Tree** (*Cây tặng*; rose; named after the sender once a gift is loaded): opening cards, RSVP and the star finale, with no editing. The badge counts unopened cards. Until a gift is loaded it offers *paste a link* and *import JSON*.

| Area | What it does |
| --- | --- |
| Explore Tree | Drag to rotate, scroll or pinch to zoom, hover for a preview, click a tag to open it. |
| Open Cards | Dims the tree and shows progress. Unopened cards glow and pulse, opened ones are dimmed but can be read again. Tap a card to open it, `Esc` leaves. |
| New Tree | My Tree only, at the top of the sidebar: starts a blank tree with the same names and card types. With unsaved changes you can save it to My Trees first, create without saving, or cancel. |
| Build Tree | The tree’s appearance: templates, names, look, gift boxes and finale message in expandable sections. The tree stays live beside it: *Open* mode (default) opens cards and gift boxes, *Edit box* mode picks a gift box. The panel folds down to its title bar. |
| Edit Cards | Cards on Tree and Card Types. Tapping a card on the tree selects it (*Select* mode, default); *Arrange* mode also drags it, in 3D or 2D (Esc cancels, and moves can be undone); the sliders under the selected card place it precisely. Gift boxes still open. The panel folds down too. |
| Gift Gallery | In My Tree: all cards, filterable by card type or unopened. In the Received Tree tab: only the cards already opened, with an *Opened X / Y* counter. |
| My Trees / Received Gifts | The saved list of the current tab: open, export, delete (and copy, in My Tree); paste a link or import a JSON file. |
| Settings → Backup & Reset | Export everything (saved trees, unsaved drafts, opened cards and replies, photos) as one JSON file; restore it by adding to or replacing what is here; or delete all trees on this device after typing a confirmation word. On My Tree it also opens the sample tree and resets opened cards. |
| Settings → Music & Ambiance | ⚙️ in the top bar, on both tabs. Holiday jazz (with a video backdrop if a video is configured), synthesised music, chimes, fireplace, snow wind. Only these built-in sounds can be played. Press Play first: browsers block autoplay. |

**Templates:** Classic Warm, Frosted Minimalist, Trip Memories (polaroids), Weekend Date Night (tiered, with an invite and love notes), Rose Romance, First Christmas Together, Winter Cabin & Cocoa, Long-Distance Love Letters, Midnight Starlight, Cozy Dalat Getaway, Beach Getaway, Year-End Gratitude. Pick one, then choose *Apply style to current tree* (silhouette, colours, lights and topper change; cards and decorations stay) or *Create new tree from template* (a fresh tree with sample cards; if the current one has unsaved changes you are asked first, and it is kept in My Trees). Edit them in `src/data/templates.ts`, or make new ones with [AI](#ai-template-generator).

**Invites** have a date, time, place and optional time slots. The recipient accepts or declines on the card.

**Look:** *Build Tree → Lights & decorations* has presets plus a hue slider, colour picker and hex field for the foliage, the fairy lights and the ornaments, and a choice of toppers (star, crystal snowflake, angel, ribbon bow, crescent moon, bell, heart).

**Tree kinds:** classic pine (with its five silhouettes), gear machine, tiered cake, candy swirl, minimal bonsai, aurora crystal, snowman, snow globe, gingerbread house, sakura lanterns and gift tower, each with its own body, materials and ornaments. Change it in *Build Tree → Lights & decorations*. AI generation picks one from your description; if the model answers with none, an unknown one or plain pine, words such as *cơ khí*, *robot*, *bánh kem* or *cake* decide. A named object (*người tuyết*, *quả cầu tuyết*, *nhà bánh gừng* or *ngôi nhà*, *hoa anh đào* or *đèn lồng*, *tháp quà*) wins over both the model and *cây thông*. Trees saved earlier stay classic pines.

**Occasions:** *Build Tree → Occasion* switches between Noel, New Year and Tết; the sky and what falls change with it (snow, gold confetti, blossom petals), and the choice travels in links and backups. On New Year and Tết trees, tapping the empty sky sets off a firework and *Firework Show* a short volley (not while arranging cards or editing boxes). Fireworks sound only while audio is playing, and keep still when the device asks for reduced motion. The *New Year Countdown* and two *Tết* templates (mai and đào) set the whole look.

**Scenery:** behind the 3D tree stands a town packed onto snowy terraces, with a clock tower and sky lanterns, at Noel, and a lantern-hung courtyard town of curved tiled roofs below misty mountains at Tết and New Year, with distant fireworks now and then at both. It holds still when the device asks for reduced motion or has two cores or 2 GB of memory at most.

**Side panel:** on tablets and computers, drag the inner edge of *Build Tree* or *Edit Cards* to set its width (320 px to 45% of the window; remembered), or put it away with » (also Esc, or \ to toggle). The panel slides, and the tree reframes with it frame by frame (instantly with reduced motion); a reload keeps the panel as it was. On phones it is a sheet at the bottom.

**Tết:** the boxes under the tree become **lì xì** envelopes, each opening with a lucky wish plus your voucher and note. Cards hang as mini lì xì (gift and envelope shapes) or **thẻ lộc** (the others), and baubles become lucky coins; the cards themselves are not changed, so another occasion shows their own shapes again. The *Tết blossom* tree kind has yellow apricot (mai) or pink peach (đào) blossom and red lanterns. The AI generator recognises the occasion from the model or from words such as *Tết*, *lì xì*, *hoa mai*, *giao thừa* or *countdown*; a theme that names no holiday leaves the tree's occasion as it is.

**Gift boxes:** with the *Presents* decoration on (*Build Tree → Gift box surprises* switches it on), each of the six boxes under the tree stays shut until it is tapped, then opens with a heart, star, snowflake or fireworks burst. There you can also pick a box's surprise, add a badge or voucher and a note, and preview it. In Build Tree, tapping a box opens it; in *Edit box* mode it picks the box for editing. Opened boxes are remembered per tree and tab, and do not count towards the finale.

**Card types:** memories, wishes and invites are built in. Add your own (name, icon, colour) in *Edit Cards → Card Types* or from the card form. They belong to the tree, so they travel in links and JSON. Deleting a type that is in use asks where to move its cards. Single cards (memory, wish, invite or your own type, with optional photo) are added, edited, placed and deleted in *Edit Cards → Cards on Tree*; selecting a card opens its form under its row. Voucher cards from older versions are turned into wishes when loaded.

The topper stays locked until every card has been opened, then reveals the finale: a summary of all the cards, each of which opens again from there.

Delete a tree from its saved list, or a gift with 🗑 on the Received Tree tab. It also leaves the screen; the newest remaining one takes its place, or the empty state. For a gift this forgets opened cards and replies, so opening its link again starts fresh.

## AI template generator

*Build Tree → Templates → Generate with AI* turns a short description into a template: preview it, apply or create as above, and optionally keep it under *My templates* (stored in this browser).

Ask for concrete things (card types, characters, senders, a number of cards, e.g. *“3 loại thiệp tới từ 3 vị tướng ngẫu nhiên”*) and the template also carries its own card types (up to 8) and written cards (up to 20). Applying it keeps the cards you have, registers the types and hangs the new cards; applying it again adds nothing twice. It also titles the tree, unless you already named it. The limits of 20 card types and 60 cards per tree still hold.

Ask for gift boxes under the tree (e.g. *“hộp quà mở ra trái tim”*) and the template also carries up to 6 of them, each with a surprise (heart, star, snowflake or fireworks) and optionally a badge, note and colours. If the model leaves them out, the surprise words in the prompt are used. Applying it puts them in boxes you have not customised; a matching box already there counts, so applying again adds nothing.

This is the only part that needs a server: `api/generate-template.ts`, a Vercel Function. The keys stay there.

| variable | meaning |
| --- | --- |
| `OPENROUTER_API_KEY` | tried first |
| `OPENROUTER_MODEL` | default `google/gemini-3.8-flash` |
| `GEMINI_API_KEY` | fallback, or the only provider if there is no OpenRouter key |
| `GEMINI_MODEL` | default `gemini-3.5-flash-lite` |

Gemini is tried when OpenRouter answers 402, 408, 429 or 5xx, takes over 25 s, cannot be reached, or returns something that is not JSON. A rejected key or request (400, 401, 403, …) is reported instead. The reply is checked field by field: bad colours, shapes and names are replaced with safe defaults.

OpenRouter is asked not to use hidden reasoning, which can take most of a minute; a model that insists on it is asked again without that setting. If requests time out, pick a smaller or *lite* model.

**Local development:** put the variables in `.env.local` and run `npm run dev`; the dev server answers `/api/generate-template` itself (restart after editing). Without keys the app says that AI is not set up. To try the UI with no keys or cost, set `AI_TEMPLATE_MOCK=1`. `npm run preview` and static hosts have no endpoint.

**Deploying:** import the project into Vercel (framework preset *Vite*) and add the variables in the project settings. See the note on the large music file below.

**Cost and abuse:** the endpoint has no login or rate limit, so anyone who finds your site can spend your quota. Set a spending limit on both accounts, or add rate limiting in your host's firewall. The description you type is sent to the provider.

## Why there is no backend

Apart from the optional AI generator, there is none. For one couple, the link or JSON file is the whole delivery: the tree is inside it, the app is static files, and everything else stays in each browser. There is nothing to run, pay for or secure. Add a server when you need one of these:

- **Short links with full-resolution photos.** Links carry smaller copies, so originals travel as a JSON file.
- **Two-way sync.** Edits, opened cards and RSVPs do not flow back.
- **Spoiler protection enforced by a server.** Hidden titles and the star lock are courtesy only: anyone with the link or file can read every card.

The optional REST adapter below covers the first one.

## Where trees are kept

- The tree on screen and your saved trees are in **IndexedDB**, so photos keep their quality. A small listing index, opened/RSVP state and the language are in `localStorage`.
- Uploads: up to 25 MB per file. Photos keep the original file unless it is over 8 MB, over 3000 px, or not JPG/PNG/WebP/GIF.
- Everything stays in that one browser. Clearing site data deletes it, and Safari can clear sites that have not been visited for a while, so keep JSON backups (*Settings → Backup & Reset*).
- A backup holds trees, opened-card state and the edit keys of your live links (so keep it private), not settings or API keys. Adding one never changes an existing tree: a different version arrives as a copy marked *(backup)*. A single-tree JSON file can be restored the same way. A damaged file is rejected as a whole. Restore and reset do not touch the cloud backend.
- A tree from the previous version of the app is migrated automatically; the old copy is left in place.

### Live share links (optional, Supabase)

A `#tree=` link is a snapshot: it never changes. With a free Supabase project, *Create & Share Tree* also offers a **live link** (`#live=<id>`) that stays the same while the tree behind it changes.

**Set up**
1. Create a project at supabase.com (the free plan is enough; pick the region closest to your readers).
2. Paste [`supabase/live-share.sql`](supabase/live-share.sql) into its SQL Editor and run it.
3. Set these in `.env.local`, and in the host's environment variables, then rebuild or redeploy. Use the **publishable** key only, never a secret or `service_role` key.

The URL is the project's address alone, with no `/rest/v1` after it (the app strips one if pasted).

```
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

**How it behaves**
- Once a tree has a live link, its changes are sent by themselves about a second after you stop making them; 💾 Save sends at once. The tree's header says whether the link is up to date. Text still in the card form is not sent until you hang or save the card.
- The other `#tree=` link in the Share window is a snapshot and never updates.
- A recipient gets the change at once through Realtime, and otherwise on returning to the tab or within a minute. Opened cards stay opened.
- Anyone with the link can read the tree. Changing or removing it needs the edit key, which stays in your browser and in your full backups, never in a link or a single-tree JSON file.
- Uploaded photos are shrunk (at most 1280 px) before upload; one tree may take up to about 4.5 MB.
- *Stop sharing* removes the online copy. People who opened it keep their last one. Deleting a tree or resetting the app does **not** stop its link, so stop sharing first.

**Limits to know**
- A free project is paused after about a week of little activity; live links then stop working until you resume it in the dashboard. A scheduled daily request can help keep it awake.
- Anyone who can open your site can create shares, so the free database (500 MB) can be filled by others.

### Optional cloud backend

Set `VITE_STORAGE_API_URL` (and optionally `VITE_STORAGE_API_KEY`) to mirror saved trees to your own server and to get short share links that carry all media. The server implements:

| request | does |
| --- | --- |
| `PUT /trees/:id` | stores the JSON body |
| `GET /trees/:id` | returns it |
| `DELETE /trees/:id` | deletes it |

It needs CORS for your site, and a body limit large enough for photos (tens of MB). The key is compiled into the site, so anyone who can open the app can read it: protect the server some other way if that matters. It mirrors saves; it does not sync the library between devices. For Supabase or Firebase, implement `RemoteTreeAdapter` in `src/services/treeStorageService.ts` (not included).

## Giving and giving back

There is no server unless you add one. A tree travels as a link or a file.

1. **Build:** start from a template and make it yours.
2. **Send:** *Build Tree → Create & Share Tree*. Choose whether they can only view or also edit, then:
   - **Link / code:** the tree is compressed into the URL after `#`, which is not sent to the web host. Uploaded photos travel inside the link as smaller JPEG copies (the link aims for under 64,000 characters, at most 200,000); any that still cannot fit are left out, and both you and the recipient are told. Bundled and `https://` photos are kept as they are. A link with photos is long and some chat apps cut long messages: send the JSON file if it does not open. The app must be deployed somewhere they can reach.
   - **JSON file:** everything, including uploaded media.
3. **Receive:** opening the link saves the gift to the Received Tree tab and greets them with the sender's name and optional note (written in the share dialog). *Open Tree* starts Open Cards, with music unless they turn it off. A JSON file goes in through the empty Received Tree tab or *Received Gifts*. Importing from *My Trees* asks whether the file is a gift or your own backup. Until a card is opened it is left out of the gallery and the sidebar, and its polaroid photo stays off the tree.
4. **Give back:** *Create a Tree Back* (Received Tree banner, or the finale behind the star) switches to My Tree with the names swapped and asks for a theme. It carries over none of the sender's cards. If the gift was shared as *Also edit*, *Add to it in My Tree* makes an editable copy there instead.

Someone who receives a gift and has no tree of their own finds an empty state in My Tree, with *New Tree* and *Browse Templates*; the sample is not shown to them.

A visit without a share link opens My Tree. A reload stays on the current tab, and reopening a link for a gift already held shows no greeting. A broken or expired link shows a banner with paste and JSON import.

Changes do not sync: send a new link or file after editing. Opened cards and RSVPs stay on the recipient's device.

Notes:

- Anyone with a link or file can read every card in it. Treat it as private.
- View-only and the star lock are rules between two people, not security.
- Anyone who opens your deployed app without a gift link sees the built-in sample (its cards and photo) in My Tree.

## RSVP answers

An invite answer is saved on the recipient's device only. Nothing is sent to the builder, so the recipient tells them directly.

## 3D images and the AI render service

*Generate 3D Image* renders a 1600×2000 PNG with bloom from one of four angles, with an optional frame, entirely in the browser. Without WebGL it draws a flat illustration instead.

To add an AI render, set these in `.env.local` and restart or rebuild:

```bash
VITE_RENDER_API_URL=https://your-proxy.example.com/render
VITE_RENDER_API_KEY=            # optional, sent as "Authorization: Bearer …"
```

An **Enhance with AI** button appears. The adapter in `src/services/treeRenderService.ts` sends `POST multipart/form-data`:

| field | content |
| --- | --- |
| `image` | the unframed PNG snapshot |
| `prompt` | a text description of the tree's style |
| `scene` | JSON: style, palette, lights, topper, category and shape of each item |

Card text, names and card photos are not sent (polaroids are blank in this snapshot). Reply with an `image/*` body, or JSON `{ "imageUrl": "…" }` or `{ "imageBase64": "…" }` (PNG). On an error or after 90 s the local render is shown instead. An `imageUrl` must allow CORS.

Vendor APIs differ and none is wired in. Either put a small proxy in front that translates the request above, or replace `httpRenderAdapter` with your own `TreeRenderAdapter`. **Never ship a real vendor key in a `VITE_` variable**: it is readable by anyone who opens the site. Keep it in the proxy.

## Sample cards and bundled photos

The sample cards are in `src/data/seed.ts`; the app opens in Vietnamese. The photo `src/data/LH.jpg` is built into the site, so **anyone who can open your deployed app can see it**. Trees refer to it by the key `bundled:da-nang` (see `src/lib/photos.ts`), so it also travels in share links.

## Music and video backdrop

The music follows the holiday of the tree on screen, however it was chosen (by hand, AI template, received gift): Tết plays `public/media/tet-instrumental.mp3` (about 50 MB), everything else the jazz below. *Settings → Music & Ambiance* can hold one track, or the synthesiser, whatever the theme. Files in `src/data/` are not served; a track must be in `public/` and committed to reach a deployment (`*.mp4` is git-ignored, and GitHub refuses files over 100 MB).

A cat lives by the tree: it walks round it, washes, and curls up at Noel or lounges at Tết; tap it for a meow or a purr (made with Web Audio, no files), or switch it off in *Settings*. When an AI prompt names another holiday than the tree's, the app asks before changing theme and music.

The default track is `public/media/holiday-jazz-ambience.m4a` (AAC, 64 kbps, about 30 MB), committed to Git so every deployment has it. It is streamed only after Play is pressed. If it cannot be loaded the app says so and plays synthesised music. Use music you have the right to use and to publish.

It was made from the original video with:

```bash
ffmpeg -i holiday-jazz-ambience.mp4 -vn -c:a aac -b:a 64k -movflags +faststart holiday-jazz-ambience.m4a
```

**Video backdrop:** *Settings → Music & Ambiance* offers *Cozy Video Backdrop* only when the track is a video. The 118 MB MP4 is too large for Git and Vercel, so host it elsewhere and set `VITE_AUDIO_TRACK_URL` to its direct `https://` file URL. For local use only, `VITE_AUDIO_TRACK_URL=./media/holiday-jazz-ambience.mp4` also works.

To use another default, set `VITE_AUDIO_TRACK_URL` (for a local file, put it in `public/` and leave `public/` out of the address, for example `./media/your-song.mp3`).

## Project layout

```
src/
  App.tsx              modes, dialogs, keyboard handling
  store.tsx            current tree + progress state
  components/          sidebar, panels, card modal, finale, 2D fallback
  three/               scene builders (shared by live view and export), R3F canvas, bloom
  services/            treeStorage, treeRender, audioEngine, templates (AI + library)
  lib/                 layout, colours, card types, share/import validation (+ tests)
  data/                seed.ts (sample cards), templates.ts
api/                   Vercel Function for the AI generator
server/                its provider fallback logic (also used by the dev server)
```

Append `?2d` to the URL to preview the flat fallback.
