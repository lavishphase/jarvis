# JARVIS feature catalog (500 targets)

This is the acceptance backlog, not a release claim. Each ID names one observable
outcome. `repository-tested` means an implementation has a repository regression
test; it does **not** imply a live third-party connection or a hardware test on every
platform. `unverified` includes both planned work and existing paths that have not
yet been individually mapped to evidence. Do not count it as shipped.

See `docs/feature-catalog.json` for evidence paths or run
`npm run features -- --area Study` and `npm run features -- --tested`.

- Local-first where possible. External account access requires an official
  supported connection; a free tier is not unlimited.
- Keep publication, payments, outside messages, account changes, and destructive
  edits behind explicit review. No arbitrary model-generated command execution.
- For a new feature, add the actual entry point and a failing-then-passing test.
  Record mocks and platform limits instead of treating them as live validation.

## 1. Conversation

- 1.01 Hinglish freeform chat
- 1.02 English freeform chat
- 1.03 Hindi clarification prompts
- 1.04 Switch answer language mid-session
- 1.05 User preset for answer length
- 1.06 Exam-answer format preset
- 1.07 Coding answer format preset
- 1.08 Editable per-chat instructions
- 1.09 Private temporary chat
- 1.10 Export chat as Markdown
- 1.11 Rename a local chat
- 1.12 Search local conversation text
- 1.13 Pin a chat message
- 1.14 Continue from a selected message
- 1.15 Compare two draft answers
- 1.16 Create reusable prompt templates
- 1.17 Preview context before sending
- 1.18 Set a maximum context budget
- 1.19 Summarize a long conversation locally
- 1.20 Turn a conversation decision into a task

## 2. Models

- 2.01 Gemini chat adapter ([test](../test/cloud-chat.test.mjs))
- 2.02 Groq chat adapter ([test](../test/cloud-chat.test.mjs))
- 2.03 Fallback when first provider fails before output ([test](../test/cloud-chat.test.mjs))
- 2.04 Explicit local Ollama chat ([test](../test/local-ollama.test.mjs))
- 2.05 Local model availability check
- 2.06 Enumerate installed Ollama models
- 2.07 Import an existing GGUF into local setup
- 2.08 Optional local llama.cpp chat adapter
- 2.09 Offline startup without cloud credentials
- 2.10 Show selected provider in HUD
- 2.11 Track per-session token use
- 2.12 Display provider rate-limit wait
- 2.13 Cancel streaming model generation
- 2.14 Set model-specific context limits
- 2.15 Compare outputs across selected models
- 2.16 Save task-type model preferences
- 2.17 Validate provider credentials without exposing them
- 2.18 Show free-tier limits separately from usage
- 2.19 Set a session spend warning
- 2.20 Health check each enabled provider

## 3. Voice

- 3.01 Wake-word listening
- 3.02 Push-to-talk input
- 3.03 Stop speaking on command
- 3.04 Pause speech output
- 3.05 Resume speech output
- 3.06 Browser speech synthesis
- 3.07 Select a speech output voice
- 3.08 Change speech playback speed
- 3.09 Change speech volume
- 3.10 Preview microphone input level
- 3.11 Test speaker output
- 3.12 Show a live transcript
- 3.13 Edit transcript before submitting
- 3.14 Export transcript as text
- 3.15 Retranscribe a local audio file
- 3.16 Add custom name pronunciations
- 3.17 Configurable silence cutoff
- 3.18 Local multilingual speech recognition
- 3.19 Mute mic with visible indicator
- 3.20 Show which service receives audio

## 4. Desktop

- 4.01 Search registered Windows apps ([test](../test/windows-apps.test.mjs))
- 4.02 Open a selected installed app ([test](../test/windows-apps.test.mjs))
- 4.03 List installed apps
- 4.04 List visible windows
- 4.05 Select a window for a desktop action
- 4.06 Capture a selected window screenshot
- 4.07 Scroll a selected window
- 4.08 Type into a selected window
- 4.09 Press an approved window shortcut
- 4.10 Click a selected window location
- 4.11 Switch between local workspaces
- 4.12 Open a folder in the file manager
- 4.13 Reveal a generated file
- 4.14 Show running application names
- 4.15 Resize a selected window
- 4.16 Move a window to another monitor
- 4.17 Save a named window layout
- 4.18 Restore a named window layout
- 4.19 Read text from an authorized screenshot
- 4.20 Disable desktop control with a kill switch

