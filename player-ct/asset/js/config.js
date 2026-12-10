const selector = {
    configIndex: "#config-index",
    configName: "#config-name",
    configYbUrl: "#config-yturl",
    configYbUrl2: "#config-yturl2",
    configMode: "[name=config-mode]",
    configMode2: "[name=config-mode2]",
    configModeContainer: "#config-seconds-container",
    configMode2Container: "#config-seconds2-container",
    configStart: "#config-start",
    configStart2: "#config-start2",
    configStartContainer: "#config-start-container",
    configStart2Container: "#config-start2-container",
    configSeconds: "#config-seconds",
    configSeconds2: "#config-seconds2",
    configEnableAudio: "#config-enable-audio",
    configEnableAudio2: "#config-enable-audio2",
    configInactivityTime: "#config-inactivity-time",
    configInactivityTime2: "#config-inactivity-time2",
    configInactivityTimeContainer: "#config-inactivity-time-container",
    configInactivityTime2Container: "#config-inactivity-time2-container",
    saveButton: "#save-button",
    configMix: "#config-mix",
    configMix2: "#config-mix2",
    configExternalSensor: "[name=config-external-sensor]",
    configMotionSettings: "#config-motion-settings",
    configCalibrate: "#config-calibrate",
    configTouch: "#config-touch",
    touchImageContainer: ".touch-image-container",
    touchRoundContainer: ".touch-round-container",
    configTouchRound: "[name=config-touch-round]",
    configTouchRound2: "[name=config-touch-round2]",
}

const LCName = "CONFIGURATIONS";
const TOUCH_IMAGE_MAX_SIZE = 512;

var sourceEditor1 = null;
var sourceEditor2 = null;
var mixedEditor1 = null;
var mixedEditor2 = null;
var imageEditor1 = null;
var imageEditor2 = null;

// Riduce l'immagine (lato massimo TOUCH_IMAGE_MAX_SIZE) e la restituisce come data URL JPEG,
// così resta piccola da salvare nella configurazione e viene inclusa nell'esportazione.
function resizeImageToDataUrl(file) {
    return new Promise(function(resolve, reject) {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = function() {
            URL.revokeObjectURL(url);
            const w = img.naturalWidth || TOUCH_IMAGE_MAX_SIZE;
            const h = img.naturalHeight || TOUCH_IMAGE_MAX_SIZE;
            const scale = Math.min(1, TOUCH_IMAGE_MAX_SIZE / Math.max(w, h));
            const canvas = document.createElement("canvas");
            canvas.width = Math.round(w * scale);
            canvas.height = Math.round(h * scale);
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#ffffff"; // sfondo per le immagini trasparenti
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL("image/jpeg", 0.85));
        };
        img.onerror = function() {
            URL.revokeObjectURL(url);
            reject(new Error("Immagine non leggibile"));
        };
        img.src = url;
    });
}

// Gestisce l'immagine touchscreen di una colonna.
function createImageEditor(suffix) {
    const input = document.querySelector(`#config-image${suffix}`);
    const preview = document.querySelector(`#config-image${suffix}-preview`);
    const removeBtn = document.querySelector(`#config-image${suffix}-remove`);
    let dataUrl = "";

    function render() {
        preview.style.display = dataUrl ? "block" : "none";
        removeBtn.style.display = dataUrl ? "inline-block" : "none";
        if (dataUrl) preview.src = dataUrl;
        else preview.removeAttribute("src");
    }

    input.addEventListener("change", async function() {
        const file = input.files[0];
        if (!file) return;
        try {
            dataUrl = await resizeImageToDataUrl(file);
            render();
        } catch (err) {
            console.error(err);
            alert("Impossibile leggere l'immagine selezionata.");
        } finally {
            input.value = "";
        }
    });

    removeBtn.addEventListener("click", function() {
        dataUrl = "";
        render();
    });

    return {
        get: function() { return dataUrl; },
        load: function(value) {
            dataUrl = value || "";
            render();
        }
    };
}

function updateTouchVisibility() {
    const enabled = document.querySelector(selector.configTouch).checked;
    document.querySelectorAll(selector.touchImageContainer).forEach(function(el) {
        el.style.display = enabled ? "block" : "none";
    });
    updateTouchRoundVisibility();
}

// La scelta "a fine playlist / ogni tocco" ha senso solo con touchscreen attivo e modalità Random della colonna.
function updateTouchRoundVisibility() {
    const enabled = document.querySelector(selector.configTouch).checked;
    document.querySelectorAll(selector.touchRoundContainer).forEach(function(el) {
        const sfx = el.dataset.col || "";
        const modeEl = document.querySelector(`[name=config-mode${sfx}]:checked`);
        el.style.display = (enabled && modeEl && modeEl.value === "random") ? "block" : "none";
    });
}

// Gestisce la scelta della sorgente (YouTube / file locali) e la lista dei file di una colonna.
function createSourceEditor(suffix) {
    const radioSelector = `[name=config-source${suffix}]`;
    const ytContainer = document.querySelector(`#config-yt${suffix}-container`);
    const localContainer = document.querySelector(`#config-local${suffix}-container`);
    const mixedContainer = document.querySelector(`#config-mixed${suffix}-container`);
    const fileInput = document.querySelector(`#config-local${suffix}-files`);
    const list = document.querySelector(`#config-local${suffix}-list`);
    let tracks = [];

    function getSource() {
        return document.querySelector(radioSelector + ":checked").value;
    }

    function updateVisibility() {
        const src = getSource();
        ytContainer.style.display = src === "youtube" ? "block" : "none";
        localContainer.style.display = src === "local" ? "block" : "none";
        mixedContainer.style.display = src === "mixed" ? "block" : "none";
    }

    function render() {
        list.replaceChildren();
        tracks.forEach(function(track, i) {
            const li = document.createElement("li");
            li.className = "list-group-item d-flex align-items-center gap-2";
            const name = document.createElement("span");
            name.className = "flex-grow-1 text-break";
            name.textContent = track.name;
            li.appendChild(name);
            [
                ["↑", "up", "Sposta su", i === 0],
                ["↓", "down", "Sposta giù", i === tracks.length - 1],
                ["✕", "remove", "Rimuovi", false]
            ].forEach(function([label, action, title, disabled]) {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "btn btn-sm btn-outline-secondary";
                btn.textContent = label;
                btn.title = title;
                btn.setAttribute("aria-label", title);
                btn.dataset.action = action;
                btn.dataset.index = i;
                btn.disabled = disabled;
                li.appendChild(btn);
            });
            list.appendChild(li);
        });
    }

    list.addEventListener("click", function(ev) {
        const btn = ev.target.closest("button[data-action]");
        if (!btn) return;
        const i = parseInt(btn.dataset.index);
        if (btn.dataset.action === "up") {
            [tracks[i - 1], tracks[i]] = [tracks[i], tracks[i - 1]];
        } else if (btn.dataset.action === "down") {
            [tracks[i + 1], tracks[i]] = [tracks[i], tracks[i + 1]];
        } else if (btn.dataset.action === "remove") {
            tracks.splice(i, 1);
        }
        render();
    });

    fileInput.addEventListener("change", async function() {
        const files = Array.from(fileInput.files);
        fileInput.disabled = true;
        try {
            for (const file of files) {
                tracks.push(await AudioStore.addFile(file));
                render();
            }
        } catch (err) {
            console.error(err);
            alert(err && err.name === "QuotaExceededError"
                ? "Spazio di archiviazione esaurito: impossibile salvare altri file audio."
                : "Impossibile salvare il file audio.");
        } finally {
            fileInput.value = "";
            fileInput.disabled = false;
        }
    });

    document.querySelectorAll(radioSelector).forEach(function(el) {
        el.addEventListener("change", updateVisibility);
    });

    return {
        getSource: getSource,
        getTrackIds: function() {
            return tracks.map(function(t) { return t.id; });
        },
        load: async function(source, ids) {
            document.querySelector(radioSelector + `[value=${source === "local" || source === "mixed" ? source : "youtube"}]`).checked = true;
            updateVisibility();
            if (!ids || !ids.length) return;
            const found = await AudioStore.getTracks(ids);
            tracks = found.map(function(t) { return { id: t.id, name: t.name }; });
            render();
            if (found.length < ids.length) {
                alert("Alcuni file audio non sono presenti su questo dispositivo e sono stati rimossi dalla lista.");
            }
        }
    };
}

