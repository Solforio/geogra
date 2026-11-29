# GeoGra — Piano di sviluppo

## Context
Web app di quiz e studio di geografia, mobile-first, PWA offline, 100% statica, deploy su GitHub Pages (project page `utente.github.io/<repo>/`) via GitHub Actions. Cartella di lavoro vuota: si parte da zero. UI/contenuti in italiano con switch a inglese; README, commenti e documentazione tecnica in inglese. Decisioni utente: includere Taiwan e Kosovo di default; opzione per aggiungere i territori dipendenti (Guam, Porto Rico, Aruba…); mappe a risoluzione "bilanciata" (NE 50m semplificato + marker/zoom per micro-stati).

## 1. Stack (motivazione)
- **Svelte 5 + Vite + TypeScript**: componenti piccoli, bundle ridotto, poco boilerplate → manutenzione semplice.
- **Vitest** per la logica pura dei quiz (generatori, validazione, SRS, seed): la logica vive in `src/core` senza dipendenze dal framework, quindi testabile in Node.
- **d3-geo + topojson-client** per proiezioni e rendering SVG delle mappe (niente tile, niente API).
- **vite-plugin-pwa** (Workbox) per service worker e manifest; **idb** per IndexedDB.
- **Router a hash** (GitHub Pages dà 404 sui deep link); il payload delle sfide vive anch'esso nell'hash. Base path da variabile d'ambiente (`BASE_PATH`) usata in Vite, manifest (`scope`/`start_url`) e service worker.

## 2. Struttura cartelle
```
geogra/
├─ .github/workflows/ci.yml          # lint+test+build+deploy Pages
├─ data/
│  ├─ sources/                       # snapshot grezzi versionati (NE, mledoze, Wikidata export…)
│  ├─ overrides/                     # aliases.json, names.json, difficulty.json, status.json
│  └─ DATA_DECISIONS.md              # casi controversi e scelte documentate
├─ scripts/data/                     # pipeline `npm run data:build` (manuale, mai in CI)
├─ public/flags/                     # SVG flag-icons (subset)
├─ src/
│  ├─ core/                          # logica pura, testata
│  │  ├─ rng.ts                      # PRNG seedable (unico ammesso; lint vieta Math.random)
│  │  ├─ text.ts                     # normalizzazione, mappa caratteri (ø ł æ ß đ…), Levenshtein
│  │  ├─ quiz/                       # engine, sessione, scoring, timer
│  │  ├─ questions/                  # un modulo per tipo (plugin)
│  │  ├─ answers/                    # un modulo per modalità di risposta (plugin)
│  │  ├─ srs/                        # SM-2/Leitner
│  │  ├─ challenge/                  # codec link + ChallengeBackend (interfaccia)
│  │  └─ stats/
│  ├─ data/                          # world.json generato + loader tipizzato + indici
│  ├─ i18n/ (it.json, en.json, index.ts)
│  ├─ storage/                       # IndexedDB, schema versionato + migrazioni, export/import
│  ├─ ui/ (routes, components, map/, flags/)
│  └─ main.ts
├─ tests/ (unit + fixture dataset)
└─ README.md
```

### Modello dati (sintesi TypeScript)
- **Country**: `id` (ISO alpha-3 stabile; ID interni `XK-…` per i senza ISO), `status` (`un_member | observer | partially_recognized | dependency | de_facto`), `sovereignId?`, `continent`, `region`, `subregion`, `names{it,en}`, `capitals[{names{it,en}, primary, coords}]`, `aliases{it[],en[]}`, `languages`, `currencies`, `population`, `area`, `tld?`, `callingCodes[]`, `drivingSide?`, `borders[]`, `latlng`, `difficulty (1–5)`, `flag`, `similarFlags[]`.
- **QuestionType plugin**: `id`, `supportedAnswerModes`, `generate(ctx, rng): Question`, `distractors(q, ctx, rng)`, `render` (componente Svelte).
- **AnswerMode plugin**: `id` (mcq/typed/boolean/map-click/match), `validate(question, answer, opts): Result`, `render`. Tipo-domanda e modalità sono plugin separati con **matrice di compatibilità**.
- **Question**: `{id, typeId, subjectIds[], prompt (chiavi i18n + parametri), answerSpec, options?}`.
- **QuizConfig**: tipi, modalità, n. domande, filtri continente/regione/sottoregione (multi), difficoltà, scope territori, timer (totale/per domanda + durata), feedback (immediato/finale), oltranza, n. opzioni (2–6), tolleranza refusi, `seed`.
- **Session**: `config`, `seed`, `datasetVersion`, risposte `{questionId, answer, correct, ms}`, timestamp.
- **Stats**: aggregati per tipo/continente/paese, storico, tempi medi; **SRS card**: `{countryId, questionType, ease, interval, due, lapses}`; `schemaVersion` ovunque.
- **Challenge**: `{v, datasetHash, config, seed, name?}` codificato in hash (JSON compatto → base64url, compresso con CompressionStream/fflate). **Result code**: `{challengeId, player, score, ms, answers[] (bitset+indici), checksum}`; il checksum è leggero (non anti-truffa).

### Scope territori
Default (~197): 193 membri ONU + Vaticano + Palestina + Taiwan + Kosovo. Toggle: dipendenze (Guam, Porto Rico, Aruba, Groenlandia, Hong Kong…). Gruppo separato, off di default: Sahara Occidentale, Somaliland, Cipro del Nord (`de_facto`). Antartide esclusa. Ogni scelta in `DATA_DECISIONS.md`; scheda paese con nota sullo status quando non `un_member`.

