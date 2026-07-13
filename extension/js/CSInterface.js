// Minimal CSInterface shim.
//
// This is intentionally a small subset of Adobe's official CSInterface.js
// (distributed with the CEP SDK / CEP-Resources on GitHub) — just enough to
// call into hostscript.jsx via evalScript(). If this extension grows to need
// more of the CEP API (host env info, theme events, menu items, etc.), drop
// in Adobe's full CSInterface.js from CEP-Resources instead of extending
// this by hand.

function CSInterface() {}

CSInterface.prototype.evalScript = function (script, callback) {
    if (!window.__adobe_cep__) {
        if (callback) callback(JSON.stringify({ ok: false, error: 'CEP runtime not available' }));
        return;
    }
    window.__adobe_cep__.evalScript(script, function (result) {
        if (callback) callback(result);
    });
};

CSInterface.prototype.getSystemPath = function (pathType) {
    if (!window.__adobe_cep__) return '';
    return decodeURIComponent(window.__adobe_cep__.getSystemPath(pathType));
};

CSInterface.SystemPath = {
    USER_DATA: 'userData',
    EXTENSION: 'extension'
};