// ============================================================
// PLAYLIST PERSONALIZZATA: video YouTube + file audio locali,
// ciascuno con inizio e fine facoltativi.
// ============================================================

// "75" | "1:15" | "1:02:03" | "1:15.5"  ->  secondi. Vuoto = null (tutto il brano).
function parseTimeText(text) {
    const t = String(text == null ? "" : text).trim().replace(",", ".");
    if (!t) return { value: null };
    if (!/^\d+(:\d{1,2}){0,2}(\.\d+)?$/.test(t)) return { error: true };
    const parts = t.split(":").map(Number);
    if (parts.slice(1).some(function(p) { return p >= 60; })) return { error: true };
    return { value: parts.reduce(function(acc, p) { return acc * 60 + p; }, 0) };
}

function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return "";
    const whole = Math.floor(sec);
    const frac = Math.round((sec - whole) * 10) / 10;
    const h = Math.floor(whole / 3600);
    const m = Math.floor((whole % 3600) / 60);
    const s = whole % 60;
    const pad = function(n) { return String(n).padStart(2, "0"); };
    let out = h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
    if (frac > 0) out += String(frac).slice(1); // ".5"
    return out;
}

// Estrae l'ID del video da un link YouTube (watch, youtu.be, shorts, embed, live) o da un ID di 11 caratteri.
function parseYoutubeVideoId(input) {
    const text = String(input || "").trim();
    if (/^[\w-]{11}$/.test(text)) return text;
    try {
        const url = new URL(/^https?:\/\//i.test(text) ? text : "https://" + text);
        const host = url.hostname.replace(/^www\.|^m\./, "");
        let id = null;
        if (host === "youtu.be") id = url.pathname.split("/")[1];
        else if (/(^|\.)youtube(-nocookie)?\.com$/.test(host)) {
            if (url.pathname === "/watch") id = url.searchParams.get("v");
            else {
                const m = url.pathname.match(/^\/(?:embed|shorts|live|v)\/([\w-]{11})/);
                if (m) id = m[1];
            }
        }
        return id && /^[\w-]{11}$/.test(id) ? id : null;
    } catch (e) {
        return null;
    }
}

async function fetchYoutubeTitle(videoId) {
    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const endpoints = [
        `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl)}`,
        `https://noembed.com/embed?url=${encodeURIComponent(watchUrl)}`
    ];
    for (const endpoint of endpoints) {
        try {
            const ctrl = new AbortController();
            const timer = setTimeout(function() { ctrl.abort(); }, 5000);
            const res = await fetch(endpoint, { signal: ctrl.signal });
            clearTimeout(timer);
            if (!res.ok) continue;
            const data = await res.json();
            if (data && data.title) return data.title;
        } catch (e) { /* provo il servizio successivo */ }
    }
    return null;
}


// ---------- Ricerca YouTube (YouTube Data API v3) ----------
// La chiave è fissa per tutti i PC in asset/js/api-key.js.
// Rimuove l'eventuale chiave salvata in passato su questo PC dal vecchio riquadro, che altrimenti avrebbe la precedenza.
try { localStorage.removeItem("PLAYERCT_YT_API_KEY"); } catch (e) { /* storage non disponibile */ }

function getYoutubeApiKey() {
    return (typeof YT_API_KEY !== "undefined" && YT_API_KEY) ? String(YT_API_KEY).trim() : "";
}

function decodeHtmlEntities(text) {
    const ta = document.createElement("textarea");
    ta.innerHTML = text;
    return ta.value;
}

// "PT1H2M3S" -> secondi
function parseIsoDuration(iso) {
    const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso || "");
    if (!m) return null;
    return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0);
}

async function callYoutubeApi(endpoint, params, key) {
    const url = `https://www.googleapis.com/youtube/v3/${endpoint}?` + new URLSearchParams(Object.assign({}, params, { key: key }));
    let res;
    try {
        res = await fetch(url);
    } catch (e) {
        const err = new Error("Impossibile contattare YouTube: controlla la connessione.");
        err.reason = "network";
        throw err;
    }
    const data = await res.json().catch(function() { return null; });
    if (!res.ok) {
        const info = data && data.error;
        const reason = (info && info.errors && info.errors[0] && info.errors[0].reason) || String(res.status);
        const err = new Error((info && info.message) || "Errore " + res.status);
        err.reason = reason;
        // Motivo dettagliato di Google (es. API_KEY_SERVICE_BLOCKED, API_KEY_HTTP_REFERRER_BLOCKED, SERVICE_DISABLED)
        const detail = info && Array.isArray(info.details) && info.details.find(function(d) { return d && d.reason; });
        err.detailReason = detail ? detail.reason : "";
        throw err;
    }
    return data;
}

