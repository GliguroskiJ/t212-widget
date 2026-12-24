# T212 Widget

Desktopový widget a aplikace pro Windows 10/11 a macOS, které čtou účet Trading 212 přes veřejné API (klíč + secret, **jen čtení**).
Widget i aplikace sdílí stejné komponenty, motiv, barvu i text.

## Aplikace
Otevře se z tray (*Otevřít aplikaci*, dvojklik), z menu widgetu nebo druhým spuštěním programu. Nic neobjednává ani neruší.
- **Přehled** — hodnota portfolia s velkým grafem (1D–ALL, tažením změna za výběr), hotovost, zisk, dividendy, čisté vklady, top pozice, alokace, dnešní pohyby, poslední aktivita.
- **Pozice** → **detail instrumentu** — cena z Yahoo Finance (1D–MAX) s čarou průměrné nákupní ceny, rozpětí, obchody, dividendy, hlídání ceny, poznámka s připomínkou.
- **Analýza** — *Výkonnost* proti indexu (časově i peněžně vážený výnos, propady, měsíce, „kdyby šly peníze do indexu“, uložení grafu jako obrázku jen s procenty),
  *Složení* s obsahem fondů (sektory, firmy, měny, země), *Výhled dividend* na 12 měsíců, *Vyvážení* podle cílových vah (jen kalkulačka).
- **Sledované, Novinky, Heatmapy, Kalendář, Oznámení** — instrumenty mimo portfolio, zprávy podle zdrojů, mapy indexů, výsledky a dividendy, připomínky a týdenní souhrn.
- **Aktivita, Příkazy, Koláče, Reporty** — obchody, dividendy, vklady; čekající příkazy a koláče jen k zobrazení; CSV export z Trading 212.
- **Daně** — podklad pro přiznání v ČR (FIFO, 3letý časový test, limit 100 000 Kč, zápočet daně z dividend, jednotný kurz, splity), export pro Excel. Není to daňové poradenství.
- **Soukromí** — Ctrl/⌘ Shift H skryje všechny částky, procenta zůstanou.
- **Klávesnice** — Ctrl/⌘ K hledání stránek, akcí a instrumentů, Ctrl/⌘ 1–9 stránky, Ctrl/⌘ , nastavení.
- **Pozadí** — Studio, Denní světlo, Podle systému, Akryl, Plná barva, Přechod, Plán, Karbon; barva světla nahoře odpovídá dnešní změně.

Potřebná oprávnění klíče: Account data, Portfolio; volitelně History – Orders / Dividends / Transactions, Orders – Read, Pies – Read, Metadata.
Co klíč nemá, to se ukáže jen jako zamčená sekce. *Orders – Execute* a *Pies – Write* nezaškrtávej.

## Build
```bash
npm install
npm run dist        # → dist/T212-Widget-Setup-<verze>.exe (NSIS, bez wine i na Linuxu)
npm start           # vývojové spuštění (Electron)
npm test            # všechny testy (falešný T212 server); npm test -- poller = jen vybrané
node scripts/preview/shoot.js shots   # snímky UI se smyšlenými daty (potřebuje Playwright a npm run build:ui)
```

## Struktura
- `main/` – Electron main process: okna, tray, autostart, nastavení, šifrované klíče (DPAPI), API poller, historie grafu
- `main/library.js` – historie (inkrementální sync do `activity.json`), příkazy, koláče, metadata, reporty, ceny z Yahoo; `main/limiter.js` – limity API po endpointech
- `main/perf.js`, `insight.js`, `tax.js`, `splits.js`, `market.js` – výpočty bez závislostí (výnosy, složení a výhled, daně, splity, burzovní kalendář)
- `src/` – UI (Preact): `widget.jsx`, `app.jsx` (okno aplikace), `pages/` (stránky), `kit.jsx` (stavební prvky okna), `ui.jsx` (prvky společné s widgetem),
  `settings-tabs.jsx`, `shared.js` (motivy, barvy, čísla), `i18n.js` (čeština; test hlídá, že nic nechybí)
- `static/` – HTML, CSS, lokální fonty/ikony se kopírují do `app/` při buildu
- `scripts/` – build UI, ikona, afterPack (ikona exe přes resedit), testy, náhledy

