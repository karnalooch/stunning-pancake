# MIG-MOBILE-PNG · ikony paska zakładek aplikacji mobilnej (krok 1: projekt)

Status: **tylko projekt**. Kod `mobile/`, zależności i CI niezmienione. Decyzja Adama: ikony rysujemy od nowa w stylu B (DS04-PNG: kreska 1,5, jeden kolor, przezroczyste PNG), bez konwersji dawnych SVG. Kontekst zakresu: [DS04-T02/SVG_ZAKRES.md](../DS04-T02/SVG_ZAKRES.md) (jedyny kod z SVG w aplikacji to `ProductTabIcon.tsx`).

## Zawartość

- [`plansza.png`](plansza.png) (źródło `plansza.html`): pasek zakładek obecnie (react-native-svg) i nowy, motyw jasny i ciemny, zoom 200% (pliki @2x w natywnych pikselach), powiększenie 4× na siatce pikseli, tabela kontrastów.
- [`icons/`](icons/) · 27 plików PNG RGBA (9 zestawów × 1x/2x/3x) · [`manifest.json`](manifest.json): mapowanie zakładka → pliki, dostępna nazwa, kolory, kontrasty, sha256 plików.
- [`scripts/generate_icons.py`](scripts/generate_icons.py) (deterministyczny generator, Pillow; geometria domu, roweru z barankiem, grupy i konta z DS04-PNG, kompas nowy) i [`scripts/make_plansza.py`](scripts/make_plansza.py). Plansza PNG: Chrome headless `--screenshot` z `plansza.html`, przycięta do 1400×1930.

## Zakładki aplikacji (`ProductTabBar`, `VISIBLE_TAB_NAMES`)

| Route | testID | Etykieta PL / EN (= dostępna nazwa) | Motyw ikony | Rozmiar 1x / 2x / 3x | Pliki (`icons/`) |
|---|---|---|---|---|---|
| `Today` | `tab-today` | Dzisiaj / Today | dom (jak „Dzisiaj” w belce DS-04) | 22 / 44 / 66 px | `tab-today[@2x\|@3x].png`, `tab-today-active[@2x\|@3x].png` |
| `Discover` | `tab-discover` | Odkrywaj / Discover | kompas (okrąg + igła) | 22 / 44 / 66 | `tab-discover*.png`, `tab-discover-active*.png` |
| `StartRide` | `tab-start-ride` | Start / Start ride | **rower szosowy z barankiem** (jak „Aktywności” DS-04) | 24 / 48 / 72 | `tab-start-ride[@2x\|@3x].png` (jedyny stan: biała ikona na pomarańczowym przycisku, kod nie zmienia koloru po focusie) |
| `Club` | `tab-club` | Klub / Club | troje kolarzy (jak „Organizacje”) | 22 / 44 / 66 | `tab-club*.png`, `tab-club-active*.png` |
| `You` | `tab-you` | Ty / You | sylwetka (jak „Konto”) | 22 / 44 / 66 | `tab-you*.png`, `tab-you-active*.png` |

**Rozmiar bazowy** wzięty z kodu: `ProductTabIcon` ma domyślnie `size=22`, a `ProductTabBar` przekazuje `24` dla `StartRide`. Pliki są renderowane natywnie dla każdej skali (nie skalowane z 24 px), kreska zawsze 1,5 dp. Android: `@3x` obsłuży xxhdpi, wyższe gęstości RN skaluje z `@3x`.

