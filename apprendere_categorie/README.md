# Apprendere Categorie

Comunicatore a **griglie di categorie**: l'utente tocca una categoria (per esempio *Mangiare*), poi
un elemento (*la pizza*) e compare la **frase** a celle grandi, letta ad alta voce
(«io mangio la pizza»). Un tocco sulla frase riporta alla griglia iniziale, con le celle in
**ordine casuale**: così l'utente impara a cercare la categoria e non la posizione.

Applicazione **statica**: un solo `index.html` con stile e codice dentro, installabile come PWA.
**Più utenti sullo stesso dispositivo**: ogni utente ha il suo profilo (griglie, immagini e impostazioni),
che si sceglie dalla schermata iniziale con i nomi. Tutto resta nel browser del dispositivo.

## Uso

- **Schermata iniziale – utenti**: all'apertura compaiono i nomi; si tocca il proprio. **Tenendo premuto ⚙
  per 1,2 secondi** si entra nella gestione utenti: *Nuovo* (profilo vuoto), *Importa dati* (crea un utente
  da un file esportato), *Rinomina*, *Copia* (parte da una configurazione già pronta), *Elimina*; toccando un
  nome lo si apre in modifica. Dentro l'app, in Configurazione, il pulsante **👤 nome** riporta ai nomi; il
  nome si cambia anche da Impostazioni.
- **Modalità utente** (barra scura in alto): 🏠 torna alla griglia iniziale dell'app, ← torna
  alla griglia precedente, ⛶ schermo intero. Si può nascondere la barra (Impostazioni): resta
  solo ⚙ in alto a destra, quasi invisibile.
- **Modalità modifica**: si entra **tenendo premuto ⚙ per 1,2 secondi** (l'utente non ci entra
  per sbaglio). Al primo avvio l'app apre la gestione utenti, con un profilo che ha due griglie di esempio.
  - Griglie: crea, rinomina, elimina, imposta come iniziale (★), da 1 a 8 colonne e righe.
  - Cella: testo, testo nella frase, immagine (simboli **ARASAAC** cercati in rete, oppure
    un'immagine dal dispositivo, ridotta a 320 px), colore, azione: *passa a un'altra griglia*,
    *vai alla frase*, *avvia un video YouTube*. Una cella può essere un **soggetto** (sostituisce
    «Io») o restare fuori dalla frase.
  - Impostazioni: soggetto predefinito, voce e velocità della sintesi vocale, pronuncia a ogni
    tocco, schermo intero all'uscita dalla modifica, chiave API di YouTube (facoltativa).
- **Video YouTube**: si apre a tutto schermo; a fine video, con il pulsante rosso ← o con il tasto
  Indietro di Android si torna alla griglia. Senza chiave API, «Cerca» apre YouTube in un'altra
  scheda e si incolla il link.

## Menu ☰ (in modalità modifica)

**Esporta dati** / **Importa dati** (file `apprendere-categorie-dati-NOME-AAAA-MM-GG.json`, dell'utente aperto, per
passare le griglie a un altro dispositivo; l'importazione sostituisce tutte le griglie dell'utente aperto),
**Installa l'app**, **Aggiorna App** (scarica l'ultima versione; i dati restano e senza
connessione non cancella nulla).

## Dati

| Dato | Dove |
|---|---|
| Elenco degli utenti | `IndexedDB` (`apprendere-categorie` → `kv`, chiave `profiles`) |
| Griglie, celle, immagini (come data URL), impostazioni di un utente | `IndexedDB` (stesso `kv`, chiave `state:<id>`; la vecchia chiave `state`, prima dei profili, diventa «Profilo 1» e non viene cancellata) |
| Chiave API di YouTube | `localStorage` (`ac_ytkey`): resta sul dispositivo, **non** va nel file esportato |
| File dell'app per l'uso senza rete | cache del service worker (`apprendere_categorie_v…`) |

Le immagini ARASAAC scelte vengono salvate dentro i dati: funzionano anche senza rete. La ricerca
dei simboli e i video YouTube richiedono la connessione.

## Aggiornare l'app

Dopo una modifica aumentare la versione in `service-worker.js` (`CACHE_NAME`) e nei `?v=` di
`index.html`, poi seguire il README della raccolta (`bash controlla.sh`, commit, push).

Pittogrammi ARASAAC (Sergio Palao, Governo di Aragona), licenza CC BY-NC-SA.
