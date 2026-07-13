// Watches a folder tree on disk and reports files once they are
// "stable" (finished copying), so a large asset being dropped in from
// Finder isn't imported into Premiere half-written.
//
// Two layers of change detection are combined on purpose:
//   1. fs.watch(..., { recursive: true }) — macOS supports recursive
//      native watching, so most changes are reported near-instantly.
//   2. A periodic full re-scan — fs.watch can silently miss events
//      (common during large/batch Finder copies), so this is a safety net.
//
// Import state is persisted to disk (keyed by root path) so re-opening
// the panel, or restarting Premiere, doesn't re-import files that are
// already in the project.

const fs = require('fs');
const path = require('path');
const os = require('os');

const IGNORED_NAMES = new Set(['.DS_Store', '.localized', 'Thumbs.db']);

class FolderWatcher {
    constructor({ rootPath, onFile, onError, pollIntervalMs = 4000, debounceMs = 600 }) {
        this.rootPath = rootPath;
        this.onFile = onFile;
        this.onError = onError || function () {};
        this.pollIntervalMs = pollIntervalMs;
        this.debounceMs = debounceMs;

        this.seen = new Map();    // filePath -> { size, mtimeMs } for files already handed off
        this.pending = new Map(); // filePath -> { size, mtimeMs } awaiting a stable second read

        this.fsWatcher = null;
        this.pollTimer = null;
        this.debounceTimer = null;

        this.stateFile = this._stateFilePath();
        this._loadState();
    }

    _stateFilePath() {
        const dir = path.join(os.homedir(), 'Library', 'Application Support', 'PremiereFolderSync');
        try {
            fs.mkdirSync(dir, { recursive: true });
        } catch (e) {
            // ignore, fall back to in-memory-only state
        }
        const hash = Buffer.from(this.rootPath).toString('base64').replace(/[\/+=]/g, '_');
        return path.join(dir, hash + '.json');
    }

    _loadState() {
        try {
            const raw = fs.readFileSync(this.stateFile, 'utf8');
            const data = JSON.parse(raw);
            this.seen = new Map(Object.entries(data.seen || {}));
        } catch (e) {
            this.seen = new Map();
        }
    }

    _saveState() {
        try {
            const obj = {};
            this.seen.forEach((value, key) => { obj[key] = value; });
            fs.writeFileSync(this.stateFile, JSON.stringify({ seen: obj }, null, 2));
        } catch (e) {
            this.onError(e);
        }
    }

    start() {
        this.scan();
        try {
            this.fsWatcher = fs.watch(this.rootPath, { recursive: true }, () => {
                this._scheduleScan();
            });
        } catch (e) {
            this.onError(e);
        }
        this.pollTimer = setInterval(() => this.scan(), this.pollIntervalMs);
    }

    stop() {
        if (this.fsWatcher) {
            this.fsWatcher.close();
            this.fsWatcher = null;
        }
        if (this.pollTimer) {
            clearInterval(this.pollTimer);
            this.pollTimer = null;
        }
        if (this.debounceTimer) {
            clearTimeout(this.debounceTimer);
            this.debounceTimer = null;
        }
        this.pending.clear();
    }

    _scheduleScan() {
        if (this.debounceTimer) clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => this.scan(), this.debounceMs);
    }

    scan() {
        let entries;
        try {
            entries = this._walk(this.rootPath);
        } catch (e) {
            this.onError(e);
            return;
        }

        const currentPaths = new Set(entries);
        let stateChanged = false;

        for (const filePath of entries) {
            let stat;
            try {
                stat = fs.statSync(filePath);
            } catch (e) {
                continue; // disappeared between readdir and stat
            }

            const committed = this.seen.get(filePath);
            if (committed && committed.size === stat.size && committed.mtimeMs === stat.mtimeMs) {
                continue; // already imported and unchanged
            }

            const pending = this.pending.get(filePath);
            if (pending && pending.size === stat.size && pending.mtimeMs === stat.mtimeMs) {
                // Size/mtime unchanged since the last scan: treat as done copying.
                this.pending.delete(filePath);
                this.seen.set(filePath, { size: stat.size, mtimeMs: stat.mtimeMs });
                stateChanged = true;

                const relDir = path.dirname(path.relative(this.rootPath, filePath));
                const binPath = [path.basename(this.rootPath)].concat(
                    relDir === '.' ? [] : relDir.split(path.sep)
                );
                this.onFile({ filePath, binPath });
            } else {
                this.pending.set(filePath, { size: stat.size, mtimeMs: stat.mtimeMs });
            }
        }

        // Drop pending entries for files that vanished (renamed mid-copy, deleted, etc.)
        for (const p of Array.from(this.pending.keys())) {
            if (!currentPaths.has(p)) this.pending.delete(p);
        }

        if (stateChanged) this._saveState();
    }

    _walk(dir) {
        let results = [];
        let entries;
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch (e) {
            return results;
        }
        for (const entry of entries) {
            if (entry.name.startsWith('.') || IGNORED_NAMES.has(entry.name)) continue;
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                results = results.concat(this._walk(full));
            } else if (entry.isFile()) {
                results.push(full);
            }
        }
        return results;
    }
}

module.exports = { FolderWatcher };
