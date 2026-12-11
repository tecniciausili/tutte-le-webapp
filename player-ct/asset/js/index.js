/* eslint-disable no-unused-vars */
/* eslint-disable no-undef */
const selector = {
    configList: "#config-list",
    configItemAttribute: "configitem",
    editItemAttribute: "edititem",
    removeItemAttribute: "removeitem",
    titleConfig: "#title-config",
    alertConfig: "#alert-config",
    exportConfig: "#export-config",
    importConfig: "#import-config",
    btnStart: "#btn-start",
    player1: "#player1",
    player2: "#player2",
    divVideo: "#div-video",
    divConfigs: "#div-configs",
    closeVideo: ".close-div",
    touchChooser: "#touch-chooser",
    touchLayer: "#touch-layer"
};

const CONFIGMODE = {
    DIRETTA: "diretta",
    RANDOM: "random",
    TEMP: "temp",
};

const KEYCODE = {
    Space: 32,
    Enter: 13,
    ArrowLeft: 37,
    ArrowUp: 38,
    ArrowRight: 39,
    ArrowDown: 40
};

const LCName = "CONFIGURATIONS";

var CONFIG = null;
var PLAYER1 = null;
var PLAYER2 = null;
var activePlayer = null;

var firstVideo = true;
var currentKeyCode = null;
var pressedPlayersByKey = Object.create(null);
var ready = true; // Flag per il debounce
var videoMemory = [];

// Stati per ordine mischiato
var SHUFFLE_ORDER1 = null;
var SHUFFLE_INDEX1 = 0;
var SHUFFLE_ORDER2 = null;
var SHUFFLE_INDEX2 = 0;

var videoMonitorInterval = null;
// Ogni quanto controllo quanto manca alla fine (solo YouTube) e quanti secondi prima fermo il video.
// I file locali non usano il monitor: si fermano esattamente alla fine (evento 'ended').
const MONITOR_INTERVAL_MS = 100;
const YT_END_THRESHOLD = 0.35;

var reminderAudio = null;
var initialInactivityTimeout = null;
var repeatedInactivityInterval = null;

// Aggiunto per la gestione del timer in modalità TEMP
var tempPauseTimeout1 = null; // Timer per PLAYER1
var tempPauseTimeout2 = null; // Timer per PLAYER2

// Nuovo stato per bloccare l'input durante il timer TEMP
var tempTimerActive = false;

// Nuovo stato per la schermata bianca TEMP
var tempPauseScreenVisible = false;

var deferredPlayerActivation = null;
var motionPlayerReady = false;

// Tocco in corso in modalità touchscreen: { id: pointerId, keyCode: tasto simulato }
var touchPointer = null;

function hasPlaylist1() {
    if (CONFIG.source === "mixed") return (CONFIG.items || []).length > 0;
    return CONFIG.source === "local"
        ? (CONFIG.localTracks || []).length > 0
        : !!CONFIG.ybcode;
}

function hasPlaylist2() {
    if (CONFIG.source2 === "mixed") return (CONFIG.items2 || []).length > 0;
    return CONFIG.source2 === "local"
        ? (CONFIG.localTracks2 || []).length > 0
        : !!CONFIG.ybcode2;
}

// Con la sola Playlist 1 tutti i tasti la comandano; con due playlist: Invio, freccia sinistra, su e giù = Playlist 1; Spazio e freccia destra = Playlist 2.
function isPlayer1Key(keyCode) {
    if (keyCode === KEYCODE.Enter || keyCode === KEYCODE.ArrowLeft ||
        keyCode === KEYCODE.ArrowUp || keyCode === KEYCODE.ArrowDown) return true;
    return !hasPlaylist2() && (keyCode === KEYCODE.Space || keyCode === KEYCODE.ArrowRight);
}

// Rete di sicurezza sull'avvio: a volte (es. YouTube la prima volta che si sceglie una playlist)
// il comando di avvio viene ignorato e resta il fermo immagine. Se dopo 500 ms il player attivo
// non sta suonando né caricando, si ripete lo stesso comando che invierebbe un secondo tocco.
// Si annulla ogni volta che l'arresto è voluto (rilascio in Diretta, ritorno alla scelta, pausa TEMP...).
var activationGuard = null;

function cancelActivationGuard() {
    if (activationGuard) {
        clearTimeout(activationGuard);
        activationGuard = null;
    }
}

function armActivationGuard(player) {
    cancelActivationGuard();
    activationGuard = setTimeout(function() {
        activationGuard = null;
        if (activePlayer !== player || tempPauseScreenVisible) return;
        const state = player.getPlayerState();
        if (state === PLAYER_STATE.PLAYING || state === PLAYER_STATE.BUFFERING) return;
        console.log("DEBUG: avvio ignorato dal player, riprovo.");
        player.playVideo();
    }, 500);
}

function schedulePlayerActivation(player) {
    if (!player || typeof player.playVideo !== "function") return;
    cancelActivationGuard();

    if (deferredPlayerActivation && deferredPlayerActivation.player !== player && deferredPlayerActivation.timeout) {
        clearTimeout(deferredPlayerActivation.timeout);
    }

    const triggerPlayer = player;
    const timeout = setTimeout(function() {
        if (activePlayer === triggerPlayer && typeof triggerPlayer.playVideo === "function") {
            resumePlayer(triggerPlayer);
            armActivationGuard(triggerPlayer);
        }
        if (deferredPlayerActivation && deferredPlayerActivation.player === triggerPlayer) {
            deferredPlayerActivation = null;
        }
    }, 100);

    deferredPlayerActivation = {
        player: triggerPlayer,
        timeout: timeout
    };
}

// --- Funzioni per la gestione dell'audio ---
function startInactivityTimer() {
    // Determina la configurazione del player attivo
    let currentConfig = null;
    if (activePlayer === PLAYER1) {
        currentConfig = CONFIG;
    } else if (activePlayer === PLAYER2) {
        currentConfig = {
            mode: CONFIG.mode2,
            seconds: CONFIG.seconds2,
            enableInactivityAudio: CONFIG.enableInactivityAudio2,
            inactivityTime: CONFIG.inactivityTime2
        };
    }

    // L'audio di inattività deve partire SOLO se l'audio è abilitato
    if (!currentConfig || !currentConfig.enableInactivityAudio) {
        console.log("DEBUG: startInactivityTimer() chiamata ma audio di inattività NON abilitato.");
        resetInactivityTimer(); // Assicurati che sia spento se non deve essere attivo
        return;
    }


    // Resetta prima di iniziare un nuovo timer
    resetInactivityTimer();

    const inactivityTimeInMs = (currentConfig.inactivityTime ? parseInt(currentConfig.inactivityTime) : 10) * 1000;

    initialInactivityTimeout = setTimeout(() => {
        console.log("DEBUG: initialInactivityTimeout scaduto. Tenta di riprodurre audio.");
        playReminderAudio();
        repeatedInactivityInterval = setInterval(() => {
            console.log("DEBUG: repeatedInactivityInterval scaduto. Tenta di riprodurre audio.");
            playReminderAudio();
        }, inactivityTimeInMs);
    }, inactivityTimeInMs);
}

function resetInactivityTimer() {

    if (initialInactivityTimeout) {
        clearTimeout(initialInactivityTimeout);
        initialInactivityTimeout = null;

    }
    if (repeatedInactivityInterval) {
        clearInterval(repeatedInactivityInterval);
        repeatedInactivityInterval = null;

    }
    stopReminderAudio(); // Assicurati che l'audio si fermi
}

function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}

function prepareShuffleForPlayer(playerNum, playerObj) {
    if (!playerObj) return;
    const playlist = playerObj.getPlaylist() || [];
    const len = playlist.length || 0;
    if (len <= 0) return;
    const arr = [];
    for (let i = 0; i < len; i++) arr.push(i);
    shuffleArray(arr);
    if (playerNum === 1) {
        SHUFFLE_ORDER1 = arr;
        SHUFFLE_INDEX1 = 0;
        playerObj.playVideoAt(SHUFFLE_ORDER1[0]);
        playerObj.stopVideo();
    } else if (playerNum === 2) {
        SHUFFLE_ORDER2 = arr;
        SHUFFLE_INDEX2 = 0;
        playerObj.playVideoAt(SHUFFLE_ORDER2[0]);
        playerObj.stopVideo();
    }
}

