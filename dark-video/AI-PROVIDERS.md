# DARK VIDEO — integracja dostawców AI

Ten dokument definiuje kontrakt serwera, z którym łączy się interfejs DARK VIDEO. **Sam interfejs nie zawiera dostawców ani ich kluczy API.** W repozytorium trzeba wdrożyć backend zgodny z poniższym kontraktem i skonfigurować poświadczenia po stronie serwera, zanim generowanie AI będzie działać produkcyjnie.

## Bezpieczeństwo i koszty

- Klucze ElevenLabs, Azure Speech, OpenAI, dostawców obrazów lub wideo przechowuj wyłącznie jako sekrety backendu. Nigdy nie wysyłaj ich do przeglądarki.
- Wszystkie endpointy muszą działać przez HTTPS, sprawdzać autoryzację, limity, typy i rozmiary danych oraz ograniczać CORS do domeny aplikacji. Interfejs wysyła token jako `Authorization: Bearer ...`; pole tokenu jest tylko sesyjne i nigdy nie zapisuje go w pamięci trwałej.
- Przed każdym generowaniem aplikacja wywołuje `POST /api/ai/quote`. Backend zwraca rzeczywistą wycenę dla konkretnego żądania. Dla usługi bezpłatnej zwraca kwotę `0`.
- Dla kwoty większej od zera interfejs pyta użytkownika o potwierdzenie konkretnej kwoty. Dopiero potem wysyła jednorazowy token w nagłówku `X-AI-Cost-Consent`.
- Token zgody musi być krótkotrwały, jednorazowy i przypisany po stronie serwera do użytkownika, endpointu, skrótu treści żądania, ceny i waluty. Backend ma ponownie sprawdzić cenę przed uruchomieniem zadania. Nie przyjmuj samego tekstu zgody od klienta jako autoryzacji.
- Jeśli backend nie potrafi podać wiarygodnej wyceny lub tokenu zgody, generowanie ma zostać zablokowane.

## Endpoint 1 — wycena

`POST /api/ai/quote`

Żądanie JSON:

```json
{
  "endpoint": "/api/ai/tts",
  "payload": {
    "text": "Przykładowy tekst narracji",
    "language": "pl-PL"
  }
}
```

Odpowiedź JSON:

```json
{
  "amount": 0.0,
  "currency": "PLN",
  "description": "Lektor polski — 120 słów",
  "quoteId": "quote-id",
  "consentToken": "jednorazowy-token"
}
```

W przypadku płatnej usługi `amount` musi odzwierciedlać rzeczywistą cenę, a `consentToken` musi być jednorazowy. Nie zwracaj tokenu dla wyceny, której backend nie potrafi zagwarantować.

## Endpoint 2 — naturalny polski lektor

`POST /api/ai/tts`

Nagłówek przy płatnym żądaniu: `X-AI-Cost-Consent: <consentToken>`

Żądanie JSON:

```json
{
  "text": "Tekst jednej sceny",
  "language": "pl-PL",
  "voice": "opcjonalny-identyfikator-głosu",
  "style": "mroczny",
  "rate": 1.0,
  "costQuoteId": "quote-id"
}
```

Odpowiedź: surowe bajty pliku audio z poprawnym `Content-Type`, np. `audio/mpeg`, `audio/wav` lub `audio/ogg`. Jeden plik odpowiada jednej scenie. Backend powinien zwracać naturalny głos polski i nie może po cichu zastępować go głosem systemowym.

## Endpoint 3 — obraz AI

`POST /api/ai/image`

Żądanie JSON:

```json
{
  "prompt": "Opis obrazu i kadru",
  "scene": { "title": "Scena", "narration": "Narracja", "seconds": 12 },
  "project": { "title": "Projekt", "format": "16:9", "tone": "mroczny" },
  "costQuoteId": "quote-id"
}
```

Odpowiedź: surowy plik obrazu, np. `image/png` lub `image/jpeg`.

## Endpoint 4 — wideo AI

`POST /api/ai/video`

Żądanie ma taki sam kształt jak dla obrazu. Odpowiedź: surowy plik wideo, np. `video/mp4` lub `video/webm`. Backend powinien zwrócić gotowy plik albo czekać po stronie serwera na zakończenie zadania; nie może zwracać fałszywego pustego pliku jako sukcesu.

## Integracja w aplikacji

- Wygenerowany obraz lub klip jest przypisywany do konkretnej sceny i zapisywany w IndexedDB przeglądarki.
- Plik lektora jest zapisywany osobno dla każdej sceny; aplikacja odtwarza go w podglądzie i zachowuje po ponownym otwarciu projektu w tej samej przeglądarce.
- Miksowanie WAV odbywa się lokalnie w przeglądarce: lektor jest układany w kolejności scen, a muzyka otrzymuje ustawioną głośność, fade-in i fade-out.
- Pliki lokalne nie są automatycznie dostępne na innym urządzeniu ani po wyczyszczeniu danych witryny. Przed produkcyjnym renderem backend musi otrzymać rzeczywiste pliki, nie tylko nazwy zapisane w JSON.

## Co pozostaje do wdrożenia po stronie serwera

Ten kontrakt jest interfejsem integracyjnym. Nie oznacza, że dostawca TTS, obrazów lub wideo jest już podłączony. Potrzebne są: implementacja endpointów, wybór dostawców, bezpieczne sekrety, obsługa zadań długotrwałych wideo, limity i testy integracyjne. Dopiero po wdrożeniu tych elementów można potwierdzić działanie generowania w środowisku produkcyjnym.
