# DS02-P01 · przycisk A w RIDE i moście COMPETE/COOPERATE · propozycja (historyczna)

Zastąpione wdrożeniem w 74617b6: [DS02-P01](../../DS02-P01/README.md).

Wynika z DS02-D01 (wybór wariantu A). Odłożona, bo właściciel określił DS02-T02 jako tokenizację 1:1 bez zmian wizualnych (17.12.2026 15:00 UTC).

- Zakres: `ride-flow/ride.css` (przyciski akcji jazdy, dzień; noc bez zmian), `e5-program-bridge/bridge.css` (`.athlete button.primary`).
- Zmiana: twarz, krawędź 2px, cień i kształt pigułki przycisku A. Zakończ zachowuje własny kolor. Rozmiary bez zmian.
- Dowód lokalny na bazie c1b7fe6: różnice pikselowe tylko w obszarze przycisków (ride-active, ride-pause, bridge-compete, bridge-coop), 12 pozostałych stanów identycznych. ride-flow, bridge, activity-flow, r1-f, shared, tokens_check i DS01 Chromium exit 0. [przed-po.png](przed-po.png), [button-A.patch](button-A.patch).
- Do wdrożenia po DS02-T02 i potwierdzeniu właściciela. Patch trzeba przenieść na zmienne komponentowe T02.