function advancePlayerNext(playerNum) {
    if (playerNum === 1) {
        if (CONFIG && CONFIG.mix && PLAYER1) {
            if (!Array.isArray(SHUFFLE_ORDER1) || SHUFFLE_ORDER1.length === 0) {
                prepareShuffleForPlayer(1, PLAYER1);
            }
            SHUFFLE_INDEX1++;
            if (SHUFFLE_INDEX1 >= SHUFFLE_ORDER1.length) {
                // ricombina per nuovo ciclo
                shuffleArray(SHUFFLE_ORDER1);
                SHUFFLE_INDEX1 = 0;
            }
            PLAYER1.playVideoAt(SHUFFLE_ORDER1[SHUFFLE_INDEX1]);
            return;
        }
        if (PLAYER1 && PLAYER1.nextVideo) PLAYER1.nextVideo();
    } else if (playerNum === 2) {
        if (CONFIG && CONFIG.mix2 && PLAYER2) {
            if (!Array.isArray(SHUFFLE_ORDER2) || SHUFFLE_ORDER2.length === 0) {
                prepareShuffleForPlayer(2, PLAYER2);
            }
            SHUFFLE_INDEX2++;
            if (SHUFFLE_INDEX2 >= SHUFFLE_ORDER2.length) {
                shuffleArray(SHUFFLE_ORDER2);
                SHUFFLE_INDEX2 = 0;
            }
            PLAYER2.playVideoAt(SHUFFLE_ORDER2[SHUFFLE_INDEX2]);
            return;
        }
        if (PLAYER2 && PLAYER2.nextVideo) PLAYER2.nextVideo();
    }
}

function playReminderAudio() {

    if (reminderAudio) {
        // Se l'audio sta già suonando, resettalo e riavvialo
        if (!reminderAudio.paused) {
            reminderAudio.pause();
            reminderAudio.currentTime = 0;
        }
        reminderAudio.play().catch(e => console.error("Errore durante la riproduzione dell'audio:", e));
    }
}

function stopReminderAudio() {

    if (reminderAudio) {
        if (!reminderAudio.paused) { // Solo se sta suonando
            reminderAudio.pause();
            reminderAudio.currentTime = 0; // Resetta il tempo dell'audio
        }
    }
}
// --- Fine Funzioni audio ---


function handleSelectConfig(e) {
    e.preventDefault();
    // currentTarget (non target): se il browser traduce/modifica il testo del link
    // (es. <font> inserito dal traduttore) target non sarebbe più il link.
    var link = e.currentTarget;
    var i = link.getAttribute(selector.configItemAttribute);
    CONFIG = getConfigurations()[i];
    document.querySelectorAll("[" + selector.configItemAttribute + "]").forEach(function(conf) {
        conf.removeAttribute("selected");
    });
    link.setAttribute("selected", "selected");
    document.querySelector(selector.btnStart).style.display = "inline";
}

function handleEditConfig(e) {
    var i = e.currentTarget.getAttribute(selector.editItemAttribute);
    location.href = `config.html?i=${i}`;
}

function handleRemoveConfig(e) {
    var i = e.currentTarget.getAttribute(selector.removeItemAttribute);
    let lc = getConfigurations();
    lc.splice(i, 1);
    localStorage.setItem(LCName, JSON.stringify(lc));
    AudioStore.removeUnused(lc).catch(function(err) {
        console.warn("Pulizia file audio non riuscita:", err);
    });
    alert("Configurazione eliminata.");
    htmlConfigList(lc);
}

async function loadLocalTracks(ids) {
    const tracks = await AudioStore.getTracks(ids || []);
    if (tracks.length < (ids || []).length) {
        console.warn("Alcuni file audio locali non sono presenti su questo dispositivo.");
    }
    return tracks;
}

// Playlist personalizzata (video YouTube + file audio, con inizio/fine):
// recupera i file audio da IndexedDB e restituisce { mixed: [...] } per addPlayer.
async function loadMixedItems(items) {
    items = items || [];
    const ids = items.filter(function(it) { return it.type === "local"; }).map(function(it) { return it.id; });
    const found = ids.length ? await AudioStore.getTracks(ids) : [];
    const byId = new Map(found.map(function(t) { return [t.id, t]; }));
    const num = function(v) { return Number.isFinite(v) && v >= 0 ? v : null; };
    const out = [];
    items.forEach(function(it) {
        if (it.type === "yt") {
            if (it.videoId) out.push({ type: "yt", videoId: it.videoId, title: it.title, start: num(it.start), end: num(it.end) });
        } else {
            const track = byId.get(it.id);
            if (track) out.push({ type: "local", name: it.name || track.name, blob: track.blob,
                media: it.media === "video" ? "video" : "audio", start: num(it.start), end: num(it.end) });
        }
    });
    if (out.length < items.length) {
        console.warn("Alcuni file audio della playlist non sono presenti su questo dispositivo.");
    }
    return { mixed: out };
}

async function handleStart() {
    if (CONFIG) {
        let source1 = CONFIG.ybcode;
        let source2 = CONFIG.ybcode2;
        try {
            if (CONFIG.source === "local") source1 = await loadLocalTracks(CONFIG.localTracks);
            if (CONFIG.source2 === "local") source2 = await loadLocalTracks(CONFIG.localTracks2);
            if (CONFIG.source === "mixed") source1 = await loadMixedItems(CONFIG.items);
            if (CONFIG.source2 === "mixed") source2 = await loadMixedItems(CONFIG.items2);
        } catch (err) {
            console.error(err);
            alert("Impossibile leggere i file audio locali.");
            return;
        }
        const emptyMixed = function(src) { return !!src && !Array.isArray(src) && !!src.mixed && !src.mixed.length; };
        if ((Array.isArray(source1) && !source1.length) || (Array.isArray(source2) && !source2.length) ||
            emptyMixed(source1) || emptyMixed(source2)) {
            alert("I file audio di questa configurazione non sono presenti su questo dispositivo. Modifica la configurazione e caricali di nuovo.");
            return;
        }

        // Giroscopio: prima la preparazione (collega, azzera sulla posizione abituale, tolleranza)
        // in giroscopio.html; da lì «AVVIA IL RINFORZO» richiama handleStart (giroscopio-ponte.js).
        if (CONFIG.motionEnabled === true && window.Giroscopio && !Giroscopio.pronto()) {
            Giroscopio.mostra(true);
            return;
        }

        motionPlayerReady = false;
        releaseRemoteKey();

        document.querySelector(selector.divConfigs).style.display = "none";
        document.querySelector(selector.divVideo).style.display = "block";
        document.querySelector(selector.closeVideo).style.display = "block";

        document.querySelector(selector.divVideo).classList.add('blue-background');

        document.querySelector(selector.player1).style.display = "none";
        document.querySelector(selector.player2).style.display = "none";

        touchPointer = null;
        randomRounds.clear();
        if (isTouchMode()) {
            buildTouchChooser();
            document.querySelector(selector.touchLayer).style.display = "block";
            showTouchChooser();
        } else {
            document.querySelector(selector.touchLayer).style.display = "none";
            hideTouchChooser();
        }

        if (hasPlaylist2()) { // Playlist 2 da sola o insieme alla Playlist 1
            if (hasPlaylist1()) {
                addPlayer(selector.player1, source1, CONFIG.start, onPlayer1Ready, onPlayer1StateChange);
            } else {
                PLAYER1 = null;
            }
            addPlayer(selector.player2, source2, CONFIG.start2, onPlayer2Ready, onPlayer2StateChange);
            activePlayer = null; // Sarà impostato dal primo Enter/Space
        } else { // Modalità singola
            addPlayer(selector.player1, source1, CONFIG.start, onPlayer1Ready, onPlayer1StateChange);
            PLAYER2 = null;
            activePlayer = null; // Sarà impostato dal primo Enter/Space
        }

        tempTimerActive = false;
        clearAllTempTimeouts();
        pressedPlayersByKey = Object.create(null);

        if (videoMonitorInterval) { // Pulisce monitor a inizio attività
            clearInterval(videoMonitorInterval);
            videoMonitorInterval = null;
        }

        resetInactivityTimer(); // Assicurati che non ci siano timer attivi all'avvio
    }
}

function clearAllTempTimeouts() {
    if (tempPauseTimeout1) {
        clearTimeout(tempPauseTimeout1);
        tempPauseTimeout1 = null;
    }

    if (tempPauseTimeout2) {
        clearTimeout(tempPauseTimeout2);
        tempPauseTimeout2 = null;
    }
}


// ============================================================
// SCHERMATA DI PAUSA TEMP
// ============================================================