## Data
- `/api/v0/equity/account/summary` (hodnota, cash, P/L), `/api/v0/equity/positions`, `/api/v0/equity/history/dividends`
- Aplikace navíc: `/equity/history/orders|transactions|exports`, `/equity/orders`, `/equity/pies`, `/equity/metadata/instruments|exchanges`
  — každý endpoint má vlastní frontu podle limitu Trading 212, 429 se počká a zopakuje. Historie se stahuje jednou, pak jen nové položky.
- Nastavení, historie grafu, stažená historie účtu (`activity.json`, `metadata.json`) a šifrované klíče: `%APPDATA%\T212 Widget\`
- API nemá historii hodnoty portfolia → graf se nahrává lokálně od první synchronizace; denní P/L se počítá od poslední hodnoty před půlnocí.
- Změna u hodnoty se řídí zvoleným obdobím grafu (1D/1W/1M/1Y/ALL) a počítá se z rozdílu P/L, takže vklady a výběry ji nezkreslí. Když historie ještě nesahá tak daleko, ukazuje se „od <datum>“. ALL = celkový P/L.
- Najetím myší na graf se ukáže hodnota portfolia v danou chvíli a změna od začátku období (body doplněné z tržních cen jsou označené „odhad“).

## Bezpečnost
- **API klíč nikdy neopouští počítač.** Ukládá se jen do `credentials.bin` v datové složce aplikace (mimo projekt),
  šifrovaně přes Windows DPAPI / macOS Keychain. Když šifrování není k dispozici, klíč se neuloží vůbec — nikdy ne jako čistý text.
  Do okna (rendereru) se nevrací, neloguje se a posílá se jen na `live/demo.trading212.com` přes HTTPS.
- V repu ani v CI žádné klíče nejsou (testy používají smyšlené `KEY`/`SECRET`); `.gitignore` navíc blokuje soubory s daty aplikace.
- Testovací přepínače adres (`T212_BASE`, `T212_UPDATE_API`) fungují jen v testech, v nainstalované aplikaci se ignorují.
- Okna: sandbox, contextIsolation, přísná CSP, žádná navigace ani nová okna; externí odkazy jen na trading212.com a github.com.
- Aplikace volá jen čtecí endpointy (test to hlídá); jediný POST je žádost o CSV report. Data z API smí číst jen okno aplikace, metody jsou na whitelistu.
  CSV se stahuje z předpodepsaného odkazu bez API klíče a ukládá jen tam, kam ho uložíš.
- Aktualizace: instaluje se jen po potvrzení a jen soubor, jehož SHA-256 sedí s vydáním. Žádné přihlašovací údaje ke GitHubu aplikace nemá.

## Aktualizace
Aplikace sama hlídá GitHub Releases: při spuštění (tedy i po zapnutí počítače), po probuzení ze spánku,
každý den ve 12:00 a na tlačítko *Zkontrolovat aktualizace* (Nastavení → Systém, nebo menu v tray).
Když najde novější verzi, zeptá se — **Stáhnout a nainstalovat / Teď ne / Přeskočit tuto verzi**.
Stažený soubor se ověří proti velikosti a SHA-256 z vydání, pak:
- **Windows** — spustí se instalátor potichu (`/S --updated --force-run`), přepíše aplikaci a znovu ji spustí.
- **macOS** — rozbalí se `.zip`, po ukončení aplikace ji skript vymění (stará verze zůstane, dokud není nová na místě) a otevře.
  Aplikace musí běžet ze složky, kam může zapisovat (typicky `Aplikace`), ne přímo ze Stažených.

Aktualizace čtou veřejné GitHub Releases — **repozitář musí být veřejný** (žádný token se v aplikaci nezadává).
Dotaz i stahování probíhají v okně ve stylu aplikace (pozadí, barva, text podle nastavení).
`main/updater.js` + `src/update.jsx`, test: `node scripts/test-updater.js`, smoke v Electronu: `xvfb-run electron --no-sandbox scripts/smoke-update.js`.

## macOS
Stejná aplikace běží i na Macu: ikona v horní liště (klik = panel s widgetem, pravý klik = menu),
volitelně i plovoucí widget na ploše. `npm run dist:mac` (na Linuxu vznikne .app, podepsat ad-hoc přes `rcodesign sign`).

## GitHub build
`.github/workflows/ci.yml` — testy a build UI na každém pull requestu (Linux, Windows, macOS).

`.github/workflows/build.yml` — po pushnutí tagu `vX.Y.Z` GitHub sestaví Windows instalátor i macOS aplikace
(arm64 + x64, .zip a .dmg) a přiloží je k Release.
