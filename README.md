# Patxondo

Patxondo is an independent Angular portal for the association's tools. Plakondo is its first tool,
focused on sports tournaments. The application is designed so tools can be added without making
Plakondo the portal itself or introducing a dependency on Gaia.

Planned improvements are tracked in the [Plakondo requirements](docs/cahier-des-charges-plakondo.md).

## Karaokondo

Open **Karaokondo** at `/karaokondo`. Create an event from a local video folder, manage participants,
and play passages. Only clip metadata is saved online; the original videos and folder
access stay local. The folder chosen at creation is the event's fixed source: its name is saved as
`sourceFolder` and Firestore rules prevent changing it. The **Catalogue** tab has no folder picker;
**Rafraîchir les clips** rereads that same folder, adds new clips, removes vanished ones, keeps
the IDs of unchanged clips, and never touches the history. Browsers do not expose absolute paths:
in Chrome and Edge the folder access is remembered in this browser's IndexedDB so refreshing
needs no selection (the browser may ask to confirm read access). Elsewhere, or on another device,
refreshing asks for the folder again and rejects any folder with a different name.
In local development, add `?catalogue-demo=1` to an event URL to preview the catalogue with
500 extra sample labels. These are display-only and are never saved or available in the programme.
In **Participants**, fields sit side by side and wrap onto the next line as needed.
**+** adds an empty field at the end of the list. Enter a name and press Enter or leave the
entry to save. Edit an existing name directly in its field and press Enter or leave the field to
save. **−** cancels a new entry or removes an existing participant from all planned passages.
A passage stays in the programme if any singers remain. Planned passages reference participants
by their event-local numeric IDs, starting at 1 and never reused after removal. A rename appears
in planned passages but does not change the names recorded in history.
In **Déroulé**, choose a clip and its singers to add an undated passage. The
form takes one third of the available width and the list takes the rest, stacking below the
form on narrow screens. Use **+** to add a passage; it is disabled at 500 passages.
Each passage appears in a read-only capsule with a **−** button to remove it without adding it to
**Historique**. The microphone on the first passage opens its clip in a player in **Déroulé**. If
folder access is not available, select the event's original folder. Use the video controls if the
browser blocks autoplay. At the end of the video, the passage moves to **Historique** and the next
microphone becomes available. Cancelling, leaving the tab, or running into a missing, ambiguous
or unreadable clip leaves the passage in the queue. History uses the same capsule layout, with the
singers first and the completion date last.
The wheel adds a random passage at the top of **Déroulé**. It excludes clips from the 15 most recent
completed passages and picks either 2–5 distinct participants or everyone (**Mélée**). Each feasible
group size and Mélée have the same odds. The wheel is shown only when at least two participants and
an eligible clip are available and the programme has room. Mélée appears in both **Déroulé** and
**Historique**.

**Public access:** anyone can read, modify or delete event data without signing in. Use nicknames
rather than full names and do not enter sensitive information.

Karaokondo uses the dedicated `karaokondo` Firebase project, including during `npm start`, so
local tests write shared data. To work on isolated data instead, start the emulator (Firebase CLI
and a supported Java version required), then run
`localStorage.setItem('karaokondo.emulator', 'on')` in the browser console on
`http://localhost:4200` and reload. Remove that key to return to the shared project.

```shell
firebase emulators:start --only firestore --project demo-karaokondo --config firebase.karaokondo.json
npm start
```

With Chrome installed, run the browser smoke test against an isolated emulator:

```shell
npm run build -- --configuration development
firebase emulators:exec --only firestore --project demo-karaokondo --config firebase.karaokondo.json "node --test e2e/karaokondo-emulator.mjs"
```

The `karaokondo` project configuration is in `karaoke-events.repository.ts`. Apply its rules and
indexes to that project only, never to Plakondo. Apply the updated rules before using **Déroulé**
on the shared project. Existing `events` documents remain readable: the app assigns numeric IDs
and converts name-based planned passages on the first edit, without modifying history.

```shell
firebase deploy --only firestore --project karaokondo --config firebase.karaokondo.json
```

To limit document growth, the rules and the repository cap an event at 3,000 clips, 200
participants, 500 planned passages and 2,000 history entries (`MAX_CLIPS`, `MAX_PARTICIPANTS`,
`MAX_PROGRAMME` and `MAX_HISTORY` in `karaoke-events.repository.ts`); change both together.