function createTempPauseScreen() {
    if (document.getElementById("temp-pause-overlay")) return;

    const overlay = document.createElement("div");
    overlay.id = "temp-pause-overlay";
    overlay.tabIndex = 0;
    overlay.setAttribute("role", "button");
    overlay.setAttribute("aria-label", "Riprendi la riproduzione");

    const circle = document.createElement("div");
    circle.className = "temp-pause-circle";

    overlay.appendChild(circle);

    const videoContainer = document.querySelector(selector.divVideo);

    if (videoContainer) {
        videoContainer.appendChild(overlay);
    }

    overlay.addEventListener("click", function(e) {
        e.preventDefault();
        continueAfterTempPause();
    });
    overlay.addEventListener("keydown", function(e) {
        const resumesActivePlayer = activePlayer === PLAYER1
            ? isPlayer1Key(e.keyCode)
            : activePlayer === PLAYER2
                ? e.keyCode === KEYCODE.Space || e.keyCode === KEYCODE.ArrowRight
                : false;
        if (!resumesActivePlayer) return;
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) continueAfterTempPause();
    });
}

function showTempPauseScreen() {
    cancelActivationGuard();
    if (isTouchMode()) {
        showTouchChooser();
        return;
    }

    createTempPauseScreen();

    const overlay = document.getElementById("temp-pause-overlay");

    if (overlay) {
        overlay.style.display = "flex";
        tempPauseScreenVisible = true;
        overlay.focus();
    }
}

function hideTempPauseScreen() {
    const overlay = document.getElementById("temp-pause-overlay");

    if (overlay) {
        overlay.style.display = "none";
    }

    tempPauseScreenVisible = false;
}

function continueAfterTempPause() {
    if (!tempPauseScreenVisible || !activePlayer) return;

    hideTempPauseScreen();
    resetInactivityTimer();

    activePlayer.playVideo();

    const seconds = activePlayer === PLAYER1
        ? parseInt(CONFIG.seconds)
        : parseInt(CONFIG.seconds2);

    if (seconds > 0) {

        tempTimerActive = true;

        if (activePlayer === PLAYER1) {

            if (tempPauseTimeout1) {
                clearTimeout(tempPauseTimeout1);
            }

            tempPauseTimeout1 = setTimeout(function() {

                if (activePlayer === PLAYER1) {
                    activePlayer.pauseVideo();
                    tempTimerActive = false;
                    resetInactivityTimer();
                    showTempPauseScreen();
                }

            }, seconds * 1000);

        } else if (activePlayer === PLAYER2) {

            if (tempPauseTimeout2) {
                clearTimeout(tempPauseTimeout2);
            }

            tempPauseTimeout2 = setTimeout(function() {

                if (activePlayer === PLAYER2) {
                    activePlayer.pauseVideo();
                    tempTimerActive = false;
                    resetInactivityTimer();
                    showTempPauseScreen();
                }

            }, seconds * 1000);
        }
    }
}

// ============================================================
// MODALITÀ TOUCHSCREEN
// Toccare un'immagine equivale a premere il tasto della sua playlist
// (Invio = Playlist 1, Spazio = Playlist 2), sollevare il dito a rilasciarlo.
// Durante la riproduzione, toccare lo schermo equivale a premere il tasto
// della playlist attiva.
// ============================================================

function isTouchMode() {
    return !!(CONFIG && CONFIG.touchMode === true);
}

function buildTouchChooser() {
    const chooser = document.querySelector(selector.touchChooser);
    chooser.replaceChildren();

    [
        [hasPlaylist1(), CONFIG.image, KEYCODE.Enter, "Playlist 1"],
        [hasPlaylist2(), CONFIG.image2, KEYCODE.Space, "Playlist 2"]
    ].forEach(function([present, src, keyCode, label]) {
        if (!present) return;
        const tile = document.createElement("button");
        tile.type = "button";
        tile.className = "touch-tile";
        tile.dataset.keycode = keyCode;
        tile.setAttribute("aria-label", "Avvia " + label);
        if (src) {
            const img = document.createElement("img");
            img.src = src;
            img.alt = label;
            img.draggable = false;
            tile.appendChild(img);
        } else {
            tile.textContent = label;
        }
        chooser.appendChild(tile);
    });
}

function showTouchChooser() {
    cancelActivationGuard();
    if (!isTouchMode()) return;
    document.querySelector(selector.touchChooser).style.display = "flex";
}

function hideTouchChooser() {
    document.querySelector(selector.touchChooser).style.display = "none";
}

// Random con touchscreen: un "giro" dura tanti brani quanti sono nella playlist
// (anche quelli saltati con il tocco); alla fine dell'ultimo tornano le immagini.
var randomRounds = new Map(); // player -> { started, lastIndex, finished }

// Random + touchscreen con "giro" (il giro finisce dopo tanti brani quanti ne ha la playlist).
// Con l'opzione "ogni tocco" (isTouchTap) il giro non esiste.
function isTouchRandom(player) {
    return isTouchMode() && !!player &&
        (player === PLAYER1 ? CONFIG.mode : CONFIG.mode2) === CONFIGMODE.RANDOM &&
        !isTouchTap(player);
}

// Random + touchscreen con "ogni tocco": toccando durante la riproduzione si torna
// subito alla scelta tra le playlist; alla scelta successiva parte un brano diverso.
function isTouchTap(player) {
    return isTouchMode() && !!player &&
        (player === PLAYER1 ? CONFIG.mode : CONFIG.mode2) === CONFIGMODE.RANDOM &&
        (player === PLAYER1 ? CONFIG.touchRound : CONFIG.touchRound2) === "tap";
}

function returnToChooser(player) {
    // Un tocco brevissimo può arrivare prima dell'avvio differito: va annullato.
    if (deferredPlayerActivation && deferredPlayerActivation.player === player) {
        clearTimeout(deferredPlayerActivation.timeout);
        deferredPlayerActivation = null;
    }
    // Segnato come "giro concluso": resumePlayer() alla prossima scelta salterà a un brano diverso.
    randomRounds.set(player, { started: 0, lastIndex: null, finished: true });
    player.pauseVideo();
    showTouchChooser();
}

function playerForKey(keyCode) {
    return hasPlaylist2() ? (isPlayer1Key(keyCode) ? PLAYER1 : PLAYER2) : PLAYER1;
}

function noteRandomTrack(player) {
    if (!isTouchRandom(player)) return;
    let round = randomRounds.get(player);
    if (!round) {
        round = { started: 0, lastIndex: null, finished: false };
        randomRounds.set(player, round);
    }
    const index = player.getPlaylistIndex();
    if (index !== round.lastIndex) {
        round.started++;
        round.lastIndex = index;
    }
}

function isRandomRoundComplete(player) {
    const round = randomRounds.get(player);
    const length = (player.getPlaylist() || []).length;
    return !!round && length > 0 && round.started >= length;
}

function finishRandomRound(player) {
    randomRounds.get(player).finished = true;
    player.pauseVideo();
    showTouchChooser();
}

// Dopo un giro concluso si riparte con un nuovo brano invece di riprendere l'ultimo.
function resumePlayer(player) {
    const round = randomRounds.get(player);
    if (round && round.finished) {
        randomRounds.delete(player);
        player.nextVideo();
    } else {
        player.playVideo();
    }
}

function handleRandomPress(player) {
    if (isTouchTap(player)) {
        const state = player.getPlayerState();
        if (state === PLAYER_STATE.PLAYING || state === PLAYER_STATE.BUFFERING) {
            returnToChooser(player);
        } else {
            resumePlayer(player);
        }
        return;
    }
    if (player.getPlayerState() !== PLAYER_STATE.PLAYING) {
        resumePlayer(player);
    } else if (isTouchRandom(player) && isRandomRoundComplete(player)) {
        finishRandomRound(player);
    } else {
        player.nextVideo();
    }
}

function touchPress(pointerId, keyCode) {
    if (touchPointer) return; // un solo tocco alla volta
    touchPointer = { id: pointerId, keyCode: keyCode };
    handleKeyDown(createMotionKeyEvent(keyCode));
}

function touchRelease(e) {
    if (!touchPointer || e.pointerId !== touchPointer.id) return;
    const keyCode = touchPointer.keyCode;
    touchPointer = null;
    handleKeyUp(createMotionKeyEvent(keyCode));
}

function initTouchControls() {
    const chooser = document.querySelector(selector.touchChooser);
    const layer = document.querySelector(selector.touchLayer);

    chooser.addEventListener("pointerdown", function(e) {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        const tile = e.target.closest(".touch-tile");
        if (!tile) return;
        e.preventDefault();
        touchPress(e.pointerId, parseInt(tile.dataset.keycode));
    });

    layer.addEventListener("pointerdown", function(e) {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        e.preventDefault();
        if (!activePlayer) return;
        touchPress(e.pointerId, activePlayer === PLAYER1 ? KEYCODE.Enter : KEYCODE.Space);
    });

    window.addEventListener("pointerup", touchRelease);
    window.addEventListener("pointercancel", touchRelease);

    [chooser, layer].forEach(function(el) {
        el.addEventListener("contextmenu", function(e) { e.preventDefault(); });
    });
}

