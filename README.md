# J.A.R.V.I.S.

## Autonomous Mission Mode

Run `Start-JARVIS-Missions.cmd` or select **APPS → Missions**. Try **Sample business** with a ₹2,000 budget. See the [setup, examples and 60-feature coverage table](docs/MISSIONS.md).

## Commands and daily briefing

Open `Start-JARVIS-Offline.cmd` or `Start-JARVIS-Desktop.cmd` and press **Ctrl+K** before or after voice startup. Search by tool name, category or example. Pick a suggestion, edit its input and press Enter to run. Try `tool quadratic 1 -5 6` or `Aaj ka kya update hai?`. The briefing combines due tasks, CPU, memory, disk and the latest local Studio export. Generic questions use the configured model. Connected account reports need their own credentials.

## Reactor interface

Use `Start-JARVIS-Desktop.cmd` or `Start-JARVIS-Offline.cmd` for the blue triangular reactor and live local CPU, memory and home drive readings. Click the core or press Space to start. The ring opens Apps, Voice and Learn. Choose **3D View** to return to the original scene. The browser remembers your selection. Dashes indicate missing readings.

## Free local Studio

Run `Start-JARVIS-Studio.cmd` or choose **APPS → Studio** to export a vertical MP4, cover, editing projects and dropshipping drafts. [Setup and input formats](docs/STUDIO.md)

On Windows, [opt in to “Wake up, Jarvis” at sign-in](docs/WINDOWS-WAKE.md) to open the HUD with a local wake phrase.

## Growth and business apps

Run `Start-JARVIS-Apps.cmd` for a standalone dashboard or open **APPS** in Desktop mode. Browse 166 entries, use six CSV analysis modes, estimate COD returns and build campaign links. See [Apps and optional report setup](docs/APPS.md) for the 23 read-only report adapters.

## Personal learning

Start `Start-JARVIS-Offline.cmd` or `Start-JARVIS-Desktop.cmd`. Open **LEARN** on the blue screen to teach by typing. Close the panel and initialise for speech. Try “Jarvis, seekho marks matlab exam score” and then “skill marks 40 10 4 1”. The result should be 150. See [Learning by voice and examples](docs/LEARNING.md) for training, testing, corrections and local storage.

## Blue HUD and multilingual speech

![JARVIS startup screen](docs/blue-hud.png)

Open **Voice** before initialising or while JARVIS is on standby. Try **Play sample**, pick a voice marked Natural or Neural when available, and adjust pitch and speed. Defaults are 0.87 and 0.92. Changes are saved per browser origin. Online voices and browser dictation can require internet access. Configured ElevenLabs transcription can still handle the microphone independently of the playback selector. Choose **Configured provider** for a previously configured Kokoro or ElevenLabs playback setup. Browser pitch and speed apply only to browser playback.

Hinglish uses en-IN for browser recognition and Indian English for Roman text. Devanagari sentences select Hindi. Other scripts use best-effort matching. For Hindi dictation or a language sharing a script with another, choose the specific language. The selector includes 67 presets, device languages and a custom locale field. Device voices, recognition and the selected chat model determine actual coverage. The selector does not translate text. Press Space if the recogniser misses the wake word.

Try “Hey Jarvis”, “जार्विस”, “thoda dheere bolo”, “awaaz heavy karo”, “Hindi mode”, “Hinglish mode” or “normal voice”. Voice adjustments select browser playback. In Cloud or Ollama mode, try “hisaab karo square root 81”. Multi-word tool names can use spaces. Hindi shortcuts include “कैलकुलेटर खोलो” and “आज के काम” with the corresponding desktop permissions.
## Workflow studio

Open **TOOLS → Workflow studio** to chain operations, create batch reports or run 18 recipes. For folders, launch `Start-JARVIS-Batch.cmd`. See [setup and command examples](docs/WORKFLOWS.md).

## Local toolkit · 502 commands

Windows with Node 22.12+ can open `Start-JARVIS-Tools.cmd` directly. This starts a loopback-only dashboard. No package install, model, API key or microphone is needed. On macOS/Linux run `node scripts/tools.mjs` and open the printed address. Close the terminal to stop it. Favourites belong to the browser origin, so they may reset when the port changes.

In the full HUD use **TOOLS**. Cloud and Ollama chat modes also accept direct commands such as `tools video`, `tool quadratic 1 -5 6`, `hisaab karo study-daily-target 2423 100 115` and `tool convert-length 5 km m`. Enter only the name after `tool` for usage. The bridge handles these before model chat. For private input use the standalone page because speech transcription and the original Claude mode have separate data flows.

Each name counts one callable operation. See [the tool list](docs/TOOLS.md). These utilities are separate from the 500 broader roadmap targets. Examples exercise every entry. Selected formulas have independent answer checks. Calculators assume meaningful inputs and standard textbook conditions, with floating-point results rounded to 13 significant digits. Check units, signs and valid domains yourself. Trig angles are in degrees, inverse circular functions return degrees, linear equations use ax + by = c and dx + ey = f, polynomial coefficients go highest power first. Text limits and media sizes are estimates. Workflow drafts and links do not publish anything.


A browser voice assistant with an Iron Man holographic interface. Say
**"Hey Jarvis"**, he wakes, listens, and does real things through your tools —
searches the web, generates images, drives your phone, reads your mail. The face
is a web page (React + Vite + Three.js + custom GLSL). The brain is Claude Code,
run headless as a library.

**In the original Claude Code mode**, Claude Code is the only subscription. No API keys, no OpenAI
account, no cloud bill — the brain runs on your existing Claude Code login, and
the heavy work (the model itself) runs on Anthropic's servers, so even a low-end
laptop only has to draw the interface. **ElevenLabs is an optional add-on** that
gives JARVIS a much better voice and sharper hearing; without it he speaks and
listens through the browser's own speech, and everything still works.

---

## Run without Claude Code

On Windows, double-click `Start-JARVIS.cmd`. It installs missing dependencies, opens the local key file on first use, and starts the bridge and HUD.

