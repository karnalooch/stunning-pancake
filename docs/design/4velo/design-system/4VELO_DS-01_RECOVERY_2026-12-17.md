# 4VELO · DS-01 · stan odzyskiwania z 17 grudnia 2026

ALPINE IVORY · PRODUCT-07E w toku · odbiór 0/20 · SOURCE VERIFICATION INCOMPLETE

## Potwierdzone w GitHub

Gałąź design/423-first-run, baza c6c723d8b5b070686d491cd7d8e346065420f3ce. [DS-00](https://github.com/karnalooch/stunning-pancake/blob/c6c723d8b5b070686d491cd7d8e346065420f3ce/docs/design/4velo/design-system/4VELO_MASTER_STATE_2026-12-17_DS-00_CLOSED.md) pozostaje zamknięty. E3 odebrano wizualnie. Zachować wcześniejsze decyzje, bramki, GAP-05F-12 i BL-06.

[Audyt DS-01](https://github.com/karnalooch/stunning-pancake/blob/c6c723d8b5b070686d491cd7d8e346065420f3ce/docs/design/4velo/Kontrola_E5/E5-DS-01.md) opisuje wspólną nawigację prototypów. W docs/design/prototypes/e5-10/shared/navigation.js pięć pozycji PERSONAL tworzy dolną belkę. Mapa jest osobnym przyciskiem. Aktywny przycisk otrzymuje aria-current. Sam atrybut nie potwierdza zachowania fokusu po zmianie widoku.

## Luka w dowodach

Poprzednia sesja Work raportowała poprawkę fokusu aktywnej Mapy oraz 30 wariantów, 108 prób geometrii i 18 aktywacji klawiaturą. Nie odzyskano plików poprawki ani oryginału 4VELO_MASTER_STATE_2026-12-17_DS-01.md. W sprawdzonym shared/check.py brak jawnych odwołań do focus, activeElement i keyboard. Nie powtórzono testów. CI niezweryfikowane. Ta notatka nie zamyka DS-01.

## Jeden kolejny krok

Porównać zachowanie fokusu po aktywacji Mapy klawiaturą w R1 F i e5-program-bridge z raportem poprzedniej sesji. Sprawdzić faktyczny aktywny element po renderowaniu, dostępność kolejnego kroku klawiaturą oraz powrót. Zachować wynik i wersję badanych plików. Nie odtwarzać DS-00 ani belki. Bez zmian aplikacji, migracji i nowego PR.