function youtubeErrorMessage(err) {
    const detail = err && err.detailReason;
    if (detail === "API_KEY_SERVICE_BLOCKED") return "La chiave API è limitata ad altre API: nella console Google, in «Limitazioni API» della chiave, seleziona «YouTube Data API v3».";
    if (detail === "API_KEY_HTTP_REFERRER_BLOCKED") return `La chiave API non è autorizzata per questo sito: nella console Google, in «Limitazioni delle applicazioni», aggiungi il referrer ${location.origin}/*`;
    if (detail === "SERVICE_DISABLED") return "Nel progetto Google non è attiva «YouTube Data API v3»: abilitala dalla console Google.";
    if (detail === "API_KEY_INVALID") return "La chiave API non è valida: controllala nel file asset/js/api-key.js.";
    switch (err && err.reason) {
        case "quotaExceeded": return "Quota giornaliera di ricerche esaurita: riprova domani, oppure incolla direttamente il link del video.";
        case "keyInvalid": return "La chiave API non è valida: controllala nel file asset/js/api-key.js.";
        case "ipRefererBlocked": return `La chiave API non è autorizzata per questo sito: nella console Google, in «Limitazioni delle applicazioni», aggiungi il referrer ${location.origin}/*`;
        case "accessNotConfigured": return "Nel progetto Google non è attiva «YouTube Data API v3»: abilitala dalla console Google.";
        case "network": return err.message;
        default: return "Errore di ricerca YouTube (" + ((err && err.reason) || "sconosciuto") + (detail ? ", " + detail : "") + (err && err.message ? "): " + err.message : ").");
    }
}

// Dettagli (titolo, durata, incorporabile) di uno o più video: costa 1 unità di quota.
async function fetchVideoDetails(ids, key) {
    const data = await callYoutubeApi("videos", { part: "snippet,contentDetails,status", id: ids.join(","), maxResults: String(ids.length) }, key);
    const out = {};
    (data.items || []).forEach(function(v) {
        out[v.id] = {
            title: decodeHtmlEntities(v.snippet.title),
            channel: decodeHtmlEntities(v.snippet.channelTitle || ""),
            duration: parseIsoDuration(v.contentDetails && v.contentDetails.duration),
            embeddable: !(v.status && v.status.embeddable === false)
        };
    });
    return out;
}

// Cerca video riproducibili nell'app (8 risultati). Costa 100 unità di quota + 1 per i dettagli.
async function searchYoutubeVideos(query, key) {
    const data = await callYoutubeApi("search", {
        part: "snippet", type: "video", q: query, maxResults: "8",
        videoEmbeddable: "true", safeSearch: "strict", regionCode: "IT", relevanceLanguage: "it"
    }, key);
    const ids = (data.items || []).map(function(it) { return it.id && it.id.videoId; }).filter(Boolean);
    if (!ids.length) return [];
    const details = await fetchVideoDetails(ids, key);
    return ids.filter(function(id) { return details[id] && details[id].embeddable; }).map(function(id) {
        return Object.assign({ videoId: id }, details[id]);
    });
}

