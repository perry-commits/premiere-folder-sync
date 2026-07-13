// ExtendScript running inside Premiere Pro's host engine.
// Every exported function takes a single JSON-encoded string argument and
// returns a JSON-encoded string result, so the panel side has one uniform
// calling convention over CSInterface.evalScript.

function findChildBin(parentBin, name) {
    for (var i = 0; i < parentBin.children.numItems; i++) {
        var child = parentBin.children[i];
        if (child.type === ProjectItemType.BIN && child.name === name) {
            return child;
        }
    }
    return null;
}

function getOrCreateBinPath(binNames) {
    var current = app.project.rootItem;
    for (var i = 0; i < binNames.length; i++) {
        var name = binNames[i];
        var found = findChildBin(current, name);
        if (!found) {
            found = current.createBin(name);
        }
        current = found;
    }
    return current;
}

function binHasMediaPath(bin, filePath) {
    for (var i = 0; i < bin.children.numItems; i++) {
        var item = bin.children[i];
        if (item.type === ProjectItemType.CLIP || item.type === ProjectItemType.FILE) {
            try {
                if (item.getMediaPath() === filePath) return true;
            } catch (e) {
                // items without media (e.g. sequences) throw; ignore
            }
        }
    }
    return false;
}

// payload: { filePath: string, binPath: string[] }
function importAssetToBin(jsonArg) {
    try {
        var payload = JSON.parse(jsonArg);
        if (!app.project) {
            return JSON.stringify({ ok: false, error: 'No active project' });
        }
        var targetBin = getOrCreateBinPath(payload.binPath);
        if (binHasMediaPath(targetBin, payload.filePath)) {
            return JSON.stringify({ ok: true, skipped: true });
        }
        var success = app.project.importFiles(
            [payload.filePath],
            true,        // suppressUI
            targetBin,
            false        // importAsNumberedStills
        );
        return JSON.stringify({ ok: true, imported: !!success });
    } catch (e) {
        return JSON.stringify({ ok: false, error: e.toString() });
    }
}

// payload: string (root bin name)
function ensureRootBin(jsonArg) {
    try {
        var binName = JSON.parse(jsonArg);
        if (!app.project) {
            return JSON.stringify({ ok: false, error: 'No active project' });
        }
        var found = findChildBin(app.project.rootItem, binName);
        if (!found) {
            app.project.rootItem.createBin(binName);
        }
        return JSON.stringify({ ok: true });
    } catch (e) {
        return JSON.stringify({ ok: false, error: e.toString() });
    }
}

function hasActiveProject() {
    try {
        return JSON.stringify({ ok: true, hasProject: !!app.project });
    } catch (e) {
        return JSON.stringify({ ok: false, error: e.toString() });
    }
}