Each event is stored at `events/{id}` in the dedicated Karaokondo project, with a UUID v4
as its Firestore document ID and in its URL. The event, including its catalogue, programme and history,
fits in a single Firestore document (maximum 1 MiB); deletion is atomic and never touches
local files. The legacy `karaoke-events` collection is read-only for clients and is no longer
used by the current app. Existing documents must be copied with administrative access into
`events` using new UUIDs, which changes their URLs. Coordinate this copy and the rules deployment
with the frontend rollout, since older builds can no longer edit the legacy collection.

The [Karaokondo requirements](docs/cahier-des-charges-karaoke.md) also describe future features.

## Development

```bash
npm install
npm start
```

The development server is available at `http://localhost:4200/`.

## Project structure

- `src/app/app.*` — portal layout, navigation, and route configuration.
- `src/app/home` — Patxondo portal home page.
- `src/app/tools/plakondo` — Plakondo pages and tournament domain rules.
- `src/app/tools/karaokondo` — local video catalogue, draw rules, and karaoke session.
- `src/app/tools/plakondo/core/data` — event repository contract and Firebase/Firestore adapter.
- `src/app/core/firebase` — Firebase web configuration and Angular providers.
- `src/app/shared/events` — reusable event list, card and creation panel, based on Gaia's layout.
- `src/app/core` — cross-tool services, as they are introduced.

The home page is `/`; the Plakondo tool starts at `/plakondo`. Tool routes are lazy-loaded.
Events can be searched and opened at `/plakondo/events/:id`. The header logo always links back to
the list of tools, while clicking the Plakondo title from an event returns to the event list.
The event name appears in the header. The common event creation panel accepts additional
tool-specific fields.
The portal's restrained layout is inspired by Gaia. Its default brick-red palette is based on the
Patxondo SVG supplied for the project.
The header offers French and Basque language selection and switches between the default light theme
and a Gaia-inspired dark theme. Its content aligns with the event workspace on wide screens. Both
choices are saved in browser local storage.

## Firebase

Plakondo uses the Firebase JavaScript SDK and stores events in the Firestore `events` collection
in the `default` named database (distinct from `(default)`). Each event uses a GUID as its document
ID and contains its name and team count. Names are unique ignoring leading or trailing whitespace
and case for ASCII and common French and Basque accented letters: an atomic transaction reserves
each name in `event-names` before creating the event.
Deleting an event after confirmation removes its reservation in the same transaction, allowing
the name to be reused.
On the event detail, the workspace expands to 100 rem on wide screens, with tabs above the content
panel. The **Équipes** and **Poules** tabs both adapt from one column on mobile to two, three or
four columns depending on the available workspace width. The **Équipes** tab lets users enter names
and assign teams manually with a number pad. The button shows the group number, or a dash for an
unassigned team. Full groups cannot be selected by another team.
The **+** button above the list adds an empty team place (up to 64), creating a new group
when needed. The **−** button at the top right of each team name removes the team (at least two remain),
cancels its scores and, if a group is no longer needed, unassigns the teams of the last group and
cancels their scores. Adding and removing teams is locked once the final brackets are saved; the
event's `teamCount` is updated in the same transaction as the setup.
New events accept between 1 and 64 teams. Existing events remain readable if they exceed this
limit. The **Poules** tab shows `ceil(teamCount / 4)` groups with four places each; unfilled places
are left blank. The **Déroulé** tab shows one group at a time, with the matches between its assigned
teams and a live group ranking. The match list and standings have hover labels in the workspace
instead of visible headings. Scores run from 0 to 13, ties are not allowed, and a match counts
towards the ranking once both scores are entered. Clear a team's scores before moving it to another
group or removing it. Team slots are created atomically with the event, and groups are derived from
the team count. Team assignments and scores are saved
automatically in `events/{id}/setup/current`; older events acquire a setup on their first edit.
The **Phases finales** tab shows one bracket at a time, with arrow buttons and a selector for
switching between Principale and Consolante, without rule descriptions or team/place counters.
On desktop, each bracket displays its two halves facing each other, progressing from the outer
rounds towards a single final in the center, both in the workspace and in fullscreen. On mobile,
the finals list the matches of one round at a time, with a round selector and arrow buttons; the
finals and pool screens do not offer fullscreen. Match numbers appear above their cards. A team's
pool and finishing position are shown only on hover in the workspace.
The finals' fullscreen presentation offers arrows, slide indicators, play/pause, and Escape to exit.
It cycles between brackets every five seconds and stops when the tab is hidden or results become
incomplete. It derives single-elimination brackets once every team is named and
assigned and every group match is finished. All group winners and runners-up enter the main
bracket, completed to the next power of two by the best third-place teams, then fourth-place
teams if necessary. The main bracket never has byes; an impossible group distribution is reported
instead of dropping an automatically qualified team. Remaining teams enter secondary brackets
no larger than the main bracket.
Seeding compares group position, wins, bonuses, point difference, points scored, then fewest
points conceded (team name and ID break exact ties). Group rankings retain their existing rules.
Byes always go to the highest-ranked teams and advance them automatically. With those byes fixed,
placement minimizes potential same-group encounters in each half, then in each smaller section.
The two highest-ranked teams from a group are separated when possible; with three or four teams
from a group, different quarters are preferred. Group separation never takes a bye away from a
higher-ranked team, so an earlier encounter can be unavoidable in an incomplete bracket.
All rounds through the final are displayed. Before a score is entered, brackets are previews
derived from the saved pool results. Entering the first valid final score freezes the brackets in the event
setup; later pool-result changes do not recalculate them. A match result is saved once both scores
are valid. Team names and group assignments are locked once the brackets are frozen. Scores can be
entered for a match once both teams are known, from the normal view only; fullscreen presentation
displays saved scores without editing controls. Changing a winner clears scores from its dependent
later matches after confirmation.
The save transaction checks a revision to prevent overwriting concurrent edits. Deleting an event
also deletes its team setup atomically.
The team editor's store handles draft state and autosave separately from presentation. Event
validation is shared by the form, store, and repository; Firestore rules remain independently
enforced by the server.
The page subscribes to the collection and displays events in name order. The web app configuration is in
`src/app/core/firebase/firebase.config.ts`; Firebase web API keys identify the project and must not
be treated as database access controls.