## 5. Files

- 5.01 Open a local text file preview ([test](../test/local-documents.test.mjs))
- 5.02 Preview a text PDF ([test](../test/local-documents.test.mjs))
- 5.03 Search permitted local document text ([test](../test/local-documents.test.mjs))
- 5.04 Count matches inside a document ([test](../test/local-documents.test.mjs))
- 5.05 Summarize selected local excerpts with Ollama ([test](../test/local-documents.test.mjs))
- 5.06 Create a Markdown note file
- 5.07 Preview a batch rename
- 5.08 Rename selected files with collision checks
- 5.09 Find duplicate files by hash
- 5.10 Sort selected files into review folders
- 5.11 List largest files in a chosen folder
- 5.12 Show changed files by date
- 5.13 Compare two text files
- 5.14 Compare two folders by path
- 5.15 Extract a ZIP after validating paths
- 5.16 Create a ZIP from selected files
- 5.17 Scan an authorized image PDF with OCR
- 5.18 Convert Markdown to HTML
- 5.19 Convert HTML notes to plain text
- 5.20 Draft a local folder manifest

## 6. Browser

- 6.01 Open an explicit public HTTPS link ([test](../test/public-web.test.mjs))
- 6.02 Read bounded public HTML text ([test](../test/public-web.test.mjs))
- 6.03 Summarize a public page ([test](../test/public-web.test.mjs))
- 6.04 Keep a source link beside a summary
- 6.05 Compare content from approved public pages
- 6.06 Extract headings from an article
- 6.07 Extract public links from a page
- 6.08 Copy the current page title and link
- 6.09 Save an approved reading list
- 6.10 Check public pages for dead links
- 6.11 Render a private local HTML preview
- 6.12 Export a public table as CSV
- 6.13 Track changes to an approved public page
- 6.14 Read metadata for a public link
- 6.15 Open an approved set of tabs
- 6.16 Group tabs by a named project
- 6.17 Draft safe form inputs for review
- 6.18 Review browser permissions by site
- 6.19 Attach a named browser profile
- 6.20 Clear JARVIS browser history locally

## 7. Connectors

- 7.01 Show enabled integrations
- 7.02 Show required scopes before connecting
- 7.03 Verify a connector on demand
- 7.04 Disconnect a connector
- 7.05 Rotate a locally stored access token
- 7.06 Read from a selected Drive folder
- 7.07 Summarize an authorized Google Doc
- 7.08 Append to an approved Google Sheet
- 7.09 Create a draft Google Doc
- 7.10 Read calendar availability
- 7.11 Draft calendar event details
- 7.12 Create an approved calendar hold
- 7.13 Read a specified Gmail thread
- 7.14 Save a Gmail reply draft
- 7.15 Search approved Gmail labels
- 7.16 Read authorized Slack thread messages
- 7.17 Draft a Slack message
- 7.18 Show stale connector permissions
- 7.19 Audit which integrations made writes
- 7.20 Disable connector writes globally

## 8. Development

- 8.01 Summarize a selected source file
- 8.02 Draft a README section
- 8.03 Explain a compiler diagnostic
- 8.04 Draft a unit test for a pure function
- 8.05 Generate a sample environment file without secrets
- 8.06 Create a Git ignore template
- 8.07 Compare two local source revisions
- 8.08 Generate a changelog from commits
- 8.09 Preview dependency license inventory
- 8.10 List out-of-date runtime dependencies
- 8.11 Summarize a failed test log
- 8.12 Find redacted secrets in local source defensively
- 8.13 Create a checklist for a code review
- 8.14 Generate typed models from local JSON
- 8.15 Convert sample data to a JSON schema
- 8.16 Validate JSON against an approved schema
- 8.17 Draft API endpoint documentation
- 8.18 Draft reversible database migration notes
- 8.19 Run a project's known test script with approval
- 8.20 Capture test output in a local report

## 9. Git and hosting

