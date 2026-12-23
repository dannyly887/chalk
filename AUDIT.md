# Chalk audit

Phase 1 only. No app code was changed.

**How it was checked:** I read all of `src/`, ran the type check, tests and build, then drove the production
build in throwaway Chrome profiles at 375 x 812 and 320 x 568 with real tap events and made-up data.
"Ran" means I saw it happen. "Read" means it is clear from the code but I did not trigger it.
Nothing was tested on a real phone, and your own workouts were never touched.

Effort: S under an hour, M a few hours, L a day or more. Risk is the chance the fix breaks something that works.

> **Status, December 23, 2026:** everything in section 8 was approved and done on the `audit-and-cleanup` branch.
> Findings and line numbers below describe the app before that work. Section 6 still needs a real phone.

## Corrections to the brief

- **No server, database host or auth.** It is a static Vue 3 + TypeScript + Vite app. Data sits in IndexedDB on
  the phone, so missing auth checks and SQL injection do not apply.
- **The split is push, pull, legs, upper, lower**, with A/B versions of Upper and Lower. Not PPL only.
- **Dumbbells go to 52.5 lb** in the app, which is the Bowflex 552 maximum.
- **There is no HANDOFF.md.** `README.md` and `PLAN.md` exist and match the code.
- **Tests exist:** 55, all passing, covering logic and storage. None cover the screens.

Data model: `exercises`, `routines`, `workouts`, `gyms`, `bodyweights`, `settings`. Every row has a UUID, `updatedAt`
and `deleted`. A workout holds items, an item holds set groups, a group holds one entry (both) or two (left, right).
The workout in progress and rest timer are stored separately, on the phone only.

## 1. Bugs and risks, ranked

### High

**1. A double tap logs the next set too** · `src/views/WorkoutView.vue:83-113`, `:336` · S · low risk · Ran
Two taps 40 ms apart saved set 1 and set 2, then jumped to the next exercise. The same set is never saved twice, but
a set you did not do is recorded, and it feeds records and next time's prefill. Undo reverses only the second.
Fix: ignore a second log within about 500 ms.

**2. Removing a set from a past workout is instant and permanent** · `src/views/SessionView.vue:50-58`, `:94` · S · low · Ran
No confirmation and no undo. Removing the last set deletes the whole workout without saying so.
Fix: an Undo toast that puts back the set, or the workout.

**3. Toasts cover the main button** · `src/App.vue:29-38`, `src/style.css:120` · S · low · Ran
After saving a workout, the toast covers Start on the Train screen for 3.5 seconds. The "new version is ready" message
sits in the same place and has no close button, so it blocks Start until you update (Read).
Fix: place toasts above the page's bottom button, and make the update message dismissible.

**4. No rest sound after a refresh** · `src/rest.ts:73-88` · S · low · Ran
The countdown survives, but the beeps are not scheduled again: 3 queued before the reload, 0 after.
Fix: schedule them on load, and again on the first tap, since browsers block sound until then.

**5. The rest beep can sound late** · `src/rest.ts:20-42`, `:78-87` · S · low · Ran (simulated)
Beeps are queued on the audio clock. When I paused that clock for 5 seconds, the beep moved about 5 seconds late.
Phones usually pause it when locked, so you could unlock to a beep for a rest that is already over.
Fix: reschedule or cancel when the app becomes visible again.

**6. Sets of 0 reps, or 0 lb on a weighted lift, are accepted** · `src/views/WorkoutView.vue:326-327` · S · low · Ran
Dumbbell lifts start at 0 lb the first time, so one tap logs "0 x 6". A set of 0 reps counts as a working set.
Fix: require at least 1 rep, and ask for a weight on the first set of a weighted exercise.

### Medium

**7. Dumbbell volume is half what it should be** · `src/lib/format.ts:51`, `src/lib/stats.ts:126-137` · M · medium · Ran
Two 20 lb dumbbells for 10 reps count as 200 lb. The same work logged left and right counts as 400 lb. Nothing on
screen says whether the weight is per dumbbell.
Fix: label it "each", and count both. The app must know which lifts use one dumbbell (goblet squat), so this needs a
new optional field on exercises. **Schema question 1.**

