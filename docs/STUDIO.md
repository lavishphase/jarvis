# Local Studio

Use **APPS → Studio** in the Apps or Desktop launcher, or run `Start-JARVIS-Studio.cmd`. The numbered launcher needs Node.js 22.12+ and no model, login or API key. For video, install a free full [FFmpeg build](https://ffmpeg.org/download.html) with ffprobe, libass and libx264 on PATH. Check with `ffmpeg -version` and `ffprobe -version` in a fresh CMD. The CSV-only option works without FFmpeg.

1. Pick **3** for a demo with fictional supplier quotes. It ignores the Input folder.
2. Pick **4** to open `%USERPROFILE%\JARVIS-Studio\Input`. Put clips from one project there. Copy `products-example.csv` from its parent into Input as `products.csv` and replace both sample rows if you want product copy.
3. Pick **1** to export. Explorer opens the new folder. Pick **2** if you only want store drafts. Each run creates a separate folder. Clear old inputs yourself before switching products. Keep the input clips in place for editable rough cuts.

With Desktop, Offline or a connected wake HUD, try “studio setup”, “studio demo”, “final video bana do” and “dropshipping pack bana do”. These commands only read the fixed input folder and generate local files. Wait for the response before the next command. Closing the HUD or interrupting the request can cancel the job. Browser dictation may require internet. The numbered launcher works independently.

## Editing

Use 1–8 MP4, MOV, M4V, MKV or WebM clips, up to 1 GiB each, with simple filenames like 01.mp4. Use media you have permission to use. Clips play in numeric order with automatic trims, transitions and audio mixing for up to 30 seconds at 1080 × 1920. Optional files are music.mp3, music.wav or music.m4a, logo.png, captions.srt and edit.json. Try `{"fit":"contain","transition":"cuts","hook":"New collection","endCard":"See details"}` to avoid cropping. Without clips, the first product becomes a 12-second silent animated text reel at 720 × 1280.

- final.mp4 and cover.jpg are ready for review. The MP4 works as an import file for editors. There is no direct control over third-party accounts or subscriptions.
- edit.mlt references the finished video. rough-cut.mlt references the individual original clips for further editing in MLT tools. It uses plain cuts without the final grade, titles, music or transitions. Keep the project and inputs together.
- captions.srt appears when timed text exists. Check the MP4 before adding subtitles again.

## Store drafts

Use UTF-8 CSV with the exact template columns. Enter INR amounts per shipment, without currency signs. RTO is a percentage from 0 to 100. Use a simple SKU with letters, digits or hyphens. Repeat a SKU with the same product name, feature and price to compare supplier quotes. The first SKU supplies video copy. Up to 500 quotes are supported.

Expected contribution = (1 − RTO fraction) × (price − product cost − success fee) − shipping − RTO fraction × return shipping − advertising. Returned stock is assumed resellable. Taxes, damaged goods and overhead are excluded. Verify supplier quality, price and dispatch time separately.

Review suppliers.csv, captions.txt and catalogue.html locally. The HTML file is a preview without checkout. Use the draft CSVs for [Shopify](https://help.shopify.com/en/manual/products/import-export/using-csv) or [WooCommerce](https://woocommerce.com/document/product-csv-importer-exporter/). Verify currency, SKU collisions, field mapping and draft status with one product before importing a batch. No import, publication, supplier contact, purchase, order or payment runs automatically. External accounts and fulfilment can have their own fees.
