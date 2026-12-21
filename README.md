# Web app Lega del Filo d'Oro: raccolta

Un solo sito con dentro più web app: `index.html` mostra un box per app, e ogni app sta nella sua
cartella (`/conta_con_le_dita/`, `/scrivo_parole/`, `/frase_minima/`, `/concetti_topologici/`, `/causa-effetto/`, `/apprendere_categorie/`, `/mastertutor/`, `/trova-forma/`, `/player-ct/`, …).
Così su Azure si occupa **una sola** App Web statica (piano Gratuito) invece di una per app.

Tutte le app sono **statiche** (HTML, CSS, JavaScript) e installabili come PWA (pulsante «Installa sul
dispositivo» nella pagina iniziale). Non hanno registrazione né login: **un dispositivo = un utente**,
i dati restano nel browser (localStorage/IndexedDB) e si salvano con **Esporta/Importa** nell'Area
Educatore di ogni app.

Questo repository è **autonomo**: le app si modificano direttamente qui. Non dipende da altre copie.

## Struttura

| File / cartella | A cosa serve |
|---|---|
| `index.html` | Indice: un box (icona + nome) per app. Il suo elenco `APP` è **l'unica lista** delle app |
| `<cartella app>/` | Una web app completa, con il suo `manifest.json` e `service-worker.js` |
| `staticwebapp.config.json` | Configurazione Azure, **generata da `controlla.sh`**: non modificarla a mano |
| `serve.json` | Per la prova in locale con `npx serve`, **generato da `controlla.sh`** |
| `404.html` | Pagina per gli indirizzi inesistenti |
| `controlla.sh` | Controlli prima del commit e rigenerazione delle due configurazioni |
| `api/` | Funzione Azure `api/negotiate` per le prese Tapo di Mastertutor (vedi `mastertutor/README.md`). Non è un'app |
| `mastertutor-android/` | `Mastertutor.apk` e `versione.json`: il riquadro dell'indice scarica l'APK (voce `apk` nell'elenco `APP`) |
| Mastertutor Windows | Nessuna cartella: l'installatore (oltre 100 MB, troppo grande per GitHub e per il sito) è una **Release** del repository `tecniciausili/mastertutor`; nell'elenco `APP` c'è una voce con `url` al posto di `cartella`. A ogni versione nuova si aggiornano `url` e `dettaglio` |

Le app condividono lo stesso indirizzo (origine), quindi ognuna usa un **prefisso suo** per le chiavi
di localStorage (`cd_`, `spl_`, `sps_`, `fm_`, `ct_`, `ce_`, `ac_`, `mt_`, `tf.`, `playerct-`, `tg_`) e per le cache del service worker. Nessuna app
deve chiamare `localStorage.clear()`: cancellerebbe i dati di tutte le altre.

## Frecce di navigazione

In tutte le app: **←** porta al livello sopra (da Area Educatore o Area Utente alla pagina iniziale
dell'app; con un esercizio aperto alla scelta dell'esercizio).

**Le app non tornano all'indice.** L'indice della raccolta serve al tecnico, che da lì sceglie quali
app installare sul dispositivo di ogni utente; l'utente deve restare dentro la sua app. Per questo
nelle app non c'è l'icona della casa e nella pagina iniziale non c'è la freccia ←
(`window.RACCOLTA = null` in `js/raccolta.js` di ogni app).

## Menu ☰ della pagina iniziale

Nella pagina iniziale di ogni app (quella con i box Area Educatore / Area Utente) il menu ☰ ha:
**Esporta dati** e **Importa dati** (per portare esercizi, impostazioni e risultati su un altro
dispositivo), **Installa l'app** e **Aggiorna App** (scarica l'ultima versione; i dati restano e
senza connessione non cancella nulla). Nelle app con le icone Bootstrap il menu è `js/menu.js`,
uguale in tutte.

## Installa sul dispositivo

Ogni app ha `js/installa.js` (uguale in tutte, versione 2.1). Nelle pagine dove l'app si apre
(Configurazione ed esercizio) mostra una **barra fissa in basso** «Installa … su questo dispositivo»:
- Chrome, Edge, Samsung Internet: compare quando il browser dice che l'app si può installare, e il
  pulsante apre subito la richiesta di installazione;
- Safari (iPad, iPhone, Mac) e gli altri browser: compare subito e il pulsante mostra i passi;
- non compare se l'app è già installata e aperta dalla sua icona, né in Mastertutor Windows e negli APK;
- la ✕ la nasconde fino alla prossima apertura;
- durante l'esercizio a schermo intero (e con `body.playing`) non si vede.

Si aggiunge nel `<head>` della pagina: `<script src="js/installa.js?v=2.1" data-nome="Nome"></script>`
(facoltativi `data-colore`, `data-icona`). Nelle pagine-menu con `<div data-installa>` resta il riquadro.

## Aggiungere o aggiornare un'app

1. Modificare (o aggiungere) l'app nella sua cartella, qui nel repository.
2. Solo per un'app nuova: aggiungere la sua voce all'elenco `APP` in `index.html`
   (`{ cartella: '…', nome: '…' }`, icona facoltativa).
3. Lanciare `bash controlla.sh`. Si ferma se trova file da server (`.php`, `.sql`, `api/`).
4. Provare in locale: `npx serve` e aprire l'indirizzo che scrive.
5. Se l'app è cambiata, aumentare la versione nel suo `service-worker.js` (e gli eventuali `?v=`),
   altrimenti i dispositivi continuano a usare i file vecchi.
6. `git add -A && git commit -m "…" && git push`: dopo 1-3 minuti il sito su Azure è aggiornato.

## Pubblicazione

Il repository è su GitHub: **github.com/tecniciausili/tutte-le-webapp**, ramo `main`.
L'App Web statica su Azure la crea il coordinatore, con le sue credenziali.

### Impostazioni per creare l'App Web statica su Azure

| Campo | Valore |
|---|---|
| Servizio | **App Web statiche** (Static Web Apps), non «App Web» |
| Sottoscrizione / gruppo di risorse | Microsoft Azure Sponsorship / **Ausili** |
| Piano | **Gratuito** (il modulo propone Standard, che è a pagamento) |
| Origine della distribuzione | GitHub → organizzazione `tecniciausili`, repository `tutte-le-webapp`, ramo `main` |
| Preset di compilazione | **Personalizzato** (Custom) |
| Percorso app | `/` |
| Percorso API / Percorso output | vuoti |

Non serve nessuna compilazione: sono file statici. Il file `staticwebapp.config.json` è già nella
radice. Dopo la creazione Azure aggiunge al repository il file `.github/workflows/…yml`: prima del
push successivo bisogna fare `git pull`. Da quel momento ogni `git push` aggiorna il sito in 1-3 minuti.
Procedura completa nella guida interna «Guida pubblicazione App Web Azure» (non è nel repository).

Pittogrammi ARASAAC (Sergio Palao, Governo di Aragona), licenza CC BY-NC-SA.