- 9.01 Show local repository status
- 9.02 Summarize changes against a base branch
- 9.03 Draft a commit message
- 9.04 Draft a pull request description
- 9.05 Read an authorized pull request
- 9.06 Summarize pull request comments
- 9.07 Summarize CI failures for a branch
- 9.08 Check latest deployment state for a selected app
- 9.09 Read approved runtime logs
- 9.10 Prepare a deploy readiness checklist
- 9.11 Create a local backup before changes
- 9.12 Compare two deployment versions
- 9.13 Show deployment environment variable names only
- 9.14 Draft a rollback plan
- 9.15 Build a release manifest with checksums
- 9.16 Track a chosen deployment to a terminal state
- 9.17 Create a PR from an authorized branch
- 9.18 Draft a release note from merged changes
- 9.19 Summarize repository activity by day
- 9.20 Show open issues grouped by label

## 10. Telegram

- 10.01 Generate a Telegram starter bot ([test](../test/creator-workflows.test.mjs))
- 10.02 Smoke-test a starter bot offline ([test](../test/creator-workflows.test.mjs))
- 10.03 Add scoped admin authorization to a starter
- 10.04 Validate a bot command table
- 10.05 Create a menu preview using synthetic data
- 10.06 Draft a help screen
- 10.07 Draft a support reply
- 10.08 Draft a maintenance notice
- 10.09 Draft a customer-facing voucher FAQ
- 10.10 Test group versus DM routing offline
- 10.11 Simulate referral attribution in fixtures
- 10.12 Simulate duplicate approval taps
- 10.13 Test out-of-stock visibility in fixtures
- 10.14 Review voucher stock counts from a safe export
- 10.15 Reconcile nonsecret payment status exports
- 10.16 Analyze Telegram runtime errors by code
- 10.17 Draft a group rules screen
- 10.18 Generate a read-only service health checklist
- 10.19 Inspect approved bot configuration without secrets
- 10.20 Track a bot incident timeline

## 11. YouTube

- 11.01 Draft a video title
- 11.02 Draft a video description
- 11.03 Draft a thumbnail concept
- 11.04 Draft chapters from timestamped notes
- 11.05 Draft translated subtitles from an approved transcript
- 11.06 Draft a Shorts hook
- 11.07 Draft video tags
- 11.08 Draft three thumbnail variants
- 11.09 Review a title against actual content
- 11.10 Compare a thumbnail against chosen brand colors
- 11.11 Inspect local media against upload requirements
- 11.12 Generate video metadata JSON for review
- 11.13 Connect the official account by OAuth
- 11.14 Upload a private video after approval
- 11.15 Read eligible channel analytics
- 11.16 Compare click-through rates across owned videos
- 11.17 Compare audience retention segments
- 11.18 Find published videos missing captions
- 11.19 Make a weekly owned-channel report
- 11.20 Review scheduled releases without publishing

## 12. Instagram

- 12.01 Draft a Reel script
- 12.02 Generate an original text-motion Reel ([test](../test/graphic-reel.test.mjs))
- 12.03 Draft a Reel caption
- 12.04 Draft a compact post accessibility summary
- 12.05 Prepare a 9:16 cover image
- 12.06 Prepare a square preview
- 12.07 Check dimensions and safe text margins
- 12.08 Draft original carousel slide copy
- 12.09 Export a local content calendar
- 12.10 Suggest timing from enough owned insights ([test](../test/instagram-workflow.test.mjs))
- 12.11 Connect an eligible Meta account
- 12.12 Publish a Reel after specific approval ([test](../test/instagram-workflow.test.mjs))
- 12.13 List eligible account videos
- 12.14 Read owned Reel metrics
- 12.15 Compare two Reels' completion rates
- 12.16 Rank owned posts by saves
- 12.17 Draft responses to common comments
- 12.18 Run a caption length check
- 12.19 Keep a log of approved publications
- 12.20 Flag drafts missing owned or licensed media

## 13. Video