function createMotionKeyEvent(keyCode) {
    return {
        keyCode: keyCode || KEYCODE.Enter,
        repeat: false,
        preventDefault: function() {}
    };
}

// Comandi dal giroscopio (giroscopio-ponte.js): «fuori» = Invio premuto, «dentro» = Invio rilasciato.
var remoteKeyHeld = false;

function releaseRemoteKey() {
    if (!remoteKeyHeld) return;
    remoteKeyHeld = false;
    handleKeyUp(createMotionKeyEvent());
}

function remoteKeyDown() {
    if (remoteKeyHeld || !CONFIG || CONFIG.motionEnabled !== true || !motionPlayerReady) return;
    remoteKeyHeld = true;
    handleKeyDown(createMotionKeyEvent());
}

// ============================================================
// GESTIONE TASTI
// ============================================================

function handleKeyDown(e) {
    e.preventDefault();

    if (![KEYCODE.Space, KEYCODE.Enter, KEYCODE.ArrowLeft, KEYCODE.ArrowRight, KEYCODE.ArrowUp, KEYCODE.ArrowDown].includes(e.keyCode))
        return;

    // Resetta il timer di inattività a ogni pressione di un tasto valido
    console.log("DEBUG: Tasto premuto. Resettando timer di inattività.");
    resetInactivityTimer();

    // --------------------------------------------------------
    // SCHERMATA TEMP VISIBILE
    //
    // IMPORTANTE:
    // NON blocchiamo tutti i tasti.
    //
    // Enter / Left continuano a gestire PLAYER1.
    // Space / Right continuano a gestire PLAYER2.
    //
    // Se viene premuto il tasto del player attivo,
    // quel player riparte.
    //
    // Se viene premuto il tasto dell'altro player,
    // la normale logica dual-player continua più sotto.
    // --------------------------------------------------------
    if (tempPauseScreenVisible) {

        const continuePlayer1 =
            activePlayer === PLAYER1 &&
            isPlayer1Key(e.keyCode);

        const continuePlayer2 =
            activePlayer === PLAYER2 &&
            (e.keyCode === KEYCODE.Space || e.keyCode === KEYCODE.ArrowRight);

        if (continuePlayer1 || continuePlayer2) {

            if (!e.repeat) {
                continueAfterTempPause();
            }

            return;
        }
    }

    // Identifica la configurazione del player che dovrebbe essere influenzato dall'input
    let intendedConfig = null;

    if (hasPlaylist2()) { // Modalità duale

        if (isPlayer1Key(e.keyCode)) {

            intendedConfig = hasPlaylist1() ? CONFIG : null; // Player1 config

        } else if (e.keyCode === KEYCODE.Space || e.keyCode === KEYCODE.ArrowRight) {

            intendedConfig = hasPlaylist2() ? {
                mode: CONFIG.mode2,
                seconds: CONFIG.seconds2,
                enableInactivityAudio: CONFIG.enableInactivityAudio2,
                inactivityTime: CONFIG.inactivityTime2
            } : null; // Player2 config
        }

    } else if (hasPlaylist1()) { // Modalità singola, Playlist 1
        intendedConfig = CONFIG;
    }

    // BLOCCO DELL'INPUT SE UN TIMER TEMP È ATTIVO
    // PER IL PLAYER INTESO E mode è TEMP con seconds > 0

    if (intendedConfig &&
        intendedConfig.mode === CONFIGMODE.TEMP &&
        parseInt(intendedConfig.seconds) > 0) {

        // 1. BLOCCO STANDARD:
        // Se il timer di pausa è ATTIVO, blocca l'input

        if (tempTimerActive) {
            console.log("Input bloccato: timer temporizzato ATTIVO per il player corrente.");
            return;
        }

        // 2. NUOVO BLOCCO:
        // Se il timer è SCADUTO, tempTimerActive è false,
        // ma l'utente sta ancora tenendo premuto il tasto
        // e il player è in pausa, blocca l'input.

        if (e.repeat &&
            activePlayer &&
            activePlayer.getPlayerState() !== PLAYER_STATE.PLAYING) {

            console.log("Input bloccato: Tasto tenuto premuto (e.repeat) dopo la pausa temporizzata.");
            return;
        }
    }

    // Debounce a 2 secondi solo se la modalità nella config 1 è random
    // e non è presente la cong 2 o se entrambe sono random

    // Non si applica con l'opzione touch "ogni tocco": lì ogni tocco deve essere subito
    // valido (altrimenti la scelta della playlist subito dopo il tocco verrebbe ignorata).

    if (
        !isTouchTap(playerForKey(e.keyCode)) &&
        ((CONFIG.mode === CONFIGMODE.RANDOM && !hasPlaylist2()) ||
        (!hasPlaylist1() && hasPlaylist2() && CONFIG.mode2 === CONFIGMODE.RANDOM) ||
        (CONFIG.mode === CONFIGMODE.RANDOM && CONFIG.mode2 === CONFIGMODE.RANDOM))
    ) {

        if (!ready) {
            console.log("DEBUG: Non pronto (debounce attivo). Salto l'input.");
            return;
        }

        setTimeout(function() {
            ready = true;
            console.log("DEBUG: Stato 'ready' ripristinato su true dopo 2 secondi.");
        }, 2000);

        ready = false;
    }

    let targetPlayer = null;
    let targetConfigMode = null;
    let targetEnableInactivityAudio = null;
    let targetSeconds = null;

    document.querySelector(selector.divVideo).classList.remove('blue-background');

    if (hasPlaylist2()) { // Playlist 2 da sola o insieme alla Playlist 1

        let intendedPlayer = null;

        // PLAYER 1
        // Enter / ArrowLeft

        if (isPlayer1Key(e.keyCode)) {

            intendedPlayer = PLAYER1;
            targetConfigMode = CONFIG.mode;
            targetEnableInactivityAudio = CONFIG.enableInactivityAudio;
            targetSeconds = CONFIG.seconds;

        // PLAYER 2
        // Space / ArrowRight

        } else if (e.keyCode === KEYCODE.Space || e.keyCode === KEYCODE.ArrowRight) {

            intendedPlayer = PLAYER2;
            targetConfigMode = CONFIG.mode2;
            targetEnableInactivityAudio = CONFIG.enableInactivityAudio2;
            targetSeconds = CONFIG.seconds2;
        }

        if (!intendedPlayer) return;

        hideTouchChooser();

        if (intendedPlayer && activePlayer !== intendedPlayer) {

            // Muta e nascondi il player precedentemente attivo

            if (activePlayer) {

                if (activePlayer.isMuted && !activePlayer.isMuted()) {
                    activePlayer.mute();
                }

                activePlayer.pauseVideo();

                let currentActivePlayerDisplay =
                    activePlayer === PLAYER1
                        ? selector.player1
                        : selector.player2;

                document.querySelector(currentActivePlayerDisplay).style.display = "none";
            }

            // Se si cambia playlist, la schermata TEMP precedente
            // deve essere rimossa.

            hideTempPauseScreen();

            activePlayer = intendedPlayer;

            let targetPlayerDisplay =
                activePlayer === PLAYER1
                    ? selector.player1
                    : selector.player2;

            document.querySelector(targetPlayerDisplay).style.display = "block";

            // Pulisci tutti i timer e flag al cambio di player

            if (videoMonitorInterval) {
                clearInterval(videoMonitorInterval);
                videoMonitorInterval = null;
            }

            resetInactivityTimer();
            clearAllTempTimeouts();
            tempTimerActive = false;

            if (activePlayer) {

                activePlayer.unMute();
                schedulePlayerActivation(activePlayer);

                if (targetConfigMode === CONFIGMODE.RANDOM) {
                    activePlayer.setShuffle(true);
                } else {
                    activePlayer.setShuffle(false);
                }

                // Gestione del timer per TEMP (con seconds > 0)

                if (
                    targetConfigMode === CONFIGMODE.TEMP &&
                    parseInt(targetSeconds) > 0
                ) {

                    tempTimerActive = true;

                    if (activePlayer === PLAYER1) {

                        if (tempPauseTimeout1) {
                            clearTimeout(tempPauseTimeout1);
                        }

                        tempPauseTimeout1 = setTimeout(function() {

                            if (activePlayer === PLAYER1) {

                                activePlayer.pauseVideo();
                                tempTimerActive = false;

                                resetInactivityTimer();

                                showTempPauseScreen();
                            }

                        }, parseInt(targetSeconds) * 1000);

                    } else if (activePlayer === PLAYER2) {

                        if (tempPauseTimeout2) {
                            clearTimeout(tempPauseTimeout2);
                        }

                        tempPauseTimeout2 = setTimeout(function() {

                            if (activePlayer === PLAYER2) {

                                activePlayer.pauseVideo();
                                tempTimerActive = false;

                                resetInactivityTimer();

                                showTempPauseScreen();
                            }

                        }, parseInt(targetSeconds) * 1000);
                    }

                    // Assicurati che il monitor di fine brano sia disattivato
                    // se seconds > 0

                    if (videoMonitorInterval) {
                        clearInterval(videoMonitorInterval);
                        videoMonitorInterval = null;
                    }

                    resetInactivityTimer();

                } else {

                    // Se non è TEMP o seconds è 0,
                    // il blocco input non deve essere attivo

                    tempTimerActive = false;
                }
            }

        } else if (activePlayer === intendedPlayer) {

            // Se il player destinato è già quello attivo,
            // esegui l'azione successiva
            // (next video, play/pause)

            targetPlayer = activePlayer;

            targetConfigMode =
                activePlayer === PLAYER1
                    ? CONFIG.mode
                    : CONFIG.mode2;

            targetEnableInactivityAudio =
                activePlayer === PLAYER1
                    ? CONFIG.enableInactivityAudio
                    : CONFIG.enableInactivityAudio2;

            targetSeconds =
                activePlayer === PLAYER1
                    ? CONFIG.seconds
                    : CONFIG.seconds2;

            if (
                targetPlayer &&
                targetPlayer.isMuted &&
                targetPlayer.isMuted()
            ) {
                targetPlayer.unMute();
            }

            switch (targetConfigMode) {

                case CONFIGMODE.DIRETTA:

                    if (targetPlayer) {
                        targetPlayer.playVideo();
                    }

                    break;

                case CONFIGMODE.RANDOM:

                    if (targetPlayer) {
                        handleRandomPress(targetPlayer);
                    }

                    break;

                case CONFIGMODE.TEMP:

                    // Se in TEMP con seconds = 0,
                    // il tasto riproduce il prossimo video

                    if (parseInt(targetSeconds) === 0) {

                        // Se è attivo l'Ordine Casuale,
                        // usa la funzione che avanza nell'array mischiato,
                        // altrimenti usa il comportamento standard nextVideo()

                        if (targetPlayer === PLAYER1) {

                            advancePlayerNext(1);

                        } else if (targetPlayer === PLAYER2) {

                            advancePlayerNext(2);

                        } else if (targetPlayer && targetPlayer.nextVideo) {

                            targetPlayer.nextVideo();
                        }

                        if (videoMonitorInterval) {
                            clearInterval(videoMonitorInterval);
                            videoMonitorInterval = null;
                        }

                        resetInactivityTimer();
                        tempTimerActive = false;
                    }

                    // Se in TEMP con seconds > 0,
                    // riproduci e resetta il timer

                    else if (parseInt(targetSeconds) > 0) {

                        targetPlayer.playVideo();
                        tempTimerActive = true;

                        if (activePlayer === PLAYER1) {

                            if (tempPauseTimeout1) {
                                clearTimeout(tempPauseTimeout1);
                            }

                            tempPauseTimeout1 = setTimeout(function() {

                                if (activePlayer === PLAYER1) {

                                    activePlayer.pauseVideo();
                                    tempTimerActive = false;

                                    resetInactivityTimer();

                                    showTempPauseScreen();
                                }

                            }, parseInt(targetSeconds) * 1000);

                        } else if (activePlayer === PLAYER2) {

                            if (tempPauseTimeout2) {
                                clearTimeout(tempPauseTimeout2);
                            }

                            tempPauseTimeout2 = setTimeout(function() {

                                if (activePlayer === PLAYER2) {

                                    activePlayer.pauseVideo();
                                    tempTimerActive = false;

                                    resetInactivityTimer();

                                    showTempPauseScreen();
                                }

                            }, parseInt(targetSeconds) * 1000);
                        }

                        if (videoMonitorInterval) {
                            clearInterval(videoMonitorInterval);
                            videoMonitorInterval = null;
                        }

                        resetInactivityTimer();
                    }

                    break;
            }

        } else {

            console.warn("Il player destinato non è valido o non è stato inizializzato.");
            return;
        }

    } else if (hasPlaylist1()) { // Modalità singola (solo playlist 1)

        activePlayer = PLAYER1;
        targetPlayer = PLAYER1;
        hideTouchChooser();
        targetConfigMode = CONFIG.mode;
        targetEnableInactivityAudio = CONFIG.enableInactivityAudio;
        targetSeconds = CONFIG.seconds;

        document.querySelector(selector.player1).style.display = "block";
        document.querySelector(selector.player2).style.display = "none";

        if (
            targetPlayer &&
            targetPlayer.isMuted &&
            targetPlayer.isMuted()
        ) {
            targetPlayer.unMute();
        }

        switch (targetConfigMode) {

            case CONFIGMODE.DIRETTA:

                if (targetPlayer) {
                    targetPlayer.playVideo();
                }

                break;

            case CONFIGMODE.RANDOM:

                if (targetPlayer) {
                    handleRandomPress(targetPlayer);
                }

                break;

            case CONFIGMODE.TEMP:

                // Modalità singola TEMP

                // Se seconds = 0,
                // passa al video successivo

                if (parseInt(targetSeconds) === 0) {

                    targetPlayer.playVideo();

                    if (videoMonitorInterval) {
                        clearInterval(videoMonitorInterval);
                        videoMonitorInterval = null;
                    }

                    resetInactivityTimer();
                    tempTimerActive = false;
                }

                // Se seconds > 0,
                // avvia la riproduzione e imposta il timer di pausa

                else if (parseInt(targetSeconds) > 0) {

                    targetPlayer.playVideo();
                    tempTimerActive = true;

                    if (tempPauseTimeout1) {
                        clearTimeout(tempPauseTimeout1);
                    }

                    tempPauseTimeout1 = setTimeout(function() {

                        if (activePlayer === PLAYER1) {

                            activePlayer.pauseVideo();
                            tempTimerActive = false;

                            resetInactivityTimer();

                            showTempPauseScreen();
                        }

                    }, parseInt(targetSeconds) * 1000);

                    if (videoMonitorInterval) {
                        clearInterval(videoMonitorInterval);
                        videoMonitorInterval = null;
                    }

                    resetInactivityTimer();
                }

                break;
        }
    } else {
        console.warn("La configurazione non contiene playlist da riprodurre.");
        return;
    }

    currentKeyCode = e.keyCode;
    if (hasPlaylist2()) {
        pressedPlayersByKey[e.keyCode] =
            isPlayer1Key(e.keyCode)
                ? PLAYER1
                : PLAYER2;
    } else {
        pressedPlayersByKey[e.keyCode] = PLAYER1;
    }
}


