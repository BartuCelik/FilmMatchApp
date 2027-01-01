# Architecture

Two phones share one Firestore document per room. The app says room; in the code and the database it is a `sessions` document. There is no server of our own apart from a small Cloudflare Worker that talks to the AI model.

```
phone A ──┐                         ┌── phone B
          ├── Firestore: sessions/{id}, sessions/{id}/votes/{uid} ──┤
          ├── POST /curate → Cloudflare Worker → Workers AI, TMDB
          └── TMDB: titles of the other modes, film search, film details
```

## A room's life

1. The host creates a room (`waiting_for_partner`) and shares its 6-digit code. Joining makes it `active`.
2. The first mode choice wins, in a transaction, and both phones follow it.
3. "Pick for Us" first asks each person, once per phone, to let an AI service read the answers. If one declines, both move on to films or series. Then either phone may start the film generation once the server has both answers. A transaction lets only one of them claim it.
4. Each person writes only their own vote document. A match is worked out on each phone by comparing the two. On the swipe screen each phone also renews the `updatedAt` of its vote document every 20 seconds; after three missed beats the other phone says that the partner can't be reached.
5. Leaving a room ends it for both, and the other phone says so. Once both have finished the deck, each just goes home, because the other may still be reading the list.
6. A new round is a new room, so votes and answers start empty. `nextSessionId` in the old room makes the second person join the room the first one created.
7. A room stops accepting its code after 24 hours. Firestore deletes it only if the TTL policy in `firestore.indexes.json` is deployed, which needs billing enabled.

`aiStatus` moves from `idle` to `generating`, then to `ready`, `error` (retry allowed), `failed` (three attempts used) or `limit` (daily AI quota reached). A room that has been `generating` for 90 seconds counts as stalled and can be claimed again. A result is stored only if the phone still owns the generation.

## Decisions

- **The AI picks from a list when platforms are chosen.** The Worker first asks TMDB for about 100 films on them. Checking the AI's own ideas afterwards would leave too few films.
- **A favourite film is looked up before the AI is asked.** The Worker sends the AI its language, genres, plot and similar films, because the title alone led to mostly American suggestions. The vote minimum depends on a film's original language: few people on TMDB rate Turkish films. The favourite itself is filtered out in code.
- **A Worker instead of Cloud Functions.** Functions need Firebase's paid plan. Workers AI has a free daily quota, and no AI key reaches the app.
- **Of all web pages, only those on `localhost` can read the Worker's answers.** The web build is for development, so CORS headers go to `http://localhost` and `http://127.0.0.1` alone. This does not stop other callers. The phones send no origin and need none.
- **A daily cap of our own on AI calls.** The Worker's address is open to anyone, and on a paid Cloudflare plan every call past the free quota costs money. A Durable Object counts the calls of all users and stops at 60 per UTC day (`worker/src/dailyLimit.js`). If the counter fails, the AI is not called.
- **The English list decides, the phone's language only translates.** Votes match by title id, so both phones need the same titles. TMDB caches the pages of each language separately while the popularity changes, so the same request in two languages had as few as 13 of 20 titles in common. Titles missing from the page in the phone's language are fetched one by one; if translations fail, the English texts are shown. Phones that load at different times can still differ slightly, when they get copies of different age.
- **Films and series of the room's country are mixed in.** Popular titles need 200 votes on TMDB, which few outside the big film countries reach. So up to 8 of the 20 come from a second request for that country with a minimum of 50. The room's id and country decide which. If that request fails twice, the phone shows the error with a retry button, because a list without them would not match the partner's.
- **"In Cinemas" means opened in the last 28 days.** TMDB knows when a film opens in a country, not when its run ends, and we found no free source that does.
- **The phone writes the film pool, not the Worker.** This keeps Firestore credentials out of the Worker. The cost is that a participant can write any pool into their own room.
- **The model suggests, TMDB decides.** Every suggested film must be in the list of the chosen platforms or, without platforms, be found on TMDB. Films with too few votes for the chosen taste are only used when fewer than four others are left.
- **Services throw translation keys.** `AppError.code` is a key in `src/i18n/strings.ts`, so screens choose the language.
- **Dark theme only.** All colours live in `src/constants/Colors.ts`; `npm run check:theme` fails on a hex or rgb colour anywhere else.
- **Motion runs on the UI thread.** The deck and the match use Reanimated shared values, so they stay smooth while React renders. Shared springs and transitions live in `src/constants/motion.ts`.
- **Each phone remembers its rooms.** The rules let nobody list past rooms, so "Delete my data" works through the room ids saved on the phone. The room document itself stays, because the partner's data is in it.
- **Names stay on the phone.** The other phone only sees "Your partner" and the figure of a person, so the name is never sent to Firestore.

## Known limits

- Any signed-in user can list rooms that are still waiting for a partner. Moving the join step to a server would close this.
- Someone who calls the Worker directly can use up the day's AI calls for everyone. The app then offers Movies and Series.
- Detecting a stalled generation relies on the phone's clock.
- If the connection drops while a finished pool is being saved, the pool is lost and has to be generated again.
