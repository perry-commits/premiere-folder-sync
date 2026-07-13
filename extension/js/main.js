// Panel UI + orchestration. Runs in the CEP panel's mixed context, so both
// DOM APIs and Node's `require` are available here.

const path = require('path');
const { FolderWatcher } = require('./watcher.js');

const csInterface = new CSInterface();

let watcher = null;
let watchedRoot = null;

const els = {
    folderPath: document.getElementById('folder-path'),
    chooseBtn: document.getElementById('choose-folder'),
    toggleBtn: document.getElementById('toggle-watch'),
    status: document.getElementById('status'),
    log: document.getElementById('log'),
    folderInput: document.getElementById('folder-input')
};

function log(msg, cls) {
    const line = document.createElement('div');
    line.textContent = '[' + new Date().toLocaleTimeString() + '] ' + msg;
    if (cls) line.className = cls;
    els.log.insertBefore(line, els.log.firstChild);
}

function setStatus(text, cls) {
    els.status.textContent = text;
    els.status.className = 'status ' + (cls || '');
}

function evalScript(fn, payload) {
    return new Promise((resolve) => {
        const arg = JSON.stringify(JSON.stringify(payload === undefined ? {} : payload));
        csInterface.evalScript(fn + '(' + arg + ')', (result) => {
            try {
                resolve(JSON.parse(result));
            } catch (e) {
                resolve({ ok: false, error: 'Unexpected host response: ' + result });
            }
        });
    });
}

function loadSavedFolder() {
    return localStorage.getItem('premiereFolderSync.rootPath');
}

function saveFolder(p) {
    localStorage.setItem('premiereFolderSync.rootPath', p);
}

function chooseFolder() {
    els.folderInput.value = '';
    els.folderInput.click();
}

els.folderInput.addEventListener('change', () => {
    const files = els.folderInput.files;
    if (!files || !files.length) return;

    const first = files[0];
    const rel = first.webkitRelativePath; // e.g. "MyFolder/sub/file.mov"
    const full = first.path;              // native path, available via CEP node integration
    const topFolderName = rel.split('/')[0];

    const idx = full.lastIndexOf(rel);
    const rootPath = idx > -1 ? full.slice(0, idx + topFolderName.length) : path.dirname(full);

    if (watcher) stopWatching();

    watchedRoot = rootPath;
    saveFolder(rootPath);
    els.folderPath.textContent = rootPath;
    log('Selected folder: ' + rootPath);
});

async function startWatching() {
    if (!watchedRoot) {
        log('Choose a folder first.', 'err');
        return;
    }

    const projCheck = await evalScript('hasActiveProject');
    if (!projCheck.ok || !projCheck.hasProject) {
        log('Open a Premiere Pro project first.', 'err');
        return;
    }

    const rootBinName = path.basename(watchedRoot);
    const ensured = await evalScript('ensureRootBin', rootBinName);
    if (!ensured.ok) {
        log('Could not create bin: ' + ensured.error, 'err');
        return;
    }

    watcher = new FolderWatcher({
        rootPath: watchedRoot,
        onFile: async ({ filePath, binPath }) => {
            const res = await evalScript('importAssetToBin', { filePath, binPath });
            if (res.ok && res.imported) {
                log('Imported: ' + path.relative(watchedRoot, filePath) + ' → ' + binPath.join(' / '));
            } else if (!res.ok) {
                log('Failed: ' + filePath + ' (' + res.error + ')', 'err');
            }
        },
        onError: (e) => log('Watcher error: ' + (e && e.message ? e.message : e), 'err')
    });

    watcher.start();
    setStatus('Watching', 'on');
    els.toggleBtn.textContent = 'Stop Watching';
    log('Started watching ' + watchedRoot);
}

function stopWatching() {
    if (watcher) {
        watcher.stop();
        watcher = null;
    }
    setStatus('Stopped', 'off');
    els.toggleBtn.textContent = 'Start Watching';
}

els.chooseBtn.addEventListener('click', chooseFolder);
els.toggleBtn.addEventListener('click', () => {
    if (watcher) {
        stopWatching();
        log('Stopped watching.');
    } else {
        startWatching();
    }
});

(function init() {
    const saved = loadSavedFolder();
    if (saved) {
        watchedRoot = saved;
        els.folderPath.textContent = saved;
    }
    setStatus('Stopped', 'off');
})();
