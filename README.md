# UOJS

UOJS is an Ultima Online server written in TypeScript. You run it on your own computer, make
shards in its admin panel in your browser, and play on them with ClassicUO or the official client.

Each shard chooses its era, and plays by that era's rules:

- **Pre-AOS**: The Second Age, Renaissance, Third Dawn and Lord Blackthorn's Revenge
- **Age of Shadows**, **Samurai Empire**, **Mondain's Legacy**, **Stygian Abyss**, **High Seas**,
  **Time of Legends** and **Endless Journey**

A shard can move forward to a later era. Its world is backed up first.

## What it has

- **An admin panel in your browser**: accounts, players, the world, spawners, backups, settings
  and performance, for every shard.
- **One login service for several shards**: players log in once and choose a shard, and shards
  share their accounts.
- **Scripts in TypeScript**: creatures, items, spells, skills, commands, windows and whole game
  modes. Scripts are reloaded without a restart.
- **An HTTP API with events and webhooks**, for web sites, Discord bots and tools of your own.
- **A headless client** (`client/`) that speaks the real protocol, for tests and bots.

## Getting started

You need [Node.js](https://nodejs.org) 22.22.1 or later, [Git](https://git-scm.com), and the
Ultima Online Classic client files. The client files are not part of UOJS: install the client from
the official game site.

```sh
git clone https://github.com/UOJS/UOJS-Server.git uojs
```

Then start it with the launcher in the `uojs` folder: double-click **Start UOJS.cmd** on Windows or
**Start UOJS.command** on macOS, or run `./start-uojs.sh` on Linux. The first time, it installs what
UOJS needs, turns on the admin panel and opens it in your browser.

A clone made before December 2026 may have a git hook that runs a formatter UOJS no longer ships.
If `git commit` fails with `lint-staged` errors, look at `.git/hooks/pre-commit`: if all it runs is
`npx lint-staged`, delete it; if you added checks of your own, remove only that line.

Then follow [Run a shard on your own computer](https://uojs.dev/docs/guide/run-your-own) in the
Guidebook. It takes you from here to standing in your own world in about twenty minutes.

### In Docker

To run UOJS in Docker instead, on a server or with Docker Desktop:

```sh
cd uojs
cp .env.example .env    # then set UOJS_CLIENT_DIR in .env to your Ultima Online Classic folder
docker compose up -d
docker compose logs -f uojs
```

The log gives the code for the first admin: open `http://127.0.0.1:2594`, and choose `/client`
as the client folder when you set up a shard. [Run UOJS in Docker](https://uojs.dev/docs/guide/run-in-docker)
in the Guidebook has the rest: letting others play, stopping, backups and updating.

## The Guidebook

Everything about UOJS is in the Guidebook at [uojs.dev/docs](https://uojs.dev/docs/):

- [Guide](https://uojs.dev/docs/guide/): getting started, and connecting a client.
- [Running a shard](https://uojs.dev/docs/running/): the admin panel, accounts, eras, backups and
  updating.
- [Scripting](https://uojs.dev/docs/scripting/): writing your own scripts.
- [HTTP API](https://uojs.dev/docs/api/): the API, its events and webhooks.

## What is in this repository

| Folder      | What it is                                                                        |
| ----------- | --------------------------------------------------------------------------------- |
| `server/`   | The server: the login service, the shards, the admin panel and the game's scripts |
| `client/`   | The headless client                                                               |
| `protocol/` | The packets both share, their compression, and client versions                    |

## Licence

UOJS is free software under the GNU General Public License, version 2 only. See [LICENSE](LICENSE).
It builds on the work of ServUO, RunUO and ClassicUO: see
[THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES).

Ultima Online is a trademark of Electronic Arts Inc. UOJS is not made or endorsed by Electronic Arts
or Broadsword.
