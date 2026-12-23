# Chalk

A weightlifting and food log that installs on your phone, works offline, and keeps its data on the device.

## Run it

```
npm install
npm run dev        # development
npm run check      # everything below, plus lint and types
npm test           # unit tests
npm run test:e2e   # browser tests, in installed Chrome
npm run build      # type check and build into dist/
npm run preview    # serve dist/ at http://localhost:4173
```

## Put it on a phone

Phones only install web apps from an https address. Upload the contents of `dist/` to any static
host (Netlify, Cloudflare Pages, GitHub Pages; a subfolder is fine), open the address once, then:

- iPhone: Safari, Share, Add to Home Screen
- Android: Chrome menu, Install app

After that first visit it needs no connection. Data belongs to the address it was opened from, so
export a backup before moving to a new one.

## Where things are

| Path | What it does |
|---|---|
| `src/storage/` | The only code that touches stored data. `types.ts` is the contract, `indexeddb.ts` the implementation |
| `src/store.ts` | App state; every save goes through here to storage |
| `src/lib/session.ts` | Prefill, left/right, swaps, suggestions, A/B rotation |
| `src/lib/stack.ts` | Plate number to pounds |
| `src/lib/stats.ts` | Records, charts, weekly sets |
| `src/lib/food.ts` | Calories and protein, usual foods, search, weekly average |
| `src/lib/commonFoods.ts` | About 400 built-in foods, from USDA FoodData Central (public domain) |
| `src/lib/seed.ts` | Starter exercises, gyms and the split |
| `src/views/`, `src/components/` | Screens |

## Adding cloud sync later

Every record has a UUID `id`, an `updatedAt` that only moves forward, and a `deleted` flag. Deleted
records are kept. To sync, wrap the object exported from `src/storage/index.ts`: send rows whose
`updatedAt` is newer than the last sync, and pass incoming rows to `importData(rows, 'merge')`,
which keeps the newer copy of each. The workout in progress, rest timer and last export date are
local to the phone. Merging leaves settings alone, so sync those separately if you want them shared.