function handleKeyUp(e) {
    e.preventDefault();

    if (
        e.keyCode === KEYCODE.Enter ||
        e.keyCode === KEYCODE.Space ||
        e.keyCode === KEYCODE.ArrowLeft ||
        e.keyCode === KEYCODE.ArrowRight ||
        e.keyCode === KEYCODE.ArrowUp ||
        e.keyCode === KEYCODE.ArrowDown
    ) {

        const releasedPlayer = pressedPlayersByKey[e.keyCode];
        delete pressedPlayersByKey[e.keyCode];
        if (!releasedPlayer || releasedPlayer !== activePlayer) return;

        const currentActivePlayerConfig = releasedPlayer === PLAYER1
            ? CONFIG
            : { mode: CONFIG.mode2, seconds: CONFIG.seconds2 };

        if (
            tempTimerActive &&
            currentActivePlayerConfig.mode === CONFIGMODE.TEMP &&
            parseInt(currentActivePlayerConfig.seconds) > 0
        ) {
            return;
        }

        if (currentActivePlayerConfig.mode === CONFIGMODE.DIRETTA) {
            cancelActivationGuard();
            // Un tocco breve può finire prima dell'avvio differito: va annullato.
            if (deferredPlayerActivation && deferredPlayerActivation.player === releasedPlayer) {
                clearTimeout(deferredPlayerActivation.timeout);
                deferredPlayerActivation = null;
            }
            releasedPlayer.pauseVideo();
            showTouchChooser();
        }
    }
}


