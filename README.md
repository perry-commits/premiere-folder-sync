# Premiere Folder Sync

A Premiere Pro panel that watches a folder on your Mac and automatically
imports anything you drop into it — into the matching bin in your open
Premiere project, recreating subfolders as nested bins.

```
~/Movies/Project Assets/          Project panel
  B-Roll/                    →      Project Assets/
    drone-shot.mov                    B-Roll/
  VO/                                   drone-shot.mov
    take-04.wav             →        VO/
                                        take-04.wav
```

## How it works

This is a **CEP extension** (Adobe's HTML/JS/Node panel framework for
Premiere Pro, After Effects, etc.), not a standalone app — it runs inside
Premiere so it can call the project API directly.

- `extension/js/watcher.js` — a Node module that walks the chosen folder,
  using `fs.watch(..., { recursive: true })` for near-instant change
  detection on macOS, backed by a periodic full re-scan as a safety net
  (native watchers can silently miss events, especially during large batch
  copies from Finder).
- Before handing a file off, the watcher waits for its size to be identical
  across two consecutive checks, so a multi-gigabyte video that's still
  mid-copy doesn't get imported half-written.
- `extension/jsx/hostscript.jsx` — ExtendScript that runs inside Premiere's
  host engine. It creates/finds the nested bin for a file's folder path and
  calls `app.project.importFiles(...)` targeting that bin. It also checks
  the bin for an existing item with the same source path first, so restarts
  and re-scans never create duplicates.
- `extension/js/main.js` — the panel UI, wiring the two together.

Import state (which files have already been placed) is cached per watched
folder in `~/Library/Application Support/PremiereFolderSync/`, so closing
and reopening the panel — or restarting Premiere — won't re-import
everything.

## Install

Requires Premiere Pro 2024 (v18) or newer, on macOS.

```bash
npm run install-extension
```

This enables CEP's debug mode (needed to load an unsigned extension —
Adobe requires extensions to be signed for distribution, but debug mode lets
you load one straight off disk) and symlinks `extension/` into
`~/Library/Application Support/Adobe/CEP/extensions/`.

Then:
1. Fully quit and reopen Premiere Pro.
2. Open (or create) a project.
3. **Window > Extensions > Folder Sync**.

To remove it: `npm run uninstall-extension`.

## Use

1. Click **Choose Folder…** and pick the Finder folder you want synced. A
   bin named after that folder is created at the top level of your project.
2. Click **Start Watching**.
3. Add files (or whole subfolders) to that folder in Finder — they show up
   in the matching bin in the Project panel shortly after.

## Limitations

- **The panel has to stay open** (docking it somewhere out of the way
  works fine) — CEP tears down the panel's background process when it's
  closed, so watching stops until you reopen it and click Start Watching
  again.
- **One-way, additive only.** Deleting or renaming a file in Finder does
  not touch the Premiere project — this is intentional, to avoid ever
  silently removing something from your project. Renamed/moved files just
  get imported again as new items.
- A Premiere project must be open before you click Start Watching.
- `fs.watch({ recursive: true })` is macOS/Windows-only; this project
  targets macOS.

## Development

`extension/js/CSInterface.js` is a small hand-written subset of Adobe's
official CSInterface.js (from the CEP SDK / `Adobe-CEP/CEP-Resources` on
GitHub) covering just `evalScript`. If you extend this panel to need more
of the CEP API (host/app info, theming events, context menus, etc.), swap
in the official file instead of extending this by hand.

To debug the panel's DOM/JS: `extension/.debug` opens a remote debugging
port (8088) — point Chrome at `http://localhost:8088` while Premiere is
running with the panel open.