## 3. Fonti dati, licenze, pipeline
| Dato | Fonte | Licenza (da verificare e registrare in `data/LICENSES.md`) |
|---|---|---|
| Confini | Natural Earth (`admin_0_countries` + `admin_0_map_units` per separare i territori d'oltremare francesi ecc.) | Public domain |
| Nomi it/en, capitali, borders, tld, idd, lingue, valute | mledoze/countries + Wikidata | ODbL (da confermare) / CC0 |
| Popolazione/area | World Bank / Wikidata | CC BY / CC0 |
| Notorietà → difficoltà | n. sitelink Wikidata + popolazione | CC0 |
| Bandiere | flag-icons | MIT |

Pipeline `npm run data:build` (manuale; scrive snapshot **committato**; la CI non scarica nulla): join su **`ADM0_A3`** (non `ISO_A3`, che vale -99 per alcuni paesi), merge con overrides, validazione con schema, semplificazione con mapshaper → TopoJSON (50m, quantizzato), calcolo `datasetHash`. Non usare `world-atlas` come sorgente (chiavi ISO numeriche assenti per Kosovo, Cipro Nord, Somaliland). Campi mancanti (es. Kosovo senza TLD) e capitali multiple gestiti: i generatori saltano gli item privi del campo; test di copertura per tipo.

## 4. Roadmap (ogni milestone = risultato usabile)
- **M1 – Scheletro + CI/Deploy + dati + quiz base**: Vite/Svelte/TS, ESLint+Prettier, Vitest, hash router, i18n it/en, pipeline dati, `core/rng`, `core/text`; quiz capitali↔stato e bandiera↔stato a scelta multipla; **workflow GitHub Actions lint+test+build+deploy con base path già in M1**. *Test*: rng/seed deterministico, normalizzazione, generatori, distrattori.
- **M2 – Quiz personalizzato completo**: schermata config, filtri, difficoltà, timer, feedback, oltranza, risposta scritta (Levenshtein), vero/falso, preset (pronti + salvati), riepilogo con correzione + scheda paese. *Test*: validazione scritta (alias, accenti, ø/ł, articoli; il fuzzy rifiuta input più vicino a un'altra entità valida: Niger/Nigeria, Iran/Iraq, Austria/Australia, le Guinee), scoring, timer, compatibilità.
- **M3 – Mappe e confini**: sagoma→stato (proiezione centrata sul centroide, scarto parti remote, antimeridiano per Russia/Fiji/Kiribati/USA), click su mappa muta con zoom e cerchi di hit per micro-stati, alternativa da tastiera/ricerca, confinanti, continente/regione, capitali sulla mappa; lazy load mappe/bandiere.
- **M4 – Statistiche**: IndexedDB con schema versionato + migrazioni, storico, precisione per tipo/continente/paese, tempi, andamento, più sbagliati, export/import JSON validato.
- **M5 – Ripasso SRS**: SM-2/Leitner, flashcard, "ripassa i miei errori", mappa di padronanza con scala daltonico-sicura + pattern/etichette + legenda (non solo verde/rosso).
- **M6 – Sfide via link**: codec challenge/result nell'hash, generazione deterministica, pagina confronto/classifica, gestione mismatch `datasetHash` (avviso + ID item nel link per riprodurre le stesse domande), interfaccia `ChallengeBackend`.
- **M7 – PWA, rifinitura, a11y**: service worker (scope e `start_url` dal base path), precache vs runtime cache dei flag dopo misura dimensione, dark mode, contrasto, aria-label, test touch/tastiera, tipi extra (lingue/valuta/tld/prefisso/lato guida, confronti, bandiere simili, indizi progressivi, fiumi/montagne/laghi), README completo.

## 5. Rischi e decisioni aperte
- **Territori contestati**: policy via `status` + `DATA_DECISIONS.md`; disclaimer nell'app; neutralità nei testi.
- **Qualità confini**: 50m semplificato per sagome/mappa; micro-stati come marker; verificare dimensione (~300–500 KB gz) e artefatti dopo semplificazione; split di overseas (France, Norway…) tramite map units.
- **Bundle/offline**: misurare le bandiere (~200+ SVG) prima di scegliere precache; code-splitting per route e mappe.
- **Anti-barare nelle sfide**: accettato; checksum leggero; risposte nel link visibili. Rischio di versioning: `datasetHash` + ID item nel link.
- **Determinismo**: un solo PRNG, regola lint che vieta `Math.random` nel codice quiz; ordinamento stabile degli item.
- **Migrazioni storage**: `schemaVersion` + migrazioni testate per IndexedDB ed export.
- **Licenze**: ODbL (attribuzione/share-alike) da verificare per mledoze; pagina "Credits".
- **Backend futuro (non implementato)**: `ChallengeBackend { createChallenge, submitResult, fetchLeaderboard }` con adapter `LinkBackend` (ora) e `SupabaseBackend/FirebaseBackend` (poi): tabelle `challenges` e `results`, RLS in sola scrittura per nome/score, nessuna modifica a UI/core; selezione adapter da config.

## Verifica (dopo l'implementazione)
- `npm run lint && npm test && npm run build` verdi in locale e in CI.
- `BASE_PATH=/geogra/ npm run preview` → navigazione, refresh su route, asset e manifest corretti sotto il sub-path.
- Test seed: stessa config+seed ⇒ stesse domande nello stesso ordine; link sfida riaperto in un altro browser.
- Lighthouse PWA/a11y; modalità aereo dopo la prima visita; verifica manuale su mobile (touch, dark mode, tastiera).
- Spot-check dataset: Taiwan, Kosovo, Birmania/Myanmar, Costa d'Avorio/Côte d'Ivoire, capitali multiple (Sudafrica), micro-stati cliccabili.

## Dopo l'approvazione
Copiare il design in `docs/superpowers/specs/YYYY-MM-DD-geogra-design.md` e passare a `superpowers:writing-plans` per M1.
