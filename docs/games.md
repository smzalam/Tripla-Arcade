# Game rules — the two new games

These are the specs the engine (`packages/engine`) implements. The Guide page and Details modal show the same rules to players.
Tic Tac Toe, Ultimate Tic Tac Toe and Connect 4 use their usual rules as the "standard" rules.

Shared engine terms used below:

- **Map:** which cells exist. Missing ("void") cells make non-square boards.
- **Wall:** a blocked edge between two neighbouring cells. Neighbours include diagonal ones, so a wall can block a diagonal step.
- **Special cell:** a cell with an effect (themed on a historical event) that triggers when a piece lands on it.

---

## Quack Quad (4th game, original)

Two players, each with **2 ducks**, glide across a pond and claim the cells they stop on.

**Setup**

- Default map: 6×6. Each map defines the start cells (default: each player's ducks start in two opposite corners).
- The cells the ducks start on are claimed by their owner.

**On your turn**

1. Pick one of your ducks and one of the **8 directions**.
2. The duck **glides** in that direction until the next step is blocked by the edge of the map, a void cell, a wall, or **any** duck. It can't stop part-way.
3. It must move at least one cell. A direction that would not move the duck is not a valid move.
4. The cell where it stops becomes **claimed by you**, even if your opponent had claimed it (it flips to you).

**Winning (standard rules)**

- The first player with a **quad**, i.e. 2×2 square of their own claimed cells with no walls between those four cells, wins at once.
- **Turn cap:** if no quad after 30 moves each, whoever has the most claimed cells wins; if equal, it's a draw.
- If you have no valid moves, you pass. If neither player can move, the game ends and the turn-cap rule decides it.

**Timer:** when your turn timer runs out, a random valid (duck, direction) move is made for you. 3 timeouts in a row = forfeit.

**Daily twists (examples)**

- Win-rule variants: a line of 4 claimed cells; an L-shape instead of a square; the quad must include a special cell; most claims after 20 moves
- Special cells: _whirlpool_ (glide again in the same direction), _reed bed_ (also claim the cells directly next to it), _thin ice_ (that duck can't move next turn)
- Power-ups: _Double Glide_ (move twice this turn), _Decoy_ (place a blocker on an empty cell for 2 turns), _Swap_ (swap one of your ducks with one of your opponent's)

---

## Quill Thrill (typing race)

Two players type the **same passage** at the same time. It's real-time, not turn-based.

**Flow**

1. Both players are ready → the server picks the passage (about 150–300 characters) and sends a start time → a 3-2-1 countdown on both screens.
2. Type the passage. Correct characters turn green. **A typo blocks progress**: the input turns red until you fix it.
3. Each player's progress is shown on a shared track.
4. The first to type the last character wins. **Time limit:** 120 seconds; if no one finishes, whoever got furthest wins.

**Stats**

- **WPM** = (correct characters ÷ 5) ÷ minutes taken
- **Accuracy** = correct keystrokes ÷ total keystrokes

**Server checks (anti-cheat)**

- Clients send "typed up to character N" about 5 times a second; the server holds the real progress.
- Reject reports faster than ~250 WPM and sudden big jumps (pasting). Disable paste in the input.

**Daily twists**

| Board-game feature | Quill Thrill version                                                                                                                                      |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Map                | Kind of passage: historical speech, code snippet, numbers, tongue-twister                                                                                 |
| Walls              | Obstacle words: type them twice, in ALL CAPS, or full of punctuation                                                                                      |
| Special cells      | A highlighted word tied to the day's historical event. Typing it gives a boost (your next word auto-completes) or a penalty (your next word is scrambled) |
| Power-ups          | Blur the opponent's next 3 words; scramble their next word; auto-type one word for yourself                                                               |
| Daily win rule     | First to finish / first to finish with at least 95% accuracy / fewest mistakes                                                                            |
| Turn timer         | Doesn't apply; the race time limit is used instead                                                                                                        |
