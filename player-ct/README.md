# Player CT (con il giroscopio)

Player CT della Lega del Filo d'Oro con il giroscopio WitMotion (WT901BLECL / WT9011DCL) sulla testa.
Serve Chrome o Edge su computer (o Chrome su Android): su iPad e iPhone il Bluetooth delle pagine web non c'è.

Nella raccolta: cartella `player-ct`. Chiavi del browser: `CONFIGURATIONS` (configurazioni),
`playerct-giro-param`, `playerct-giro-versi`, `playerct-giro-vista`; IndexedDB `playerct-audio`;
cache del service worker con prefisso `playerct-` (a ogni modifica aumentare la versione in `service-worker.js`).
La chiave YouTube (solo per la ricerca dei video nella Configurazione) è in `asset/js/api-key.js`:
va limitata nella console Google al dominio del sito.

Esporta / Importa (pagina iniziale): il file `ConfigsPlayerCT.json` contiene configurazioni,
impostazioni del giroscopio (`playerct-giro-*`) e file audio locali (in base64). Serve anche
per passare dal vecchio indirizzo a questo. L'importazione accetta anche i file vecchi
(solo l'elenco delle configurazioni) e salta le configurazioni già presenti.

## Come si usa
```
Prima le configurazioni, poi il giroscopio: creare o modificare una configurazione
apre un'altra pagina e scollega il sensore.
1. CREA CONFIGURAZIONE: nome, playlist, Uso con sensore esterno = Giroscopio (già
   scelto), Salva. Si torna all'elenco con la configurazione già scelta.
   Nell'elenco l'etichetta dice «Giroscopio» o «Senza giroscopio».
2. AVVIA ATTIVITÀ: prima si apre il giroscopio. Collega (scegli il sensore WT...);
   l'utente sta nella sua posizione abituale (quella da cambiare): AZZERA; scegli la
   tolleranza (cerchio arancione) e, se serve, togli la girata (destra-sinistra).
   Il suono di prova fa tre bip quando l'utente esce dalla posizione abituale.
   RIAZZERAMENTO AUTOMATICO (cursore sotto la livella, di base 30 s, fino a 5 min, o
   Spento tutto a sinistra): se l'utente torna nella posizione sbagliata (dentro la
   tolleranza, anche non proprio uguale) e resta fermo per quel tempo, la
   posizione abituale viene ricalcolata lì, con la stessa tolleranza. In una posizione
   nuova (fuori dalla tolleranza) il rinforzo continua e non si riazzera mai.
   «Ferma entro» (di base ± 5°, da 2° a 15°): quanto può muoversi la testa senza far
   ripartire il conteggio; i movimenti più ampi ma più brevi di 1 s non lo fanno ripartire.
3. AVVIA IL RINFORZO: compare il player con «In attesa» e una bussola piccola in alto a
   sinistra (pallino = testa, cerchio arancione = tolleranza).
4. Ogni posizione fuori dalla tolleranza fa partire il rinforzo (Playlist 1); tornando
   nella posizione abituale il rinforzo va in pausa e compare «In pausa».
   Spia e bussola: arancione = posizione abituale, verde = rinforzo,
   rosso = sensore scollegato o senza dati.
5. X in alto a destra: si torna alle configurazioni; sensore e posizione abituale restano.
   Per un altro utente: sceglilo e AVVIA ATTIVITÀ (si può riazzerare).

Il pulsante «Giroscopio» in alto a destra serve solo per le prove, senza attività:
«Fatto: scegli l'utente e avvia» riporta all'elenco con il sensore collegato.
Il giroscopio vive dentro il player: ricaricare o chiudere la pagina scollega il sensore.
```

## Differenze rispetto a Player CT originale
```
- giroscopio.html: nuova (livella, faccino, ragazzo 3D, azzeramento con la gravità,
  tolleranza). Sostituisce il vecchio giroscopio.html e asset/js/gyro.js (tolto).
- asset/js/giroscopio-ponte.js: nuovo, collega il giroscopio al player.
- asset/js/index.js: tolti il pannello e il canale del vecchio giroscopio; AVVIA ATTIVITÀ
  passa prima dal giroscopio; alla chiusura del video avvisa il giroscopio.
- index.html, config.html: grafica delle web app della Lega del Filo d'Oro; in
  config.html il sensore esterno è «Giroscopio» di base; dopo Salva si torna a
  index.html?salvata=N con quella configurazione già scelta (riga in config.js).
  (asset/css/lfo.css, logo, icone in asset/fonts/bootstrap-icons).
- sensore.html: dati e impostazioni del sensore (frequenza, montaggio, 6 assi), solo per
  il tecnico quando arriva un sensore nuovo: non c'è un link, si apre con l'indirizzo
  (es. http://localhost:3000/sensore.html). Le impostazioni restano nel sensore.
- asset/js/wit.js, three.min.js, avatar3d.js: lettura del sensore e ragazzo 3D.
- Impostazioni salvate nel browser: playerct-giro-param, playerct-giro-versi,
  playerct-giro-vista. Le configurazioni (CONFIGURATIONS) non cambiano formato.
- La chiave YouTube resta quella di asset/js/api-key.js (aziendale).
```