**Motyw jasny / ciemny.** Aplikacja ma motyw ciemny (`grandPrixNight.ts`), ale kolory paska pochodzą z `semantic.navigation.*` (`gpDeepSea` #0B1D33, `goldAmber` #D4A373, `gpGoldLight` #EDD9B0) i `action.*` (`cta` #DD6B33, `ctaDark` #9E4318), których motyw ciemny **nie nadpisuje**. Pasek jest więc identyczny w obu motywach i **jeden komplet plików obsługuje oba** (manifest: `theme_note`); dublowanie `day/`/`night/` byłoby martwą kopią. Jeśli kiedyś motyw ciemny zmieni te tokeny, wystarczy dodać katalog i parametr w generatorze.

Kolory plików: zwykła `#EDD9B0`, aktywna `#D4A373`, Start `#FFFFFF`. Stan aktywny niesie też 2 px górna kreska i pogrubiona etykieta (nie sam kolor). Stan naciśnięty zostaje w kodzie (`opacity: 0.72`, tło `ctaDark`).

## Kontrasty WCAG 2.1 (1.4.11, elementy graficzne ≥ 3:1), wzór WCAG na tokenach

| Para | Wynik |
|---|---|
| ikona zwykła #EDD9B0 / pasek #0B1D33 | **12,24 : 1** PASS |
| ikona aktywna #D4A373 / pasek #0B1D33 | **7,50 : 1** PASS |
| ikona zwykła naciśnięta (opacity 0,72) / pasek | **6,86 : 1** PASS |
| Start: biała ikona / #DD6B33 | **3,37 : 1** PASS (najniższy margines; tekst etykiety w tej parze to istniejący stan, poza zakresem) |
| Start: biała ikona / #9E4318 (naciśnięty) | **6,42 : 1** PASS |
| aktywna vs zwykła (sam kolor) | 1,63 : 1, dlatego stan ma dodatkowo górną kreskę i pogrubienie |
| pasek vs ekran jasny / ciemny | 15,37 : 1 / 1,00 : 1 (w ciemnym odcina go linia górna #7BA8B8, 6,57 : 1; w jasnym #6B5844, 2,51 : 1, istniejący stan) |

Kontrola plików (30 odczytów z manifestu): rozmiar zgodny, RGBA, róg przezroczysty (alfa 0), każdy niezerowy piksel ma dokładnie kolor tokenu, rdzeń kreski alfa 255. Wynik: 0 błędów.

## Plan wdrożenia (krok 2, osobna transza, `Auto-merge: manual`)

Pliki do zmiany w `mobile/` i okolic:

1. **Dodać** `mobile/assets/ui/tabs/*.png` (27 plików z `icons/`; nazwa katalogu do uzgodnienia z governance). Zmiana `mobile/assets/**` wpływa na artefakt natywny: CI zażąda dowodu Android (prebuild + debug compile), zgodnie z polityką kosztową tylko jako exact-SHA proof przez Gumball Proof Broker.
2. **`mobile/src/navigation/ProductTabIcon.tsx`**: usunąć `react-native-svg`; mapa `route × stan × skala` na `require(...)` (statyczne), `<Image source=... style={{ width: size, height: size }} accessible={false} accessibilityElementsHidden importantForAccessibility="no" />`. Dodać prop `focused` (dziś kolor jest przekazywany z zewnątrz; z PNG kolor jest „wypieczony”, więc prop `color` odpada).
3. **`mobile/src/navigation/ProductTabBar.tsx`**: przekazać `focused={isFocused}` zamiast `color`; rozmiar 22/24 bez zmian; etykieta nadal bierze `iconColor`.
4. Opcjonalnie rejestr zasobów (`src/assets/approvedAssets.ts`) i `assets/ASSET_GOVERNANCE_V1.json` (wymaga ID `*_vN`, provenance `human_authored`/`code_generated`, digest): do rozstrzygnięcia, czy ikony UI podlegają governance (dziś nie ma tam ikon zakładek). `approvedAssetContract.test.ts` dotyczy `assets/approved/v1`, więc nowy katalog go nie narusza.
5. **Zależności** (osobny, jawny krok, `mobile/package.json` + `pnpm-lock.yaml`): usunąć `react-native-svg` (^15.15.3) i `react-native-svg-transformer` (^1.5.3, devDependency). Sprawdzone: `react-native-svg` jest importowany tylko w `ProductTabIcon.tsx`; transformer nie jest podpięty w `metro.config.js`; jest tylko wzmianka `svg` w regule `moduleNameMapper` w `jest.config.js` (mock plików, nie zależność, zostawić). Wykonać `pnpm install` zgodnie z `packageManager: pnpm@12.4.2`, nie `npm`. Sprawdzić, czy żaden inny pakiet nie ma `react-native-svg` jako peer (`pnpm why react-native-svg`). Zmiana manifestów i lockfile wyklucza auto-merge.
6. **Dokumentacja**: `DS04-T02/SVG_ZAKRES.md` (pozycje 2 i 3 „Do decyzji”), ewentualnie indeks docs; guardy `check_docs_*`.

**Testy**
- Jest: zaktualizować/dodać test w `__tests__/navigation/` (kontrakt: `ProductTabIcon` nie importuje `react-native-svg`, zawiera wszystkie 5 tras × stany; pliki PNG z manifestu istnieją i mają rozmiary 22/44/66 i 24/48/72; `package.json` bez `react-native-svg*`). `productUxV2Shell.test.ts` bez zmian zachowania (testID, etykiety).
- Maestro: istniejące przepływy (`emulator-full-audit.yaml`) używają `id: tab-today|tab-discover|tab-start-ride|tab-club|tab-you`, więc nie zależą od ikon i **nie wymagają zmian**; dodać `takeScreenshot` paska w stanie zwykłym i aktywnym (np. w `emulator-full-audit.yaml` po przełączeniu zakładek) jako dowód wizualny emulatora; osobny przepływ niepotrzebny.
- Manualnie: emulator z ciemnym motywem i skalą czcionki 200%, sprawdzić ostrość @2x/@3x i brak rozmycia ikony Start (24 px na przycisku).

**Ryzyka**
- Kolor „wypieczony” w PNG: zmiana tokenów `navigation.*` wymaga regeneracji plików. Łagodzenie: generator + manifest z kolorami źródłowymi i test spójności kolorów z `semantic.ts`.
- Biała ikona Start na #DD6B33 ma 3,37 : 1 (spełnia 3:1, ale margines mały); zmiana `cta` poniżej 3:1 wymaga ciemnej ikony.
- Dostępność: ikony muszą pozostać dekoracyjne; nazwę niesie `accessibilityLabel` na `Pressable`.
- Skalowanie Androida na gęstościach pośrednich (np. 2,625): obrazy @3x są zmniejszane, krawędzie 1,5 dp mogą być lekko miękkie; sprawdzić na urządzeniu.
- Zmiana `mobile/assets/**` i manifestów uruchamia ścieżkę dowodu natywnego i wyklucza auto-merge; sam PR bez APK, bo Android tylko jako exact-SHA proof.
- Płyta „obecnie” na planszy odtworzona z kodu (czcionka etykiet systemowa), nie ze zrzutu z urządzenia.