For manual setup, use Node.js 22.12+ (a current Node LTS is recommended) and Chrome or Edge.
If dependencies are not installed, run `npm ci`. Copy `.env.example` to
`.env.local` and set `GEMINI_API_KEY` and/or `GROQ_API_KEY` there. Keep the
keys on your machine and use free-tier provider projects if you want to avoid
charges. Do not put a real key in `.env.example`, GitHub, or a Vite variable.

```bash
npm run setup -- --cloud
npm start -- --cloud
```

Open the printed localhost URL, click **INITIALISE**, and use the existing
voice controls. This mode keeps the HUD and streams text to the existing
speech pipeline. Gemini is tried first; Groq is used if Gemini is unavailable
or rate-limited and has not yet started an answer. Chat text and recent chat
context go to the provider that answers, and may go to both on fallback.
No cloud login or paid Claude subscription is required. This mode does not
include Claude's MCP integrations, file tools, or browser control.

To additionally enable three direct local commands, start with
`npm start -- --cloud --local-apps` and open `http://localhost:5173`.
Say or type **open calculator**, **open notepad**, or **open file explorer**.
Linux supports the matching GNOME apps if installed. Only these exact user
commands are accepted; the AI cannot start apps or run shell commands.

## Windows desktop controls (opt-in)

Double-click `Start-JARVIS-Desktop.cmd` rather than the normal launcher.
Use native Windows, not WSL; run as your normal user. The blue HUD and the
Gemini/Groq setup are unchanged. Start each explicit local command with
**desktop**; say it or enter it in the HUD:

- `desktop windows` lists open windows in a private HUD panel.
- `desktop select 2` binds input to window 2 from that list.
- `desktop focus` switches to the selected window when Windows permits it.
- `desktop type Hello from JARVIS` types literal text without submitting it.
- `desktop press tab`, `desktop press enter`, `desktop press ctrl+l`,
  `desktop press ctrl+t`, and `desktop press ctrl+tab` work in the selected window.
- `desktop move 120 80`, `desktop click 120 80`,
  `desktop right click 120 80`, and `desktop double click 120 80` use coordinates
  relative to the top-left of the window's content area.
- `desktop scroll down 3` scrolls when the pointer is inside that window.
- `desktop screenshot` saves a PNG of the desktop in
  `%LOCALAPPDATA%\JARVIS\Screenshots` without uploading it.