function handleCloseVideo() {
    cancelActivationGuard();
    releaseRemoteKey();
    if (window.Giroscopio) Giroscopio.fineAttivita();

    if (PLAYER1) {

        PLAYER1.pauseVideo();

        if (PLAYER1.isMuted && !PLAYER1.isMuted()) {
            PLAYER1.mute();
        }

        PLAYER1.destroy();
        PLAYER1 = null;
    }

    if (PLAYER2) {

        PLAYER2.pauseVideo();

        if (PLAYER2.isMuted && !PLAYER2.isMuted()) {
            PLAYER2.mute();
        }

        PLAYER2.destroy();
        PLAYER2 = null;
    }

    hideTempPauseScreen();
    hideTouchChooser();
    document.querySelector(selector.touchLayer).style.display = "none";
    touchPointer = null;
    randomRounds.clear();

    activePlayer = null;
    videoMemory = [];
    pressedPlayersByKey = Object.create(null);

    if (deferredPlayerActivation && deferredPlayerActivation.timeout) {
        clearTimeout(deferredPlayerActivation.timeout);
        deferredPlayerActivation = null;
    }

    document.querySelector(selector.divConfigs).style.display = "block";
    document.querySelector(selector.divVideo).style.display = "none";
    document.querySelector(selector.closeVideo).style.display = "none";
    document.querySelector(selector.divVideo).classList.add('blue-background');

    if (videoMonitorInterval) {
        clearInterval(videoMonitorInterval);
        videoMonitorInterval = null;
    }

    resetInactivityTimer();
    clearAllTempTimeouts();
    tempTimerActive = false;
}


// ---- Esporta / Importa ----
// Il file esportato contiene tutto quello che serve per ritrovare l'app uguale su un altro
// dispositivo o indirizzo: configurazioni, impostazioni del giroscopio e file audio locali.
// L'importazione accetta anche i file vecchi (solo l'elenco delle configurazioni).
const PREFISSO_GIRO = "playerct-giro-";

function blobInDataUrl(blob) {
    return new Promise(function(resolve, reject) {
        const r = new FileReader();
        r.onload = function() { resolve(r.result); };
        r.onerror = function() { reject(r.error); };
        r.readAsDataURL(blob);
    });
}

function dataUrlInBlob(dataUrl) {
    const virgola = dataUrl.indexOf(",");
    const testa = dataUrl.slice(0, virgola);
    const tipo = (testa.match(/^data:([^;]*)/) || [])[1] || "";
    const bin = atob(dataUrl.slice(virgola + 1));
    const byte = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) byte[i] = bin.charCodeAt(i);
    return new Blob([byte], { type: tipo });
}

// Completa i campi mancanti delle configurazioni create con versioni precedenti.
function normalizzaConfig(item) {
    item.mode2 = item.mode2 || null;
    item.ybcode2 = item.ybcode2 || null;
    item.start2 = item.start2 || 0;
    item.seconds2 = item.seconds2 || 0;
    item.enableInactivityAudio = item.hasOwnProperty("enableInactivityAudio") ? item.enableInactivityAudio : false;
    item.inactivityTime = item.hasOwnProperty("inactivityTime") ? item.inactivityTime : 10;
    item.enableInactivityAudio2 = item.hasOwnProperty("enableInactivityAudio2") ? item.enableInactivityAudio2 : false;
    item.inactivityTime2 = item.hasOwnProperty("inactivityTime2") ? item.inactivityTime2 : 10;
    item.motionEnabled = item.motionEnabled === true;
    item.touchMode = item.touchMode === true;
    item.touchRound = item.touchRound === "tap" ? "tap" : "round";
    item.touchRound2 = item.touchRound2 === "tap" ? "tap" : "round";
    return item;
}

// Impronta di una configurazione (chiavi in ordine) per riconoscere i doppioni.
function improntaConfig(item) {
    const ordina = function(v) {
        if (Array.isArray(v)) return v.map(ordina);
        if (v && typeof v === "object") {
            const o = {};
            Object.keys(v).sort().forEach(function(k) { o[k] = ordina(v[k]); });
            return o;
        }
        return v;
    };
    return JSON.stringify(ordina(normalizzaConfig(JSON.parse(JSON.stringify(item)))));
}

async function handleExportConfig() {
    const configs = getConfigurations();

    const giroscopio = {};
    for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf(PREFISSO_GIRO) === 0) giroscopio[k] = localStorage.getItem(k);
    }

    let audio = [];
    let audioMancanti = 0;
    try {
        const ids = Array.from(AudioStore.referencedIds(configs));
        const tracce = ids.length ? await AudioStore.getTracks(ids) : [];
        audioMancanti = ids.length - tracce.length;
        audio = await Promise.all(tracce.map(async function(t) {
            return { id: t.id, name: t.name, type: t.type, createdAt: t.createdAt, data: await blobInDataUrl(t.blob) };
        }));
    } catch (err) {
        console.warn("File audio non esportati:", err);
    }

    const copia = {
        formato: "playerct-backup",
        versione: 1,
        esportatoIl: new Date().toISOString(),
        configurazioni: configs,
        giroscopio: giroscopio,
        audio: audio
    };

    const url = URL.createObjectURL(
        new Blob([JSON.stringify(copia)], { type: "application/json" })
    );
    const element = document.createElement("a");
    element.href = url;
    element.download = "ConfigsPlayerCT.json";
    element.style.display = "none";
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    setTimeout(function() { URL.revokeObjectURL(url); }, 60000);

    let msg = "Esportazione completata.\nConfigurazioni: " + configs.length;
    if (audio.length) msg += "\nFile audio: " + audio.length;
    if (Object.keys(giroscopio).length) msg += "\nImpostazioni del giroscopio: sì";
    if (audioMancanti > 0) msg += ".\n\nAttenzione: " + audioMancanti + " file audio non sono su questo dispositivo e non sono nel file.";
    alert(msg);
}


async function handleImportConfig(event) {
    const input = event.target;
    const file = input.files.item(0);
    if (!file) return;

    let dati;
    try {
        dati = JSON.parse(await file.text());
    } catch (err) {
        dati = null;
    }
    input.value = ""; // così si può reimportare lo stesso file

    const arr = Array.isArray(dati)
        ? dati
        : (dati && Array.isArray(dati.configurazioni) ? dati.configurazioni : null);

    if (!arr) {
        alert("Contenuto del file non valido");
        return;
    }

    // 1) file audio (prima delle configurazioni, che li richiamano per id)
    let audioOk = 0;
    let audioErr = 0;
    const audio = (dati && Array.isArray(dati.audio)) ? dati.audio : [];
    for (const t of audio) {
        if (!t || !t.id || typeof t.data !== "string") continue;
        try {
            const gia = await AudioStore.getTracks([t.id]);
            if (!gia.length) {
                await AudioStore.putTrack({
                    id: t.id,
                    name: t.name || "audio",
                    type: t.type || "",
                    createdAt: t.createdAt || Date.now(),
                    blob: dataUrlInBlob(t.data)
                });
            }
            audioOk++;
        } catch (err) {
            console.warn("File audio non importato:", t.name, err);
            audioErr++;
        }
    }

    // 2) impostazioni del giroscopio
    let giroOk = false;
    const giro = (dati && dati.giroscopio && typeof dati.giroscopio === "object") ? dati.giroscopio : {};
    Object.keys(giro).forEach(function(k) {
        if (k.indexOf(PREFISSO_GIRO) === 0 && typeof giro[k] === "string") {
            localStorage.setItem(k, giro[k]);
            giroOk = true;
        }
    });

    // 3) configurazioni, saltando quelle già presenti
    const lc = getConfigurations();
    const presenti = new Set(lc.filter(Boolean).map(improntaConfig));
    let nuove = 0;
    let doppie = 0;

    arr.forEach(function(item) {
        if (!item || typeof item !== "object") return;
        normalizzaConfig(item);
        const impronta = improntaConfig(item);
        if (presenti.has(impronta)) {
            doppie++;
            return;
        }
        presenti.add(impronta);
        lc.push(item);
        nuove++;
    });

    localStorage.setItem(LCName, JSON.stringify(lc));

    let msg = "Importazione completata.\nConfigurazioni nuove: " + nuove;
    if (doppie) msg += "\nGià presenti, non duplicate: " + doppie;
    if (audioOk) msg += "\nFile audio: " + audioOk;
    if (giroOk) msg += "\nImpostazioni del giroscopio ripristinate";
    if (audioErr) msg += "\n\nAttenzione: " + audioErr + " file audio non sono stati importati.";
    alert(msg);

    htmlConfigList(lc);
    if (lc.length) {
        document.querySelector(selector.alertConfig).style.display = "none";
        document.querySelector(selector.titleConfig).style.display = "";
        document.querySelector(selector.exportConfig).style.display = "inline";
    }
}


