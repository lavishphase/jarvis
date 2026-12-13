# Growth and business apps

For local video exports and store drafts, open [Studio](STUDIO.md). The Studio tab writes to a dedicated local folder.

On Windows, close any previous local JARVIS session. From the updated project folder run `Start-JARVIS-Apps.cmd`. Node 22.12+ and npm are needed. The first launch installs missing project dependencies. This dashboard works without a chat model, microphone or AI key. Stop it by closing the terminal.

For voice, run `Start-JARVIS-Desktop.cmd` instead and choose **APPS** on the blue HUD. Desktop mode also enables existing desktop commands. In Offline mode the directory and file tools work locally and only the local Ollama report is available. Ordinary builds without a desktop session have report buttons disabled.

## Try it

- In Directory, search by activity or service. Star favourites for this browser. Open site opens a third-party page. A shortcut does not grant access to the site or automate it.
- In CSV reports, select Social media, Search, Advertising, Store, Email or Custom. Choose Load example, then Analyse. Export the template and use matching headers for your own data. Remove export totals first to avoid double counting. Select a numeric column in Custom for unfamiliar exports. Save report downloads JSON, including the top row labels.
- CSV and TSV processing stays in this browser. Use UTF-8, up to 2 MB, 10,000 data rows and 120 columns. Quote fields with commas. Use one currency, explicit zeros and positive costs. Subscriber changes and custom values can be negative. Store revenue is before refunds. Search CTR divides total clicks by total impressions.
- COD calculator estimates contribution per shipment. Forward shipping and advertising apply to every shipment. Failed deliveries cost return shipping and assume resellable inventory. Product and success fees apply to delivered orders. Account separately for taxes and damage.
- Campaign links generates a tagged URL for a public HTTPS page. Only share links without sensitive information. Traffic measurement requires analytics on your landing page.

## Desktop phrases

- “Service find SEO”
- “Jarvis, Shopify website kholo”
- “Instagram ki report dikhao”
- “Service setup YouTube”
- “Service report Google Search Console”

## Optional reports

Choose API reports in Directory. Expand setup for the exact settings. For a first example, put `GITHUB_PUBLIC_REPO=lavishphase/jarvis` on its own line in the project’s `.env.local`, restart and run GitHub. OpenRouter lists public models without a key. Ollama looks for a running local server on port 11434.

For private data, obtain the provider’s access token with the minimum required read permissions. Put each setting on its own line as NAME=value in .env.local. Never use a VITE_ prefix for secrets or paste them into chat. Restart after changes. Existing environment variables take precedence. Refresh expired tokens manually. This feature has no OAuth login or automatic renewal. Some plans restrict API access.

Google uses separate OAuth access tokens with YouTube Analytics read, Analytics read, Search Console read or Sheets read access. Upload-only access may be insufficient. Use a numeric GA4 property ID, the exact Search Console property such as `sc-domain:example.com`, and the file ID from a Sheets URL. Date ranges cover the previous 28 complete UTC calendar dates. Providers may lag or use their own reporting timezone.

Use a Facebook Page token for the Page and linked professional Instagram account. For Telegram, use a bot with access and a chat ID or public @channel. Shopify requires a shop host like `example.myshopify.com` and access to read orders and products. Use a store-specific Printful token. Supply an existing Shiprocket bearer token. Razorpay uses the key ID and secret for the chosen account environment. Reports only request summaries or read records to count them. Page counts may represent a subset. Existing publishing tools are separate.

The adapters are tested with simulated responses. Provider availability, plan access and individual accounts require live verification.

