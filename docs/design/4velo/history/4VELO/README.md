**Aktualizacja po E5.10** — przed każdym krokiem przeczytaj [plan i dziennik](docs/Kontrola_E5/Plan.md), zapisz zakres, źródła i kryteria sprawdzenia oraz pokaż plan właścicielowi. Po pracy porównaj wynik z planem i zapisz dowody oraz luki. Bieżące zadanie to E5.10 R1 A, powitanie z dwiema drogami dostępu. E5.11 wstrzymane. Poniżej zachowano wcześniejszy stan.

# 4VELO · E5.10 · pierwsze uruchomienie · do oceny

Uruchom prototype/index.html lub z katalogu prototype uruchom python -m http.server 4189 --bind 127.0.0.1 i wejdź na http://127.0.0.1:4189/. Panel scenariuszy jest pod telefonem na małym ekranie. „Od początku” przywraca powitanie. Przejdź przez filary i ustawienia lub pomiń przewodnik. Podczas sprawdzania wybierz „Przerwij próbę”, a potem „Wróć do 4VELO” lub „Zasady zmieniły się”. Odświeżenie w tej samej karcie pamięta etap, o ile działa sessionStorage. Nie zapamiętuje potwierdzenia konta ani ustawień dłoni i haptyki po odświeżeniu.

Prototyp nie prowadzi rejestracji, nie pobiera danych, nie akceptuje dokumentów i nie nadaje uprawnień. Przykładowy wynik sprawdzenia po 1,5 s zastępuje odpowiedź systemu. Potwierdzone warunki i treści prawne nie są dostępne. Pomoc i prawa osoby mają wejście bez konta, bez wysyłki sprawy. Ustawienia są opcjonalne. Wybrana dłoń i haptyka przechodzą do Dzisiaj w trakcie tej samej próby. Próbkę kończy wejście do przygotowania jazdy. Przyciski pozostałych funkcji mają zakres E5.09, bez ruchu R10, logowania, rejestracji trasy lub integracji.

FIG w design zawiera na ostatniej stronie 5 edytowalnych plansz pustego Dzisiaj i 4 główne widoki koncepcyjne przy 390 px. Interakcje, pozostałe stany i finalne brzmienie tekstów są w HTML. Pliki w previews pochodzą z HTML. Kontrola_E5 w docs ma dodatkową kolumnę z dowodami E5.10. Poprzednie statusy i Kontrola.md opisują bazę E5.09. Projekt nie zmienia wcześniejszych odbiorów. PRODUCT-07E i E5 w toku, 0/20, E6 wstrzymane. SOURCE VERIFICATION INCOMPLETE. GAP-05F-12 i BL-06 OPEN. Nadal brak pełnego MASTER STATE v2.19 i jego załącznika A.

Test w Chromium z Playwright, node tests/first.cjs http://127.0.0.1:4189/ przy działającym serwerze i Chromium w /usr/bin/chromium. Przejścia 320–454, klawiatura i wybór haptyki. Pozostają testy sprzętowe, działanie wibracji, czytniki ekranu i pełna dostępność.

Na GitHubie tylko zawartość prototype, gałąź design/423-first-run w karnalooch/stunning-pancake. Issue #423. Bez PR ani wdrożenia. Źródła FIG, dowody robocze i rejestr pozostają w tej dostawie lokalnej.
