# JARVIS Ultimate: coverage and roadmap

This tracks the 25 areas from the 500-item wishlist. It is not a claim that
500 features have shipped. "Working" means the named path exists in this
repository; live account access and the user's individual Windows setup still
need verification. A free software path is not a guarantee that a hosted API,
store plan, compute, internet or hardware is free or unlimited.

| Wishlist area | Current boundary |
| --- | --- |
| 1. Core intelligence | Hinglish/English chat, generation and task plans through the selected model. Explicit preferences can be saved to the local Personal Desk. Not injected into model chat and no automatic preference learning. |
| 2. Model integration | Gemini/Groq fallback and explicitly selected local Ollama. Existing optional Claude integration has its own requirements; not every provider is connected. |
| 3. Voice | Existing voice interface and browser speech options. Offline text does not imply offline speech recognition; no voice cloning is introduced. |
| 4. Computer control | Opt-in Windows app launching, selected-window keyboard/mouse, screenshots. No reboot, Wi-Fi settings, arbitrary terminal or privileged actions from the planner. |
| 5. Browser | Open explicit public HTTPS links, read bounded public HTML/text and summarize it. No automatic sign-ins, form submission, paid checkouts or CAPTCHA handling. |
| 6. App / plugin system | Fixed official adapters and OS app discovery; no plugin marketplace, arbitrary tool loading or automatic account access. |
| 7. Development | Draft local text and generate/test a Telegram starter. No autonomous general coding shell, dependency installation or unrestricted repository manipulation. |
| 8. GitHub and deployment | This repository has CI. JARVIS does not autonomously create repos, provision hosting, buy domains or deploy apps. |
| 9. Telegram | Local starter commands and offline tests. No connected production moderation, broadcast, voucher or payment changes. |
| 10. Instagram | Original text-motion Reel, local drafts, timing hints from eligible history, approved Reel publication with eligible Meta access. No full DM or ad manager. |
| 11. YouTube | Creator/SEO drafts, vidIQ research, and a separately approved private upload after OAuth. No automatic public publishing or monetization management. |
| 12. Video | Local FFmpeg montage, titles, transitions, optional SRT/logo/music and text-motion generation. Offline footage inspection, scene and silence markers, quiet-end trimming, JPEG/WAV exports, and padded vertical copies. Optional local whisper.cpp generates editable draft subtitles and an FFmpeg captioned 9:16 copy. No broad cinematic text-to-video. |
| 13. Graphics | Titles and logo compositing in supported video workflows. No general text-to-image, Canva or ComfyUI connector. |
| 14. Marketing | SEO, campaign and creator drafts; supported vidIQ research is credit-reviewed. No ad purchase, spam or viral-growth promises. |
| 15. E-commerce | Local INR order CSV audit. No live Shopify/WooCommerce, supplier payment, order fulfillment or account connection. |
| 16. Business finance | CSV receipts, costs, refunds, recorded contribution and open balances. No taxes, accounting advice, transfers or financial automation. |
| 17. Research | Bounded static public sources, notes and source-aware drafts. Opt-in local TXT/MD/PDF preview, literal search and counts, with Ollama-only excerpt summaries. No browser session scraping or broad always-on research. |
| 18. Productivity | Draft local Markdown study notes, outlines, reports or email text. Personal Desk adds persistent notes, tasks, goals, due-date briefing and daily counts. Local flashcards support structured note-to-card conversion, self-rated spaced review, exact-match practice, multi-card quiz sessions, and time-boxed study plans. No push reminders, email sending or full Office suite. |
| 19. Multi-agent | Bounded planner selects up to six allowlisted steps. No independent autonomous agents or execution of model-generated commands. |
| 20. Automation | One review, local background jobs, cancellation and checkpoints. No arbitrary persistent scheduling, restart replay or automatic retry. |
| 21. Devices | Windows desktop is the supported native target. Linux CI covers shared build/tests; no iPhone, smartwatch or remote control service. |
| 22. Security | Loopback desktop handshake, source-file guards, bounded web reads and scoped confirmations. Local desk deletion by exact entry ID; no encrypted vault or offensive/security-testing automation. |
| 23. Interface | Original blue HUD, voice interface and task panels. On-demand local CPU activity, RAM, drive and uptime snapshot. No live hardware dashboard, GPU monitor, custom themes or system-wide overlay. |
| 24. Free/offline | An installed Ollama model can run text and local tasks without cloud chat API credits, including local document excerpt summaries. Web tools and publishing are disabled in this mode. External free tiers are limited. |
| 25. Ultimate mode | One natural-language request can combine approved supported actions. There is no unrestricted or privilege-elevated mode. |

Priorities for later work: improve local-model planning quality and documentation,
add integrations only with permission boundaries and official APIs, and verify
each supported flow on real Windows hardware. Keep publishing, spending, vendor
payments, destructive edits, remote access and account changes behind specific
authorization rather than adding blanket access.
