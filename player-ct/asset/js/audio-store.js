// Archivio dei file audio locali in IndexedDB (localStorage non regge file binari di grandi dimensioni).
const AudioStore = (function() {
    const DB_NAME = "playerct-audio";
    const STORE = "tracks";
    let dbPromise = null;

    function open() {
        if (!dbPromise) {
            dbPromise = new Promise(function(resolve, reject) {
                const req = indexedDB.open(DB_NAME, 1);
                req.onupgradeneeded = function() {
                    req.result.createObjectStore(STORE, { keyPath: "id" });
                };
                req.onsuccess = function() { resolve(req.result); };
                req.onerror = function() { reject(req.error); };
            });
        }
        return dbPromise;
    }

    async function run(mode, fn) {
        const db = await open();
        return new Promise(function(resolve, reject) {
            const tx = db.transaction(STORE, mode);
            let result;
            fn(tx.objectStore(STORE), function(value) { result = value; });
            tx.oncomplete = function() { resolve(result); };
            tx.onerror = function() { reject(tx.error); };
            tx.onabort = function() { reject(tx.error); };
        });
    }

    function newId() {
        if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
        return Date.now().toString(36) + Math.random().toString(36).slice(2);
    }

    function requestPersistence() {
        if (navigator.storage && navigator.storage.persist) {
            navigator.storage.persist().catch(function() {});
        }
    }

    async function addFile(file, name) {
        const track = {
            id: newId(),
            name: name || file.name.replace(/\.[^.]+$/, ""),
            blob: file,
            type: file.type,
            createdAt: Date.now()
        };
        await run("readwrite", function(store) { store.put(track); });
        requestPersistence();
        return { id: track.id, name: track.name };
    }

    // Restituisce le tracce nell'ordine richiesto, ignorando quelle non presenti su questo dispositivo.
    async function getTracks(ids) {
        const tracks = await run("readonly", function(store, setResult) {
            const found = [];
            setResult(found);
            ids.forEach(function(id, i) {
                const req = store.get(id);
                req.onsuccess = function() { found[i] = req.result; };
            });
        });
        return tracks.filter(Boolean);
    }

    function referencedIds(configs) {
        const ids = new Set();
        (configs || []).forEach(function(cfg) {
            (cfg.localTracks || []).forEach(function(id) { ids.add(id); });
            (cfg.localTracks2 || []).forEach(function(id) { ids.add(id); });
            // Playlist personalizzate: file audio mescolati ai video YouTube
            (cfg.items || []).concat(cfg.items2 || []).forEach(function(it) {
                if (it && it.type === "local" && it.id) ids.add(it.id);
            });
        });
        return ids;
    }

    // Elimina i file non più usati da nessuna configurazione.
    async function removeUnused(configs) {
        const keep = referencedIds(configs);
        await run("readwrite", function(store) {
            const req = store.getAllKeys();
            req.onsuccess = function() {
                req.result.forEach(function(id) {
                    if (!keep.has(id)) store.delete(id);
                });
            };
        });
    }

    // Usata dall'importazione: rimette una traccia esportata con il suo id originale.
    async function putTrack(track) {
        await run("readwrite", function(store) { store.put(track); });
        requestPersistence();
    }

    return {
        addFile: addFile,
        getTracks: getTracks,
        putTrack: putTrack,
        referencedIds: referencedIds,
        removeUnused: removeUnused
    };
})();