**8. Drop sets count toward records, though the app says they don't** · `src/lib/stats.ts:23`, `src/views/WorkoutView.vue:125` · S · medium · Ran
100 x 8 followed by a 50 x 20 drop set gives "Most reps: 20". The label says "Counts toward volume only".
Fix: leave drop sets out of records and charts, but keep them in volume.

**9. Weighted pull-up estimates ignore your body weight** · `src/lib/stats.ts:57` · M · medium · Ran
+25 lb x 6 shows an estimated max of 30 lb. Body-weight sets add 0 to volume.
Fix: use the body weight log, or hide the estimate for body-weight lifts. **Question 2.**

**10. A workout left open keeps counting** · `src/store.ts:164` · S · low · Ran
Finishing 14 hours later saved "1 set, 14 h 0 min". Nothing asks about an old workout when you return.
Fix: end it at the last logged set, and offer to finish it if that was hours ago.

**11. A failed save is not retried** · `src/store.ts:143-150` · S · low · Ran
With storage made to fail, the set showed as logged and an error appeared, but it stayed unsaved after storage
recovered. The next change saves everything, so it is lost only if the app closes first.
Fix: mark it saved only once it is, and retry.

**12. Switching lb and kg changes planned weights** · `src/lib/units.ts:12-14`, `src/store.ts:177-182` · S · low · Ran
135 lb becomes 61 kg, then 134.5 lb. It stops there. 9 of 15 dumbbell settings also change, such as 52.5 to 53.
**Logged sets are never altered.** Fix: remember the original until you edit it.

**13. Switching lb to Plate # and back loses the number** · `src/views/WorkoutView.vue:260-270` · S · low · Ran
41 lb becomes 40, for every set still to do. Fix: keep the typed weight until you change the plate.

**14. Backups are easy to forget, and skip the current workout** · `src/store.ts:184-186`, `src/views/SettingsView.vue:117` · S · low · Ran
The phone holds the only copy, and the reminder is a line in Settings. Exporting mid-workout leaves that workout out
without telling you. Fix: a reminder after several workouts without a backup, and a note when one is in progress.

**15. Unsaved typing is lost when a sheet closes** · `src/views/WorkoutView.vue:399-402`, `src/components/ExerciseForm.vue`, `src/views/SettingsView.vue:137` · S · low · Ran for notes, Read for the rest
Closing the note sheet with X or a tap outside discards the text. Fix: save notes on close, and keep form drafts.

### Low

**16. History slows down as it grows** · `src/views/HistoryView.vue:24-35` · S · low · Ran
Every workout is drawn at once, and totals are worked out twice per row. With 1,000 workouts (about four years) and a
4x slower processor it took 2.3 s. Fix: show recent months first.

**17. The workout screen redraws four times a second** · `src/rest.ts:76`, `src/views/WorkoutView.vue:284` · S · low · Read
The clock lives in the 475-line screen component. Fix: move it into its own small component.

**18. Save errors are dimmed behind sheets** · `src/components/Sheet.vue`, `src/App.vue:29` · S · low · Ran
If Save workout fails, the message is readable but greyed out behind the sheet. Fix: show it inside the sheet.

**19. A leftover Undo after discarding** · `src/views/WorkoutView.vue:227-231` · S · low · Ran
"Logged... Undo" stays after you discard the workout, and does nothing. Fix: clear it, and offer Undo for the discard.

**20. Export has no failure message** · `src/views/SettingsView.vue:26-36` · S · low · Read
If building the file fails, nothing happens on screen. Fix: catch it and say so.

**21. The next database change would crash on existing phones** · `src/storage/indexeddb.ts:13-20` · S · low · Read
The upgrade step always creates every table, so raising the version would fail. Harmless today.
Fix: create tables only when upgrading from version 0, before any schema change.

