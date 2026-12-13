# JARVIS Mission Control

Open `Start-JARVIS-Missions.cmd` in the updated Windows checkout. The launcher uses Node.js 22.12+ and installs missing npm dependencies. It opens the Missions tab with online research disabled. The same tab is under **APPS → Missions** on the reactor. Use **Ctrl+K** in Desktop or Offline mode for typed commands. Voice commands use the same parser, subject to browser speech availability.

## First run

1. Choose **Sample business**, enter **2000** and select **Queue mission**. No model or account is needed. A full FFmpeg build with libass and ffprobe on PATH enables MP4 export. If the video fails, the business report and store drafts remain available and the job is marked partial.
2. Open **Read result**, then **Steps and folder**. Paste the copied folder path into File Explorer. Open `index.html` for the private dashboard. **Deploy locally** serves only the catalogue or app on this PC for 15 minutes. Starting another preview stops the previous one.
3. For your own business, copy `products-example.csv` from `%USERPROFILE%\JARVIS-Studio` into its `Input` subfolder as `products.csv`. Replace all sample rows. Optionally do the same for `market-example.csv` as `market.csv`. Choose **Business launch**. The sample never reads your quotes.

Try “Jarvis, mujhe ek dropshipping business start karna hai. Budget ₹2,000 hai.” Use `mission dropshipping 2000` if speech recognition changes the words.

Use INR and comparable periods for demand counts. A market row holds SKU, previous and current demand counts, competitor price, views, clicks and orders. Blank or absent evidence is never estimated. Omit the optional file if unavailable. [Studio](STUDIO.md) explains supplier columns. Estimated contribution assumes resellable returns. The reserve includes product, outbound and return shipping, fee and ads. Capacity is the whole number of these reserves inside the budget. Quotes compete within each SKU on contribution. Eligible SKUs rank first, then contribution divided by reserve. Costs can change. Confirm actual quotes and availability before using a draft. A hold result still creates review files.

## Jobs and privacy

Run one local launcher at a time. Queue up to 12 jobs. One job runs at a time. Set a delay of 0–1440 minutes, for example `mission in 60 min shorts 4`. Keep the launcher running and Windows awake. Closing a wake-launched HUD also stops its bridge. After restart, unfinished jobs are marked interrupted. Review their inputs and use **Run again**. Cancellation can leave partial files. Retry starts from the beginning in a new folder with the current inputs.

Use `mission list`, `mission status ID`, `mission result ID`, `mission cancel ID`, `mission retry ID` and `mission preview ID`. Substitute an eight-character job ID. Goals, step logs, answers and results are plain local files in `%USERPROFILE%\JARVIS-Missions`. Keep secrets out of prompts and remove old records and output folders when no longer needed. Browser recipes and writing preferences use local storage. Sharing, screen capture, camera and notification permission are optional.

Text AI jobs use the local Ollama endpoint. Install a suitable local model and disable cloud features in the running Ollama service. Configure `JARVIS_OLLAMA_MODEL` (default `qwen3:4b`), optional `JARVIS_REVIEW_MODEL` (defaults to the same model), and `JARVIS_VISION_MODEL` (default `llava:7b`) in .env.local. Model responses are drafts. They cannot directly execute code or publish results. Live website research requires an online Apps or Desktop session. No paid plan or provider is activated by Mission Control.

## Coverage of the 60 requested ideas

Lab means **Missions → Open lab**. Existing features are identified where reused. Each row describes what you can actually run and its limits.

