# Chalk

Offline-first weightlifting log. Vue 3, TypeScript, Vite, IndexedDB. No server, no accounts.
Used on a phone, mid-workout, one-handed. Pushing `main` publishes the live app.

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Development server |
| `npm run check` | Lint, types, unit tests, build, browser tests. Run before every commit |
| `npm test` | Unit tests (`tests/`) |
| `npm run test:e2e` | Builds, then runs the browser tests (`e2e/`) in installed Chrome |

## Conventions

- **Real data:** never test against it. Browser tests start with an empty profile and made-up workouts.
- **Schema:** don't change the database version or saved record shapes without asking. New fields are
  optional, and a missing one keeps its old meaning.
- **Storage:** only `src/storage/indexeddb.ts` touches IndexedDB. Screens go through `src/store.ts`.
- **Records:** each has a UUID, an `updatedAt`, and a `deleted` flag. Deleting sets the flag.
- **Maths:** volume, records and estimated max live in `src/lib/stats.ts`, plate weights in
  `src/lib/stack.ts`, workout steps in `src/lib/session.ts`. Never recompute them in a component.
- **Counting:** warm-ups and drop sets don't count toward records or charts. Dumbbell weight is per
  hand; volume counts both. Pull-ups and dips add body weight to the estimate when it is logged.
- **Weights:** saved with the unit they were entered in. Convert only to display.
- **Undo, not confirm:** delete with `removeWithUndo`. Failed saves show a message; never swallow them.
- **Less code:** no new helper or component without two real uses. Ask before adding a dependency.

## UI rules

- Dark first, light follows the phone. Colours, spacing, type and radius come from the tokens at the
  top of `src/style.css`. No one-off values where a token fits.
- Yellow (`--act`) means "do this next" or "you are here". One yellow button per screen.
- After a set is logged, Undo sits in the rest bar. Pop-up messages must never cover the next set.
- Green `PR` marks a set that beat every earlier one. `recordMarks` in `stats.ts` decides.
- Flat rows with hairlines, not boxed cards. No gradients, emoji, confetti, streaks or pep talk.
- Touch targets are 48px or more; main actions sit at the bottom in `.cta` with `v-bottom-bar`.
- Numbers use `.num`. Weights and reps are the largest thing on the workout screen.
- The workout screen always shows exercise, set, weight, reps and last time. Matching last time is one tap.
- A chart needs a sentence that answers its question. Leave out numbers nobody acts on.
- Left is blue, right is orange and dashed, and both are always labelled.
- Plain labels in sentence case. Every list has an empty state that says what to do.
- Check 375px first, then 320px and 1440px, in dark and light, with visible keyboard focus.