function addPlayer(
    playerSelector,
    ybcode,
    startIndex,
    onReadyCallback,
    onStateChangeCallback
) {

    if (!ybcode) {

        console.warn(
            `Tentativo di caricare un player senza un ybcode valido per ${playerSelector}. Questo player non sarà inizializzato.`
        );

        if (playerSelector === selector.player1) {
            PLAYER1 = null;
        }

        if (playerSelector === selector.player2) {
            PLAYER2 = null;
        }

        return;
    }

    // Playlist personalizzata: video YouTube + file audio con inizio/fine
    if (ybcode.mixed) {
        const mixedContainer = document.querySelector(playerSelector);
        const mixedPlayer = new MixedPlayer(mixedContainer, ybcode.mixed, {
            onReady: onReadyCallback,
            onStateChange: onStateChangeCallback
        });

        if (playerSelector === selector.player1) {
            PLAYER1 = mixedPlayer;
        } else if (playerSelector === selector.player2) {
            PLAYER2 = mixedPlayer;
        }

        return;
    }

    // Playlist di file audio locali
    if (Array.isArray(ybcode)) {
        const localContainer = document.querySelector(playerSelector);
        const localPlayer = new LocalAudioPlayer(localContainer, ybcode, {
            onReady: onReadyCallback,
            onStateChange: onStateChangeCallback
        });

        if (playerSelector === selector.player1) {
            PLAYER1 = localPlayer;
        } else if (playerSelector === selector.player2) {
            PLAYER2 = localPlayer;
        }

        return;
    }

    const options = {
        host: "https://www.youtube-nocookie.com",

        playerVars: {
            autoplay: 0,
            cc_load_policy: 0,
            controls: 0,
            disablekb: 1,
            fs: 1,
            playinfo: 0,
            rel: 0,
            iv_load_policy: 3,
            listType: "playlist",
            list: ybcode,
            mute: 1,
            loop: 1
        },

        events: {
            'onReady': onReadyCallback,
            'onStateChange': onStateChangeCallback
        }
    };

    // Per abilitare il loop delle playlist,
    // 'playlist' deve essere impostato anche tra i playerVars

    options.playerVars.playlist = ybcode;

    var container = document.querySelector(playerSelector);

    if (container) {

        if (playerSelector === selector.player1) {

            PLAYER1 = new YT.Player(container, options);

        } else if (playerSelector === selector.player2) {

            PLAYER2 = new YT.Player(container, options);
        }

    } else {

        console.error(
            "Errore: Contenitore del player non trovato:",
            playerSelector
        );
    }
}


// Funzioni di callback specifiche per PLAYER1

function onPlayer1Ready(event) {

    if (CONFIG.mode === CONFIGMODE.RANDOM) {

        event.target.setShuffle(true);

        console.log(
            "DEBUG: Player1 settato su shuffle in onReady."
        );

    } else {

        event.target.setShuffle(false);

        console.log(
            "DEBUG: Player1 settato su non shuffle in onReady."
        );
    }

    const playlistLength =
        event.target.getPlaylist()
            ? event.target.getPlaylist().length
            : 0;

    // Se è attivo il mix (Ordine Casuale)
    // ignora CONFIG.start e prepara l'ordine mischiato

    if (CONFIG.mix && playlistLength > 0) {

        prepareShuffleForPlayer(1, event.target);

        console.log(
            "DEBUG: Player1 pronto con ordine mischiato."
        );

    } else if (CONFIG.start > 0 && playlistLength >= CONFIG.start) {

        event.target.playVideoAt(CONFIG.start - 1);

        console.log(
            `DEBUG: Player1 impostato per iniziare al video ${CONFIG.start} (indice ${CONFIG.start - 1}).`
        );

    } else {

        console.log(
            "DEBUG: Player1 inizia dal primo video (indice 0) o playlist vuota/indice non valido."
        );

        event.target.playVideoAt(0);
    }

    event.target.stopVideo();
    event.target.mute();
    motionPlayerReady = true;
}


function onPlayer1StateChange(event) {

    const isPlayerActive = (activePlayer === PLAYER1);

    const isAudioEnabled =
        (CONFIG.enableInactivityAudio === true);

    const isPausedBufferedEnded =
        (
            event.data === PLAYER_STATE.PAUSED ||
            event.data === PLAYER_STATE.BUFFERING ||
            event.data === PLAYER_STATE.ENDED
        );

    // Condizioni per monitoraggio video
    // (TEMP con seconds = 0, oppure Random con touchscreen)

    const relevantForVideoMonitoring =
        isPlayerActive &&
        ((CONFIG.mode === CONFIGMODE.TEMP &&
        parseInt(CONFIG.seconds) === 0) ||
        isTouchRandom(PLAYER1));

    if (event.data === PLAYER_STATE.ENDED) {
        handleTrackEnded(PLAYER1, CONFIG.mode, CONFIG.seconds);
    }

    if (event.data === PLAYER_STATE.PLAYING) {

        resetInactivityTimer();
        if (isPlayerActive) noteRandomTrack(PLAYER1);

        if (
            relevantForVideoMonitoring &&
            !videoMonitorInterval
        ) {

            videoMonitorInterval =
                setInterval(monitorVideoTime, MONITOR_INTERVAL_MS);

        } else if (
            !relevantForVideoMonitoring &&
            videoMonitorInterval
        ) {

            clearInterval(videoMonitorInterval);
            videoMonitorInterval = null;
        }

    } else if (isPausedBufferedEnded) {

        if (isAudioEnabled) {
            startInactivityTimer();

        } else if (!isAudioEnabled) {

            console.log(
                "DEBUG: enableInactivityAudio è false per Player1. Non avvio timer di inattività."
            );
        }

        if (videoMonitorInterval) {
            clearInterval(videoMonitorInterval);
            videoMonitorInterval = null;
        }

    } else {

        if (videoMonitorInterval) {
            clearInterval(videoMonitorInterval);
            videoMonitorInterval = null;
        }

        resetInactivityTimer();
    }
}


// Funzioni di callback specifiche per PLAYER2

function onPlayer2Ready(event) {

    if (CONFIG.mode2 === CONFIGMODE.RANDOM) {

        event.target.setShuffle(true);

        console.log(
            "DEBUG: Player2 settato su shuffle in onReady."
        );

    } else {

        event.target.setShuffle(false);

        console.log(
            "DEBUG: Player2 settato su non shuffle in onReady."
        );
    }

    const playlistLength =
        event.target.getPlaylist()
            ? event.target.getPlaylist().length
            : 0;

    if (CONFIG.mix2 && playlistLength > 0) {

        prepareShuffleForPlayer(2, event.target);

        console.log(
            "DEBUG: Player2 pronto con ordine mischiato."
        );

    } else if (
        CONFIG.start2 > 0 &&
        playlistLength >= CONFIG.start2
    ) {

        event.target.playVideoAt(CONFIG.start2 - 1);

        console.log(
            `DEBUG: Player2 impostato per iniziare al video ${CONFIG.start2} (indice ${CONFIG.start2 - 1}).`
        );

    } else {

        console.log(
            "DEBUG: Player2 inizia dal primo video (indice 0) o playlist vuota/indice non valido."
        );

        event.target.playVideoAt(0);
    }

    event.target.stopVideo();
    event.target.mute();
}


function onPlayer2StateChange(event) {

    const isPlayerActive = (activePlayer === PLAYER2);

    const isAudioEnabled =
        (CONFIG.enableInactivityAudio2 === true);

    const isPausedBufferedEnded =
        (
            event.data === PLAYER_STATE.PAUSED ||
            event.data === PLAYER_STATE.BUFFERING ||
            event.data === PLAYER_STATE.ENDED
        );

    // Condizioni per monitoraggio video
    // (TEMP con seconds = 0, oppure Random con touchscreen)

    const relevantForVideoMonitoring =
        isPlayerActive &&
        ((CONFIG.mode2 === CONFIGMODE.TEMP &&
        parseInt(CONFIG.seconds2) === 0) ||
        isTouchRandom(PLAYER2));

    if (event.data === PLAYER_STATE.ENDED) {
        handleTrackEnded(PLAYER2, CONFIG.mode2, CONFIG.seconds2);
    }

    if (event.data === PLAYER_STATE.PLAYING) {

        resetInactivityTimer();
        if (isPlayerActive) noteRandomTrack(PLAYER2);

        if (
            relevantForVideoMonitoring &&
            !videoMonitorInterval
        ) {

            videoMonitorInterval =
                setInterval(monitorVideoTime, MONITOR_INTERVAL_MS);

        } else if (
            !relevantForVideoMonitoring &&
            videoMonitorInterval
        ) {

            clearInterval(videoMonitorInterval);
            videoMonitorInterval = null;
        }

    } else if (isPausedBufferedEnded) {

        if (isAudioEnabled) {
            startInactivityTimer();

        } else if (!isAudioEnabled) {

            console.log(
                "DEBUG: enableInactivityAudio2 è false per Player2. Non avvio timer di inattività."
            );
        }

        if (videoMonitorInterval) {
            clearInterval(videoMonitorInterval);
            videoMonitorInterval = null;
        }

    } else {

        if (videoMonitorInterval) {
            clearInterval(videoMonitorInterval);
            videoMonitorInterval = null;
        }

        resetInactivityTimer();
    }
}


