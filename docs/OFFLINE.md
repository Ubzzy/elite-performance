# Install and offline

How ELITE PERFORMANCE installs as an app, what works without a signal, how
writes made offline reach the server, and how to test or switch it off.

## Installing

- `src/app/manifest.ts` serves `/manifest.webmanifest`: name, short name
  "ELITE", standalone display, start URL `/app`, Ember colours, and PNG icons
  (192 px, 512 px, a 512 px maskable icon with the mark inside the safe zone)
  plus the SVG. `src/app/apple-icon.png` is the 180 px iPhone icon. The icons
  are drawn from the logo mark.
- Chromium (Android, desktop Chrome and Edge) fires `beforeinstallprompt`; the
  app keeps it and offers install in **Settings > Install app**, and once on
  the dashboard after the first finished workout, as a dismissible line. Never
  on the landing page and never during a workout.
- iPhone and iPad Safari have no install event: the same places show
  "Tap Share, then Add to Home Screen".

## What the service worker stores

The worker is hand-written (`src/lib/pwa/sw-source.ts`) and served by the route
`src/app/sw.js/route.ts`. A library such as Serwist or next-pwa hooks into the
webpack build; this app builds with Turbopack, and the worker is small enough
to own.

| Request                                        | Strategy                                                                               |
| ---------------------------------------------- | -------------------------------------------------------------------------------------- |
| Page navigations                               | Network first with a 3.5 s timeout, then the stored copy of that page, then `/offline` |
| `/_next/static/*`, icons, landing screens      | Cache first (file names carry a hash)                                                  |
| `/api/*` (coach)                               | Not handled, never stored                                                              |
| Other origins (Supabase sign-in, data, photos) | Not handled, never stored                                                              |
| React Server Component fetches, non-GET        | Not handled                                                                            |

At install it stores the main screens (`PRECACHE_PAGES`) and every build file those pages reference, so a screen opens offline even if it was never visited. If `/offline`, `/app`, `/app/training`, `/app/training/workout` or a build file they use fails to download (a weak connection during an update), the install fails and is retried later: the previous worker and its complete cache stay in charge, instead of a half-filled new one replacing them.
Pages are static shells: no account data is rendered on the server, so a stored
page is the same for everyone.

Every deploy embeds a new build id (`BUILD_ID` in `next.config.ts`), so the
worker file changes and the browser installs it in the background. Old caches
(`ep-static-*`, `ep-pages-*` from earlier builds) are deleted when the new
worker activates. `/sw.js` is served with `Cache-Control: no-cache, no-store`
so the browser always checks for a new one.

## Updates

When a new version has installed and is waiting, an "Update available" notice
appears with a Reload button. Nothing reloads until it is tapped; the new
worker then takes over and the page reloads once. The notice is held back on
the workout screen and shows after the workout.

## Data without a signal (signed-in accounts)

- **Reads:** the Supabase store is wrapped by `withReadCache`
  (`src/lib/data/offline-cache.ts`). The last good answer to the reads the
  training screens use (profile, plan, recent sessions, exercise history,
  nutrition and recovery lists) is kept in `localStorage` under
  `ep-cache:<user id>`. If a read fails, the saved answer is used. While
  online, the plan, recent sessions and the history used for set suggestions
  are loaded in the background at most every six hours, so any planned workout
  can start offline.
- **Opening without a signal:** access tokens last about an hour, and Supabase's session check refreshes an expired one first, retrying for up to about 30 seconds with no signal. So when the browser reports it's offline, the app opens at once on the sign-in saved on the device; when it reports online but nothing gets through, it waits at most 4 seconds (`src/lib/data/startup-session.ts`). Supabase refreshes the token in the background once the connection returns.
- **Reads on no signal or a weak one:** offline, a saved answer is used at once with no request. Online, a read that has a saved answer gives way to it after 4 seconds. A reply that arrives late still updates the saved copy unless a newer one was saved meanwhile; unsynced workout changes are always laid over saved answers, so a late reply can't hide a newer local edit.
- **Writes:** workout changes go into the existing queue
  (`ep-pending-sets`, `src/lib/training/pending-queue.ts`) before they are
  sent. They are sent when the connection returns, when the app comes back to
  the foreground and every 30 seconds, from the workout screen or, elsewhere,
  from the sync line under the header. Flushes run one at a time across tabs (Web Locks); one that hasn't finished after 25 seconds lets the next start.
