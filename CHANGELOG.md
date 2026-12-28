# Změny · Changes

Each version: `## X.Y.Z`, then `### cs` and `### en` with one `- ` line per change.
The release workflow publishes the section of the tagged version as the GitHub release notes,
and the update window in the app shows these lines (in the app's language).

## 2.0.1
### cs
- Nová ikonka aplikace ve stylu verze 2.0: zelený graf s tečkovaným rastrem na tmavém podkladu. Stejná je na ploše, v hlavním panelu, v oznamovací oblasti i uvnitř aplikace, a podle ní se změnila i úvodní animace
### en
- A new app icon in the style of version 2.0: a green chart with a dot pattern on a dark tile. It is the same on the desktop, the taskbar, in the tray and inside the app, and the start animation follows it

## 2.0.0
### cs
- Úplně nový vzhled aplikace i widgetu: nové písmo, velký graf bez rámečků, plovoucí menu, motivy Studio, Denní světlo a Podle systému; pozadí se jemně zbarví podle toho, jak se dnes daří
- Nová stránka Analýza: srovnání s indexem (MSCI World, S&P 500 a další), největší propad, výnos tvých peněz a co by bylo, kdyby šly peníze do indexu
- Složení portfolia i s obsahem fondů: sektory, firmy, měny a země
- Výhled dividend na 12 měsíců a kalkulačka vyvážení podle cílových vah
- Poznámky u instrumentů s připomínkou a týdenní souhrn v sobotu ráno
- Skrytí částek jedním klikem (Ctrl+Shift+H), procenta zůstanou
- Rychlé hledání (Ctrl+K) umí i stránky a akce, Ctrl+1 až 9 přepíná stránky, celá aplikace jde ovládat z klávesnice
- Daně: přepočet jednotným kurzem u účtů mimo Kč, zohlednění splitů akcií a export pro Excel
- Graf výkonnosti jde uložit jako obrázek jen s procenty
- Přesnější výnosy při vkladech a výběrech, svátky a zkrácené dny burz, spolehlivější stahování při výpadku sítě
- Nová instalace píše čísla česky (1 284 640,50); kdo aplikaci už má, tomu formát zůstane
### en
- A completely new look of the app and the widget: new typeface, a large chart without boxes, a floating menu, the themes Studio, Daylight and Like the system; the background takes a hint of colour from how the day goes
- New Analysis page: comparison with an index (MSCI World, S&P 500 and more), the deepest fall, the return on your money and what the index would have made of it
- What the portfolio is made of with funds opened up: sectors, companies, currencies and countries
- Dividend forecast for 12 months and a rebalancing calculator for target weights
- Notes on instruments with a reminder and a weekly summary on Saturday morning
- Hide amounts with one click (Ctrl+Shift+H), percentages stay
- Quick search (Ctrl+K) also finds pages and actions, Ctrl+1 to 9 switches pages, the whole app works from the keyboard
- Taxes: yearly tax-office rate for accounts outside CZK, stock splits taken into account and an export for Excel
- The performance chart can be saved as a picture with percentages only
- More accurate returns around deposits and withdrawals, exchange holidays and short days, more reliable downloads when the network fails
- A new installation writes numbers the Czech way (1 284 640,50); existing ones keep their format

## 1.11.1
### cs
- Heatmapa Nasdaq-100 se znovu načte: Wikipedie z článku odstranila tabulku firem, seznam se teď bere přímo z Nasdaq (záložně Slickcharts), sektory ze seznamu S&P 500 a Yahoo
### en
- The Nasdaq-100 heatmap loads again: Wikipedia removed the components table, the list now comes from Nasdaq (Slickcharts as a fallback), sectors from the S&P 500 list and Yahoo

## 1.11.0
### cs
- Heatmapy: kromě S&P 500 i Nasdaq-100, Dow Jones, DAX 40, EURO STOXX 50, FTSE 100 a heatmapa vlastního portfolia
- Cenové alerty umí víc pravidel: denní pohyb, cena nad / pod úrovní a růst nebo pokles o X % od průměrné nákupní ceny
- Alerty u akcií mimo portfolio a watchlist se kontrolují i bez otevřených pozic
### en
- Heatmaps: besides the S&P 500 also Nasdaq-100, Dow Jones, DAX 40, EURO STOXX 50, FTSE 100 and a heatmap of your own portfolio
- Price alerts support several rules: daily move, price above / below a level and up or down X % from your average buy price
- Alerts on instruments outside the portfolio and watchlist are checked even without open positions

## 1.10.2
### cs
- Grafy mají i období 6M a YTD (portfolio v aplikaci i ve widgetu, grafy instrumentů)
- Oznámení z kalendáře chodí jen pro pozice a instrumenty se zapnutými novinkami — samotný watchlist je tichý
### en
- Charts also offer 6M and YTD (portfolio in the app and the widget, instrument charts)
- Calendar notifications only for holdings and instruments with news switched on — the watchlist alone stays quiet

## 1.10.1
### cs
- Novinky se dají zapnout nebo vypnout u každého instrumentu ikonou novin (vedle hvězdičky a zvonečku, i ve watchlistu)
- Pozice mají novinky zapnuté automaticky, akcie z watchlistu jen když si je zapneš
### en
- News can be switched on or off per instrument with the newspaper icon (next to the star and bell, also in the watchlist)
- Holdings follow news by default, watchlist instruments only when you switch it on

## 1.10.0
### cs
- Nová záložka Heatmapa S&P 500: aktuální složení indexu podle tržní kapitalizace, rozdělené podle sektorů a odvětví, s proklikem na akcie
- Novinky jen o konkrétní firmě: zprávy musí mít štítek daného tickeru (žádné Atossa místo Atosu, žádné „grab a share“)
- Levé menu jde upravit: přetažením změníš pořadí, záložky můžeš skrýt (Nastavení → Vzhled → Menu nebo pravým tlačítkem v menu)
### en
- New S&P 500 heatmap tab: the current index make-up sized by market cap, grouped by sector and industry, click through to each stock
- News only about the exact company: articles must be tagged with that ticker (no Atossa for Atos, no “grab a share”)
- The left menu can be customised: drag to reorder, hide tabs (Settings → Appearance → Menu or right-click the menu)

## 1.9.9
### cs
- Nová sekce Novinky: dlaždice s obrázkem, nadpisem a úryvkem článku, od nejnovějších, s tlačítkem Číst
- Víc zdrojů: Yahoo Finance (Reuters, AP, Zacks, Simply Wall St, GuruFocus, GlobeNewswire…), Google News a česká média
- Každý zdroj jde vypnout v Novinky → Zdroje; vypnuté zdroje neposílají ani oznámení
- Kliknutí na oznámení o zprávě otevře článek přímo v Novinkách
### en
- New News section: tiles with picture, headline and a snippet, newest first, with a Read button
- More sources: Yahoo Finance (Reuters, AP, Zacks, Simply Wall St, GuruFocus, GlobeNewswire…), Google News and Czech media
- Every source can be switched off in News → Sources; switched-off sources send no notifications either
- Clicking a news notification opens the article in News

## 1.9.8
### cs
- Okno s aktualizací ukazuje, co je nového — po řádcích, za všechny verze od té tvojí
### en
- The update window lists what’s new — line by line, for every version since yours

## 1.9.7
### cs
- Systémová oznámení ve Windows a macOS: cenové alerty, zprávy a události z kalendáře
- Platí pro pozice i watchlist, dají se zapnout po typech v Nastavení → Systém
- Kalendář nově zahrnuje i akcie z watchlistu
### en
- System notifications on Windows and macOS: price alerts, news and calendar events
- Covers holdings and the watchlist, switchable per type in Settings → System
- The calendar now includes watchlist instruments

## 1.9.6
### cs
- Graf u pozic v přehledu ukazuje poslední seanci od openu do close
### en
- The holdings chart on the overview shows the last session, open to close

## 1.9.5
### cs
- Synchronizace znovu prochází posledních 45 dní plateb a převodů, aby nic nechybělo v čistých vkladech
### en
- Sync re-reads the last 45 days of payments and transfers so net deposits don’t miss anything