// File video locale (anche quando il browser non ne riconosce il tipo MIME).
function isVideoFileType(file) {
    if (/^video\//i.test(file.type || "")) return true;
    return !file.type && /\.(mp4|m4v|webm|mov|mkv)$/i.test(file.name || "");
}

function createMixedEditor(suffix) {
    const root = document.querySelector(`#config-mixed${suffix}-container`);
    let items = []; // { type, videoId|id, title, duration?, startText, endText }
    let preview = null; // { index, cleanup }

    root.innerHTML = `
        <div class="mixed-builder">
          <div class="mixed-add">
            <label class="mixed-label">🎬 CERCA UN VIDEO YOUTUBE (o incolla un link)</label>
            <div class="input-group">
              <input type="text" class="form-control mixed-yt-input" placeholder="Scrivi cosa cercare, oppure incolla il link di un video">
              <button type="button" class="btn btn-primary mixed-yt-add">🔍 Cerca</button>
            </div>
            <div class="form-text mixed-msg" role="status"></div>
            <div class="mixed-results" style="display: none;"></div>
            <label class="mixed-label mt-3">🎵 AGGIUNGI FILE AUDIO O VIDEO</label>
            <input type="file" accept="audio/*,video/*,.ogg,.oga,.opus,.mp4,.m4v,.webm,.mov,.mkv" multiple class="form-control mixed-file-input">
          </div>
          <div class="mixed-empty">La playlist è vuota: aggiungi un video YouTube o un file audio/video.</div>
          <ol class="mixed-list"></ol>
          <p class="form-text mixed-help">Per ogni elemento puoi scegliere da che secondo partire e a che secondo fermarti.
            Se lasci vuoto <strong>Inizio</strong> parte dall'inizio, se lasci vuoto <strong>Fine</strong> arriva fino alla fine.
            Scrivi i tempi come secondi (<em>75</em>) oppure minuti:secondi (<em>1:15</em>). Usa <strong>▶ Prova</strong> per ascoltare il tratto.</p>
        </div>`;

    const ytInput = root.querySelector(".mixed-yt-input");
    const ytAdd = root.querySelector(".mixed-yt-add");
    const results = root.querySelector(".mixed-results");
    const msg = root.querySelector(".mixed-msg");
    const fileInput = root.querySelector(".mixed-file-input");
    const list = root.querySelector(".mixed-list");
    const empty = root.querySelector(".mixed-empty");

    function setMsg(text, isError) {
        msg.textContent = text || "";
        msg.classList.toggle("text-danger", !!isError);
    }

    function closePreview() {
        if (preview) { preview.cleanup(); preview = null; }
        list.querySelectorAll(".mixed-preview").forEach(function(el) { el.replaceChildren(); });
        list.querySelectorAll("[data-action=preview]").forEach(function(b) { b.textContent = "▶ Prova"; });
    }

    function buildPreview(i, box) {
        const item = items[i];
        const start = parseTimeText(item.startText);
        const end = parseTimeText(item.endText);
        const startSec = start.value || 0;
        const endSec = end.value;
        if (item.type === "yt") {
            const params = new URLSearchParams({ autoplay: "1", rel: "0", start: String(Math.floor(startSec)), origin: location.origin });
            if (endSec) params.set("end", String(Math.ceil(endSec)));
            const frame = document.createElement("iframe");
            frame.className = "mixed-preview-frame";
            frame.allow = "autoplay; encrypted-media";
            frame.allowFullscreen = true;
            // YouTube rifiuta l'incorporamento senza Referer ("errore di configurazione del video player", 153).
            frame.referrerPolicy = "strict-origin-when-cross-origin";
            frame.src = `https://www.youtube-nocookie.com/embed/${item.videoId}?${params}`;
            box.appendChild(frame);
            return function() { frame.src = "about:blank"; };
        }
        const isVideo = item.media === "video";
        const audio = document.createElement(isVideo ? "video" : "audio");
        audio.controls = true;
        audio.className = isVideo ? "mixed-preview-video" : "mixed-preview-audio";
        if (isVideo) audio.playsInline = true;
        box.appendChild(audio);
        const tools = document.createElement("div");
        tools.className = "mixed-preview-tools";
        [["start", "⏱ Imposta inizio qui"], ["end", "⏱ Imposta fine qui"]].forEach(function([which, label]) {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "btn btn-sm btn-outline-secondary";
            b.textContent = label;
            b.addEventListener("click", function() {
                item[which + "Text"] = formatTime(Math.round(audio.currentTime * 10) / 10);
                const input = list.children[i].querySelector(`input[data-field=${which}]`);
                input.value = item[which + "Text"];
                validateRow(i);
            });
            tools.appendChild(b);
        });
        box.appendChild(tools);
        let url = null;
        AudioStore.getTracks([item.id]).then(function(found) {
            if (!found.length) { box.textContent = "File non presente su questo dispositivo."; return; }
            url = URL.createObjectURL(found[0].blob);
            audio.src = url;
            audio.addEventListener("loadedmetadata", function() {
                audio.currentTime = startSeconds();
                audio.play().catch(function() {});
            }, { once: true });
        });
        function startSeconds() { return parseTimeText(items[i].startText).value || 0; }
        audio.addEventListener("timeupdate", function() {
            const e = parseTimeText(items[i].endText).value;
            if (e && audio.currentTime >= e) audio.pause();
        });
        return function() { audio.pause(); audio.removeAttribute("src"); if (url) URL.revokeObjectURL(url); };
    }

    function validateRow(i) {
        const row = list.children[i];
        if (!row) return true;
        const s = parseTimeText(items[i].startText);
        const e = parseTimeText(items[i].endText);
        const startInput = row.querySelector("input[data-field=start]");
        const endInput = row.querySelector("input[data-field=end]");
        const badStart = !!s.error;
        const badEnd = !!e.error || (!s.error && !e.error && s.value !== null && e.value !== null && e.value <= s.value);
        startInput.classList.toggle("is-invalid", badStart);
        endInput.classList.toggle("is-invalid", badEnd);
        const note = row.querySelector(".mixed-note");
        note.textContent = badStart || e.error ? "Tempo non valido: usa secondi (75) o minuti:secondi (1:15)."
            : badEnd ? "La fine deve venire dopo l'inizio." : "";
        return !badStart && !badEnd;
    }

    function render() {
        closePreview();
        list.replaceChildren();
        empty.style.display = items.length ? "none" : "block";
        items.forEach(function(item, i) {
            const li = document.createElement("li");
            li.className = "mixed-item";

            const head = document.createElement("div");
            head.className = "mixed-item-head";

            const num = document.createElement("span");
            num.className = "mixed-num";
            num.textContent = String(i + 1);
            head.appendChild(num);

            if (item.type === "yt") {
                const img = document.createElement("img");
                img.className = "mixed-thumb";
                img.alt = "";
                img.src = `https://i.ytimg.com/vi/${item.videoId}/mqdefault.jpg`;
                img.addEventListener("error", function() { img.style.visibility = "hidden"; });
                head.appendChild(img);
            } else {
                const icon = document.createElement("span");
                icon.className = "mixed-thumb mixed-thumb-audio";
                icon.textContent = item.media === "video" ? "🎞️" : "🎵";
                head.appendChild(icon);
            }

            const info = document.createElement("div");
            info.className = "mixed-info";
            const badge = document.createElement("span");
            badge.className = "badge " + (item.type === "yt" ? "bg-danger" : item.media === "video" ? "bg-primary" : "bg-secondary");
            badge.textContent = item.type === "yt" ? "YouTube" : item.media === "video" ? "Video" : "Audio";
            const title = document.createElement("div");
            title.className = "mixed-title text-break";
            title.textContent = item.title;
            info.append(badge);
            if (Number.isFinite(item.duration)) {
                const dur = document.createElement("span");
                dur.className = "mixed-dur";
                dur.textContent = "durata " + formatTime(item.duration);
                info.append(dur);
            }
            info.append(title);
            head.appendChild(info);

            const actions = document.createElement("div");
            actions.className = "mixed-actions";
            [
                ["↑", "up", "Sposta su", i === 0],
                ["↓", "down", "Sposta giù", i === items.length - 1],
                ["✕", "remove", "Rimuovi", false]
            ].forEach(function([label, action, tip, disabled]) {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "btn btn-sm btn-outline-secondary";
                btn.textContent = label;
                btn.title = tip;
                btn.setAttribute("aria-label", tip);
                btn.dataset.action = action;
                btn.disabled = disabled;
                actions.appendChild(btn);
            });
            head.appendChild(actions);
            li.appendChild(head);

            const times = document.createElement("div");
            times.className = "mixed-times";
            [["start", "Inizio", "0:00", item.startText], ["end", "Fine", "fino alla fine", item.endText]].forEach(function([field, label, ph, value]) {
                const wrap = document.createElement("label");
                wrap.className = "mixed-time";
                const span = document.createElement("span");
                span.textContent = label;
                const input = document.createElement("input");
                input.type = "text";
                input.inputMode = "decimal";
                input.className = "form-control form-control-sm";
                input.placeholder = ph;
                input.value = value || "";
                input.dataset.field = field;
                wrap.append(span, input);
                times.appendChild(wrap);
            });
            const prev = document.createElement("button");
            prev.type = "button";
            prev.className = "btn btn-sm btn-outline-primary mixed-preview-btn";
            prev.textContent = "▶ Prova";
            prev.dataset.action = "preview";
            times.appendChild(prev);
            li.appendChild(times);

            const note = document.createElement("div");
            note.className = "mixed-note text-danger";
            li.appendChild(note);

            const box = document.createElement("div");
            box.className = "mixed-preview";
            li.appendChild(box);

            list.appendChild(li);
        });
    }

    list.addEventListener("input", function(ev) {
        const input = ev.target.closest("input[data-field]");
        if (!input) return;
        const i = Array.from(list.children).indexOf(input.closest(".mixed-item"));
        items[i][input.dataset.field + "Text"] = input.value;
        validateRow(i);
    });

    list.addEventListener("click", function(ev) {
        const btn = ev.target.closest("button[data-action]");
        if (!btn) return;
        const i = Array.from(list.children).indexOf(btn.closest(".mixed-item"));
        const action = btn.dataset.action;
        if (action === "preview") {
            const wasOpen = preview && preview.index === i;
            closePreview();
            if (wasOpen) return;
            const box = list.children[i].querySelector(".mixed-preview");
            preview = { index: i, cleanup: buildPreview(i, box) };
            btn.textContent = "■ Chiudi prova";
            return;
        }
        if (action === "up" && i > 0) [items[i - 1], items[i]] = [items[i], items[i - 1]];
        else if (action === "down" && i < items.length - 1) [items[i + 1], items[i]] = [items[i], items[i + 1]];
        else if (action === "remove") items.splice(i, 1);
        render();
    });

    function addYoutubeItem(v) {
        items.push({ type: "yt", videoId: v.videoId, title: v.title || `Video YouTube (${v.videoId})`,
            duration: Number.isFinite(v.duration) ? v.duration : undefined, startText: "", endText: "" });
        render();
    }

    function hideResults() {
        results.style.display = "none";
        results.replaceChildren();
    }

    function showResults(videos) {
        results.replaceChildren();
        const head = document.createElement("div");
        head.className = "mixed-results-head";
        const label = document.createElement("span");
        label.textContent = videos.length ? "Risultati: premi «Aggiungi» sui video che vuoi" : "Nessun video trovato: prova con altre parole.";
        const close = document.createElement("button");
        close.type = "button";
        close.className = "btn btn-sm btn-link";
        close.textContent = "Chiudi risultati";
        close.addEventListener("click", hideResults);
        head.append(label, close);
        results.appendChild(head);
        videos.forEach(function(v) {
            const row = document.createElement("div");
            row.className = "mixed-result";
            const img = document.createElement("img");
            img.className = "mixed-thumb";
            img.alt = "";
            img.src = `https://i.ytimg.com/vi/${v.videoId}/mqdefault.jpg`;
            img.addEventListener("error", function() { img.style.visibility = "hidden"; });
            const info = document.createElement("div");
            info.className = "mixed-info";
            const title = document.createElement("div");
            title.className = "mixed-title text-break";
            title.textContent = v.title;
            const meta = document.createElement("div");
            meta.className = "mixed-dur";
            meta.textContent = [v.channel, Number.isFinite(v.duration) ? formatTime(v.duration) : ""].filter(Boolean).join(" · ");
            info.append(title, meta);
            const add = document.createElement("button");
            add.type = "button";
            add.className = "btn btn-sm btn-primary";
            add.textContent = "＋ Aggiungi";
            add.addEventListener("click", function() {
                addYoutubeItem(v);
                add.textContent = "✓ Aggiunto";
                add.className = "btn btn-sm btn-outline-success";
            });
            row.append(img, info, add);
            results.appendChild(row);
        });
        results.style.display = "block";
    }

    // Un solo campo: se è un link aggiunge il video, altrimenti cerca su YouTube.
    async function searchOrAdd() {
        const text = ytInput.value.trim();
        if (!text) return;
        const key = getYoutubeApiKey();
        const videoId = parseYoutubeVideoId(text);
        hideResults();

        if (!videoId && /youtu/.test(text) && /[?&]list=/.test(text)) {
            setMsg("Questo è il link di una playlist: per usarla scegli l'opzione «YouTube». Qui serve il link di un singolo video.", true);
            return;
        }
        if (!videoId && /^(https?:\/\/|www\.)\S+$/i.test(text)) {
            setMsg("Link non valido: incolla il link di un video YouTube.", true);
            return;
        }
        if (!videoId && !key) {
            setMsg("Ricerca non disponibile: incolla il link di un video.", true);
            return;
        }

        ytAdd.disabled = true;
        try {
            if (videoId) {
                setMsg("Recupero i dati del video…");
                let video = { videoId: videoId };
                if (key) {
                    try {
                        const d = (await fetchVideoDetails([videoId], key))[videoId];
                        if (d && d.embeddable === false) {
                            setMsg("Questo video non può essere riprodotto fuori da YouTube: scegline un altro.", true);
                            return;
                        }
                        if (d) video = Object.assign(video, d);
                    } catch (e) { /* uso comunque il titolo da oEmbed */ }
                }
                if (!video.title) video.title = await fetchYoutubeTitle(videoId);
                addYoutubeItem(video);
                ytInput.value = "";
                setMsg(video.title ? "" : "Video aggiunto (titolo non disponibile).");
            } else {
                setMsg("Cerco su YouTube…");
                const videos = await searchYoutubeVideos(text, key);
                setMsg("");
                showResults(videos);
            }
        } catch (err) {
            console.error(err);
            setMsg(youtubeErrorMessage(err), true);
        } finally {
            ytAdd.disabled = false;
        }
    }

    ytAdd.addEventListener("click", searchOrAdd);
    ytInput.addEventListener("keydown", function(ev) {
        if (ev.key === "Enter") { ev.preventDefault(); searchOrAdd(); }
    });

    fileInput.addEventListener("change", async function() {
        const files = Array.from(fileInput.files);
        fileInput.disabled = true;
        try {
            for (const file of files) {
                const media = isVideoFileType(file) ? "video" : "audio";
                const track = await AudioStore.addFile(file);
                items.push({ type: "local", id: track.id, title: track.name, media: media, startText: "", endText: "" });
                render();
            }
        } catch (err) {
            console.error(err);
            alert(err && err.name === "QuotaExceededError"
                ? "Spazio di archiviazione esaurito: impossibile salvare altri file."
                : "Impossibile salvare il file.");
        } finally {
            fileInput.value = "";
            fileInput.disabled = false;
        }
    });

    render();

    return {
        // Elementi pronti per il salvataggio nella configurazione.
        getItems: function() {
            return items.map(function(item) {
                const s = parseTimeText(item.startText).value;
                const e = parseTimeText(item.endText).value;
                const base = { start: s === undefined ? null : s, end: e === undefined ? null : e };
                if (Number.isFinite(item.duration)) base.duration = item.duration;
                return item.type === "yt"
                    ? Object.assign({ type: "yt", videoId: item.videoId, title: item.title }, base)
                    : Object.assign({ type: "local", id: item.id, name: item.title }, item.media === "video" ? { media: "video" } : {}, base);
            });
        },
        // Ritorna un messaggio d'errore oppure null se i tempi sono tutti corretti.
        validate: function(label) {
            for (let i = 0; i < items.length; i++) {
                if (!validateRow(i)) {
                    return `${label}, elemento ${i + 1} («${items[i].title}»): controlla i tempi di inizio e fine.`;
                }
            }
            return null;
        },
        load: async function(saved) {
            closePreview();
            items = [];
            saved = Array.isArray(saved) ? saved : [];
            const ids = saved.filter(function(it) { return it.type === "local"; }).map(function(it) { return it.id; });
            const found = ids.length ? await AudioStore.getTracks(ids) : [];
            const present = new Set(found.map(function(t) { return t.id; }));
            saved.forEach(function(it) {
                if (it.type === "yt" && it.videoId) {
                    items.push({ type: "yt", videoId: it.videoId, title: it.title || `Video YouTube (${it.videoId})`,
                        duration: Number.isFinite(it.duration) ? it.duration : undefined,
                        startText: formatTime(it.start), endText: formatTime(it.end) });
                } else if (it.type === "local" && present.has(it.id)) {
                    items.push({ type: "local", id: it.id, title: it.name || (it.media === "video" ? "Video" : "Audio"),
                        media: it.media === "video" ? "video" : "audio",
                        startText: formatTime(it.start), endText: formatTime(it.end) });
                }
            });
            render();
            if (items.length < saved.length) {
                alert("Alcuni file audio/video non sono presenti su questo dispositivo e sono stati rimossi dalla playlist.");
            }
        }
    };
}

// Valore da mostrare nel campo "tempo di stimolo": 0 è un valore valido (= stop a fine brano).
// Per le modalità non temporizzate il valore salvato è 0 solo perché non usato: mostro il default 20.
function secondsForForm(value, mode) {
    const n = parseInt(value);
    return (mode === "temp" && Number.isFinite(n) && n >= 0) ? n : 20;
}

function handleConfigMode(){
    document.querySelectorAll(selector.configMode).forEach(function(el){
        el.addEventListener("change", function(ev){               
            const val = ev.target.value;
            const isTempMode = val === "temp";

            document.querySelector(selector.configModeContainer).style.display = isTempMode ? "block" : "none";
            document.querySelector(selector.configStartContainer).style.display = val === "random" ? "none" : "block";
            document.querySelector(selector.configInactivityTimeContainer).style.display = isTempMode ? "block" : "none";
            
            updateInactivityTimeVisibility();
            updateTouchRoundVisibility();
        });
    });
}

function updateInactivityTimeVisibility() {
    const enableAudioCheckbox = document.querySelector(selector.configEnableAudio);
    const inactivityTimeInput = document.querySelector(selector.configInactivityTime);
    
    const isTempModeSelected = document.querySelector(selector.configMode + ":checked").value === "temp";

    if (!isTempModeSelected) {
        enableAudioCheckbox.style.display = "none";
        inactivityTimeInput.style.display = "none";
        const labelForInactivityTime = inactivityTimeInput.previousElementSibling; 
        if (labelForInactivityTime && labelForInactivityTime.tagName === 'LABEL') {
            labelForInactivityTime.style.display = "none";
        }
        const labelForCheckbox = enableAudioCheckbox.nextElementSibling;
        if (labelForCheckbox && labelForCheckbox.tagName === 'LABEL') {
            labelForCheckbox.style.display = "none";
        }
        return;
    }

    enableAudioCheckbox.style.display = "inline-block";
    const labelForCheckbox = enableAudioCheckbox.nextElementSibling;
    if (labelForCheckbox && labelForCheckbox.tagName === 'LABEL') {
        labelForCheckbox.style.display = "inline-block";
    }

    inactivityTimeInput.style.display = enableAudioCheckbox.checked ? "block" : "none";
    const labelForInactivityTime = inactivityTimeInput.previousElementSibling; 
    if (labelForInactivityTime && labelForInactivityTime.tagName === 'LABEL') {
        labelForInactivityTime.style.display = enableAudioCheckbox.checked ? "block" : "none";
    }
}

// --- COLONNA 2 ---

function handleConfigMode2(){
    document.querySelectorAll(selector.configMode2).forEach(function(el){
        el.addEventListener("change", function(ev){
            const val = ev.target.value;
            const isTemp = val === "temp";

            document.querySelector(selector.configMode2Container).style.display = isTemp ? "block" : "none";
            document.querySelector(selector.configStart2Container).style.display = val === "random" ? "none" : "block";
            document.querySelector(selector.configInactivityTime2Container).style.display = isTemp ? "block" : "none";

            updateInactivityTime2Visibility();
            updateTouchRoundVisibility();
        });
    });
}

function updateInactivityTime2Visibility() {
    const enableAudioCheckbox2 = document.querySelector(selector.configEnableAudio2);
    const inactivityTimeInput2 = document.querySelector(selector.configInactivityTime2);

    const selectedMode2 = document.querySelector(selector.configMode2 + ":checked").value;
    const isTempMode2 = selectedMode2 === "temp";

    if (!isTempMode2) {
        enableAudioCheckbox2.style.display = "none";
        inactivityTimeInput2.style.display = "none";
        const labelForInactivityTime2 = inactivityTimeInput2.previousElementSibling;
        if(labelForInactivityTime2 && labelForInactivityTime2.tagName === "LABEL"){
            labelForInactivityTime2.style.display = "none";
        }
        const labelForCheckbox2 = enableAudioCheckbox2.nextElementSibling;
        if(labelForCheckbox2 && labelForCheckbox2.tagName === "LABEL"){
            labelForCheckbox2.style.display = "none";
        }
        return;
    }

    enableAudioCheckbox2.style.display = "inline-block";
    const labelForCheckbox2 = enableAudioCheckbox2.nextElementSibling;
    if(labelForCheckbox2 && labelForCheckbox2.tagName === "LABEL"){
        labelForCheckbox2.style.display = "inline-block";
    }

    inactivityTimeInput2.style.display = enableAudioCheckbox2.checked ? "block" : "none";
    const labelForInactivityTime2 = inactivityTimeInput2.previousElementSibling;
    if(labelForInactivityTime2 && labelForInactivityTime2.tagName === "LABEL"){
        labelForInactivityTime2.style.display = enableAudioCheckbox2.checked ? "block" : "none";
    }
}

function getParamListFromUrl(url){
    if(!url)
        return "";
    try {
        const urlobj = new URL(url);
        const urlParams = new URLSearchParams(urlobj.search);
        return urlParams.get('list');
    } catch(e){
        return "";
    }
}

function getExternalSensor() {
    return document.querySelector(selector.configExternalSensor + ":checked").value;
}

function updateMotionSettingsVisibility() {
    const isGyro = getExternalSensor() === "giroscopio";
    const calibrateButton = document.querySelector(selector.configCalibrate);
    calibrateButton.classList.toggle("disabled", !isGyro);
    calibrateButton.setAttribute("aria-disabled", String(!isGyro));
    calibrateButton.tabIndex = isGyro ? 0 : -1;
    document.querySelectorAll(".sensore-giro").forEach(function (el) { el.hidden = !isGyro; });
    document.querySelectorAll(".sensore-altro").forEach(function (el) { el.hidden = isGyro; });
}

async function saveConfig(){
    const configNameValue = document.querySelector(selector.configName).value;
    const source1 = sourceEditor1.getSource();
    const source2 = sourceEditor2.getSource();
    const localTracks1 = source1 === "local" ? sourceEditor1.getTrackIds() : [];
    const localTracks2 = source2 === "local" ? sourceEditor2.getTrackIds() : [];
    const items1 = source1 === "mixed" ? mixedEditor1.getItems() : [];
    const items2 = source2 === "mixed" ? mixedEditor2.getItems() : [];
    const configYbUrlValue = source1 === "youtube" ? document.querySelector(selector.configYbUrl).value : "";
    const configYbUrl2Value = source2 === "youtube" ? document.querySelector(selector.configYbUrl2).value : "";
    const configModeValue = document.querySelector(selector.configMode + ":checked").value;
    const configMode2Value = document.querySelector(selector.configMode2 + ":checked").value;

    const configStartIndex = parseInt(document.querySelector(selector.configStart).value);
    const configStartIndex2 = parseInt(document.querySelector(selector.configStart2).value);

    const configSecondsValue = parseInt(document.querySelector(selector.configSeconds).value);
    const configSecondsValue2 = parseInt(document.querySelector(selector.configSeconds2).value);

    const isTempMode = configModeValue === "temp";
    const isTempMode2 = configMode2Value === "temp";

    const enableAudio = isTempMode && document.querySelector(selector.configEnableAudio).checked;
    const enableAudio2 = isTempMode2 && document.querySelector(selector.configEnableAudio2).checked;

    const inactivityTimeValue = enableAudio ? parseInt(document.querySelector(selector.configInactivityTime).value) : 0;
    const inactivityTimeValue2 = enableAudio2 ? parseInt(document.querySelector(selector.configInactivityTime2).value) : 0;
    const mixValue = document.querySelector(selector.configMix) ? document.querySelector(selector.configMix).checked : false;
    const mixValue2 = document.querySelector(selector.configMix2) ? document.querySelector(selector.configMix2).checked : false;
    const externalSensor = getExternalSensor();
    const motionEnabled = externalSensor === "giroscopio";
    const touchMode = document.querySelector(selector.configTouch).checked;
    const hasPlaylist1 = !!configYbUrlValue || localTracks1.length > 0 || items1.length > 0;
    const hasPlaylist2 = !!configYbUrl2Value || localTracks2.length > 0 || items2.length > 0;
    const image1 = touchMode && hasPlaylist1 ? imageEditor1.get() : "";
    const image2 = touchMode && hasPlaylist2 ? imageEditor2.get() : "";

    if (!configNameValue) {
        alert("Inserire il nome della configurazione.");
        return;
    }
    if (!hasPlaylist1 && !hasPlaylist2) {
        alert("Inserire almeno una playlist.");
        return;
    }
    const mixedError = (source1 === "mixed" ? mixedEditor1.validate("Playlist 1") : null) ||
        (source2 === "mixed" ? mixedEditor2.validate("Playlist 2") : null);
    if (mixedError) {
        alert(mixedError);
        return;
    }
    if (configYbUrlValue && !getParamListFromUrl(configYbUrlValue)) {
        alert("Url Youtube non valido per la playlist principale.");
        return;
    }
    if (configYbUrl2Value && !getParamListFromUrl(configYbUrl2Value)) {
        alert("Url Youtube non valido per la playlist secondaria.");
        return;
    }
    if (isTempMode && hasPlaylist1 && !(configSecondsValue >= 0 && configSecondsValue <= 180)) {
        alert("Playlist 1: il tempo di stimolo deve essere un numero da 0 a 180 (0 = stop a fine brano).");
        return;
    }
    if (isTempMode2 && hasPlaylist2 && !(configSecondsValue2 >= 0 && configSecondsValue2 <= 180)) {
        alert("Playlist 2: il tempo di stimolo deve essere un numero da 0 a 180 (0 = stop a fine brano).");
        return;
    }
    if (touchMode && hasPlaylist1 && !image1) {
        alert("Modalità touchscreen: inserire l'immagine della Playlist 1.");
        return;
    }
    if (touchMode && hasPlaylist2 && !image2) {
        alert("Modalità touchscreen: inserire l'immagine della Playlist 2.");
        return;
    }

    let lc = JSON.parse(localStorage.getItem(LCName)) || [];

    let item = {
        name: configNameValue,

        // Colonna 1
        source: source1,
        localTracks: localTracks1,
        items: items1,
        ybcode: getParamListFromUrl(configYbUrlValue),
        mode: configModeValue,
        start: configStartIndex,
        mix: mixValue,
        seconds: isTempMode ? configSecondsValue : 0,
        enableInactivityAudio: enableAudio,
        inactivityTime: inactivityTimeValue,

        // Colonna 2
        source2: source2,
        localTracks2: localTracks2,
        items2: items2,
        ybcode2: getParamListFromUrl(configYbUrl2Value),
        mode2: configMode2Value,
        start2: configStartIndex2,
        mix2: mixValue2,
        seconds2: isTempMode2 ? configSecondsValue2 : 0,
        enableInactivityAudio2: enableAudio2,
        inactivityTime2: inactivityTimeValue2,
        motionEnabled: motionEnabled,
        externalSensor: externalSensor,

        // Modalità touchscreen
        touchMode: touchMode,
        image: image1,
        image2: image2,
        touchRound: (document.querySelector(selector.configTouchRound + ":checked") || {}).value === "tap" ? "tap" : "round",
        touchRound2: (document.querySelector(selector.configTouchRound2 + ":checked") || {}).value === "tap" ? "tap" : "round",
    };

    const indexItem = parseInt(document.querySelector(selector.configIndex).value);
    if(indexItem < 0){
        lc.push(item);
    } else {
        lc[indexItem] = item;
    }

    try {
        localStorage.setItem(LCName, JSON.stringify(lc));
    } catch (err) {
        console.error(err);
        alert(err && err.name === "QuotaExceededError"
            ? "Spazio di archiviazione esaurito: elimina qualche configurazione o usa immagini diverse."
            : "Impossibile salvare la configurazione.");
        return;
    }
    try {
        await AudioStore.removeUnused(lc);
    } catch (err) {
        console.warn("Pulizia file audio non riuscita:", err);
    }
    alert("Salvataggio riuscito");
    // torna all'elenco con la configurazione appena salvata già scelta
    document.location = "index.html?salvata=" + (indexItem < 0 ? lc.length - 1 : indexItem);
}

function loadConfig(){
    const urlParams = new URLSearchParams(window.location.search);
    const i = urlParams.get('i');
    const lc = JSON.parse(localStorage.getItem(LCName)) || [];

    if(i !== null && !isNaN(parseInt(i)) && i < lc.length){
        const cfg = lc[i];
        document.querySelector(selector.configIndex).value = i;
        document.querySelector(selector.configName).value = cfg.name;

        // Colonna 1
        sourceEditor1.load(cfg.source, cfg.localTracks);
        mixedEditor1.load(cfg.items);
        document.querySelector(selector.configYbUrl).value = cfg.ybcode ? `https://www.youtube.com/playlist?list=${cfg.ybcode}` : '';
        document.querySelector(selector.configMode + `[value=${cfg.mode}]`).checked = true;
        document.querySelector(selector.configStart).value = cfg.start || 1;
        document.querySelector(selector.configMix).checked = cfg.mix || false;
        document.querySelector(selector.configSeconds).value = secondsForForm(cfg.seconds, cfg.mode);
        document.querySelector(selector.configEnableAudio).checked = cfg.enableInactivityAudio || false;
        document.querySelector(selector.configInactivityTime).value = cfg.inactivityTime > 0 ? cfg.inactivityTime : 10;
        const externalSensor = cfg.externalSensor || (cfg.motionEnabled === true ? "giroscopio" : "altro");
        document.querySelector(selector.configExternalSensor + `[value=${externalSensor}]`).checked = true;
        updateMotionSettingsVisibility();
        document.querySelector(selector.configTouch).checked = cfg.touchMode === true;
        imageEditor1.load(cfg.image);
        imageEditor2.load(cfg.image2);
        document.querySelector(selector.configTouchRound + `[value=${cfg.touchRound === "tap" ? "tap" : "round"}]`).checked = true;
        document.querySelector(selector.configTouchRound2 + `[value=${cfg.touchRound2 === "tap" ? "tap" : "round"}]`).checked = true;
        updateTouchVisibility();

        // Gestione visibilità modalità colonna 1
        document.querySelector(selector.configModeContainer).style.display = (cfg.mode === "temp") ? "block" : "none";
        document.querySelector(selector.configStartContainer).style.display = (cfg.mode === "random") ? "none" : "block";
        document.querySelector(selector.configInactivityTimeContainer).style.display = (cfg.mode === "temp") ? "block" : "none";

        // --- INIZIO MODIFICA: Controlla se cfg.ybcode2 esiste prima di accedere agli elementi della Colonna 2 ---
        sourceEditor2.load(cfg.source2, cfg.localTracks2);
        mixedEditor2.load(cfg.items2);
        if (cfg.ybcode2 || cfg.source2 === "local" || cfg.source2 === "mixed") {
            document.querySelector(selector.configYbUrl2).value = cfg.ybcode2 ? `https://www.youtube.com/playlist?list=${cfg.ybcode2}` : '';
            // Solo se l'elemento esiste, prova a settare checked
            const mode2Element = document.querySelector(selector.configMode2 + `[value=${cfg.mode2}]`);
            if (mode2Element) {
                mode2Element.checked = true;
            }
            document.querySelector(selector.configStart2).value = cfg.start2 || 1;
            document.querySelector(selector.configMix2).checked = cfg.mix2 || false;
            document.querySelector(selector.configSeconds2).value = secondsForForm(cfg.seconds2, cfg.mode2);
            document.querySelector(selector.configEnableAudio2).checked = cfg.enableInactivityAudio2 || false;
            document.querySelector(selector.configInactivityTime2).value = cfg.inactivityTime2 > 0 ? cfg.inactivityTime2 : 10;

            // Gestione visibilità modalità colonna 2
            document.querySelector(selector.configMode2Container).style.display = (cfg.mode2 === "temp") ? "block" : "none";
            document.querySelector(selector.configStart2Container).style.display = (cfg.mode2 === "random") ? "none" : "block";
            document.querySelector(selector.configInactivityTime2Container).style.display = (cfg.mode2 === "temp") ? "block" : "none";
        } else {
            // Se cfg.ybcode2 non esiste, assicurati che i campi della colonna 2 siano vuoti o nascosti
            document.querySelector(selector.configYbUrl2).value = ''; // Pulisci il campo URL
            // Potresti voler deselezionare tutti i radio per mode2 se visibili, o assicurarti che i contenitori siano nascosti
            document.querySelector(selector.configMode2Container).style.display = "none";
            document.querySelector(selector.configStart2Container).style.display = "none";
            document.querySelector(selector.configInactivityTime2Container).style.display = "none";

            // Inoltre, resetta o nascondi i campi specifici, se necessario
            // Es: document.querySelector(selector.configSeconds2).value = 0;
            // Es: document.querySelector(selector.configEnableAudio2).checked = false;
        }
        // --- FINE MODIFICA ---

        updateInactivityTimeVisibility();
        updateInactivityTime2Visibility(); // Questa funzione dovrà gestire il caso in cui i campi non ci siano (la lascio dopo il blocco if/else per coerenza)

    } else {
        // Nuova configurazione: valori di default e visibilità
        document.querySelector(selector.configEnableAudio).checked = true;
        // Solo imposta checked su configEnableAudio2 se l'elemento esiste
        const enableAudio2Checkbox = document.querySelector(selector.configEnableAudio2);
        if (enableAudio2Checkbox) {
            enableAudio2Checkbox.checked = true;
        }

        updateInactivityTimeVisibility();
        updateInactivityTime2Visibility();
    }
}

function init(){
    sourceEditor1 = createSourceEditor("");
    sourceEditor2 = createSourceEditor("2");
    mixedEditor1 = createMixedEditor("");
    mixedEditor2 = createMixedEditor("2");
    imageEditor1 = createImageEditor("");
    imageEditor2 = createImageEditor("2");
    handleConfigMode();
    handleConfigMode2();

    document.querySelector(selector.configTouch).addEventListener("change", updateTouchVisibility);

    document.querySelector(selector.configEnableAudio).addEventListener("change", updateInactivityTimeVisibility);
    document.querySelector(selector.configEnableAudio2).addEventListener("change", updateInactivityTime2Visibility);
    document.querySelectorAll(selector.configExternalSensor).forEach(function(el){
        el.addEventListener("change", updateMotionSettingsVisibility);
    });

    loadConfig();
    updateTouchRoundVisibility();

    updateInactivityTimeVisibility();
    updateInactivityTime2Visibility();

    document.querySelector(selector.saveButton).addEventListener("click", saveConfig);
}

window.addEventListener("load", init);