Publish the rules in `firestore.rules` to the `default` database in the Firebase console; both
collections and the atomic name reservation are required. Publish the updated rules before saving
match scores from the **Déroulé** and **Phases finales** tabs. The rules limit new events to 64 teams
and enforce uniqueness for events
created through them, but the application does not enable authentication: anyone can read, create
and delete events and modify team setups, so the rules are not suitable for protecting a public
service against abuse. The application validates team names and group capacity; Firestore rules
enforce the setup's outer shape, team count, and revision, but cannot validate each list element.
Existing records in the previous `tournament-events` collection are not automatically migrated.

## Checks

```bash
npm run check
```

This runs Prettier, ESLint, unit tests and the GitHub Pages build, including Angular's strict
template checks. To run the steps separately, use `npm run format:check`, `npm run lint`,
`npm test -- --watch=false` or `npm run build:pages`.

Run `npm run test:mobile` locally with Google Chrome installed (or set `MOBILE_TEST_BROWSER=msedge`
to use Microsoft Edge). The command starts and stops an isolated Angular server. It checks round
navigation, the native score dialog, draw prevention, and score persistence after a page reload.
It uses the real application and autosave store with a browser-local test repository; it does not
connect to Firebase or verify Firestore transactions or rules.

## GitHub Pages deployment

The GitHub Actions workflow in `.github/workflows/pages.yml` tests and builds the application on
pull requests and deploys it on pushes to `main` or manual runs. The production build uses
`/Patxondo/` as its base path and copies `index.html` to `404.html` so Angular routes can load when
opened directly. GitHub Pages still returns HTTP 404 for those fallback responses.

To enable deployment, configure **Settings → Pages → Build and deployment → Source** as
**GitHub Actions**. The intended URL is `https://jfl64600.github.io/Patxondo/`.
GitHub Pages sites are publicly accessible. GitHub Free requires the repository to be public;
a private repository requires an eligible paid plan. Firebase web configuration is part of the
client build.

GitHub Pages cannot send security headers, so `src/index.html` declares a Content-Security-Policy
in a `<meta>` tag. It only allows scripts from the site itself, which is why the production build
disables critical CSS inlining (it would add an inline script). Add any new external origin, such as
another Firebase service, to its `connect-src` directive.

To reproduce the Pages build locally:

```bash
npm run build:pages
```