**22. Security warnings in test tools** · `package.json` · M · medium · Ran
`npm audit` lists 7 (2 critical), all in development tools. What ships to your phone has 0. The fix is Vitest 4, a
major upgrade. No secrets, raw HTML injection or type-check bypasses were found.

## 2. Lifting-specific checks

| Question | Answer |
|---|---|
| Survives refresh, app switch, lost connection? | **Yes.** Kept after a reload in the same instant as the tap, and after killing the browser 120 ms later. It works with the network off. |
| Can a double tap save a set twice? | **Not the same set, but it logs the next one** (1). Double-tapping Save workout is safe. |
| Volume, records and 1RM correct, in one place? | **Mostly.** All in `stats.ts` and match hand calculations, except 7, 8 and 9. Volume is repeated at `stats.ts:89`. |
| Warm-ups | Correctly left out. |
| Edited and deleted sets | Correct. Nothing is cached, so records recalculate. |
| Sets over 12 reps | Left out of 1RM on purpose. |
| lb/kg stored without drift? | **Yes for logged sets**, stored as entered. Planned sets drift (12). |
| Local time, and crossing midnight? | **Yes.** 11:30 pm to 12:40 am is one workout on the day it started. In another time zone, old workouts can show on a different day (question 4). |
| Rest timer accurate after locking? | **The countdown, yes:** it uses an end time and caught up within half a second. The sound, no (4, 5). |
| Does editing a routine change past workouts? | **No.** Compared before and after. Renaming an exercise does rename it in history. |

## 3. Code slop

No dead code, unused dependencies, TODO stubs, mock data or leftover debug logs. The real problems:

- **C1. Unreadable templates.** 117 lines are over 160 characters, the longest 458 (`BodyView.vue`). This is the main
  reason the code feels messy. M, low risk.
- **C2. No linter or formatter.** Nothing enforces a style. S, low, needs a dependency.
- **C3. `WorkoutView.vue` does too much:** 475 lines covering logging, plates, swaps, seven sheets and styles. Split
  out the plate logic, set list, dock and sheets. L, medium.
- **C4. `SettingsView.vue` mixes three features:** preferences, backup and the gym editor. M, low.
- **C5. Repeated logic:**
  - Plate entry: `WorkoutView.vue:248-270`, `SessionView.vue:31-39`. M, medium
  - "#8+ RIR 2" text: `WorkoutView.vue:271`, `SessionView.vue:73`. S, low
  - Default 2 x 6-8 target: `WorkoutView.vue:196`, `RoutineView.vue:47`. S, low
  - "Last done" lookup: `ProgressView.vue:20`, `SwapSheet.vue:15`. S, low
  - Exercise search: `ProgressView.vue:25`, `ExercisePicker.vue:19`. S, low
  - Two different reps-in-reserve pickers: `WorkoutView.vue:329`, `SessionView.vue:91`. S, low
- **C6. 67 "trust me, it's not empty" marks (`!`)**, mostly in `SessionView.vue` (18) and `RoutineView.vue` (15), plus one
  forced type at `store.ts:149`. M, low.
- **C7. Volume lives in the wrong file:** `volumeIn` is in `format.ts:51`, not `stats.ts`. S, low.

## 4. UI

- **U1. It looks generic because everything has equal weight.** Every screen is the same stack of white rounded boxes,
  so the thing you came for never stands out. L, medium.
- **U2. No shared scale.** 12 font sizes, 8 corner radii and 12 button heights are typed in by hand. Colours do use
  shared tokens, apart from a few. M, low.
- **U3. No way to see an exercise's history from the workout** (your flow 2). You get one "Last" line. More takes
  leaving the workout, then Progress, then finding the exercise. Fix: tap the exercise name. S, low.
- **U4. No overall list of records** (your flow 3). You open exercises one at a time. Fix: recent records at the top of
  Progress. M, low.