| Service | Report | Local settings |
| --- | --- | --- |
| YouTube Studio | 28 days · views, watch minutes and subscriber changes | JARVIS_YOUTUBE_ACCESS_TOKEN |
| Google Analytics | 28 days · active users, sessions and views | JARVIS_GA_TOKEN GA_PROPERTY_ID |
| Google Search Console | 28 days · search clicks, impressions, CTR and position | JARVIS_GSC_TOKEN GSC_SITE |
| Instagram Insights | Linked professional account · followers and media | JARVIS_INSTAGRAM_PAGE_TOKEN |
| Meta Business Suite | Facebook Page · followers and likes | JARVIS_INSTAGRAM_PAGE_TOKEN |
| Telegram Bot API | Channel or group member count | JARVIS_TELEGRAM_BOT_TOKEN TELEGRAM_CHAT_ID |
| Printful | Synced store product count | JARVIS_PRINTFUL_TOKEN |
| Printify | Connected shop count | JARVIS_PRINTIFY_TOKEN |
| Razorpay | Payment status counts · first 25 returned | JARVIS_RAZORPAY_KEY_ID JARVIS_RAZORPAY_KEY_SECRET |
| Shiprocket | Orders and RTO statuses on first page | JARVIS_SHIPROCKET_TOKEN |
| Shopify | Accessible order and product counts | JARVIS_SHOPIFY_TOKEN SHOPIFY_SHOP |
| GitHub | Public repository · stars, forks and open issues including pull requests | GITHUB_PUBLIC_REPO |
| Google Sheets | Workbook tab count · no cells read | JARVIS_SHEETS_TOKEN SHEETS_FILE_ID |
| Cloudflare | Visible zones | JARVIS_CLOUDFLARE_TOKEN |
| Vercel | Projects returned on first page, up to 20 | JARVIS_VERCEL_TOKEN |
| Netlify | Sites returned on first page, up to 20 | JARVIS_NETLIFY_TOKEN |
| HubSpot | Searchable CRM contacts | JARVIS_HUBSPOT_TOKEN |
| Airtable | Visible bases on first page | JARVIS_AIRTABLE_TOKEN |
| Asana | Accessible workspaces on first page | JARVIS_ASANA_TOKEN |
| Brevo | Contact count | JARVIS_BREVO_KEY |
| MailerLite | Active subscribers | JARVIS_MAILERLITE_TOKEN |
| OpenRouter | Public model catalogue size | None |
| Ollama | Local model count and total listed bytes | None |

## Directory

### SEO & websites

