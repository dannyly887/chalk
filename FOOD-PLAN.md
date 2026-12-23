# Food tracking plan

Status: step 1 built 2026-12-23. Steps 2 and 3 are not started.

Goal: log calories and protein in a few seconds, offline, without an account.

## Step 1: log food

- **Food tab**, fifth in the bar. Protein and calories left, then the day's foods in time order. No breakfast,
  lunch and dinner sections. Arrows move between days.
- **Add food** opens your usual foods, most used around this time of day first. `+` logs the amount you had last time.
  Tapping the name opens the amount.
- **Amount** uses the workout number pad, in grams, ounces or servings.
- **Quick add:** type calories and protein, no food needed.
- **Copy yesterday:** pick from yesterday's foods and add them at once.
- **Save as one food:** select foods in the day and save them as, say, "Usual breakfast".
- **Search** covers your own foods, then a built-in list of about 400 common foods from USDA data. Works offline.
- **Make a food:** name, serving, calories and protein from the label.
- **Targets** in Settings. Protein suggests 1.6 g per kg of logged body weight. Calories are typed in.
- **Progress:** average calories and protein a day this week against the targets, counting only days with food logged.
- Undo for logging and deleting, as everywhere else.

## Step 2: scan barcodes

- Camera scan, then a lookup in Open Food Facts. The product is saved on the phone, so it works offline next time.
- Not found, or no signal: type the label once, saved with its barcode.
- Always show the numbers before logging, because anyone can edit that database.
- Needs a scanner package (`barcode-detector`, MIT). Its decoder is about 320 KB to download, 960 KB on the phone.
- Credit Open Food Facts in Settings (ODbL licence). Lookups are limited to 15 a minute, and search-as-you-type isn't allowed.
- To check on a real iPhone: camera access from the home-screen app.

## Step 3: check the calorie target

- After about three weeks of food and body weight, compare them: "You averaged 2,350 and gained 0.4 lb a week."
- Suggest a new target. Change it only when tapped. Say nothing when too few days are logged.

## Stored data

Approved 2026-12-23: database version 1 to 2. It adds two tables and changes no existing record.

| Table | Holds |
|---|---|
| `foods` | name, serving name, grams per serving (optional), calories and protein per serving |
| `diary` | day, time, food id (none for quick add), amount, and a copy of the food's name and per-serving numbers |

- `diary` keeps its own copy of the numbers, so editing a food never changes past days.
- `settings` gains optional `kcalTarget` and `proteinTarget`.
- Built-in foods ship with the app and become a `foods` record only once used.
- Backups gain both tables. Older backups still import, with no food in them.
- An older version of Chalk can't open the upgraded database, so a rollback has to keep version 2.
- `tests/upgrade.test.ts` covers the upgrade. Step 2 adds an optional `barcode` to `foods`.

## Left out

AI photo logging, voice, carbs and fat, vitamins, water, meal plans, exercise calories added back, streaks.