- With [FFmpeg](https://ffmpeg.org/download.html) installed on your PATH, put a
  source video straight in your Windows Videos folder. Enter
  `desktop trim video "clip.mp4" from 0 to 15` (seconds) to make a new MP4.
  The output is saved in a new folder under Videos; the original stays untouched.
  This does not upload anything or attempt a full editing timeline.
- `desktop release` clears the selected window. Exit JARVIS to disable control.

This mode only accepts these direct commands on the local HUD. A cloud model,
web page, or AI-generated response cannot issue them. Window titles, desktop
command payloads and screenshots are not sent to Gemini or Groq. Browser voice
recognition, if used, has its own privacy settings; type sensitive local
commands rather than dictating them. Elevated windows, the lock screen, and
input when Windows refuses to focus the target are not supported. This is
manual desktop control, not an autonomous agent that reads and acts on your
screen. It uses the built-in Windows PowerShell helper; if execution policy
blocks scripts downloaded in a ZIP, use a Git checkout or review the helper
and unblock that one file in Windows Properties. Do not disable your machine's
execution policy.

## Find and open installed Windows apps

From `Start-JARVIS-Desktop.cmd`, say **Show installed apps**, **Find app Excel**,
**Open Google Chrome**, or **VS Code kholo**. An exact known app opens directly.
For ambiguous matches, pick the number on the HUD: **Open app 2**. Close or
rename an app and the next search re-reads the active user's Start menu.

JARVIS uses the Windows Start-menu app catalog ([Microsoft reference](https://learn.microsoft.com/en-us/windows/configuration/store/find-aumid)).
An application that is not registered there (for example, some portable EXEs)
does not show up. JARVIS does not install missing apps, run supplied executable
paths, or grant access to any online account. App names never go to the model.
Opening a program is not the same as integrating with its API or signing into
its accounts. For already-open windows, the existing **desktop windows**,
**desktop select** and keyboard/mouse commands still work.

## Practice quiz from your saved flashcards

Type `study quiz 5 Business Law` in Desktop or Offline mode (or omit the
topic for a mixed quiz). JARVIS picks up to five saved cards and presents
them one at a time. Use `study answer: your answer`, `study quiz skip`, or
`study quiz stop`. The result counts exact normalized matches, so review
differently worded answers yourself. A quiz does not update review dates
or keep a record of answers; it ends when the JARVIS bridge stops.

## Local system snapshot

Type **system status** or say **PC ka status** in the Desktop or Offline HUD.
JARVIS measures CPU activity over a short sample and shows logical CPUs, free
and total RAM, home-drive space and system uptime. Refresh by asking again.
It does not change settings or send hardware information to model providers.

## Read and search documents locally

Place ordinary files directly in `%USERPROFILE%\JARVIS\Documents` (create the
folder if needed). In the Desktop or Offline HUD, type:

- `docs preview "Business Law.pdf"` shows a local text preview.
- `docs find "consideration" in "Business Law.pdf"` shows up to 12 matching
  lines. Line numbers refer to extracted text, not PDF page numbers.
- `docs stats "revision.md"` counts extracted lines and words.
- `docs summarize "revision.md"` drafts a summary of a bounded excerpt using
  your local Ollama model. It is disabled except in **Start-JARVIS-Offline.cmd**.

TXT and Markdown use UTF-8 and can be up to 512 KB. Text-based PDFs can be
up to 12 MB; install Poppler and add `pdftotext` to PATH, then restart JARVIS.
Only the first 30 pages are read; scans without embedded text need separate
OCR. The commands are read-only, and document contents do not go to a cloud
model or get added to chat history. Type these commands if you do not want
their filenames or search terms sent to your browser’s dictation service.

## Multi-clip video editor

Open `Start-JARVIS-Desktop.cmd` with a full [FFmpeg](https://ffmpeg.org/download.html)
build (ffmpeg, ffprobe, libx264 and libass) on your Windows PATH. Put up to
eight footage files in a project folder inside your Windows **Videos** folder
(e.g. `Videos\Lavrisez`). Name the clips `01-intro.mp4`, `02-product.mp4`
and so on to set their order. MP4, MOV, MKV and WebM are supported.

- **One-step final:** `Edit project "Lavrisez" into a 15-second Short`.
  You can also say `"Lavrisez" ka 15-second Short bana do`.
- **Preview first:** `Preview project "Lavrisez" as a 15-second Short`, then
  `Export edit EDIT_ID` for the final MP4. The job ID and results appear on
  the HUD. Say `Edit jobs`, `Status edit EDIT_ID` or `Cancel edit EDIT_ID`.
- Short, Reel, landscape video and square video are supported, from 6–90
  seconds. Add **cinematic**, **dynamic** (default) or **clean** to choose the
  treatment. If the supplied footage is shorter, the output is shorter.
- Optional project assets: `music.mp3` (or `music.wav` / `music.m4a`),
  `logo.png`, `captions.srt`, and `edit.json`. The SRT timestamps apply to
  the finished timeline. With no SRT the editor does not transcribe speech.
  An optional edit.json can provide `hook`, `endCard`, `brand`, a filename
  `order` array, `transition: "cuts"` or `fit: "contain"`.
  The default adds titles, motion in the dynamic/cinematic presets, grading,
  transitions and audio balancing. Music ducks under clip audio if supplied.
- Files are written to a new `JARVIS-montage-*` folder under Videos. Source
  media stays untouched. A JSON report lists the cuts and output dimensions.
  Renders run locally in the background while JARVIS and Windows stay on;
  job IDs are held in memory, but output files survive a restart.
- To prepare a private upload of a finished render, say
  `Upload edit EDIT_ID to YouTube as "My title"`. The separate OAuth and
  upload confirmation requirements below still apply.

The edit uses a template and your clip order rather than analyzing what
happens in each clip. It is not a full interactive video-editing timeline.

## Creator workflows

Open `Start-JARVIS-Desktop.cmd`. These phrases run local workflows, without
handing your computer or credentials to an AI model. Filenames and titles
should be quoted when typed. Hinglish is also supported, for example:
`"clip.mp4" ko 2 se 12 tak trim karke YouTube pe "Launch" naam se upload kar do`,
`Lavrisez ke liye marketing plan bana do` and
`lavish-demo naam ka Telegram bot bana do`.

- **Trim and prepare a YouTube upload:**
  `Trim "clip.mp4" from 2 to 12 and upload it to YouTube as "Lavrisez teaser"`.
  Put the clip in your Windows Videos folder. FFmpeg makes a separate MP4;
  then the HUD shows its filename, title, verified channel and private
  visibility. Enter the one-time `Confirm upload` code shown on the HUD
  only after checking. To skip editing, say
  `Upload "clip.mp4" to YouTube as "Lavrisez teaser"`.
  For safety this version handles only private MP4 uploads up to 32 MiB.
  `Cancel upload` discards a pending preview. If an upload was interrupted,
  check Studio before retrying, since the network may have completed it.
- **Draft a creator pack:**
  `Creator pack for a Lavrisez launch teaser aimed at streetwear buyers`.
  This sends your brief, but not your files, to Gemini/Groq. JARVIS saves
  titles, description, thumbnail notes, a short hook and a promotion plan
  as Markdown under your local `JARVIS` folder. It does not post the drafts.
- **Create and test a Telegram starter:**
  `Build a Telegram bot named lavish-demo`.
  JARVIS writes a dependency-free Node project with `/start`, `/help`
  and `/ping`, then runs an offline test. It does not create a Telegram
  account, connect a bot token, add custom features or deploy the project.

Optional YouTube setup: enable the YouTube Data API for your Google project
and authorize the intended channel with an OAuth **access token** covering
`https://www.googleapis.com/auth/youtube.readonly` and
`https://www.googleapis.com/auth/youtube.upload`. Put it in `.env.local` as
`JARVIS_YOUTUBE_ACCESS_TOKEN`, restart, and never expose it in chat or in
`VITE_` variables. This build does not perform Google sign-in or refresh the
token; refresh it through your own OAuth setup when it expires.
[Official OAuth guide](https://developers.google.com/youtube/v3/guides/authentication).

Keep JARVIS connected and your machine awake while a task is running. This
build does not run jobs after the computer sleeps, auto-publish to Instagram,
create accounts, or purchase or provision hosting.

## Instagram Reels and posting windows

Use `Start-JARVIS-Desktop.cmd`. You can generate a **local animated text
Reel** without connecting Instagram. JARVIS drafts four lines from your brief
with Gemini/Groq, then renders a silent vertical H.264 MP4 locally using
FFmpeg with libass and libx264. It does not generate photorealistic footage or
a voice-over. No model sees the local media file or Meta token. The token is used with
Meta to verify the account; the media is sent only after a specific approval.

- `Create Instagram Reel about "Lavrisez launch"` renders the local MP4.
  For an end-to-end preparation, say
  `Create Instagram Reel about "Lavrisez launch" and prepare upload`, or
  add `at suggested time`. If there is no account or no supported timing
  data, the MP4 remains available and no post is scheduled.
- `Instagram plan for a 15-second streetwear teaser` saves a Markdown brief
  with a hook, shot list, caption and two growth experiments.
- `Instagram posting time` compares three-hour posting windows using the
  median of likes plus comments on recent eligible account Reels. It needs
  at least three distinct posting dates in each of two comparable windows
  and excludes Reels less than 48 hours or more than 60 days old. This is a
  test suggestion, not a claim that time caused engagement or a promise of
  reach. The machine's timezone is used unless configured.
- `Prepare Instagram reel "clip.mp4" about "product teaser"` uses a local
  Videos MP4 up to 32 MiB and drafts a caption. To supply the exact caption,
  use `with caption "your caption"` instead of `about`. You can also
  use `Prepare Instagram edit EDIT_ID` or `Prepare Instagram generated reel`.
- Publishing requires the displayed `Instagram confirm 123456` command,
  after reviewing the **account, file, caption, disclosure and time**.
  This publishes a Reel through Meta, not a private draft. Add
  `at "2026-12-11T19:00+05:30"` with your own future date and offset to
  schedule 1 minute to 24 hours ahead. JARVIS must keep running and the PC
  must remain awake; jobs are in memory, and a missed window of more than
  two minutes is not retried. If a publish response is unclear, check the
  profile rather than posting again. Use `Instagram status`, `Instagram
  reel status` or `Instagram cancel` for the corresponding job.
- Generated motion-graphics Reels automatically include Meta's AI disclosure
  flag. To flag an externally AI-generated MP4, add `with AI disclosure`
  to the prepare command.

**Connect for publishing:** This path uses the [Meta content publishing API](https://developers.facebook.com/documentation/instagram-platform/content-publishing)
with Facebook Login for Business and a Facebook Page token linked to an
eligible Instagram professional (Business or Creator) account. Your Meta app
and token need the applicable publishing permissions and access level,
including `instagram_basic`, `instagram_content_publish` and
`pages_read_engagement` for this path. Approval requirements can differ for
accounts the app does not own or manage. Add only the local token to
`.env.local` as `JARVIS_INSTAGRAM_PAGE_TOKEN` and restart. Optional:
`JARVIS_INSTAGRAM_TIMEZONE=Asia/Kolkata` and `JARVIS_INSTAGRAM_API_VERSION=v27.0`.
Never put a token in chat, GitHub or a `VITE_` variable. This build does not
perform Meta sign-in, refresh the token, pay for ads, buy followers, or
automatically publish other brands' content.

### Local dropshipping order audit

Say `store template` to create a blank CSV in `~/JARVIS/store-inbox`. Copy it to
`orders.csv` and fill one row per order. Keep only the template columns; do not
include names, phone numbers, email addresses, delivery addresses or payment
details. Use a non-personal order ID, a date in `YYYY-MM-DD`, and these values:

- Payment status: `unpaid`, `partial`, or `paid`, measured against gross receipts
  **before** refunds.
- Fulfillment status: `pending`, `fulfilled`, `cancelled`, or `returned`.
- Enter every amount in INR without a currency sign or commas: order total,
  gross received, supplier costs, shipping, fees, allocated ad cost, and refund.
  Use explicit `0` for no amount. Do not infer or invent a cost; reconcile missing
  figures before running the audit.

Say `store audit orders.csv` (or `"orders.csv" ka order audit karo`). With a valid file,
JARVIS saves a Markdown report in `~/JARVIS/store-reports`. It shows gross order
value, amounts received and refunded, active-order balance, itemized recorded
costs, payment and fulfillment buckets, and exceptions. The contribution number
is **received minus refunds and entered costs**, not accounting profit. A negative
figure may reflect unpaid orders whose costs have already been incurred. The
report refers to order record numbers rather than customer/order identifiers.
There is no store or supplier connection, no model or network call for the audit,
and no purchases, payments, or changes to orders.

## YouTube / Instagram SEO and optional vidIQ research

From `Start-JARVIS-Desktop.cmd`, say `YouTube SEO for a Lavrisez streetwear
teaser` or `Instagram SEO for a streetwear Reel`. The local report contains
draft titles or captions, a hook, cover or thumbnail text, and a growth
experiment. It uses your existing Gemini/Groq setup, **not vidIQ credits**.
An unresearched draft does not contain verified search volume, trend claims,
or traffic predictions.

For live research, create a **read-only API key** under
[vidIQ Account Settings → MCP](https://support.vidiq.com/en/articles/15082430-vidiq-mcp)
and put it in your local `.env.local` as `VIDIQ_API_KEY`. Restart JARVIS and
say `vidIQ status`. Never paste the key into chat or GitHub. The connector
uses [vidIQ's official MCP endpoint](https://github.com/vid-io/vidiq-mcp)
only. Tools available depend on the account. No paid plan, subscription,
credits purchase or plan upgrade is started by JARVIS.

- `vidIQ balance` reads the reported credit balance without starting research.
- `vidIQ YouTube keywords for streetwear jackets` prepares one keyword call.
- `vidIQ Instagram Reels for streetwear audience "streetwear buyers"`
  prepares one breakout search. The official tool can return both Instagram
  and TikTok; unlabelled or TikTok entries are not called Instagram evidence.
- `vidIQ YouTube SEO for streetwear jackets` or
  `vidIQ Instagram SEO for streetwear audience "streetwear buyers"`
  also produces a draft after the research. If supported data is returned,
  JARVIS sends at most five labelled public keyword/Reel signals to your
  configured chat model. The complete result stays in a local text report.
  If no labelled evidence is available, drafts are hypotheses only.
- Review the topic and audience on the HUD, then say the displayed
  `vidIQ confirm 123456` command to approve **one** call. It can use the
  account's shared vidIQ credits even on the Free plan. `vidIQ cancel`
  clears an unconfirmed request. A submitted call may already use credits
  even if interrupted; errors are not retried automatically.

This connector does not read private channel analytics, copy trending clips,
publish content or change metadata. Use the separate approved publishing flow
if needed. Research and experiments can inform creative decisions; neither
is a guarantee of virality.

## Natural-language tasks and public website notes

Start `Start-JARVIS-Desktop.cmd` and prefix multi-step work with **Jarvis,**
or **Kaam karo:**. Example:
`Jarvis, read https://example.com and write a one-page summary in Hinglish`.
Review the steps on the HUD and enter the displayed `Task confirm 123456`.
One approval runs the supported sequence, not a fresh prompt per step.
`Task status TASK_ID` checks progress; `Task cancel` stops remaining
steps. Finished outputs and a checkpoint stay under **JARVIS** in your home
folder. JARVIS must stay running; it doesn't resume unfinished jobs on restart.

Supported planned steps: open a named Windows app or a supplied public
website, read a public page, read an explicitly named plain text file, write
a Markdown draft using approved sources, render an animated text Reel,
or audit a named store CSV. Use `Task inbox` to create the safe folder for
`.txt` or `.md` inputs. In cloud mode the review identifies which input
text goes to Gemini/Groq for a draft. Never put secrets into task inputs.
Drafts, reports and videos are not posted or sent by the task planner.

For a single action, say `Chrome kholo`, `youtube.com kholo` or
`read website https://example.com`. A public website read is a text-only
GET, without a signed-in browser, cookies, or scripts. Bare common domains
are upgraded to HTTPS; links with queries, secret tokens, credentials or
private/numeric hosts are not supported. Sites may refuse the read or may
need JavaScript that this reader does not run. Browser opening uses your
default Windows browser, not access to your user session.

## Offline text and local tasks

[Install and run Ollama](https://docs.ollama.com/) locally. For strict local
operation, [disable Ollama's cloud features](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features)
in the daemon before you start it (e.g. set `OLLAMA_NO_CLOUD=1` before
`ollama serve`) and use a local model. Install an appropriate tag on your
own machine once, for example `ollama pull qwen3:4b`; use a smaller local
model if your laptop needs it. To choose a different installed model, set
`JARVIS_OLLAMA_MODEL` in your local environment or `.env.local`.
Check each model's licensing if you plan commercial distribution.

Double-click **Start-JARVIS-Offline.cmd** and use typed requests.
The assistant talks only to the fixed loopback Ollama endpoint, never
falls back to Gemini, Groq or Claude, and blocks its online website/media,
publishing, vidIQ and external speech routes in this mode. This is not an
OS firewall: other apps and browser speech or network-backed voices may
use the internet. Initial app/model downloads need a connection. Speed
and plan quality depend on the model and hardware.

Use `study results`, `study weak`, or `study week` after a quiz for local results. Only topic and match/skip outcomes are retained, not submitted answers.

See the [500-target feature catalog](docs/FEATURE-CATALOG.md) for implementation evidence and gaps. Use `npm run features -- --area Study` to view a specific area.

See the [Ultimate roadmap](docs/ULTIMATE-ROADMAP.md) for shipped boundaries
and the remaining wishlist areas.

## Requirements (Claude Code mode)

**In one line:** a Claude Code subscription, plus two free things every computer
can have — Node.js and Chrome. That's the whole list.

- **Claude Code, installed and logged in** — this is the only account you need.
  Install it with the official method — `npm install -g @anthropic-ai/claude-code`,
  or the platform installer at <https://docs.claude.com/en/docs/claude-code> —
  then run `claude` once and complete login. The bridge reuses that login. **No
  API key**, and usage is billed to your existing Claude account.
- **Node.js 20 or newer** — free, one installer from <https://nodejs.org>. This
  is a Node web app, so it is the one unavoidable tool.
- **Google Chrome or Microsoft Edge**, in a **real browser window** — not an
  embedded preview pane. Preview panes (including the one inside editors and
  Claude Code) block microphone access, so the page loads and looks right but
  never hears you. JARVIS also needs WebGL, which these browsers provide.
- **Optional: an ElevenLabs API key** — a good add-on, not a requirement. It
  gives a better voice and sharper transcription; the free tier is plenty for a
  demo. Without it, everything runs on the browser's own speech.

Run `npm run setup` after cloning and it checks all of this for you, in plain
language.

---

## Quick start

First, install, then start it:

```bash
npm install
npm start          # runs the brain and the face together
```

Then open the URL it prints (http://localhost:5173) in **Chrome**, click **INITIALISE**, and say **“Hey Jarvis”**.

Prefer two terminals? Run them separately instead:

```bash
npm install
```

Terminal 1 — the brain:

```bash
npm run bridge
```

Terminal 2 — the face:

```bash
npm run dev
```

Then open the app in a **real Chrome or Edge window**:

```bash
open http://localhost:5173
```

Click **INITIALISE**, allow the microphone when asked, and say **"Hey Jarvis"**.

> It has to be a real browser window. Embedded preview panes block the
> microphone, so JARVIS will look perfectly alive and simply never respond.

---

## How it works

JARVIS is two processes. The browser is the face and the voice; the bridge is
the brain and the hands.

```
  ┌─ browser (the face) ───────────────┐        ┌─ bridge (the brain) ─────────────┐
  │  "Hey Jarvis" wake word            │        │  Node · bridge/server.mjs        │
  │  local VAD  →  speech to text      │   ws   │  Claude Agent SDK                │
  │  reactor UI (Three.js + GLSL)      │◄─────► │   = Claude Code, headless        │
  │  text to speech                    │  8787  │  spawns your MCP servers         │
  │  heads-up display                  │        │  permission gate (decideTool)    │
  └────────────────────────────────────┘        └──────────────────────────────────┘
```

Everything you see and hear happens in the browser. The bridge is a single Node
process (`bridge/server.mjs`) that runs the **Claude Agent SDK**
(`@anthropic-ai/claude-agent-sdk`) — this spawns the real `claude` CLI as a child
process, so **the brain literally is Claude Code, headless.** They talk over a
WebSocket (plus a few HTTP endpoints) on `ws://localhost:8787`.

**Why a bridge at all?** A browser tab cannot spawn the local stdio MCP servers —
`higgsfield`, `elevenlabs`, `android`, `playwright`, `exa`, `serper`, and the
rest. The bridge can. And because it is the Agent SDK, it authenticates off your
existing Claude Code login: no API key, billed to that same Claude account.

**The model.** `claude-opus-5` at effort `medium` by default. Override with the
`JARVIS_MODEL` and `JARVIS_EFFORT` environment variables. On startup the bridge
prints its choice, e.g. `[jarvis] model claude-opus-5 · effort medium`.

### The voice pipeline

The loop is designed so that nothing silently dies and barge-in feels natural.

- **Detection is local.** An energy-based voice-activity detector
  (`src/lib/vad.ts`) decides when you are speaking. It is instant, cannot quietly
  fail, and is what makes **barge-in** work — speak while JARVIS is talking and he
  stops.
- **Transcription has two tiers, chosen automatically at boot.** The browser asks
  the bridge `/health` and picks the best available:
  - **ElevenLabs key present** → ElevenLabs Scribe, via the bridge `/stt` endpoint.
  - **Nothing configured** → the browser's own `SpeechRecognition` (Chrome/Edge),
    guarded by a heartbeat so it recovers when Chrome throttles it.
- **Speaking** uses the **ElevenLabs voice when a key is present**, and the
  browser's `speechSynthesis` otherwise. If a cloud call fails it falls back to
  the browser voice, and if the OS voice itself is broken it latches over to the
  cloud voice.

So it works with no keys and auto-upgrades when a key appears — there is no flag
to set. Capability detection lives in `src/lib/capabilities.ts`, which probes the
bridge's `GET /health` (returning `{ ok, tts, stt }`, both tracking the
ElevenLabs key) once at boot and picks the engines.

---

## What JARVIS can do

Beyond answering, JARVIS reaches every MCP server in your Claude Code
configuration, and can drive his own interface.

### Your tools

Every server in your `~/.claude.json` is handed to the SDK explicitly, or only the
ones you name in `JARVIS_MCP_SERVERS`. Depending on what you have installed, that
is roughly:

- **Web & search** — `exa`, `serper`, `serpapi`
- **Images & video** — `higgsfield`, `openrouter-image`, `palmier-pro`
- **Voice** — `elevenlabs`
- **Your phone** — `android`
- **The browser** — `playwright`

A few things you can say:

- *"What's happening in AI this week?"*
- *"Generate an image of the Mark VII suit."*
- *"Take a screenshot of my phone."*
- *"Open my GitHub notifications."*

> **Note on account connectors.** Servers you added through your **claude.ai
> account** (mail, drive, calendar and other account connectors) are not in `~/.claude.json`,
> but the CLI fetches them on its own and they join the session from the second
> turn. The bridge keeps them out by default; set `JARVIS_ACCOUNT_CONNECTORS=1`
> to let them in, and `JARVIS_MCP_SERVERS` to choose which `~/.claude.json`
> servers JARVIS gets.

### JARVIS controls the interface

He drives the UI through MCP tools the bridge exposes:

- `ui_theme` — accent, background, per-phase colours
- `ui_reactor` — colour, scale, intensity, spin, and style (`ring` | `sphere` | `wire`), visibility
- `ui_orbit` — put images in orbit around the reactor
- `ui_chrome` — show or hide rails, transcript, badges
- `ui_effect` — `glitch` | `pulse` | `scan` | `shake` | `flash`
- `ui_screen` — clear
- `ui_reset` — back to defaults

So *"make it red, hide the systems list, put that render in orbit"* is a spoken
command.

### The heads-up display

JARVIS authors panels with a `display` tool against a fixed `.hud-*` design
system. The browser sanitises the markup (DOMPurify, a class allowlist and a
strict CSP) before rendering. Rich media works — images, `<video>`, and
YouTube/Vimeo embeds. Remote images and video are fetched **server-side** through
the bridge (`/img` and `/media`, both SSRF-guarded), so hotlink-blocked news
thumbnails still appear and the page never beacons your IP to a host the model
chose.

---

## Controls

| Key / phrase | Does |
|---|---|
| **"Hey Jarvis"** | Wake him |
| **Space** | Talk without the wake word |
| Just speak | Interrupt him mid-sentence (barge-in) |
| **V** | Cycle the browser voice |
| **Escape** | Stand down |
| **D** | Live diagnostics panel |
| **T** | One-line audio self-test |

---

## The boot sequence

Power-up plays a four-beat Iron Man start-up (`src/ui/Boot.tsx`): an
"INITIATING SYSTEM" status bar with a segmented progress bar and boot log; then
concentric reticle rings resolving into "J.A.R.V.I.S"; then a suit schematic;
then the triangular arc reactor lighting up — with a start-up sound under it
(`public/audio/boot-music.mp3`).

---

## Configuration

Everything is optional in bridge mode. Frontend settings live in `.env.local`
(copy `.env.example`); bridge settings are environment variables.

### Bridge

| Variable | Default | Effect |
|---|---|---|
| `JARVIS_BRIDGE_PORT` | `8787` | Port for the WebSocket + HTTP endpoints |
| `JARVIS_BRIDGE_HOST` | `127.0.0.1` | Interface to listen on. Any other address puts the agent on your network |
| `JARVIS_ALLOWED_HOSTS` | none | Extra hostnames the bridge answers to; a request for any other name gets a 403 |
| `JARVIS_MODEL` | `claude-opus-5` | Model to run |
| `JARVIS_EFFORT` | `medium` | Reasoning effort |
| `JARVIS_ALLOW_WRITES` | off | `1` allows effectful tools (see below) |
| `JARVIS_MCP_SERVERS` | all configured | Comma-separated `~/.claude.json` servers to pass on; empty passes none |
| `JARVIS_ACCOUNT_CONNECTORS` | off | `1` lets your claude.ai account's connectors join the session |
| `JARVIS_DISABLE` | none | Comma-separated capabilities to leave out: `browser`, `camera`, `interface` |
| `JARVIS_ALLOWED_ORIGINS` | local dev | Extra WebSocket origins to accept |
| `JARVIS_ALLOW_NO_ORIGIN` | off | Accept connections with no `Origin` header |
| `JARVIS_WORKSPACE` | `~/.jarvis/workspace` | The agent's working directory; file tools are confined to it and the temp directory |
| `JARVIS_FILE_ROOTS` | none | Extra folders the file tools and the `/file` endpoint may use |
| `JARVIS_KEEP_TRANSCRIPTS` | off | `1` keeps the SDK's session transcripts in `~/.claude/projects` |
| `JARVIS_CLAUDE_EXECUTABLE` | bundled CLI | Run the agent through this executable instead, e.g. a sandbox wrapper that execs the real CLI |
| `JARVIS_CHROME_PIPE` | none | WSL only: the Windows pipe name the browser relay connects to |
| `JARVIS_DEBUG` | off | `1` logs every agent message to the bridge terminal, answer text and tool calls included |
| `JARVIS_VOICE_ID` | none | ElevenLabs voice id |
| `ELEVENLABS_API_KEY` | none | Optional; enables the ElevenLabs voice + Scribe |

### Frontend (`.env.local`)

| Variable | Effect |
|---|---|
| `VITE_BACKEND` | `bridge` (default) or `direct` |
| `VITE_BRIDGE_URL` | Where to reach the bridge |
| `VITE_TTS_ENGINE` | `system` or `kokoro` |
| `VITE_KOKORO_VOICE` | Voice for the Kokoro engine |
| `VITE_USE_ELEVENLABS` | Force the ElevenLabs voice on |
| `VITE_ANTHROPIC_API_KEY` | Direct mode only |

### Adding an ElevenLabs key

You do not have to touch a flag. Either:

- Set `ELEVENLABS_API_KEY` on the bridge before starting it, **or**
- Add the key to your `elevenlabs` MCP server's env in `~/.claude.json` — the
  bridge reads it from there too.

Either way, `/health` starts reporting the capability, the browser picks it up on
the next boot, and both the voice and transcription upgrade automatically.

---

## Enabling actions

The tool gate starts **read-only**. Search, generation and lookups run freely;
anything effectful — send, tap, delete, install, pay — is denied. Voice is a poor
interface for a confirmation dialog, so the decision is made ahead of time, in
`decideTool()` in `bridge/policy.mjs`. The bridge sets
`settingSources: []`, which makes its own gate the only authority — filesystem
settings and any global `bypassPermissions` cannot override it.

A `PreToolUse` hook applies that policy to every call, including the reads the
Claude Code CLI would otherwise approve by itself. In read-only mode the agent
has no shell, and its file tools reach only its workspace (`~/.jarvis/workspace`),
the temp directory and any folders in `JARVIS_FILE_ROOTS`. Paths that hold
credentials, such as `~/.ssh`, `~/.claude` and `.env` files, stay refused even
inside those folders.

To allow effectful tools (phone, browser driving, sending), run the bridge this
way instead:

```bash
npm run bridge:writes
```

The script passes `--writes` to the bridge, so it works in Windows `cmd` and
PowerShell too. With `npm start`, use `npm start -- --writes`. Writes add `Bash`,
`Write`, `Edit` and `NotebookEdit` to the agent's tools. The file tools stay
inside the same folders; the shell can reach anything your user account can.

> Read `decideTool()` before you do. *"Hey Jarvis, clean up my downloads folder"*
> means something rather different with writes enabled.

---

## Troubleshooting

**I can't hear him, or he can't hear me.** Press **D** for the diagnostics panel
— it states plainly whether he is hearing you and whether he is producing sound.
Press **T** for a one-line audio self-test.

**No voice at all.** You must be in **Chrome or Edge**, in a **real browser
window** (not an embedded preview), and you must have **allowed the microphone**.

**Bridge not reachable.** Check that `npm run bridge` is still running in its
terminal, and that nothing else is holding port `8787`. If the port is taken,
the bridge says so in one line at startup and exits. It listens on `127.0.0.1`
only. Reaching it from another machine takes `JARVIS_BRIDGE_HOST` and
`JARVIS_ALLOWED_HOSTS`, and your own authentication in front of it first.

**Browser control on Windows.** The bridge finds the Claude extension's named
pipe, `\\.\pipe\claude-mcp-browser-bridge-<user>`, by itself. If the boot log
says the extension is not running, open Chrome with the extension signed in.
Each browser request looks for the pipe again, so the bridge does not need a
restart.

**Running the bridge in WSL, with Chrome on Windows.** Browser control works:
the Windows native host exposes a named pipe rather than a Unix socket, and the
bridge reaches it through a short PowerShell relay (WSL interop must be on,
which it is by default). Open the app at `http://127.0.0.1:5173` if
`localhost` is slow to load — Windows tries IPv6 loopback first, and WSL does
not forward it.

---

## Tests

`npm test` runs the bridge's tests with Node's built-in runner. They cover the
network binding, the tool policy, the MCP server allowlist and the WSL browser
relay, which runs only under WSL. The network and allowlist tests start the
bridge on a random loopback port, and none of the tests opens an agent session.

---

## Security

The bridge's defences live in `bridge/server.mjs` and `bridge/policy.mjs`:

- It listens on `127.0.0.1` and answers only requests addressed to `localhost`,
  `127.0.0.1` or `[::1]`, which blocks DNS rebinding.
- The WebSocket accepts only local dev origins (add more with
  `JARVIS_ALLOWED_ORIGINS`).
- `/file`, `/img` and `/media` validate the scheme, confine to allowed roots,
  resolve the real path, and refuse private and loopback addresses (SSRF guard).
- The tool gate (`decideTool`) is default-deny for effectful MCP tools.
- A `PreToolUse` hook enforces the tool policy on every call. File tools stay
  inside the workspace, the temp directory and `JARVIS_FILE_ROOTS`, and
  `WebFetch` cannot reach loopback, LAN or cloud metadata addresses.
- claude.ai account connectors stay out of the session unless
  `JARVIS_ACCOUNT_CONNECTORS=1`, and `JARVIS_MCP_SERVERS` narrows which
  `~/.claude.json` servers the agent gets.
- Session transcripts are written to `~/.claude/projects` only when
  `JARVIS_KEEP_TRANSCRIPTS=1`.
- `JARVIS_DISABLE` removes browser control, the camera or the interface tools
  entirely, and `JARVIS_CLAUDE_EXECUTABLE` can run the agent inside a sandbox
  wrapper.
- A strict CSP in `index.html`; model-authored panel HTML is sanitised.

---

## Credits & licence

MIT.

The boot sound and any tracks in `public/audio/` ship with the project for the
demo. If you go on to monetise something built on this, clearing the rights to
that audio is your responsibility.


## Platform support

The JARVIS interface is browser-based and can be opened on Windows, macOS, and
Linux. The local Node bridge must run on the same computer for local files,
desktop actions, and locally installed MCP servers to work. Install Node.js 20+
and Claude Code on that computer, complete `claude` login, then use the Quick
start steps above. Chrome or Edge is recommended for microphone and WebGL
support.

Completed PDF and document summaries are also exported automatically as UTF-8 `.txt` files under the local JARVIS workspace's `summaries/` folder. This export is a dedicated, filename-only tool; it does not enable unrestricted filesystem writes.\n\nSome integrations are platform-specific: Android control needs its Android
tools, and Chrome automation needs the supported Chrome extension/native
messaging setup. A browser tab opened on another device does not automatically
gain control of the computer running the bridge. Keep the bridge bound to
localhost; do not expose port 8787 to the public internet.

GitHub Actions now checks the test suite and production frontend build on
Windows, macOS, and Linux with Node.js 20, 22, and 24 for pushes to the
development branches and pull requests to `main`.

### Local Personal Desk

The Desktop and Offline launchers include a private-by-design notebook, to-do
list and goal tracker. These commands use no AI credits, work without an Ollama
model once the HUD is open, and do not feed the saved entries into model chat.

| Ask JARVIS | What it does |
| --- | --- |
| `Jarvis, yaad rakh: Keep the HUD blue` | Saves a local note |
| `desk todo add: Revise Sale of Goods \| due 2026-12-11` | Adds a task with an optional local-date deadline |
| `desk goal add: Finish exam revision` | Adds a goal |
| `desk list note`, `desk find: revision`, `desk show ID` | Lists, searches or reads entries |
| `desk done ID`, `desk reopen ID`, `desk remove ID` | Updates or deletes the exact entry |
| `aaj ke kaam`, `desk report` | Shows due/overdue work or daily counts |

Use the eight-character ID shown in square brackets, without the brackets.
The file `%USERPROFILE%\JARVIS\personal-desk\desk.json` persists across
restarts. It is **not encrypted** and is intended for one running bridge
per profile. Don't put passwords or API keys in it. Due dates appear on
request, not as scheduled push notifications. To back up the desk, close the
bridge and copy the JSON file; restore it to the same location while the bridge
is closed.

### Offline study and flashcards

In the Desktop or Offline launcher, type `study help`. There is no model, API
key, or network request for these commands. For example:

1. `study add: Business Law | Which section defines a pledge? | Section 172`
2. `study next Business Law` shows the next due question without its answer.
3. `study check ID: Section 172` compares against the saved text (ignoring
   case and spacing). Different wording can still be right; self-rate after
   checking or use `study reveal ID` to show the saved answer.
4. `study rate ID good` schedules it further out; `study rate ID again`
   leaves it due today. `study stats Business Law` shows the next review date.
5. `study plan 30 Business Law` splits 30 minutes between recall, study and recap.

To make up to 20 flashcards from one saved note, write one term and definition
per line, or separate pairs with a spaced `||` in the HUD text field:

```text
desk note add: Bailment :: Delivery of goods for a purpose || Which section defines pledge? :: Section 172
study from note NOTE_ID: Business Law
study next Business Law
```

Use the ID shown when saving the note (or run `desk list note`). A term becomes a
definition question; a line ending its prompt with a question mark uses that
question as written. The importer doesn't invent answers or overwrite cards.
Malformed notes or batches that exceed deck capacity save nothing.

Cards are stored in the same local Personal Desk file as notes, tasks and
goals. Existing desk files are preserved. Review dates use the computer's
local calendar. This does not schedule push notifications or grade written
exam answers.

### Offline footage tools

Use the Desktop or Offline launcher with FFmpeg and ffprobe on PATH. Place the
clip directly in your Videos folder. These commands never upload the video or
send it to an AI model. They create new files under `Videos/JARVIS-footage-*`.

| Command | Result |
| --- | --- |
| `footage inspect "talk.mp4"` | Duration, resolution and codec info |
| `footage scenes "talk.mp4"` | Estimated scene-change timestamps, plus a JSON report |
| `footage silence "talk.mp4"` | Intervals below −35 dB for at least half a second |
| `footage trim pauses "talk.mp4"` | Trims quiet ends only, preserving a short cushion and leaving interior pauses |
| `footage thumbnail "talk.mp4"` | JPEG from the middle of the clip |
| `footage audio "talk.mp4"` | First audio track exported to WAV |
| `footage vertical "talk.mp4"` | Padded 720×1280 MP4 without cropping away the frame |

Analysis and exports accept clips up to three minutes, 500 MB and 8.85
megapixels per frame. Cut and silence markers are estimates; check them before
publishing. The original footage is not modified. See the [FFmpeg filter
reference](https://ffmpeg.org/ffmpeg-filters.html#scdet) for scene detection.


### Automatic subtitles for local short videos

The Desktop and Offline launchers can transcribe local clips with no paid
service. Install [whisper.cpp](https://github.com/ggml-org/whisper.cpp),
put `whisper-cli` (`whisper-cli.exe` on Windows) on PATH, then save a
[multilingual GGML model](https://huggingface.co/ggerganov/whisper.cpp)
such as `ggml-base.bin` as `%USERPROFILE%\JARVIS\models\whisper.bin`.
Use a multilingual model (not a model with `.en` in its name) if you want
Hindi or mixed speech. The offline command needs FFmpeg and ffprobe on PATH.

- `footage captions hi "my clip.mp4"` writes a timed, editable UTF-8 SRT.
- `footage caption vertical hi "my clip.mp4"` also makes a 720×1280 MP4
  with those captions rendered into the frames. This needs FFmpeg with
  the libass subtitles filter. For Hindi, use a system Devanagari font
  such as Nirmala UI (Windows) or Noto Sans Devanagari (Linux).

Clips go directly in your Videos folder and can be up to three minutes. Use
`en` for English or `auto` to detect the main language. Hinglish transcription
can switch scripts or miss words, so review it before publishing. The initial
tools and model are separate downloads; caption generation itself uses local
CPU and does not upload the video, replace your original, or post anywhere.
