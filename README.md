# Config Manager

Stores configuration for my microcontroller projects. Devices fetch their config as JSON, report in, and battery-powered ones send voltage readings, which the UI graphs.

## Config entries

Each project has a list of entries with a key, a type and a value:

| Type    | Device gets                         |
| ------- | ----------------------------------- |
| Text    | `"value"`                           |
| Number  | `20`, `0.75`                        |
| Boolean | `true` / `false`                    |
| Object  | `{ "color": "#ff0000", "width": 20 }`: named, typed sub-fields |

Disabled entries are left out of the device JSON. Marking a text entry as secret only hides it in the UI; devices still get the value.

## API

There's no authentication: the app is meant for a trusted LAN only.

| Method | Path                            | Purpose                                             |
| ------ | ------------------------------- | --------------------------------------------------- |
| GET    | `/api/kv/:projectId`            | Device config as a flat JSON object (enabled entries) |
| POST   | `/api/projects/:projectId/ping` | Device check-in; updates "Last Seen"                |
| POST   | `/api/voltages/:projectId`      | Voltage reading: `{ "reading": 3.92 }`              |
| GET    | `/api/voltages/:projectId`      | All readings, oldest first                          |
| PUT    | `/api/projects/:projectId/config` | Replace a project's entries (used by the UI)      |

Example device config:

```json
{ "mqtt-broker": "mqtt.lan", "on-interval": 10000, "led": { "color": "#ff0000", "width": 20 } }
```

## Development

Node comes from `mise.toml`, the package manager is pnpm.

```bash
mise install
pnpm install
pnpm dev   # http://localhost:5173, needs a .env (below)
```

`.env` needs:

```bash
DATABASE_PATH="app/database/data.db"
MIGRATIONS_PATH="app/database/migrations"
```

Other scripts: `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`.

### Database

SQLite through Drizzle. Migrations are applied automatically when the app starts.

After changing `app/database/schema.server.ts`:

```bash
pnpm generate   # writes a new migration to app/database/migrations
pnpm migrate    # applies it to the local database
```

## Deployment

Pushes to `main` run the checks, then build and push `ghcr.io/kostecki/config-manager`. `compose.yaml` runs it with the database in a volume at `/data`.
