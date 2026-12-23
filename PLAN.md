# Chalk: plan

An installable, offline-first weightlifting tracker for one-handed phone use.
Vue 3, TypeScript, Vite 6 (Vite 8 needs Node 20.19+; this machine has 20.17).

## Requirements

Asked for first:
1. Routines with exercises, target sets, reps and weight
2. Large logging buttons, prefilled from the last session
3. Rest timer starts by itself after each set
4. History, personal records, progress chart per exercise
5. lb and kg
6. IndexedDB storage, JSON export and import
7. Easy substitution, of one exercise or the whole workout
8. Easy left/right logging for single-arm work

Added after comparing with MacroFactor Workouts and Pathlete:
9. RIR per set; warm-up, drop and failure sets
10. Suggested next weight and reps from a rep range
11. Weekly sets per muscle
12. Notes per exercise and per workout
13. Equipment per gym, which filters swap suggestions
14. Body weight log

Added along the way:
15. One storage layer; every record has a UUID, `updatedAt` and a soft-delete flag, ready for sync
16. Home gym profile: Centr 3, Bowflex 552 pair, bench
17. Push, pull, legs, upper, lower split, with A/B versions of Upper and Lower, and ab work
18. Cable and Smith weights by plate number, 2:1 or 1:1, one or both handles, optional add-on

Left out by choice: plate calculator, supersets.

## Decisions

- **Weights keep the unit they were typed in.** 135 lb stays 135 lb; conversion happens
  only for display, so switching units never erodes data.
- **A set is a group of one entry (both) or two (left, right).** Each side has its own
  weight, reps and RIR. A left/right pair counts as one set.
- **Prefill is always last session.** The progression suggestion is a button beside it,
  never a silent change.
- **Progression rule:** every working set (both sides) at the top of the rep range means
  add one weight step and return to the bottom. Otherwise one more rep. If RIR was lower
  than the target, repeat the weight.
- **Warm-ups** never count toward records, volume, set counts or suggestions.
- **Rest runs on an end time, not a counter,** so it survives reloads and tab switches.
  It starts after the second side, and not before a drop set.
- **The workout in progress is saved on every change.**
- **Stack entry** saves the pin, ratio, handles and add-on beside the pounds they work out to.
  Lifted = (plates x 10 + add-on) / ratio x handles. Smith weights count the stacks, not the 20 lb bar.
- **Dumbbells step through the settings they really have** (25, 30 ... 50, 52.5).
- **Swaps:** sets already logged stay with the original exercise. "Just today" or "Every time".
- **Deleting marks a record** and keeps it, so a merge or sync can't bring it back.
- **Import** is validated in full before anything is written, then applied in one transaction.
- **Updates** wait for a tap, so the app never reloads mid-set.
- Hash routes and relative paths, so it can be hosted in any folder on any static host.

## Layout

Everything used mid-set sits in a dock in the bottom half: rest timer, side, weight, reps,
RIR, Log. The top half is for reading. Sheets open from the bottom. Works in light and dark.

## Checks

- Unit tests: conversion, prefill, left/right, progression, swaps, records, backup round trip
- By hand at 375 x 812 and 320 x 568: every flow
- Offline: production build, server stopped, reload, log a set, reload again