// Fine naturale di un brano (stato ENDED) del player attivo.
// Con file locali scatta esattamente alla fine del file; con YouTube è un
// rinforzo nel caso il monitor non abbia fermato il video prima.
// Ritorna true se la riproduzione è stata fermata.
function handleTrackEnded(player, mode, seconds) {
    if (!player || activePlayer !== player) return false;
    cancelActivationGuard();

    if (mode === CONFIGMODE.TEMP && parseInt(seconds) === 0) {
        player.holdNext = true; // il player locale prepara il brano successivo senza avviarlo
        player.pauseVideo();
        showTouchChooser();
        return true;
    }

    if (isTouchRandom(player) && isRandomRoundComplete(player)) {
        player.holdNext = true;
        finishRandomRound(player);
        return true;
    }

    return false;
}


function monitorVideoTime() {

    if (!activePlayer || !CONFIG) {

        if (videoMonitorInterval) {
            clearInterval(videoMonitorInterval);
            videoMonitorInterval = null;
        }

        return;
    }

    const currentSeconds =
        activePlayer === PLAYER1
            ? CONFIG.seconds
            : CONFIG.seconds2;

    const currentMode =
        activePlayer === PLAYER1
            ? CONFIG.mode
            : CONFIG.mode2;

    // Attiva solo con TEMP e secondi = 0, oppure Random con touchscreen
    // (in quel caso si ferma solo alla fine dell'ultimo brano del giro)

    const isTempZero =
        currentMode === CONFIGMODE.TEMP &&
        parseInt(currentSeconds) === 0;
    const isRandomRound = isTouchRandom(activePlayer);

    // File locali: si fermano esattamente alla fine tramite handleTrackEnded.
    if (activePlayer instanceof LocalAudioPlayer || activePlayer instanceof MixedPlayer) {
        return;
    }

    if (!isTempZero && !isRandomRound) {

        if (videoMonitorInterval) {
            clearInterval(videoMonitorInterval);
            videoMonitorInterval = null;
        }

        return;
    }

    if (
        activePlayer.getPlayerState() ===
        PLAYER_STATE.PLAYING
    ) {

        const currentTime =
            activePlayer.getCurrentTime();

        const duration =
            activePlayer.getDuration();

        const timeLeft =
            duration - currentTime;

        const threshold = YT_END_THRESHOLD;

        if (
            duration > 0 &&
            timeLeft <= threshold &&
            timeLeft > 0
        ) {

            if (isRandomRound) {
                if (!isRandomRoundComplete(activePlayer)) return;
                finishRandomRound(activePlayer);
            } else {
                activePlayer.pauseVideo();
                showTouchChooser();
            }

            // Lo stato di pausa attiverà onPlayerStateChange
            // che gestirà l'audio di inattività

            clearInterval(videoMonitorInterval);
            videoMonitorInterval = null;
        }

    } else {

        // Se il player non è in PLAY,
        // ferma il monitoraggio

        if (videoMonitorInterval) {
            clearInterval(videoMonitorInterval);
            videoMonitorInterval = null;
        }
    }
}


function bindConfigSelected() {

    document.querySelectorAll(
        "[" + selector.configItemAttribute + "]"
    ).forEach(function(conf) {

        conf.addEventListener(
            "click",
            handleSelectConfig
        );
    });
}


function bindConfigEdited() {

    document.querySelectorAll(
        "[" + selector.editItemAttribute + "]"
    ).forEach(function(conf) {

        conf.addEventListener(
            "click",
            handleEditConfig
        );
    });
}


function bindConfigRemoved() {

    document.querySelectorAll(
        "[" + selector.removeItemAttribute + "]"
    ).forEach(function(conf) {

        conf.addEventListener(
            "click",
            handleRemoveConfig
        );
    });
}


function getConfigurations() {

    var lc =
        JSON.parse(
            localStorage.getItem(LCName)
        );

    return lc || [];
}


function htmlConfigList(configs) {

    const list = document.querySelector(selector.configList);
    list.replaceChildren();

    configs.forEach(function(conf, ii) {

        if (!conf) return; // voce vuota/corrotta: la salto invece di bloccare tutta la lista

        const li = document.createElement("li");

        const link = document.createElement("a");
        link.href = "#";
        link.setAttribute(selector.configItemAttribute, ii);
        link.textContent = conf.name || "(senza nome)";
        // etichetta: con o senza giroscopio
        const usaGiro = conf.motionEnabled === true || conf.externalSensor === "giroscopio";
        const etichetta = document.createElement("span");
        etichetta.className = "pct-etichetta" + (usaGiro ? " giro" : "");
        etichetta.textContent = usaGiro ? "Giroscopio" : "Senza giroscopio";
        link.appendChild(etichetta);
        li.appendChild(link);
        li.appendChild(document.createTextNode(" "));

        const btn = document.createElement("a");
        btn.className = "btn";
        [
            ["asset/img/edit-btn.svg", selector.editItemAttribute],
            ["asset/img/remove-btn.svg", selector.removeItemAttribute]
        ].forEach(function([src, attr]) {
            const img = document.createElement("img");
            img.src = src;
            img.className = "crud-btn";
            img.setAttribute(attr, ii);
            btn.appendChild(img);
            btn.appendChild(document.createTextNode(" "));
        });
        li.appendChild(btn);

        list.appendChild(li);
    });

    bindConfigSelected();
    bindConfigEdited();
    bindConfigRemoved();
}


function loadIframeScript() {

    const tag =
        document.createElement("script");

    tag.src =
        "https://www.youtube.com/iframe_api";

    const firstScriptTag =
        document.getElementsByTagName("script")[0];

    firstScriptTag.parentNode.insertBefore(
        tag,
        firstScriptTag
    );
}


window.onYouTubeIframeAPIReady = function() {

    console.log(
        "YouTube IFrame API è pronta!"
    );

    // L'inizializzazione di reminderAudio
    // è stata spostata in init()
};


const registerServiceWorker = async () => {

    if ("serviceWorker" in navigator) {

        try {

            const registration =
                await navigator.serviceWorker.register(
                    "service-worker.js",
                    {
                        scope: "./",
                    }
                );

            // Richiedi immediatamente un aggiornamento
            // della registrazione per prendere la nuova versione

            try {

                registration.update();

            } catch (e) {

                console.warn(
                    'Impossibile richiedere update al service worker:',
                    e
                );
            }

            if (registration.waiting) {

                console.log(
                    'Service worker in stato waiting (pronto per l\'attivazione).'
                );
            }

            registration.onupdatefound = function() {

                console.log(
                    'Aggiornamento service worker trovato.'
                );
            };

            if (registration.installing) {

                console.log(
                    "Service worker installing"
                );

            } else if (registration.waiting) {

                console.log(
                    "Service worker installed"
                );

            } else if (registration.active) {

                console.log(
                    "Service worker active"
                );
            }

        } catch (error) {

            console.error(
                `Registration failed with ${error}`
            );
        }
    }
};


function init() {

    var lc =
        JSON.parse(
            localStorage.getItem(LCName)
        );

    var configs =
        getConfigurations();

    htmlConfigList(configs);

    if (!configs.length) {

        document.querySelector(
            selector.alertConfig
        ).style.display = "inline";

        document.querySelector(
            selector.titleConfig
        ).style.display = "none";
    }

    document.querySelector(
        selector.btnStart
    ).addEventListener(
        "click",
        handleStart
    );

    document.querySelector(
        selector.closeVideo
    ).addEventListener(
        "click",
        handleCloseVideo
    );

    document.querySelector(
        selector.exportConfig
    ).style.display =
        lc !== null && lc.length > 0
            ? "inline"
            : "none";

    document.querySelector(
        selector.exportConfig
    ).addEventListener(
        "click",
        handleExportConfig
    );

    document.querySelector(
        selector.importConfig
    ).addEventListener(
        "change",
        handleImportConfig
    );

    document.body.onkeydown = handleKeyDown;
    document.body.onkeyup = handleKeyUp;
    initTouchControls();

    window.addEventListener(
        "keydown",
        function(event) {

            if (
                event.keyCode === KEYCODE.ArrowLeft ||
                event.keyCode === KEYCODE.ArrowRight ||
                event.keyCode === KEYCODE.ArrowUp ||
                event.keyCode === KEYCODE.ArrowDown
            ) {
                event.preventDefault();
            }

        },
        {
            passive: false
        }
    );

    loadIframeScript();

    // Inizializza l'elemento audio qui
    // per assicurarti che sia pronto al caricamento della pagina

    reminderAudio =
        document.getElementById("reminder-audio");

    if (!reminderAudio) {

        console.error(
            "Errore: Elemento audio #reminder-audio non trovato nel DOM."
        );
    }

    registerServiceWorker();
}


window.addEventListener(
    "load",
    init
);