- 13.01 Inspect local media metadata ([test](../test/footage-tools.test.mjs))
- 13.02 Find scene-change markers ([test](../test/footage-tools.test.mjs))
- 13.03 Find silence ranges ([test](../test/footage-tools.test.mjs))
- 13.04 Trim quiet ends ([test](../test/footage-tools.test.mjs))
- 13.05 Extract JPEG stills ([test](../test/footage-tools.test.mjs))
- 13.06 Extract audio as WAV ([test](../test/footage-tools.test.mjs))
- 13.07 Pad video to vertical ([test](../test/footage-tools.test.mjs))
- 13.08 Trim a clip to timestamps ([test](../test/local-video.test.mjs))
- 13.09 Assemble a montage from local clips ([test](../test/montage.test.mjs))
- 13.10 Crossfade adjacent shots ([test](../test/montage.test.mjs))
- 13.11 Add title and closing cards
- 13.12 Overlay a licensed logo
- 13.13 Add a selected music track
- 13.14 Burn editable subtitles into a copy ([test](../test/footage-tools.test.mjs))
- 13.15 Render an editable subtitle file locally ([test](../test/footage-tools.test.mjs))
- 13.16 Align captions to a clip after trimming
- 13.17 Create landscape montage output
- 13.18 Export a contact sheet
- 13.19 Normalize audio loudness in a copy
- 13.20 Batch transcode clips to review proxies

## 14. Audio

- 14.01 Cut a local audio file by timestamps
- 14.02 Join selected audio clips
- 14.03 Convert WAV to MP3
- 14.04 Convert MP3 to WAV
- 14.05 Extract audio peaks by time
- 14.06 Measure audio loudness
- 14.07 Normalize a local track to a target LUFS
- 14.08 Fade audio in and out
- 14.09 Create a mono mix
- 14.10 Split stereo channels
- 14.11 Remove room-tone ends
- 14.12 Create a waveform image
- 14.13 Play a selected segment in preview
- 14.14 Export transcript with timestamps
- 14.15 Find clipped samples
- 14.16 Detect long sample dropouts
- 14.17 Mix licensed music under narration
- 14.18 Scan an audio folder for inconsistent sample rates
- 14.19 Export a podcast chapter list
- 14.20 Write ID3 metadata into an output copy

## 15. Graphics

- 15.01 Build a thumbnail from selected local assets
- 15.02 Crop an image manually
- 15.03 Resize an image for a target canvas
- 15.04 Convert PNG to JPEG
- 15.05 Convert PNG to WebP
- 15.06 Optimize an existing image for size
- 15.07 Generate a color palette from an image
- 15.08 Check text contrast against a background
- 15.09 Overlay logo on an image
- 15.10 Watermark an approved image copy
- 15.11 Batch export social canvas sizes
- 15.12 Create a grid from selected pictures
- 15.13 Make a brand style card
- 15.14 Generate a cover from local typography
- 15.15 Draft a launch storyboard
- 15.16 Generate transparent text overlay
- 15.17 Measure title-safe layout
- 15.18 Strip location metadata from output copies
- 15.19 Compare two visuals side by side
- 15.20 Make a storyboard PDF from local images

## 16. Marketing

- 16.01 Draft a campaign brief
- 16.02 Draft an email subject test
- 16.03 Draft three ad hooks
- 16.04 Build a UTM-tagged link
- 16.05 Validate UTM naming consistency
- 16.06 Draft an organic post calendar
- 16.07 Generate an audience hypothesis
- 16.08 Run approved vidIQ research ([test](../test/social-seo.test.mjs))
- 16.09 Draft search phrases from supplied topics
- 16.10 Summarize competitor offers from public sources
- 16.11 Summarize product feedback from a permitted export
- 16.12 Draft a landing-page outline
- 16.13 Build a campaign budget worksheet
- 16.14 Calculate target acquisition cost
- 16.15 Calculate break-even return on ad spend
- 16.16 Compare two copy variants
- 16.17 Review claims against supplied evidence
- 16.18 Create an experiment register
- 16.19 Review results from an approved ad metrics export
- 16.20 Draft a campaign performance report

## 17. Store

- 17.01 Audit local order CSV ([test](../test/store-audit.test.mjs))
- 17.02 List pending orders from an export
- 17.03 Flag possible duplicate order references
- 17.04 Generate a reviewable SKU list
- 17.05 Build a product comparison matrix
- 17.06 Draft product descriptions
- 17.07 Draft product variant names
- 17.08 Check required listing fields
- 17.09 Draft a shipping policy for review
- 17.10 Draft a returns FAQ
- 17.11 Flag stock discrepancies in two exports
- 17.12 Calculate estimated landed cost
- 17.13 Compare supplier quotes from provided files
- 17.14 Estimate unit margins under user inputs
- 17.15 Prepare a private storefront preview
- 17.16 Generate a catalog import CSV
- 17.17 Create an inventory count sheet
- 17.18 Draft order follow-up templates
- 17.19 Connect a store with scoped read-only access
- 17.20 Prepare an approval queue for proposed store changes

