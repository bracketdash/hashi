# Hashi Solver

Hashi (Hashiwokakero, also sold as Bridges) is a grid of islands, each with a number. Join them with bridges: straight across or down, one or two between any pair, never crossing, until every island has as many bridges as its number and all of them are joined into one group.

1. Go here: https://bracketdash.github.io/hashi/
2. Pick the board size: 7 × 7, 9 × 9 or 11 × 11.
3. Tap a square, then a number from 1 to 8 to put an island there (× takes it away). On a keyboard, the arrow keys move and the digits place islands; Backspace, Delete or 0 clears.
4. Tap Solve to draw the bridges. If no answer fits, the bar turns red. If more than one does, it shows one and says so. An island that could never get its number, such as an 8 at the edge or a 3 that can only see a 1, turns red as soon as you place it.
5. Or tap *Show one bridge* for just the next one (or pair): the island that settles it is named, and the new bridge is green.
6. Or fill in a random puzzle, one with exactly one answer.
7. **Auto** keeps showing bridges until it's solved. With no puzzle in, it starts on a random one. Turn on *Auto goes on to another puzzle* to keep it going, and use the arrow at the top right to speed it up.

Undo goes back a step, whether that was Solve, one more bridge shown or a change to the puzzle, Clear empties the board, and the puzzle is saved in your browser. Changing size keeps the islands that still fit.

## How it works

Every pair of islands that can see each other across water is a place a bridge could go, with room for 0, 1 or 2. Before guessing, the solver narrows those down until nothing changes: an island can't get more than it needs, nor fewer than it could still reach; a bridge rules out any that would cross it; the islands must still be able to join up; and a finished group that isn't every island is a dead end (which is why two 1s never join each other). Then it tries each count for one undecided place, at the island with the fewest left, and narrows again. Most puzzles need few guesses or none. Looking for a second answer is how it knows there's more than one.

The random puzzles were made by growing a random set of bridges and keeping only puzzles with exactly one answer.

Showing one step at a time uses plainer rules than the solver, the kind you'd use by hand, and picks the first step they settle. When they settle nothing, it takes the likeliest place to look from the full answer and says that one is harder to see.

## Built with

[Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the Auto button, the number pad, the status bar, the help window and the light / dark / system switch. Its utils plugin saves the board with its Undo steps, finds a square's row and column, moves between squares with the arrow keys and picks a random puzzle different from the last. All of it loads from jsDelivr, and the switch for how fast Auto goes comes from [Hatchlings](https://github.com/bracketdash/hatchlings), so the folder is just the page, `app.js` (the page's code), `solver.js` (the rules and the solver), `puzzles.js` (the random puzzles) and `styles.css`. Open `index.html` straight from disk, or see it live.

Tests: `npm install`, then `npm test`. `tests/solver.test.js` checks the rules, and the solver against a plain search that tries every count on every bridge (on 400 random small boards, and on every 7 × 7 puzzle in `puzzles.js`), and that each random puzzle has exactly one answer and solves quickly. It also shows every puzzle a step at a time to the end, and checks that a step which gives a reason holds in every answer that fits what's shown, on puzzles with several answers. `tests/page.test.js` checks that `index.html` asks for the newest copy of each file. Run `npm run stamp` after changing one, so nobody's browser mixes the new page with an old file it had saved.
