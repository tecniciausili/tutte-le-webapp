// Stessi valori di YT.PlayerState, così index.js funziona anche se l'API YouTube non è caricata.
const PLAYER_STATE = {
    UNSTARTED: -1,
    ENDED: 0,
    PLAYING: 1,
    PAUSED: 2,
    BUFFERING: 3,
    CUED: 5
};

// Player per file audio locali con la stessa interfaccia di YT.Player usata da index.js.
class LocalAudioPlayer {
    constructor(container, tracks, events) {
        this.container = container;
        this.tracks = tracks;
        this.events = events || {};
        this.index = 0;
        this.shuffle = false;
        this.state = PLAYER_STATE.UNSTARTED;
        this.objectUrl = null;
        this.stopping = false;
        this.holdNext = false;
        this.cuedNext = false;

        this.title = document.createElement("div");
        this.title.className = "local-player-title";
        container.classList.add("local-player");
        container.replaceChildren(this.title);

        this.audio = new Audio();
        this.audio.preload = "auto";
        this.audio.addEventListener("playing", () => this.emit(PLAYER_STATE.PLAYING));
        this.audio.addEventListener("waiting", () => this.emit(PLAYER_STATE.BUFFERING));
        this.audio.addEventListener("pause", () => {
            if (this.audio.ended) return;
            this.emit(this.stopping ? PLAYER_STATE.CUED : PLAYER_STATE.PAUSED);
            this.stopping = false;
        });
        this.audio.addEventListener("ended", () => {
            this.holdNext = false;
            this.emit(PLAYER_STATE.ENDED); // index.js può impostare holdNext = true per fermarsi qui
            if (this.holdNext) {
                // Fermo esattamente a fine brano: preparo il successivo senza avviarlo.
                this.holdNext = false;
                this.load(this.shuffle ? this.randomIndex() : this.index + 1);
                this.cuedNext = true;
            } else {
                this.nextVideo();
            }
        });
        this.audio.addEventListener("error", () => {
            console.warn("Impossibile riprodurre il file locale:", this.tracks[this.index].name);
        });

        this.load(0);
        setTimeout(() => {
            if (this.events.onReady) this.events.onReady({ target: this });
        }, 0);
    }

    emit(state) {
        this.state = state;
        if (this.events.onStateChange) this.events.onStateChange({ data: state, target: this });
    }

    load(i) {
        this.cuedNext = false;
        const len = this.tracks.length;
        this.index = ((i % len) + len) % len;
        if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
        const track = this.tracks[this.index];
        this.objectUrl = URL.createObjectURL(track.blob);
        this.audio.src = this.objectUrl;
        this.title.textContent = track.name;
    }

    play() {
        this.cuedNext = false;
        this.audio.play().catch(err => {
            if (err.name !== "AbortError") console.warn("Riproduzione locale non avviata:", err);
        });
    }

    randomIndex() {
        // Estrae da un "sacchetto" mischiato: ogni brano esce una volta per ciclo.
        const len = this.tracks.length;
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

    playVideo() { this.play(); }
    pauseVideo() { this.audio.pause(); }

    stopVideo() {
        if (!this.audio.paused) this.stopping = true;
        this.audio.pause();
        this.audio.currentTime = 0;
    }

    nextVideo() {
        if (this.cuedNext) { // il brano successivo è già pronto: lo avvio senza saltarlo
            this.cuedNext = false;
            this.play();
            return;
        }
        this.load(this.shuffle ? this.randomIndex() : this.index + 1);
        this.play();
    }

    playVideoAt(i) {
        this.load(i);
        this.play();
    }

    getPlaylist() { return this.tracks.map(t => t.id); }
    getPlaylistIndex() { return this.index; }
    getCurrentTime() { return this.audio.currentTime; }

    getDuration() {
        const d = this.audio.duration;
        return isFinite(d) ? d : 0;
    }

    getPlayerState() { return this.state; }
    setShuffle(value) { this.shuffle = !!value; this.bag = null; }
    mute() { this.audio.muted = true; }
    unMute() { this.audio.muted = false; }
    isMuted() { return this.audio.muted; }

    destroy() {
        this.events = {};
        this.audio.pause();
        this.audio.removeAttribute("src");
        this.audio.load();
        if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
        this.objectUrl = null;
        this.container.replaceChildren();
        this.container.classList.remove("local-player");
    }
}