## 18. Finance

- 18.01 Summarize receipts from a local CSV
- 18.02 Summarize refunds from a local CSV
- 18.03 Calculate recorded contribution
- 18.04 List unpaid amounts
- 18.05 Validate money columns without float rounding
- 18.06 Build a monthly spending report
- 18.07 Group authorized purchases by category
- 18.08 Match expense rows by reference
- 18.09 Flag unmatched refund entries
- 18.10 Generate a cash-flow template
- 18.11 Calculate break-even sales volume
- 18.12 Compare plans over a user-specified term
- 18.13 Estimate platform-fee impact
- 18.14 Create a subscription renewal list from an approved export
- 18.15 Track expected versus actual costs
- 18.16 Calculate currency scenarios with supplied rates
- 18.17 Build a stock-cost summary
- 18.18 Flag missing invoice fields
- 18.19 Export a monthly reconciliation checklist
- 18.20 Generate a redacted totals-only report

## 19. Research

- 19.01 Save a public source citation
- 19.02 Save a quote with its source link
- 19.03 Group source notes by topic
- 19.04 Compare two public claims against sources
- 19.05 Build a research timeline
- 19.06 Draft a question to verify a missing fact
- 19.07 Extract headings from a permitted PDF
- 19.08 Generate a reading queue
- 19.09 Mark a source as reviewed
- 19.10 Mark a claim as unverified
- 19.11 Record the date a fact was checked
- 19.12 Export a bibliography
- 19.13 Deduplicate sources by canonical URL
- 19.14 Show stale facts in a local notebook
- 19.15 Create a side-by-side comparison sheet
- 19.16 Search a local research notebook
- 19.17 Tag a source by evidence type
- 19.18 Distinguish primary and secondary sources in notes
- 19.19 Generate an evidence matrix
- 19.20 Export a read-only research brief

## 20. Productivity

- 20.01 Create a persistent local note ([test](../test/personal-desk.test.mjs))
- 20.02 Create a persistent local task ([test](../test/personal-desk.test.mjs))
- 20.03 Create a persistent local goal ([test](../test/personal-desk.test.mjs))
- 20.04 Show daily task counts ([test](../test/personal-desk.test.mjs))
- 20.05 Show a due-date briefing ([test](../test/personal-desk.test.mjs))
- 20.06 Mark a task complete ([test](../test/personal-desk.test.mjs))
- 20.07 Delete a desk entry by exact ID ([test](../test/personal-desk.test.mjs))
- 20.08 Search local desk entries ([test](../test/personal-desk.test.mjs))
- 20.09 Set an exact due date on a task ([test](../test/personal-desk.test.mjs))
- 20.10 Add due dates to a task
- 20.11 Show overdue tasks separately
- 20.12 Export the local desk as Markdown
- 20.13 Archive completed tasks
- 20.14 Group tasks by project
- 20.15 Create a daily checklist template
- 20.16 Create recurring task instances locally
- 20.17 Draft a meeting agenda
- 20.18 Extract action items from provided notes
- 20.19 Record a dated decision
- 20.20 Show a weekly completion summary

## 21. Study

- 21.01 Create a flashcard ([test](../test/personal-desk.test.mjs))
- 21.02 Turn structured notes into cards ([test](../test/personal-desk.test.mjs))
- 21.03 Filter cards by topic ([test](../test/personal-desk.test.mjs))
- 21.04 Practice an exact-answer card ([test](../test/personal-desk.test.mjs))
- 21.05 Review a card with a self-rating ([test](../test/personal-desk.test.mjs))
- 21.06 Show due flashcards ([test](../test/personal-desk.test.mjs))
- 21.07 Run a multi-card quiz ([test](../test/personal-desk.test.mjs))
- 21.08 Skip a flashcard in a quiz ([test](../test/personal-desk.test.mjs))
- 21.09 Stop an ongoing quiz ([test](../test/personal-desk.test.mjs))
- 21.10 Prepare a timed study session ([test](../test/personal-desk.test.mjs))
- 21.11 Make a printable revision sheet
- 21.12 Persist completed quiz scores ([test](../test/study-history.test.mjs))
- 21.13 Show weak topics from practice results ([test](../test/study-history.test.mjs))
- 21.14 Export flashcards as CSV
- 21.15 Import a flashcard CSV safely
- 21.16 Record an incorrect answer for review
- 21.17 Build a practice set with explicit marks per part
- 21.18 Track time spent on a practice session
- 21.19 Shuffle a chosen study deck
- 21.20 Show study progress by week ([test](../test/study-history.test.mjs))