- [Google Search Console](https://search.google.com/search-console) — Organic search clicks, impressions and rankings
- [Google Analytics](https://analytics.google.com/) — Traffic, active users and sessions
- [Google Trends](https://trends.google.com/) — Topic demand and regional trends
- [Google Keyword Planner](https://ads.google.com/home/tools/keyword-planner/) — Search keyword forecasts
- [Ahrefs](https://ahrefs.com/) — Backlink and competitor research
- [Semrush](https://www.semrush.com/) — Keyword and competitor research
- [Ubersuggest](https://neilpatel.com/ubersuggest/) — Search and content ideas
- [Similarweb](https://www.similarweb.com/) — Estimated competitor traffic
- [Moz](https://moz.com/) — Domain and backlink research
- [Screaming Frog](https://www.screamingfrog.co.uk/seo-spider/) — Technical SEO crawler
- [AnswerThePublic](https://answerthepublic.com/) — Questions people search for
- [PageSpeed Insights](https://pagespeed.web.dev/) — Web performance checks
- [Microsoft Clarity](https://clarity.microsoft.com/) — Heatmaps and session recordings
- [Rank Math](https://rankmath.com/) — WordPress SEO
- [Surfer SEO](https://surferseo.com/) — Content optimisation

### YouTube

- [vidIQ](https://vidiq.com/) — Keywords and video research
- [TubeBuddy](https://www.tubebuddy.com/) — Video and thumbnail optimisation
- [YouTube Studio](https://studio.youtube.com/) — Channel and video performance
- [Social Blade](https://socialblade.com/) — Public channel trends
- [Viewstats](https://www.viewstats.com/) — Video and channel comparisons
- [1of10](https://1of10.com/) — Outlier video ideas
- [NoxInfluencer](https://www.noxinfluencer.com/) — Influencer research
- [YouTube Trends](https://trends.google.com/trends/explore) — Compare topics using YouTube Search
- [Morningfame](https://morningfa.me/) — Channel strategy
- [Keyword Tool](https://keywordtool.io/youtube) — YouTube keywords
- [Google Ads](https://ads.google.com/) — Advertising campaigns
- [YouTube Create](https://www.youtube.com/create/) — Mobile editing information

### Social media

- [Meta Business Suite](https://business.facebook.com/) — Facebook and Instagram management
- [Instagram Insights](https://www.instagram.com/) — Professional account analytics inside Instagram
- [Metricool](https://metricool.com/) — Scheduling and social analytics
- [Buffer](https://buffer.com/) — Plan and schedule content
- [Hootsuite](https://www.hootsuite.com/) — Manage multiple accounts
- [Later](https://later.com/) — Visual content planning
- [Sprout Social](https://sproutsocial.com/) — Social reporting
- [SocialPilot](https://www.socialpilot.co/) — Social scheduling
- [ManyChat](https://manychat.com/) — Comment and message workflows
- [Publer](https://publer.com/) — Content scheduling
- [Socialinsider](https://www.socialinsider.io/) — Competitor benchmarking
- [Iconosquare](https://www.iconosquare.com/) — Instagram performance
- [Brand24](https://brand24.com/) — Brand monitoring
- [Mention](https://mention.com/) — Social listening
- [Predis AI](https://predis.ai/) — Draft social content
- [Flick](https://www.flick.social/) — Hashtags and strategy
- [HypeAuditor](https://hypeauditor.com/) — Influencer audience research
- [Phyllo](https://www.getphyllo.com/) — Creator data connections

### Telegram

- [TGStat](https://tgstat.com/) — Channel reach and engagement
- [Telemetr](https://telemetr.io/) — Channel analytics
- [Combot](https://combot.org/) — Group analytics and moderation
- [Controller Bot](https://t.me/ControllerBot) — Scheduled Telegram posts
- [BotFather](https://t.me/BotFather) — Telegram bot setup
- [Telegram Ads](https://ads.telegram.org/) — Manage Telegram campaigns
- [Telega.io](https://telega.io/) — Channel promotion marketplace
- [Telegram Bot API](https://core.telegram.org/bots/api) — Bot documentation and chat membership

### Product research

- [Minea](https://www.minea.com/) — Product and ad research
- [Dropship.io](https://www.dropship.io/) — Ecommerce product discovery
- [Sell The Trend](https://www.sellthetrend.com/) — Trending products
- [Ecomhunt](https://ecomhunt.com/) — Product ideas
- [Niche Scraper](https://nichescraper.com/) — Niche discovery
- [Pipiads](https://www.pipiads.com/) — Ad creative research
- [AdSpy](https://adspy.com/) — Competitor ad research
- [BigSpy](https://bigspy.com/) — Ad creative research
- [Koala Inspector](https://koala-apps.io/) — Store research
- [Meta Ads Library](https://www.facebook.com/ads/library/) — Search public ad creatives
- [Google Ads Transparency](https://adstransparency.google.com/) — Advertiser and campaign research
- [Exploding Topics](https://explodingtopics.com/) — Emerging topics
- [Pinterest Trends](https://trends.pinterest.com/) — Visual product trends
- [Amazon Best Sellers](https://www.amazon.in/gp/bestsellers/) — India category rankings

### Suppliers

- [Qikink](https://qikink.com/) — India print on demand
- [Printrove](https://printrove.com/) — Custom merchandise and fulfilment
- [Baapstore](https://baapstore.com/) — Indian dropshipping catalogue
- [IndiaMART](https://www.indiamart.com/) — Wholesale product sourcing
- [TradeIndia](https://www.tradeindia.com/) — Manufacturer discovery
- [CJdropshipping](https://cjdropshipping.com/) — International sourcing
- [DSers](https://www.dsers.com/) — Supplier order management
- [Zendrop](https://www.zendrop.com/) — International fulfilment
- [Spocket](https://www.spocket.co/) — Supplier marketplace
- [AutoDS](https://www.autods.com/) — Dropshipping operations
- [Alibaba](https://www.alibaba.com/) — Wholesale supplier search
- [Printify](https://printify.com/) — Print on demand
- [Printful](https://www.printful.com/) — Custom products
- [Gelato](https://www.gelato.com/) — Global print fulfilment
- [Syncee](https://syncee.com/) — Supplier discovery

### Stores & hosting

- [Shopify](https://www.shopify.com/in) — Ecommerce store operations
- [WooCommerce](https://woocommerce.com/) — WordPress store
- [WordPress](https://wordpress.org/) — Website publishing
- [Wix](https://www.wix.com/) — Website builder
- [Dukaan](https://mydukaan.io/) — Online store builder
- [Framer](https://www.framer.com/) — Website design
- [Webflow](https://webflow.com/) — Visual site builder
- [Ecwid](https://www.ecwid.com/) — Storefront integrations
- [BigCommerce](https://www.bigcommerce.com/) — Ecommerce platform
- [Odoo](https://www.odoo.com/) — Business software
- [Cloudflare](https://dash.cloudflare.com/) — Domains and infrastructure
- [Vercel](https://vercel.com/) — Frontend deployment
- [Netlify](https://www.netlify.com/) — Website hosting
- [GitHub](https://github.com/) — Code and repository management

### Payments & shipping

- [Razorpay](https://razorpay.com/) — Payments and settlement dashboard
- [Cashfree](https://www.cashfree.com/) — Payment gateway
- [PayU](https://payu.in/) — Payment collection
- [PhonePe Business](https://business.phonepe.com/) — Merchant payments
- [Instamojo](https://www.instamojo.com/) — Payment links
- [Shiprocket](https://www.shiprocket.in/) — Courier rates, COD and returns
- [Delhivery](https://www.delhivery.com/) — Parcel tracking and logistics
- [NimbusPost](https://nimbuspost.com/) — Courier aggregation
- [Shipway](https://shipway.com/) — Shipping automation
- [Pickrr](https://www.pickrr.com/) — Logistics reference

### Business & finance

- [Zoho Books](https://www.zoho.com/in/books/) — Accounting and invoices
- [Zoho CRM](https://www.zoho.com/crm/) — Lead management
- [HubSpot](https://www.hubspot.com/) — CRM and sales pipeline
- [Tally](https://tallysolutions.com/) — Accounting and inventory
- [Vyapar](https://vyaparapp.in/) — Billing and bookkeeping
- [Notion](https://www.notion.com/) — Planning and documents
- [Trello](https://trello.com/) — Task boards
- [ClickUp](https://clickup.com/) — Work management
- [Asana](https://asana.com/) — Project management
- [Airtable](https://airtable.com/) — Tabular business data
- [Google Sheets](https://sheets.google.com/) — Spreadsheet reports
- [Looker Studio](https://lookerstudio.google.com/) — Reporting dashboards
- [Power BI](https://www.microsoft.com/power-platform/products/power-bi) — Business intelligence
- [Google Business Profile](https://business.google.com/) — Local business visibility

### Creative studio

- [Canva](https://www.canva.com/) — Design and thumbnails
- [DaVinci Resolve](https://www.blackmagicdesign.com/products/davinciresolve) — Video editing and colour
- [Adobe Premiere Pro](https://www.adobe.com/products/premiere.html) — Video editing
- [After Effects](https://www.adobe.com/products/aftereffects.html) — Motion graphics
- [Blender](https://www.blender.org/) — 3D modelling and animation
- [FFmpeg](https://ffmpeg.org/) — Media conversion and automation
- [Runway](https://runwayml.com/) — Generative video
- [Kling AI](https://klingai.com/) — Video generation
- [Pika](https://pika.art/) — Animation generation
- [InVideo](https://invideo.io/) — Script to video
- [OpusClip](https://www.opus.pro/) — Short clip selection
- [Descript](https://www.descript.com/) — Transcript editing
- [VEED](https://www.veed.io/) — Subtitles and editing
- [ElevenLabs](https://elevenlabs.io/) — Speech synthesis
- [Ideogram](https://ideogram.ai/) — AI graphic design
- [Leonardo AI](https://leonardo.ai/) — Image generation
- [Photopea](https://www.photopea.com/) — Photo editor
- [Pexels](https://www.pexels.com/) — Stock media
- [Pixabay](https://pixabay.com/) — Stock images and clips
- [Unsplash](https://unsplash.com/) — Photography

### Automation & AI

- [n8n](https://n8n.io/) — Workflow builder
- [Make](https://www.make.com/) — App automation
- [Zapier](https://zapier.com/) — Automation workflows
- [Pabbly Connect](https://www.pabbly.com/connect/) — App connections
- [Activepieces](https://www.activepieces.com/) — Workflow automation
- [Power Automate](https://www.microsoft.com/power-platform/products/power-automate) — Desktop workflows
- [Playwright](https://playwright.dev/) — Browser testing
- [Selenium](https://www.selenium.dev/) — Browser automation
- [Ollama](https://ollama.com/) — Local model management
- [Hugging Face](https://huggingface.co/) — Models and datasets
- [OpenRouter](https://openrouter.ai/) — Model catalogue
- [Google AI Studio](https://aistudio.google.com/) — Gemini development
- [Groq](https://groq.com/) — Model inference
- [Supabase](https://supabase.com/) — Application database
- [Firebase](https://firebase.google.com/) — Application backend
- [Docker](https://www.docker.com/) — Application containers

### Email & support

- [Mailchimp](https://mailchimp.com/) — Email campaigns
- [Brevo](https://www.brevo.com/) — Email marketing
- [Klaviyo](https://www.klaviyo.com/) — Ecommerce campaigns
- [MailerLite](https://www.mailerlite.com/) — Newsletter management
- [Omnisend](https://www.omnisend.com/) — Email and SMS campaigns
- [WhatsApp Business](https://business.whatsapp.com/) — Customer messaging
- [Tidio](https://www.tidio.com/) — Store support chat
- [Freshdesk](https://www.freshworks.com/freshdesk/) — Support tickets
- [Zendesk](https://www.zendesk.com/) — Customer support
- [Intercom](https://www.intercom.com/) — Customer messaging
