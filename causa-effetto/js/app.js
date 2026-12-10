// ==================== CAUSA EFFETTO - AVVIO E NAVIGAZIONE ====================
// App statica per Azure Static Web Apps, installabile come PWA su computer e iPad.
// Un dispositivo = un utente: i dati restano nel browser (vedi js/archivio.js).

// Stesso prefisso delle cache in service-worker.js
const PREFISSO_CACHE = 'causa_effetto_';
const CACHE_ARASAAC = `${PREFISSO_CACHE}arasaac`;

const APP_CONFIG = {
  nome: 'Causa Effetto',
  versione: '1.0.10',
};
window.APP_CONFIG = APP_CONFIG;

const App = (() => {
  let areaCorrente = null; // 'educatore' | 'utente' | null
  let richiestaInstallazione = null;

  function principale() {
    return document.getElementById('appMain');
  }

  function lasciaAreaCorrente() {
    if (areaCorrente === 'educatore') {
      Educatore.chiudi();
    } else if (areaCorrente === 'utente') {
      Utente.chiudi();
    }
    areaCorrente = null;
    document.body.classList.remove('educator-mode', 'user-mode-active');
  }

  function mostraEducatore() {
    lasciaAreaCorrente();
    areaCorrente = 'educatore';
    document.body.classList.add('educator-mode');
    Educatore.apri(principale());
    window.scrollTo(0, 0);
  }

  function mostraUtente() {
    lasciaAreaCorrente();
    areaCorrente = 'utente';
    document.body.classList.add('user-mode-active');
    Utente.apri(principale());
    window.scrollTo(0, 0);
  }

  function mostraBenvenuto() {
    lasciaAreaCorrente();
    principale().innerHTML = document.getElementById('modelloBenvenuto').innerHTML;
  }

  // ==================== MENU E FINESTRE ====================

  function alternaMenu(forza) {
    const menu = document.getElementById('sideMenu');
    const apri = typeof forza === 'boolean' ? forza : !menu.classList.contains('active');
    menu.classList.toggle('active', apri);
    document.getElementById('overlay').classList.toggle('active', apri);
  }

  function apriFinestra(id) {
    alternaMenu(false);
    document.getElementById(id)?.classList.add('active');
  }

  function chiudiFinestra(id) {
    document.getElementById(id)?.classList.remove('active');
  }

  async function mostraInformazioni() {
    apriFinestra('infoModal');
    document.getElementById('infoVersione').textContent = APP_CONFIG.versione;
    const box = document.getElementById('infoStorage');
    const info = await Archivio.storageInfo();
    if (info) {
      const mb = (n) => (n / (1024 * 1024)).toFixed(1);
      box.innerHTML = `<strong>Spazio dati:</strong> ${mb(info.usati)} MB usati su ${mb(info.disponibili)} MB disponibili`;
    } else {
      box.hidden = true;
    }
  }

  // ==================== ESPORTA / IMPORTA DATI ====================

  function dataPerNomeFile() {
    const d = new Date();
    const due = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;
  }

  async function esporta() {
    alternaMenu(false);
    try {
      const dati = await Archivio.esportaDati();
      const blob = new Blob([JSON.stringify(dati)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `causa-effetto-dati-${dataPerNomeFile()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      alert(`❌ Esportazione non riuscita: ${e.message}`);
    }
  }

  // Finestra della pagina al posto di alert/confirm: quelle del browser mostrano
  // l'indirizzo del sito e, su tablet, dopo una conferma la scelta del file non si apre.
  // Restituisce true se si preme il pulsante principale.
  function finestraPagina(titolo, testo, ok = 'OK', annulla = null) {
    if (!document.getElementById('impDlgStile')) {
      const st = document.createElement('style');
      st.id = 'impDlgStile';
      st.textContent = '.imp-dlg-sfondo{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px}'
        + '.imp-dlg{background:#fff;color:#263238;border-radius:16px;max-width:min(480px,94vw);width:100%;box-shadow:0 10px 40px rgba(0,0,0,.35);padding:1.5rem;font-family:inherit;text-align:left;box-sizing:border-box}'
        + '.imp-dlg h3{margin:0 0 .8rem;font-size:1.3rem;color:var(--imp-colore)}'
        + '.imp-dlg p{margin:0 0 1.3rem;font-size:1.05rem;line-height:1.5;white-space:pre-line}'
        + '.imp-dlg-pulsanti{display:flex;gap:12px;justify-content:flex-end;flex-wrap:wrap}'
        + '.imp-dlg-pulsanti button{min-height:52px;min-width:120px;padding:.7rem 1.4rem;border-radius:12px;font:inherit;font-size:1.05rem;font-weight:600;cursor:pointer;border:2px solid var(--imp-colore)}'
        + '.imp-dlg-annulla{background:#fff;color:var(--imp-colore)}'
        + '.imp-dlg-ok{background:var(--imp-colore);color:#fff}'
        + '.imp-dlg-pulsanti button:focus-visible{outline:3px solid #263238;outline-offset:2px}';
      document.head.appendChild(st);
    }
    return new Promise((risolvi) => {
      const fondo = document.createElement('div');
      fondo.className = 'imp-dlg-sfondo';
      fondo.style.setProperty('--imp-colore', document.querySelector('meta[name="theme-color"]')?.content || '#455A64');
      const dlg = document.createElement('div');
      dlg.className = 'imp-dlg';
      dlg.setAttribute('role', 'dialog');
      dlg.setAttribute('aria-modal', 'true');
      const h = document.createElement('h3');
      h.textContent = titolo;
      const p = document.createElement('p');
      p.textContent = testo;
      const riga = document.createElement('div');
      riga.className = 'imp-dlg-pulsanti';
      const tasti = (e) => {
        if (e.key === 'Escape') { e.stopPropagation(); fine(false); }
      };
      const fine = (esito) => {
        document.removeEventListener('keydown', tasti, true);
        fondo.remove();
        risolvi(esito);
      };
      if (annulla) {
        const bA = document.createElement('button');
        bA.type = 'button';
        bA.className = 'imp-dlg-annulla';
        bA.textContent = annulla;
        bA.addEventListener('click', () => fine(false));
        riga.appendChild(bA);
      }
      const bOk = document.createElement('button');
      bOk.type = 'button';
      bOk.className = 'imp-dlg-ok';
      bOk.textContent = ok;
      bOk.addEventListener('click', () => fine(true));
      riga.appendChild(bOk);
      dlg.append(h, p, riga);
      fondo.appendChild(dlg);
      document.body.appendChild(fondo);
      document.addEventListener('keydown', tasti, true);
      bOk.focus();
    });
  }

  // La scelta del file si apre SUBITO, nello stesso tocco (pennetta, cartelle…);
  // la conferma arriva dopo, quando il file è stato scelto.
  function importa() {
    alternaMenu(false);
    const campo = document.getElementById('fileImporta');
    campo.value = '';
    campo.click();
  }

  async function alFileImporta(e) {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }
    let oggetto;
    try {
      oggetto = JSON.parse(await file.text());
    } catch (err) {
      await finestraPagina('❌ Importazione non riuscita',
        `Il file «${file.name}» non è leggibile: serve il file .json esportato da questa app.`);
      return;
    }
    if (!(await finestraPagina('📥 Importa dati',
      `I dati del file «${file.name}» (oggetti, aspetto, video e impostazioni della sessione) `
      + 'sostituiranno quelli attuali di questo dispositivo.\n\nContinuare?',
      'Importa', 'Annulla'))) {
      return;
    }
    try {
      const esito = await Archivio.importaDati(oggetto);
      await finestraPagina('✅ Dati importati', `${esito.oggetti} ${esito.oggetti === 1 ? 'oggetto' : 'oggetti'} e ${esito.youtube} video.\n\nL'app viene ricaricata.`);
      window.location.reload();
    } catch (err) {
      await finestraPagina('❌ Importazione non riuscita', err.message);
    }
  }

  // ==================== PWA: INSTALLA E AGGIORNA ====================

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    richiestaInstallazione = e;
  });

  function installa() {
    alternaMenu(false);
    if (richiestaInstallazione) {
      richiestaInstallazione.prompt();
      richiestaInstallazione.userChoice.finally(() => {
        richiestaInstallazione = null;
      });
      return;
    }
    const installata = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
    if (installata) {
      alert('✅ L\'app è già installata su questo dispositivo.');
    } else {
      alert('📱 INSTALLA APP\n\n'
        + '🍎 iPad con Safari: pulsante Condividi → "Aggiungi alla schermata Home"\n'
        + '🌐 Chrome/Edge sul computer: icona di installazione nella barra degli indirizzi, oppure Menu (⋮) → "Installa app"\n'
        + '📱 Android: Menu (⋮) → "Aggiungi a schermata Home"');
    }
  }

  // Chiede alla rete la pagina dell'app. La richiesta HEAD non passa dalla cache del
  // service worker (che gestisce solo le GET): senza connessione fallisce davvero.
  async function reteDisponibile() {
    try {
      const risposta = await fetch(`./?rete=${Date.now()}`, { method: 'HEAD', cache: 'no-store' });
      return risposta.ok;
    } catch (e) {
      return false;
    }
  }

  // Svuota solo la cache dei file di questa app: oggetti, video e impostazioni restano,
  // e resta anche la cache dei pittogrammi ARASAAC (servono senza rete).
  // Sullo stesso dominio ci sono altre app: i loro service worker e le loro cache
  // non vanno toccati.
  async function aggiorna() {
    alternaMenu(false);
    if (!confirm('🔄 AGGIORNA APP\n\nScarica l\'ultima versione dell\'applicazione.\n\nOggetti, video e impostazioni NON vengono toccati.\n\nContinuare?')) {
      return;
    }
    // Senza connessione non si cancella nulla: l'app deve continuare a funzionare offline.
    if (!(await reteDisponibile())) {
      alert('📡 Per aggiornare serve la connessione a internet.\n\nNon è stato cambiato nulla: riprova quando c\'è la connessione.');
      return;
    }
    try {
      if ('serviceWorker' in navigator) {
        const miaCartella = new URL('./', window.location.href).href;
        const registrazioni = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrazioni.filter((r) => r.scope === miaCartella).map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const nomi = await caches.keys();
        await Promise.all(nomi.filter((n) => n.startsWith(PREFISSO_CACHE) && n !== CACHE_ARASAAC).map((n) => caches.delete(n)));
      }
      window.location.reload();
    } catch (e) {
      alert(`❌ Errore durante l'aggiornamento: ${e.message}`);
    }
  }

  // ==================== AVVIO ====================

  async function avvia() {
    Archivio.richiediStoragePersistente();
    // Dati salvati da versioni precedenti (un solo oggetto): diventano il primo dell'elenco
    try {
      await Archivio.migraVersionePrecedente();
    } catch (e) {
      console.warn('Conversione dei dati della versione precedente non riuscita:', e);
    }
    document.getElementById('fileImporta')?.addEventListener('change', alFileImporta);

    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-app]');
      if (!el) {
        return;
      }
      const azioni = {
        educatore: mostraEducatore,
        utente: mostraUtente,
        home: mostraBenvenuto,
        menu: () => alternaMenu(),
        'chiudi-menu': () => alternaMenu(false),
        opzioni: () => Utente.alternaOpzioni(),
        istruzioni: () => apriFinestra('instructionsModal'),
        informazioni: mostraInformazioni,
        arasaac: () => apriFinestra('arasaacModal'),
        esporta,
        importa,
        installa,
        aggiorna,
        'chiudi-finestra': () => chiudiFinestra(el.dataset.finestra),
      };
      azioni[el.dataset.app]?.();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        ['infoModal', 'instructionsModal', 'arasaacModal'].forEach(chiudiFinestra);
        alternaMenu(false);
      }
    });

    apriPaginaIniziale();
    console.log(`${APP_CONFIG.nome} v${APP_CONFIG.versione}`);
  }

  // ==================== PAGINA D'APERTURA ====================
  // Se c'è già un esercizio pronto l'app si apre direttamente sull'esercizio (Area Utente);
  // altrimenti sulla Configurazione. La schermata iniziale resta raggiungibile dal menu e da ←.
  // Pronto = almeno un oggetto in scena che fa partire almeno un video della lista
  // (gli stessi controlli che l'Area Utente fa quando si preme «Inizia»).
  function esercizioPronto() {
    const video = Archivio.getYoutube().filter((v) => v.attivo && !Riproduttore.erroreDefinitivo(v.errore));
    return Archivio.oggettiInScena().some((o) => Archivio.videoDellOggetto(o, video).length > 0);
  }

  function apriPaginaIniziale() {
    let pronto = false;
    try {
      pronto = esercizioPronto();
    } catch (e) {
      console.warn('Controllo dell\'esercizio non riuscito:', e);
    }
    if (pronto) {
      mostraUtente();
    } else {
      mostraEducatore();
    }
  }

  document.addEventListener('DOMContentLoaded', avvia);

  return { mostraEducatore, mostraUtente, mostraBenvenuto, apriFinestra };
})();

// La YouTube IFrame API chiama questa funzione quando è pronta
window.onYouTubeIframeAPIReady = function onYouTubeIframeAPIReady() {
  console.log('YouTube IFrame API pronta');
};
