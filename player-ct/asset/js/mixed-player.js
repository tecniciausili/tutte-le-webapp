// Player per playlist personalizzate: video YouTube e file audio/video locali mescolati,
// ciascuno con un secondo di inizio e uno di fine facoltativi.
// Espone la stessa interfaccia di YT.Player / LocalAudioPlayer usata da index.js.
//
// items: [{ type: "yt", videoId, title, start, end }
//         { type: "local", name, blob, media?, start, end }]   (start/end in secondi, null = tutto;
//                                                               media: "video" per i file video)
// Richiede PLAYER_STATE (local-player.js).
class MixedPlayer {
    constructor(container, items, events) {
        this.container = container;
        this.items = items;
        this.events = events || {};
        this.index = 0;
        this.cur = items[0];
        this.shuffle = false;
        this.bag = null;
        this.state = PLAYER_STATE.UNSTARTED;
        this.muted = true;
        this.holdNext = false;   // impostato da index.js durante ENDED: fermarsi alla fine del brano
        this.cuedNext = false;   // il brano successivo è già pronto ma non avviato
        this.done = false;
        this.stopping = false;
        this.ignorePause = 0;
        this.errorStreak = 0;
        this.destroyed = false;
        this.objectUrl = null;
        this.watch = null;
        this.yt = null;
        this.ytReady = false;
        this.ytWantsPlay = false;
        this.wantPlay = false;   // l'utente vuole che stia suonando (usato per ripartire se YouTube resta fermo)
        this.playGuard = null;
        this.ytCued = false;     // il video YouTube corrente è solo "preparato" (cue), non ancora avviato
        this.readySent = false;

        container.classList.add("mixed-player");
        this.title = document.createElement("div");
        this.title.className = "local-player-title";
        this.ytHost = document.createElement("div");
        this.ytHost.className = "mixed-yt";
        this.ytInner = document.createElement("div");
        this.ytHost.appendChild(this.ytInner);
        // Un unico elemento <video> riproduce sia i file audio sia i file video locali:
        // è visibile solo quando l'elemento corrente ha effettivamente un'immagine.
        this.audio = document.createElement("video");
        this.audio.className = "mixed-video";
        this.audio.preload = "auto";
        this.audio.playsInline = true;
        this.audio.setAttribute("playsinline", "");
        this.audio.disablePictureInPicture = true;
        this.audio.style.display = "none";
        container.replaceChildren(this.title, this.ytHost, this.audio);

        this.audio.addEventListener("loadedmetadata", () => {
            // I file audio mostrano sempre il titolo (anche se contengono una copertina).
            if (this.isLocal()) this.showLocalVideo(this.isVideoFile(this.cur) && this.audio.videoWidth > 0);
            const start = this.startOf(this.cur);
            if (this.isLocal() && start > 0 && Math.abs(this.audio.currentTime - start) > 0.3) {
                this.audio.currentTime = start;
            }
        });
        this.audio.addEventListener("playing", () => {
            if (!this.isLocal()) return;
            this.errorStreak = 0;
            this.startWatch();
            this.emit(PLAYER_STATE.PLAYING);
        });
        this.audio.addEventListener("waiting", () => {
            if (this.isLocal()) this.emit(PLAYER_STATE.BUFFERING);
        });
        this.audio.addEventListener("pause", () => {
            this.stopWatch();
            if (this.ignorePause > 0) { this.ignorePause--; return; }
            if (this.audio.ended || !this.isLocal()) return;
            this.emit(this.stopping ? PLAYER_STATE.CUED : PLAYER_STATE.PAUSED);
            this.stopping = false;
        });
        this.audio.addEventListener("ended", () => {
            if (this.isLocal()) this.finish();
        });
        this.audio.addEventListener("error", () => {
            if (this.isLocal()) this.itemError();
        });

        this.cueIndex(0);

        if (items.some(function(it) { return it.type === "yt"; })) {
            this.initYoutube();
        } else {
            this.signalReady();
        }
    }

    // ---------- utilità ----------

