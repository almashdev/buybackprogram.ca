# Change record: REQ-111 cookie jar game (kit 0.45.1, no migration)

- The prize games rotate through a ninth game, "Guess the cookies" (kit `games/Jar`, three guesses, every guess wins). The prize is drawn by the database (`POST /api/game`), and the game kind is only the browser's show, so no migration is needed: `jar` joins `GameKind` and `GAMES` (`src/features/games/rules.ts`) and gets its words in `GameGate.tsx`.
- Test: src/features/games/rules.test.ts (nine games, each once before one repeats).

## For sellers
- A new game, "Guess the cookies", joins the prize games. Every guess still wins a bonus on your sale.