- **U5. The "Last" line wraps badly** for left/right lifts, splitting "50 x 7" across lines. `WorkoutView.vue:292`. S, low.
- **U6. The right side hides the left on charts** when they are equal, so one line seems missing. `LineChart.vue:78-81`. S, low.
- **U7. Finish and minimise scroll away** on longer exercises. `WorkoutView.vue:281`. S, low.
- **U8. A and B routines look unrelated** on Train. `TrainView.vue:39`. S, low.
- **U9. "BW lb"** appears beside the weight on body-weight lifts. `WorkoutView.vue:326`. S, low.
- **U10. Accessibility.** Contrast passes everywhere except the "L" badge in dark mode (3.3, needs 4.5;
  `WorkoutView.vue:445`). Exercise links in a past workout are 32 px tall (`SessionView.vue:103`), and number fields are
  42 px, or 35 px on the smallest phones (`style.css:88`); 44 is the target. S, low.

Nothing overflows sideways at 320 px.

## 5. Quality of life

| Feature | Status |
|---|---|
| Previous weight and reps, prefilled | **Partly.** Prefilled per set, but last time is one line above, not beside each set |
| One tap to complete a set | **Yes** |
| Repeat last set | **Mostly.** "+ Set" copies it, then you log it |
| Rest timer starts on completion | **Yes** |
| +/- buttons, sensible steps, keypad | **Yes**, including real dumbbell settings and plate numbers |
| Swap mid-workout | **Yes**, for today or every time |
| Reorder mid-workout | **No** |
| Skip mid-workout | **No button.** You can jump to another exercise from the list |
| Undo instead of dialogs | **Mostly.** Missing for removed history sets, and for deleting a workout, routine or exercise |
| Notes per exercise, export | **Yes** |
| Empty states | **Yes** |
| Loading state | **None.** The page is blank until data loads, which was too quick to notice here |

Missing ones, ranked:

1. **Q1. Last time beside each set.** The most-used information, where you need it. M, low.
2. **Q2. Tap the exercise name for history and records** (same as U3). S, low.
3. **Q3. Undo for every delete** (includes 2 and 19). Deleted rows are already kept, so this is cheap. S, low.
4. **Q4. Skip and reorder**, from the exercise list. M, low.
5. **Q5. Backup reminder** (same as 14). S, low.
6. **Q6. Recent records on Progress** (same as U4). M, low.

## 6. Could not verify: needs a real phone

- **P1.** If you type a weight and tap Log with the keyboard still open, is the new number used? It works in Chrome.
  When I simulated a phone that keeps the field active, the old weight was logged. Easy to make safe either way (S, low).
- **P2.** Do your phone's sound, screen-on setting and vibration work when installed?

## 7. Questions for you

1. **Dumbbell volume (7):** may I add an optional "one or two dumbbells" field? Saved workouts would not be changed,
   but volume totals shown for old ones would rise. If not, I will only add the "each" label.
2. **Pull-up estimates (9):** include body weight, or hide the estimate? I suggest including it, and hiding it when no
   body weight is logged.
3. **New development tools:** may I add ESLint with its Vue and TypeScript plugins, and Playwright for testing the three
   main flows? Neither ships to your phone.
4. **Time zones:** should old workouts keep the day where you lifted? That needs a new field. I suggest leaving it.
5. **Your brief stops mid-sentence** at "Ask before adding a dependency,". Was there more?

## 8. Proposed order of work

1. **Safety net:** linter, tests for the three main flows, and tests that pin down today's calculations. Needs question 3.
2. **Data safety:** 1, 2, 6, 11, 15, 14, P1.
3. **Rest timer and leftovers:** 4, 5, 10, 3, 18, 19, 20.
4. **Calculations:** 8, 12, 13, then 7 and 9 once you have answered.
5. **Cleanup, no behaviour change:** C1, C7, C5, C4, C3, C6, then 17 and 21.
6. **UI:** shared scale (U2), the workout screen with Q1, U3, U5, U7 and U9, then Train, Progress, History and the rest
   (U1, U4, U6, U8, U10, 16).
7. **Remaining extras:** Q3, Q4.
8. **Vitest upgrade (22)**, on its own at the end.

If you want less, steps 1 to 3 plus Q1 and U3 give the most benefit for the least change.

Publishing: pushing to `main` updates the live app automatically, so this work stays on its branch until you say so.
