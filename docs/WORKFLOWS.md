# JARVIS workflows

## Start without a model

Open `Start-JARVIS-Tools.cmd` on Windows with Node 22.12+ installed. On macOS or Linux run `node scripts/tools.mjs`. Open **Workflow studio** in the dashboard. Pick a recipe and run its example before replacing the input. For custom calculations, expand **Build a batch report**, choose a metric and a report, then load sample rows. Replace sample values with sensible values in consistent units. Changing recipes replaces the current input.

**Save steps** stores the sequence alone in the current browser origin. The standalone launcher uses a random local port, so copy the steps to keep them across restarts. **Download result** saves a separate copy. Review imported text before using it in another application.

## Chat examples

In cloud or Ollama mode the following commands use local operations. Type the literal backslash and n for a new row in a one-line chat box. Use real newlines in the dashboard.

```text
flow each exam-score > mean + maximum: 40 10 4 1\n46 9 4 1
kaam jodo trim-lines > dedupe-lines > checklist: Maths\nPhysics\nMaths
flow each video-size-mb > sum: 4000 128 60\n8000 192 120
```

- `each` applies a tool to each line. Use one record per line, with numeric fields separated by spaces or commas. Omit headers.
- `>` passes the result as text to the next stage. List operations preserve one item per line. Check each tool's input syntax against the previous output.
- `+` runs up to eight final reports on the same input.
- Limits are 12 stages, 150 rows per batch step, 350 calls per workflow and 7,500 characters per tool input. A failed step stops the workflow. Chat shows results up to 3,500 characters.

## Desktop routines

Start Desktop or Offline mode. Use `task inbox` to create the task folder. Place a file named scores.txt there with one mock exam per row. Each row holds correct answers, wrong answers, marks per correct answer and positive penalty per wrong answer.

```text
routine: file scores.txt | each exam-score > mean + maximum ;; app Calculator
```

Review the HUD, then enter the displayed `task confirm` code within five minutes. Use `task list`, `task status` and `task cancel` to manage jobs. Results are new files in the task directory. Earlier actions remain if a later one fails. Use up to six steps joined with `;;`. Additional supported steps include `reel Intro | Main idea | Outro`, `audit orders.csv` using the store audit folder, and `site https://example.com` in online mode. Reel rendering needs FFmpeg. App opening needs an installed Windows app. The routine parser does not request a model plan.

## Process a folder

Run `Start-JARVIS-Batch.cmd` or `node scripts/batch-files.mjs`. Copy 1–100 UTF-8 files into the displayed batch-inbox directory. Supported extensions are TXT, MD, JSON, TSV, CSV, SRT and VTT. The extension does not automatically convert the input. Use up to 30 KB and 7,500 characters per file. Choose a recipe number or enter steps such as `trim-lines > dedupe-lines > checklist`. Type RUN. Each run creates a new output folder with numbered copies and a report.json mapping source names to successes or errors.

## Coverage

Run `node scripts/check-flows.mjs` to reproduce the combination checks. With this version 269 tools produced four or more distinct numeric sample results and 44 reporting operations were available. 11,809 combinations ran on generated sample rows and matched separate calls to the same underlying tools. This verifies data passing. It does not establish independent mathematical correctness or real-world suitability for every combination. The [502 local tools](TOOLS.md) and [broader feature roadmap](FEATURE-CATALOG.md) are counted separately.
