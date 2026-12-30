# Nephele

![Opening: the portrait of Hera, torn into eleven pieces, in front of the clouds](docs/images/opening.webp)

A sound-reactive story of clouds and Greek gods, told on a single screen. A portrait of Hera, queen of Olympus, is torn into eleven pieces. The journey passes through the skies of five gods, the pieces join in fire, the paper burns, and the way ends at the gate of Olympus.

In the myth, Zeus gave a cloud the face of Hera. That cloud is Nephele, and it is what Hera turns into here once the paper is gone.

The page never scrolls. The wheel, a finger, the arrow keys or the fuse along the bottom wind the story forward and back. `Home` goes to the start, `End` to Olympus.

## The fire

![The pieces catch fire and join, the paper burns and Hera turns into a cloud](docs/images/fire.webp)

The height of the flames comes from the waveforms of the voices stored in the database.

## Five gods, five skies

Each god owns a type of cloud and hears a sound of their own.

| God | Cloud | Hears | Try |
|---|---|---|---|
| Athena | Mares' tails, *Cirrus* | High notes | Whistle, shake your keys |
| Eos | Layer cloud, *Stratus* | Middle tones | Hum a long note |
| Zeus | Heap cloud, *Cumulus* | Low sounds | Knock on the table |
| Artemis | Veil cloud, *Cirrostratus* | Whispers | Make a long "sh" |
| Aphrodite | Mackerel sky, *Cirrocumulus* | Low and high at once | Clap your hands |

![Zeus in a sea of clouds, lightning striking his raised hand](docs/images/zeus.webp)

<table>
  <tr>
    <td width="50%"><img src="docs/images/athena.webp" alt="Athena among columns standing in water at dawn"></td>
    <td width="50%"><img src="docs/images/artemis.webp" alt="Artemis in front of the full moon with her deer and Iphigenia"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/eos.webp" alt="Eos on torn paper"></td>
    <td width="50%"><img src="docs/images/aphrodite.webp" alt="Aphrodite on the sea at sunrise"></td>
  </tr>
</table>

The four statues come from 3D scans by Statens Museum for Kunst in Copenhagen. Eos and Hera are paintings on torn paper.

## Olympus

![The gate of Olympus with a fire burning on each side](docs/images/gate.webp)

<table>
  <tr>
    <td width="50%"><img src="docs/images/court.webp" alt="Eirene's court with its pool and arch"></td>
    <td width="50%"><img src="docs/images/olympus.webp" alt="Last scene: Olympus above the clouds"></td>
  </tr>
</table>

## On a phone

<p>
  <img src="docs/images/phone-opening.webp" width="24%" alt="Opening on a phone">
  <img src="docs/images/phone-athena.webp" width="24%" alt="Athena on a phone">
  <img src="docs/images/phone-artemis.webp" width="24%" alt="Artemis on a phone">
  <img src="docs/images/phone-court.webp" width="24%" alt="Eirene's court on a phone">
</p>

## Running it

Needs Node 22.13 or later (it uses `node:sqlite`); developed on Node 26. No account or key is needed.

```bash
npm install
npm run dev
```

Address: http://localhost:3210

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build`, `npm start` | Production build and server |
| `npm test` | Unit and endpoint tests |
| `npm run lint`, `npm run typecheck` | Code checks |
| `npm run art -- <name>` | Crops and tears a painting and builds its tear map |
| `npm run statue -- <name>` | Shrinks a 3D scan (STL) for the web and computes its occlusion |

The last two read the original paintings and scans from `art-source`, which is not in the repository. The site runs without them.

## Sound

The sky listens to one of three sources: generated wind, the microphone or a music file of your own. Sound is analysed on the device and never sent to the server.

Each voice in the database is stored as a waveform of 48 numbers and the totals of three bands; their balance decides which god's sky it belongs to. A fresh install comes with six sample voices. There is no interface for adding or deleting voices; the `/api/voices` endpoints do that.

## Structure

Next.js (App Router), React, TypeScript, Tailwind CSS and SQLite. Every scene is drawn directly with WebGL2, without a 3D library.

| Folder | Responsibility |
|---|---|
| `src/modules/story` | Timeline, journey control, frame loop |
| `src/modules/sky` | Six cloud types and the print pass |
| `src/modules/paper` | Torn paper, fire and sparks |
| `src/modules/statues` | Statues of the gods, each with its own light, air and camera |
| `src/modules/olympus` | Gate, stairs and court: geometry, shadow, reflection |
| `src/modules/audio` | Sound sources, band analysis, generated wind |
| `src/modules/voices` | The voices that feed the fire: schema, API, storage |
| `src/modules/kingdoms` | The gods, their texts, and their clouds and sounds |

Every moment of the story is computed from a single number in `src/modules/story/timeline.ts`.

A new god needs an entry in `kingdoms/index.ts`. With `form: "paper"` it also needs a painting made with `npm run art`; with `form: "statue"`, a scan made with `npm run statue` and a scene in `statues/scenes.ts`.

## Environment variables

| Name | Default | Description |
|---|---|---|
| `DATABASE_FILE` | `data/nephele.db` | SQLite file |
| `SITE_URL` | `http://localhost:3210` | Address used in share cards |

## Before going live

- SQLite needs a persistent disk. Where there is none, write a PostgreSQL implementation of the `VoiceRepository` interface.
- The rate limit lives in memory and trusts the `x-forwarded-for` header. Run the app behind a proxy that sets this header itself.
- The microphone only opens over HTTPS (except on `localhost`).

## Artwork

Everything is in the public domain or CC0. The paintings are cropped, brightened and torn; the statue scans are reduced in size.

| Scene | Work | Held by |
|---|---|---|
| Hera | [Rembrandt, Juno, c. 1662–1665](https://commons.wikimedia.org/wiki/File:Rembrandt_61035.jpg) | Hammer Museum, Los Angeles |
| Athena | [Athena Giustiniani, plaster cast, KAS255](https://open.smk.dk/artwork/image/KAS255) | Statens Museum for Kunst, Copenhagen |
| Eos | [Evelyn De Morgan, Eos, 1895](https://commons.wikimedia.org/wiki/File:Eos.jpg) | Columbia Museum of Art |
| Zeus | [Zeus or Poseidon from Cape Artemision, plaster cast, KAS2100](https://open.smk.dk/artwork/image/KAS2100) | Statens Museum for Kunst, Copenhagen |
| Artemis | [Artemis and Iphigenia, plaster cast, KAS2207](https://open.smk.dk/artwork/image/KAS2207) | Statens Museum for Kunst, Copenhagen |
| Aphrodite | [Venus de Milo, plaster cast, KAS434](https://open.smk.dk/artwork/image/KAS434) | Statens Museum for Kunst, Copenhagen |
| Eirene | [Roman marble copy of a bronze by Kephisodotos, c. 14–68 CE](https://www.metmuseum.org/art/collection/search/247173) | The Metropolitan Museum of Art, New York |
