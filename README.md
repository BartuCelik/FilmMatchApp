# FilmMatch

A mobile app that ends the "what should we watch?" argument. Two people join the same session from their own phones, answer four quick questions, and swipe through a shortlist built for both of them. When both swipe right on the same film, it's a match.

## How it works

1. **Start or join a session.** No sign-up: one person creates a session and shares a 6-digit code, the other joins with it. Sessions use anonymous Firebase auth.
2. **Pick a mode.** *Movies* or *Series* pull popular titles you can watch at home from TMDB, on the platforms you choose, with productions of the room's country among them. *In Cinemas* lists what is showing now. *Pick for Us* ("Bize Seç") builds a pool just for the two of you, on the same platforms.
3. **Answer four questions** (Pick for Us). Mood, how well-known the films should be, a recent favourite and deal-breakers, set by each person separately.
4. **Get a shared pool.** A Cloudflare Worker running Workers AI (Llama 3.3 70B) picks up to 8 films from both sets of answers: ideally 2 for each person's taste and 4 on common ground. Every pick is looked up on TMDB, so posters, details and streaming providers are real data.
5. **Swipe.** Each vote is written to Firestore and both phones listen to the session in real time, so a mutual like shows up on both screens as soon as it happens.

## Tech stack

| Area        | Technology                                        |
|-------------|---------------------------------------------------|
| App         | React Native, Expo SDK 58                         |
| Realtime    | Firebase Firestore (`onSnapshot` listeners), Firebase Auth (anonymous) |
| AI curation | Cloudflare Worker + Workers AI (`worker/`, free tier) |
| Movie data  | TMDB API                                          |
| UI          | "Işıklı Bilet" (lit ticket) dark theme, Reanimated and Gesture Handler for motion, haptic feedback, 6 languages (TR, EN, DE, ES, FR, IT) |

No AI key ever ships in the app. One of the two phones sends both people's answers to the Worker, which picks the films and verifies them on TMDB. The design decisions behind this are in [docs/architecture.md](docs/architecture.md).

## Project structure

```
src/
  components/   Shared UI (common/, room/, ticket/) and the parts of the home/, mode/, curation/ and swipe/ screens
  constants/    Colours and fonts (single source: Colors.ts), film palettes, motion, platforms
  context/      Language preference
  hooks/        Translations, live room data
  i18n/         Translations
  models/       Types used by several files: film, room, answers, votes
  navigation/   Stack navigator
  screens/      Home, name, join-by-code, mode selection, curation questions, swipe, room ended
  services/     Firestore rooms, votes and AI generation; TMDB client
  store/        The room this phone is in
worker/         Cloudflare Worker: AI curation (Workers AI + TMDB)
__tests__/      App tests (Jest)
firestore-tests/  Security rules tests (Firestore emulator)
```

## Run it locally

You need Node.js and the Expo Go app (SDK 58) or an emulator, plus your own Firebase project and TMDB API key.

```bash
git clone https://github.com/BartuCelik/FilmMatchApp.git
cd FilmMatchApp
npm install
cp .env.example .env    # fill in your Firebase and TMDB keys
npx expo start
```

### Curation worker (one-time)

1. Create a free Cloudflare account (no card needed).
2. `cd worker && npm install && npx wrangler login`
3. `npx wrangler secret put TMDB_API_KEY`
4. `npx wrangler deploy`
5. Put the printed URL in `.env` as `EXPO_PUBLIC_CURATION_URL`.
6. Deploy the Firestore rules (works on the free Spark plan): `npx firebase-tools login`, `npx firebase-tools use --add`, `npx firebase-tools deploy --only firestore:rules`. Automatic deletion of old rooms (TTL, `deploy --only firestore:indexes`) needs billing enabled on the Firebase project (Blaze plan)

### Store builds

`eas.json` has two profiles: `preview` makes an app to install directly (an APK on Android), `production` the one for the stores. The app's name and store IDs are in `app.json`.

- **Version:** raise `version` in `app.json` for each release. Build numbers are counted by EAS.
- **Keys:** cloud builds do not see `.env`. Send its values once with `npx eas-cli env:push production --path .env`, and again after changing them. Both profiles use them.
- **Build:** `npx eas-cli build --profile preview --platform android`

### Checks

| Command | What it covers |
|---------|----------------|
| `npm test` | App services and screens |
| `npm run test:worker` | Curation worker |
| `npm run test:rules` | Firestore rules (needs Java 21+ and `npm install` in `firestore-tests/`) |
| `npm run typecheck` | TypeScript types |
| `npm run lint`, `npm run format:check` | Code style |
| `npm run check:theme` | No hex or rgb colours outside `Colors.ts` |

GitHub Actions runs all of them on every pull request.

## Status

Personal side project, in progress. Open work is tracked in [GitHub issues](https://github.com/BartuCelik/FilmMatchApp/issues).

- [x] Anonymous sessions and joining by 6-digit code
- [x] Four-question curation flow
- [x] Worker-built shared movie pool, verified on TMDB
- [x] Real-time swiping with mutual-like detection
- [x] "Işıklı Bilet" redesign
- [x] Match screen and list of shared likes
- [ ] Sessions for groups larger than two

---

Built by [Bartu Çelik](https://github.com/BartuCelik).
