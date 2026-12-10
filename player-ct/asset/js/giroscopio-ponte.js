// Collegamento tra il player e la pagina del giroscopio (9/12/2026).
// Con «Giroscopio» nella configurazione, AVVIA ATTIVITÀ apre prima giroscopio.html?attivita=1
// in un riquadro a tutto schermo: lì si collega il sensore, si azzera sulla posizione abituale
// dell'utente e si sceglie la tolleranza. «AVVIA IL RINFORZO» fa partire il player; il riquadro
// resta aperto (nascosto) per tutta l'attività, così il collegamento Bluetooth non si perde,
// e a ogni momento dice se la testa è fuori dalla tolleranza:
//   fuori  -> come premere Invio (il player fa partire il rinforzo secondo la modalità),
//   dentro -> come rilasciare Invio (in modalità Diretta il player va in pausa).
// Usa remoteKeyDown / releaseRemoteKey / handleStart / tempPauseScreenVisible di index.js.
var Giroscopio = (function () {
    var schermo = null, frame = null, spia = null, attesa = null, bussola = null;
    var giaPartito = false;  // il rinforzo è già partito almeno una volta in questa attività
    var stato = null, inAttivita = false, ultimoRipremi = 0;
    var avvio = false;      // true: AVVIA ATTIVITÀ premuto, si aspetta «AVVIA IL RINFORZO»

    function crea() {
        if (schermo) return;
        schermo = document.createElement("div");
        schermo.id = "giro-schermo";
        frame = document.createElement("iframe");
        frame.title = "Giroscopio";
        frame.setAttribute("allow", "bluetooth; serial");
        frame.src = "giroscopio.html?attivita=1";
        schermo.appendChild(frame);
        document.body.appendChild(schermo);
        spia = document.createElement("div");
        spia.id = "giro-spia";
        spia.hidden = true;
        document.body.appendChild(spia);
        // bussola piccola: quanto è lontana la testa dalla posizione solita (cerchio = tolleranza)
        bussola = document.createElement("div");
        bussola.id = "giro-bussola";
        bussola.hidden = true;
        var anelli = "";
        for (var g = 10; g <= 30; g += 10) anelli += '<circle r="' + (g * K).toFixed(1) + '" fill="none" stroke="#cfd8dc" stroke-width="1"/>';
        bussola.innerHTML =
            '<svg viewBox="-60 -60 120 120" class="giro-b-livella">' +
            '<circle r="57" fill="#f4f8fb" stroke="#90a4ae" stroke-width="1.5"/>' + anelli +
            '<path d="M-57,0H57M0,-57V57" stroke="#cfd8dc" stroke-width="1"/>' +
            '<circle class="b-zona" r="10" fill="rgba(224,138,0,.15)" stroke="#e08a00" stroke-width="2" stroke-dasharray="4 3"/>' +
            '<circle class="b-punto" r="7" fill="#e08a00" stroke="#fff" stroke-width="1.5"/></svg>' +
            '<svg viewBox="-60 -9 120 18" class="giro-b-giro">' +
            '<rect x="-56" y="-4" width="112" height="8" rx="4" fill="#f4f8fb" stroke="#90a4ae"/>' +
            '<rect class="b-gzona" y="-6" height="12" rx="3" fill="rgba(224,138,0,.15)" stroke="#e08a00" stroke-width="1.2" stroke-dasharray="3 2"/>' +
            '<circle class="b-gpunto" r="5" fill="#e08a00" stroke="#fff" stroke-width="1"/></svg>' +
            '<div class="giro-b-testo"></div>';
        document.body.appendChild(bussola);
        // scritta di attesa al centro del player (finché l'utente sta nella posizione solita)
        attesa = document.createElement("div");
        attesa.id = "giro-attesa";
        attesa.hidden = true;
        attesa.innerHTML = '<div class="giro-attesa-box"><div class="giro-attesa-icona">⏸</div>' +
            '<div class="giro-attesa-titolo"></div><div class="giro-attesa-testo"></div></div>';
        document.body.appendChild(attesa);
    }

    // avvioAttivita: true da AVVIA ATTIVITÀ; false dal pulsante Giroscopio (preparazione e prove)
    function mostra(avvioAttivita) {
        avvio = !!avvioAttivita;
        crea();
        inviaModo();
        document.querySelector(selector.divConfigs).style.display = "none";
        schermo.hidden = false;
        try { frame.focus(); } catch (e) { /* niente */ }
    }

    function inviaModo() {
        if (frame && frame.contentWindow) frame.contentWindow.postMessage({ a: "giroscopio", tipo: "modo", avvio: avvio }, location.origin);
    }

    function nascondi() {
        if (schermo) schermo.hidden = true;
    }

    // Applica l'ultimo stato del giroscopio al player (anche ogni 300 ms: così se il player
    // non era ancora pronto quando la testa è uscita, parte appena è pronto).
    function applica() {
        if (!inAttivita) return;
        var fuori = !!(stato && stato.fuori);
        if (fuori && !remoteKeyHeld) {
            remoteKeyDown();
        } else if (!fuori && remoteKeyHeld) {
            releaseRemoteKey();
        } else if (fuori && remoteKeyHeld && tempPauseScreenVisible && Date.now() - ultimoRipremi > 1000) {
            // Temporizzata: la pausa è scaduta ma la testa è ancora fuori -> si riparte
            ultimoRipremi = Date.now();
            releaseRemoteKey();
            remoteKeyDown();
        }
    }

    // scala della bussola: bordo = 30°
    var K = 52 / 30, GK = 52 / 60;
    function lim(v, m) { return Math.max(-m, Math.min(m, v)); }
    function aggiornaBussola() {
        if (!bussola) return;
        var s = stato || {};
        var vedi = inAttivita && !!s.dati;
        bussola.hidden = !vedi;
        if (!vedi) return;
        var col = s.fuori ? "#2e9d57" : "#e08a00";
        var x = (s.l || 0) * K, y = (s.a || 0) * K, r = Math.hypot(x, y);
        if (r > 50) { x *= 50 / r; y *= 50 / r; }
        var p = bussola.querySelector(".b-punto");
        p.setAttribute("cx", x.toFixed(1)); p.setAttribute("cy", y.toFixed(1)); p.setAttribute("fill", col);
        bussola.querySelector(".b-zona").setAttribute("r", Math.max(4, (s.m || 0) * K).toFixed(1));
        var giro = bussola.querySelector(".giro-b-giro");
        giro.style.display = s.cg ? "" : "none";
        if (s.cg) {
            var z = bussola.querySelector(".b-gzona");
            z.setAttribute("x", (-(s.m || 0) * GK).toFixed(1)); z.setAttribute("width", (2 * (s.m || 0) * GK).toFixed(1));
            var gp = bussola.querySelector(".b-gpunto");
            gp.setAttribute("cx", (lim(s.g || 0, 60) * GK).toFixed(1)); gp.setAttribute("fill", col);
        }
        bussola.querySelector(".giro-b-testo").textContent =
            (typeof s.d === "number" ? s.d.toFixed(0) + "°" : "–") + " su " + (s.m || "–") + "° di tolleranza";
        bussola.className = s.fuori ? "fuori" : "";
    }

    function aggiornaPronto() {
        var el = document.querySelector("#giro-pronto");
        if (el) el.hidden = !(stato && stato.collegato && stato.zero) || inAttivita;
    }

    // avviso se la configurazione scelta non usa il giroscopio
    function avvisoSenzaGiro() {
        var el = document.querySelector("#giro-senza");
        if (!el) return;
        var c = (typeof CONFIG !== "undefined") ? CONFIG : null;
        var senza = c && !(c.motionEnabled === true || c.externalSensor === "giroscopio");
        el.hidden = !senza;
        if (senza) el.innerHTML = '<i class="bi bi-exclamation-triangle-fill"></i> «' +
            String(c.name || "").replace(/[<>&]/g, "") + '» non usa il giroscopio: il player aspetta un tasto o un sensore esterno. ' +
            'Per usare il giroscopio modificala (matita) e in <b>USO CON SENSORE ESTERNO</b> scegli <b>Giroscopio</b>.';
    }
    document.addEventListener("click", function (e) {
        if (e.target.closest && e.target.closest("[configitem]")) {
            setTimeout(avvisoSenzaGiro, 0);
            var d = document.querySelector("#giro-dopo-salva");
            if (d && e.isTrusted) d.hidden = true;
        }
    });

    // appena salvata una configurazione: la scelgo e dico che cosa fare dopo
    function dopoSalvataggio() {
        var q = new URLSearchParams(location.search);
        if (!q.has("salvata")) return;
        history.replaceState(null, "", location.pathname);
        var link = document.querySelector('[configitem="' + parseInt(q.get("salvata"), 10) + '"]');
        if (!link) return;
        link.click();
        var c = (typeof CONFIG !== "undefined") ? CONFIG : null;
        var d = document.querySelector("#giro-dopo-salva");
        if (!c || !d || !(c.motionEnabled === true || c.externalSensor === "giroscopio")) return;
        d.innerHTML = '<i class="bi bi-check-circle-fill"></i> «' + String(c.name || "").replace(/[<>&]/g, "") +
            '» salvata e già scelta. Ora premi <b>AVVIA ATTIVITÀ</b>: prima si apre il giroscopio, dove colleghi il sensore, ' +
            'premi AZZERA con l\'utente nella sua posizione abituale e scegli la tolleranza; poi <b>AVVIA IL RINFORZO</b>.';
        d.hidden = false;
    }

    function aggiornaAttesa() {
        if (!attesa) return;
        var s = stato || {};
        if (s.fuori) giaPartito = true;
        var vedi = inAttivita && !s.fuori && !tempPauseScreenVisible;
        attesa.hidden = !vedi;
        if (!vedi) return;
        var titolo, testo;
        if (!s.collegato || !s.dati) {
            titolo = !s.collegato ? "Sensore scollegato" : "Il sensore non manda dati";
            testo = "Premi la X in alto a destra, poi «Giroscopio» per ricollegarlo e azzerare.";
            attesa.className = "errore";
        } else if (!giaPartito) {
            titolo = "In attesa";
            testo = "Il rinforzo parte quando l'utente si sposta dalla sua posizione solita.";
            attesa.className = "";
        } else {
            titolo = "In pausa";
            testo = "L'utente è tornato nella posizione solita: il rinforzo riparte quando si sposta di nuovo.";
            attesa.className = "pausa";
        }
        attesa.querySelector(".giro-attesa-titolo").textContent = titolo;
        attesa.querySelector(".giro-attesa-testo").textContent = testo;
    }

    function aggiornaSpia() {
        aggiornaAttesa();
        aggiornaBussola();
        aggiornaPronto();
        if (!spia) return;
        spia.hidden = !inAttivita;
        if (!inAttivita) return;
        var s = stato || {};
        var classe, testo;
        if (!s.collegato) { classe = "errore"; testo = "Sensore scollegato"; }
        else if (!s.dati) { classe = "errore"; testo = "Il sensore non manda dati"; }
        else if (s.fuori) { classe = "fuori"; testo = "Rinforzo"; }
        else { classe = "dentro"; testo = "Posizione abituale"; }
        if (s.dati && typeof s.d === "number") testo += " · " + s.d.toFixed(0) + "°";
        spia.className = classe;
        spia.textContent = testo;
        spia.title = "Giroscopio: tolleranza " + (s.m || "–") + "°";
    }

    window.addEventListener("message", function (ev) {
        if (ev.origin !== location.origin || !ev.data || ev.data.da !== "giroscopio") return;
        var m = ev.data;
        if (m.tipo === "stato") {
            stato = m;
            aggiornaSpia();
            applica();
        } else if (m.tipo === "pronta") {
            inviaModo();
        } else if (m.tipo === "avvia") {
            if (!avvio) return;
            avvio = false;
            nascondi();
            inAttivita = true;
            giaPartito = false;
            aggiornaSpia();
            handleStart();
        } else if (m.tipo === "indietro") {
            // il riquadro resta aperto (nascosto): il sensore resta collegato e lo zero valido
            avvio = false;
            nascondi();
            document.querySelector(selector.divConfigs).style.display = "block";
        }
    });

    setInterval(function () { applica(); aggiornaAttesa(); }, 300);

    // Pulsante «Giroscopio» della pagina iniziale e link da Configurazione (index.html#giroscopio)
    window.addEventListener("load", function () {
        var b = document.querySelector("#btn-giroscopio");
        if (b) b.addEventListener("click", function (e) { e.preventDefault(); mostra(false); });
        if (location.hash === "#giroscopio") {
            history.replaceState(null, "", location.pathname);
            mostra(false);
        }
        dopoSalvataggio();
    });

    return {
        mostra: mostra,
        // true quando la preparazione è fatta e il player può partire
        pronto: function () { return inAttivita; },
        // il player è stato chiuso: alla prossima attività si ripassa dal giroscopio
        // (il sensore resta collegato e lo zero resta valido)
        fineAttivita: function () {
            inAttivita = false;
            aggiornaSpia();
        }
    };
})();