## 22. Automation

- 22.01 Preview a bounded task plan
- 22.02 Run an approved allowlisted plan
- 22.03 Cancel an active approved plan
- 22.04 Show the current plan step
- 22.05 Show completed plan checkpoints
- 22.06 Save a named workflow template
- 22.07 Run a read-only workflow on demand
- 22.08 Schedule a scoped local report
- 22.09 List enabled local schedules
- 22.10 Pause a local schedule
- 22.11 Resume a local schedule
- 22.12 Record a job run history
- 22.13 Detect an overlapping job run
- 22.14 Retry a failed local read-only step
- 22.15 Export automation run logs
- 22.16 Notify when a watched local file changes
- 22.17 Set a per-job timeout
- 22.18 Set a per-job concurrency cap
- 22.19 Preview the next scheduled run
- 22.20 Disable all scheduled work with one switch

## 23. Privacy and safety

- 23.01 Restrict desktop bridge to loopback
- 23.02 Require a desktop session handshake
- 23.03 Protect source files from being overwritten
- 23.04 Limit untrusted public-page text
- 23.05 Gate public publication behind approval
- 23.06 Gate external messages behind approval
- 23.07 Gate purchases behind approval
- 23.08 Preview destructive file actions
- 23.09 Add explicit safe-root restrictions
- 23.10 Redact sensitive tokens from exported logs
- 23.11 Show connector permissions in one place
- 23.12 Reset locally saved preferences
- 23.13 Export user's local data
- 23.14 Purge opted-in data by category
- 23.15 Show data retention settings
- 23.16 Keep an append-only record of approved writes
- 23.17 Mark data sent to cloud providers
- 23.18 Run a local secret-storage health check
- 23.19 Revoke a session authorization
- 23.20 Review suspicious links without executing them

## 24. HUD and system

- 24.01 Display the blue reactor HUD
- 24.02 Show CPU activity snapshot ([test](../test/system-status.test.mjs))
- 24.03 Show RAM usage snapshot ([test](../test/system-status.test.mjs))
- 24.04 Show local drive capacity snapshot ([test](../test/system-status.test.mjs))
- 24.05 Show system uptime snapshot ([test](../test/system-status.test.mjs))
- 24.06 Show active backend in the HUD
- 24.07 Show mic privacy state in the HUD
- 24.08 Inspect audio device availability
- 24.09 Inspect free space before video render
- 24.10 Show jobs in a dashboard
- 24.11 Show accessible keyboard shortcuts
- 24.12 Toggle reduced motion
- 24.13 Toggle a high-contrast theme
- 24.14 Resize HUD panels
- 24.15 Save a HUD panel layout
- 24.16 Restore the default HUD layout
- 24.17 Show compact operating status
- 24.18 Show storage use by JARVIS outputs
- 24.19 Display progress for long local tasks
- 24.20 Read system status aloud on request

## 25. Setup and reliability

- 25.01 Run Windows setup preflight
- 25.02 Launch cloud mode on Windows
- 25.03 Launch desktop mode on Windows
- 25.04 Launch offline mode on Windows
- 25.05 Run shared tests on Linux
- 25.06 Run shared tests on Windows
- 25.07 Check FFmpeg availability
- 25.08 Check document preview dependency availability
- 25.09 Check local caption-model availability
- 25.10 Diagnose a port already in use
- 25.11 Export a redacted support bundle
- 25.12 Show setup steps for missing dependencies
- 25.13 Recover local data from an approved backup
- 25.14 Show app and helper versions
- 25.15 Verify that offline mode cannot publish
- 25.16 Verify output file naming avoids overwrites
- 25.17 Record known hardware verification gaps
- 25.18 Build a downloadable portable release
- 25.19 Verify a release archive checksum
- 25.20 Run a first-launch smoke test