| # | Idea | Available behavior and scope |
|---|---|---|
|1|Watch and learn|Lab records chosen registered tool steps. It does not watch other apps.|
|2|Skill creator|Existing [Learn](LEARNING.md) infers rules and tests examples. Lab saves tested recipes.|
|3|Self-healing|Planning retries one Ollama failure before written output. Existing lesson proposals allow a repair pass. No autonomous source patching.|
|4|Digital twin|Saved writing style for selected AI jobs, saved skills and frequently completed mission type. No identity clone.|
|5|Multi-agent work|`mission plan Design a study programme` runs planner and critic concurrently, then synthesises drafts.|
|6|Prediction|After two matching successes the most frequent mission type is suggested.|
|7|Memory search|`desk find: term`, `my skills term` and `mission search term` search separate local collections.|
|8|AI debate|Set a second installed model for the critic. Review planner.txt, critic.txt and decision.txt.|
|9|Screen understanding|`mission vision Explain this error` uses a user-supplied screen.png under 4 MB in Studio Input. Lab measures one selected frame locally.|
|10|Teach once|Existing Learn saves shortcuts and reviewed routines across sessions.|
|11|Business autopilot|Business launch builds a private decision dashboard, drafts and content from supplied inputs.|
|12|Opportunity radar|Demand change and affordable supplier ranking from market and product CSVs.|
|13|Competitors|`mission research https://example.com` reads up to three space-separated public pages for price mentions. Verify variant and context.|
|14|Product finder|Ranks supplied SKUs by affordability and estimated contribution per reserved rupee. No marketplace crawl.|
|15|Business simulator|RTO scenarios at base and ±10 percentage points.|
|16|Customer agent|`mission support Customer question and verified policies` drafts an answer for review.|
|17|Freelance assistant|`mission proposal Brief and relevant experience` drafts a proposal. No job scraping or application.|
|18|Brand generator|Provisional name, SVG mark, feature line and palette. Verify trademarks.|
|19|Price optimiser|Break-even selling price, ad ceiling and optional competitor gap. No changes to store prices.|
|20|Daily CEO report|`mission ceo` uses JARVIS/store-inbox/orders.csv and the local date. Run `store template` in Desktop or Offline mode first.|
|21|Trend radar|Lab compares view growth across supplied periods. No live trend feed.|
|22|Retention|Lab ranks drop intervals from second and viewer counts. Historical analysis only.|
|23|Director|`mission content Title | Detail` produces a three-shot plan and a silent reel.|
|24|B-roll|`mission broll desk lamp` selects local clips by filename words and edits a vertical montage. Use footage you can reuse.|
|25|Shorts|`mission shorts 30` cuts Studio Input/source.mp4 into up to 30 evenly spaced clips of up to 30 seconds each. No semantic highlight selection.|
|26|Dubbing|`mission dub en-US Your narration` uses an installed Windows desktop voice over a muted copy of source.mp4. Supply translated text yourself or use Translate. No lip sync.|
|27|Thumbnails|Two SVG cover concepts plus Lab comparison using supplied impressions and clicks.|
|28|Calendar|30 days of formats and topics in calendar.csv.|
|29|Channel doctor|Lab compares growth, CTR and average viewed. Existing Apps reports support configured providers.|
|30|Hooks|Ten template-based hooks for the selected title and feature.|
|31|Air mouse|Existing G key enables camera hand control within the HUD when hand tracking assets are installed.|
|32|Eye tracking|Lab experimental dark-pixel pointer inside a fixed camera guide. No operating-system cursor control.|
|33|Voice password|Lab checks a spoken phrase only. No biometric authentication or unlocking. Browser dictation can use a network service.|
|34|Battery|Lab displays charge and rendering advice where supported. No OS power changes.|
|35|Laptop doctor|`mission doctor` checks media tools and bridge syntax. Existing system status displays CPU, RAM and storage.|
|36|Workspace|Existing reviewed routine such as `routine: app Calculator ;; app Notepad`.|
|37|File finder|Search scans up to 250 files per folder in Studio Input and JARVIS/Documents. Text search covers small TXT, MD, CSV and SRT files. PDFs and videos match names.|
|38|Time machine|`mission backup` copies up to 60 small Studio text files. `mission restore ID` verifies SHA-256 and writes separate recovered copies.|
|39|Clipboard|Lab cleans explicitly pasted lines with a basic secret filter. Review manually before sharing.|
|40|Phone handoff|Lab uses the OS share sheet or text download. Remote phone control and automatic sync are unavailable.|
|41|App factory|`mission app Revision` generates a titled browser task tracker with session-only data.|
|42|Bot factory|`mission bot ShopDesk` builds and tests the existing Telegram starter. No token or deployment included.|
|43|Website builder|Local HTML catalogue and app template. No backend, database or checkout.|
|44|Deployment|Explicit 15-minute localhost preview. Public deployment remains manual.|
|45|Bug hunter|JavaScript syntax checks and optional `mission review snippet` for a local AI draft. No untrusted code execution.|
|46|Recorder|Lab records explicit local transform steps. Existing routines support reviewed desktop actions.|
|47|Marketplace|Bundled recipe library and tested user recipes. No remote third-party plug-in installation.|
|48|API builder|Lab tests a JSON field path and exports a response mapper module. It does not provision credentials or network endpoints.|
|49|Overnight queue|Delayed serial jobs while awake, with interruption recovery on restart.|
|50|Project manager|Job steps, verification, status, output folder, retry and cancellation.|
|51|Morning briefing|Existing daily briefing covers local tasks, laptop readings and latest Studio export. No live news, weather or email feed.|
|52|Mission Control|Live updates for the most recent 50 jobs while the tab is open.|
|53|3D workspace|Existing 3D reactor plus a rotating CSS label map. No physical hologram or object editor.|
|54|Avatar|Lab animates a stylised mouth during local browser speech. No phoneme matching.|
|55|Personality|`mission personality Friendly Hinglish | Explain FIFO` and saved style for writing jobs.|
|56|Proactive alerts|Opt-in notifications on observed job completion or failure while the mission dashboard is active.|
|57|Memory palace|Lab rotates up to 12 manually supplied labels in 3D. No automatic private-memory indexing.|
|58|Project resurrection|Interrupted records remain visible. Run again uses a new output folder and current files.|
|59|Translator|`mission translate Hindi | Good morning` performs local text translation with Ollama. No real-time interpreter.|
|60|Mission mode|Structured local jobs execute preset steps. Free-form goals receive a reviewed plan. External transactions and public publishing remain outside the queue.|