    isLocal() { return !!this.cur && this.cur.type === "local"; }
    isVideoFile(item) {
        return !!item && item.type === "local" &&
            (item.media === "video" || /^video\//i.test((item.blob && item.blob.type) || ""));
    }

    // File locale: mostra il video oppure (file audio) il titolo su sfondo nero.
    showLocalVideo(visible) {
        this.audio.style.display = visible ? "block" : "none";
        this.title.style.display = visible ? "none" : "flex";
    }
    startOf(item) { return item && Number.isFinite(item.start) && item.start > 0 ? item.start : 0; }
    endOf(item) { return item && Number.isFinite(item.end) && item.end > 0 ? item.end : null; }

    emit(state) {
        this.state = state;
        if (this.events.onStateChange) this.events.onStateChange({ data: state, target: this });
    }

    signalReady() {
        if (this.readySent || this.destroyed) return;
        this.readySent = true;
        setTimeout(() => {
            if (!this.destroyed && this.events.onReady) this.events.onReady({ target: this });
        }, 0);
    }

    // ---------- fine di un elemento ----------

    startWatch() {
        this.stopWatch();
        if (!this.isLocal() || this.endOf(this.cur) === null) return;
        // Controllo ogni 40 ms: l'audio si ferma entro pochi centesimi di secondo dal tempo di fine.
        this.watch = setInterval(() => {
            const end = this.endOf(this.cur);
            if (this.isLocal() && end !== null && this.audio.currentTime >= end - 0.02) this.finish();
        }, 40);
    }

    stopWatch() {
        if (this.watch) { clearInterval(this.watch); this.watch = null; }
    }

    // Fine dell'elemento corrente (fine naturale o tempo di fine raggiunto).
    finish() {
        if (this.done || this.destroyed) return;
        this.done = true;
        this.wantPlay = false;
        this.stopWatch();
        if (this.isLocal() && !this.audio.paused) {
            this.ignorePause++;
            this.audio.pause();
        }
        this.holdNext = false;
        this.emit(PLAYER_STATE.ENDED); // index.js può impostare holdNext = true per fermarsi qui
        if (this.holdNext) {
            // Fermo esattamente a fine elemento: preparo il successivo senza avviarlo.
            this.holdNext = false;
            this.cueIndex(this.shuffle ? this.randomIndex() : this.index + 1);
            this.cuedNext = true;
        } else {
            this.nextVideo();
        }
    }

    itemError() {
        console.warn("Impossibile riprodurre l'elemento:", this.cur && (this.cur.name || this.cur.title || this.cur.videoId));
        this.errorStreak++;
        if (this.errorStreak >= this.items.length) return; // tutti in errore: mi fermo
        this.nextVideo();
    }

    // ---------- YouTube ----------

    initYoutube() {
        const create = () => {
            if (this.destroyed) return;
            this.yt = new YT.Player(this.ytInner, {
                host: "https://www.youtube-nocookie.com",
                playerVars: {
                    autoplay: 0, cc_load_policy: 0, controls: 0, disablekb: 1, fs: 1,
                    playinfo: 0, rel: 0, iv_load_policy: 3, mute: 1, playsinline: 1
                },
                events: {
                    onReady: () => {
                        this.ytReady = true;
                        if (this.muted) this.yt.mute(); else this.yt.unMute();
                        if (this.cur.type === "yt") {
                            this.cueYoutube();
                            if (this.ytWantsPlay) { this.ytWantsPlay = false; this.play(); }
                        }
                        this.signalReady();
                    },
                    onStateChange: (e) => this.onYoutubeState(e.data),
                    onError: () => { if (this.cur.type === "yt") this.itemError(); }
                }
            });
        };
        const wait = () => {
            if (this.destroyed) return;
            if (window.YT && typeof YT.Player === "function") create();
            else setTimeout(wait, 100);
        };
        wait();
    }

    onYoutubeState(data) {
        if (this.cur.type !== "yt" || this.destroyed) return;
        if (data === PLAYER_STATE.ENDED) { this.finish(); return; }
        // UNSTARTED e CUED sono solo conseguenza dei nostri "cue": non li inoltro
        // (resetterebbero il promemoria di inattività partito a fine brano).
        if (data === PLAYER_STATE.UNSTARTED || data === PLAYER_STATE.CUED) {
            // Se l'utente vuole la riproduzione ma YouTube si è fermato sul primo fotogramma
            // (comando di avvio perso o arrivato "troppo presto"), lo faccio ripartire subito.
            if (data === PLAYER_STATE.CUED && this.wantPlay && this.ytReady && !this.ytCued) {
                this.yt.playVideo();
                return;
            }
            this.state = data;
            return;
        }
        if (data === PLAYER_STATE.PLAYING) this.errorStreak = 0;
        this.emit(data);
    }

    youtubeArgs() {
        const args = { videoId: this.cur.videoId };
        if (this.startOf(this.cur) > 0) args.startSeconds = this.startOf(this.cur);
        if (this.endOf(this.cur) !== null) args.endSeconds = this.endOf(this.cur);
        return args;
    }

    // Prepara il video (fermo al primo fotogramma) senza avviarlo.
    cueYoutube() {
        if (!this.ytReady || this.cur.type !== "yt") return;
        this.yt.cueVideoById(this.youtubeArgs());
        this.ytCued = true;
    }

    // ---------- caricamento elementi ----------

    // willPlay = true quando subito dopo si avvia la riproduzione: in quel caso per YouTube non faccio
    // il "cue" (poi seguito da un "load" ravvicinato, che YouTube a volte ignora): lo carica play().
    cueIndex(i, willPlay) {
        const len = this.items.length;
        this.index = ((i % len) + len) % len;
        this.cuedNext = false;
        this.done = false;
        this.stopWatch();
        this.cur = this.items[this.index];

        if (this.cur.type === "local") {
            if (this.ytReady) this.yt.pauseVideo();
            this.ytWantsPlay = false;
            this.ytHost.style.visibility = "hidden";
            this.showLocalVideo(this.isVideoFile(this.cur));
            if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
            this.objectUrl = URL.createObjectURL(this.cur.blob);
            const start = this.startOf(this.cur);
            this.audio.src = this.objectUrl + (start > 0 ? "#t=" + start : "");
            this.title.textContent = this.cur.name;
        } else {
            if (!this.audio.paused) { this.ignorePause++; this.audio.pause(); }
            this.audio.style.display = "none";
            this.title.style.display = "none";
            this.ytHost.style.visibility = "visible";
            if (willPlay) this.ytCued = true; // lo carica e avvia play() con un solo comando
            else this.cueYoutube();
        }
    }

    play() {
        this.wantPlay = true;
        if (this.cur.type === "local") {
            this.cuedNext = false;
            this.audio.play().catch(err => {
                if (err.name !== "AbortError") console.warn("Riproduzione locale non avviata:", err);
            });
        } else {
            this.cuedNext = false;
            if (!this.ytReady) { this.ytWantsPlay = true; return; }
            if (this.ytCued) {
                // Video appena preparato: loadVideoById lo carica E lo avvia in un unico comando.
                // (cue + playVideo ravvicinati su YouTube a volte lasciano il video fermo al primo fotogramma.)
                this.ytCued = false;
                this.yt.loadVideoById(this.youtubeArgs());
            } else {
                this.yt.playVideo(); // riprende da pausa
            }
            this.armPlayGuard();
        }
    }

    // Rete di sicurezza: se dopo 1,5 s YouTube non sta riproducendo né caricando, ma l'utente
    // voleva la riproduzione, ripete il comando di avvio.
    armPlayGuard() {
        clearTimeout(this.playGuard);
        this.playGuard = setTimeout(() => {
            if (this.destroyed || !this.wantPlay || this.done || !this.ytReady || this.cur.type !== "yt") return;
            if (this.state !== PLAYER_STATE.PLAYING && this.state !== PLAYER_STATE.BUFFERING) {
                this.ytCued = false;
                this.yt.playVideo();
                this.armPlayGuard();
            }
        }, 1500);
    }

    randomIndex() {
        // Estrae da un "sacchetto" mischiato: ogni elemento esce una volta per ciclo.
        const len = this.items.length;
        if (len < 2) return this.index;
        if (!this.bag || !this.bag.length) {
            this.bag = [];
            for (let i = 0; i < len; i++) if (i !== this.index) this.bag.push(i);
            for (let i = this.bag.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
            }
        }
        return this.bag.pop();
    }

    // ---------- interfaccia stile YT.Player ----------

    playVideo() { this.play(); }

    pauseVideo() {
        this.wantPlay = false;
        clearTimeout(this.playGuard);
        if (this.cur.type === "local") this.audio.pause();
        else if (this.ytReady) this.yt.pauseVideo();
        else this.ytWantsPlay = false;
    }

    stopVideo() {
        this.wantPlay = false;
        clearTimeout(this.playGuard);
        this.done = false;
        this.ytWantsPlay = false;
        if (this.cur.type === "local") {
            if (!this.audio.paused) this.stopping = true;
            this.audio.pause();
            this.audio.currentTime = this.startOf(this.cur);
        } else {
            this.cueYoutube(); // riporta il video all'inizio del segmento, pronto per ripartire
        }
    }

    nextVideo() {
        if (this.cuedNext) { // l'elemento successivo è già pronto: lo avvio senza saltarlo
            this.cuedNext = false;
            this.play();
            return;
        }
        this.cueIndex(this.shuffle ? this.randomIndex() : this.index + 1, true);
        this.play();
    }

    playVideoAt(i) {
        this.cueIndex(i, true);
        this.play();
    }

    getPlaylist() { return this.items.map((_, i) => i); }
    getPlaylistIndex() { return this.index; }

    getCurrentTime() {
        const start = this.startOf(this.cur);
        const t = this.cur.type === "local"
            ? this.audio.currentTime
            : (this.ytReady ? this.yt.getCurrentTime() : 0);
        return Math.max(0, t - start);
    }

    getDuration() {
        const start = this.startOf(this.cur);
        let full;
        if (this.cur.type === "local") {
            full = isFinite(this.audio.duration) ? this.audio.duration : 0;
        } else {
            full = this.ytReady ? this.yt.getDuration() : 0;
        }
        const end = this.endOf(this.cur);
        return Math.max(0, (end !== null && full ? Math.min(end, full) : (end !== null ? end : full)) - start);
    }

    getPlayerState() { return this.state; }
    setShuffle(value) { this.shuffle = !!value; this.bag = null; }

    mute() {
        this.muted = true;
        this.audio.muted = true;
        if (this.ytReady) this.yt.mute();
    }

    unMute() {
        this.muted = false;
        this.audio.muted = false;
        if (this.ytReady) this.yt.unMute();
    }

    isMuted() { return this.muted; }

    destroy() {
        this.destroyed = true;
        clearTimeout(this.playGuard);
        this.events = {};
        this.stopWatch();
        this.audio.pause();
        this.audio.removeAttribute("src");
        this.audio.load();
        if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
        this.objectUrl = null;
        if (this.yt && this.yt.destroy) {
            try { this.yt.destroy(); } catch (e) { /* già distrutto */ }
        }
        this.yt = null;
        this.container.replaceChildren();
        this.container.classList.remove("mixed-player");
    }
}