- **Values the database refuses:** a check or type error (codes `23514`, `22003`, `22P02`, `23502`) means sending the same record again can never work. A batch of sets refused this way is sent again one set at a time, so the good sets save; the refused one stays in the queue marked `refused`, shows **Not saved** on its row, and isn't sent again until it's edited. Outside the workout, the sync line shows a **Fix** button that opens each refused set with its limits; it's hidden while a workout is open, where the row itself says **Not saved** and the set is changed in place. Network, sign-in and permission errors are not refusals and are still retried.

### Conflicts

Ids are created on the device and writes are upserts, so sending the same
change twice never makes a duplicate. A change that waited (it failed once, or was first queued more than 30 seconds ago, however recently it was edited again) is checked before it is written:

1. Read the server row and its `updated_at`.
2. Same values as the local change: already saved (an earlier send landed but
   its reply was lost).
3. Server row changed after the change was first queued: held as a conflict. Nothing is written.
4. Otherwise update **only if `updated_at` is still the value just read**. Zero
   rows changed means another device wrote in between: re-read and, unless the
   values match, hold as a conflict.

A held change stays on the device and shows "A change you made offline clashes
with one from another device" with a Review button: both versions side by
side, **Keep this device's** (written next, again conditional on the server
version shown) or **Keep the other** (the local change is dropped). Deletions
of sets are not version-checked.

Each entry also remembers the version this device last sent. If a send
landed but its reply was lost (or it ran past its time limit and landed
later), and the record was edited again, the server's copy equals that
version: it is treated as unchanged and the edit goes through the
conditional update, rather than being reported as a clash.

When a send succeeds while the same record was edited again, the newer edit stays queued with its queue time restarted at that moment, so the device's own earlier save is never reported as a clash.

Limits: the "changed after it was queued" check compares the server's clock with the
device's; a device clock that runs fast can miss a change made shortly after the
edit. The conditional update still prevents overwriting a write that lands
between the read and the write.

### Accounts on one device

- Saved reads are keyed by user id, removed on sign-out, and removed for any
  other account when a different account signs in.
- Queued changes carry their user id; a flush only sends the signed-in
  account's own, and Supabase row-level security rejects anything else.
- Signing out with unsynced changes asks first: **Stay signed in**, **Sign out, keep for later** (they sync when that account signs in again) or **Sign out and delete**.
- Signing out works offline: if the server sign-out fails or takes more than 4 seconds, the app signs out on this device only and checks the saved token is gone, so the next launch opens signed out.
- When the app opens and finds nobody signed in (no session and none saved on the device, not a network failure), it removes any saved reads left behind. Unsynced changes stay.
- Deleting the account removes its saved reads and unsynced changes from the device. Any other sign-out (an expired session, another tab) removes the saved reads and keeps unsynced changes for when that account returns.

Demo mode keeps everything in the browser already and needs none of this.

## Switching it off

- **Everyone:** set `NEXT_PUBLIC_SW=off` in Vercel and redeploy. On their next
  visit each browser unregisters the worker and deletes its `ep-*` caches.
- **One device:** run `localStorage.setItem("ep-sw", "off")` in the browser
  console and reload.
- The worker never registers in `next dev`, only in production builds.

## Testing

- Unit: `src/lib/training/pending-queue.replay.test.ts` (replays, conflicts, the write-between-read-and-write case, an edit just before reconnecting, an edit during a send, two tabs, accounts, a flush on a dead connection), `src/lib/data/offline-cache.test.ts` (no signal, a hanging request, a late reply), `src/lib/data/startup-session.test.ts` (a stubbed Supabase with an expired token: offline, a hanging refresh, a network error; signing out offline and when the server sign-out fails or hangs) and `src/lib/pwa/pwa.test.ts`.
- End to end: `tests/e2e/pwa.spec.ts` checks the manifest, icons and worker
  headers, that the worker stays off under automation by default, opening the
  app and starting a workout offline, a reload offline keeping the logged set,
  the offline page, that `/api` responses are never stored, and the update
  notice.
- By hand: `npm run build && npm start`, open `http://localhost:3000` in
  Chrome, then DevTools > Application > Service workers (check "Offline") and
  Manifest (installability). The worker is off when the browser is driven by
  automation unless `localStorage` `ep-sw` is `on`.
