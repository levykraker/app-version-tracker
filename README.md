# APP-version-tracker

A small self-hosted dashboard that tracks the versions of the apps you run and tells you when a newer GitHub release is available.
Simple and clean. Created for homelab.

## Features

- Add an app with its name, GitHub repository and installed version tag
- Automatic release checks (every 6 hours by default) and a manual "check now" button
- Highlights apps that have an update available
- Change the installed version after you upgrade

## Tech stack

- Node.js 24 and Express 5
- SQLite via the built-in `node:sqlite` module
- Plain HTML, CSS and JavaScript (no build step)

## Project structure

```
version-tracker/
├── server.js
├── package.json
├── Dockerfile
├── docker-compose.yml
├── public/
│   ├── index.html
│   ├── script.js
│   └── style.css
└── data/            # created on first run, holds tracker.db
```

## Getting started

### Local

Requires Node.js 24 or newer. Run these commands from the project folder:

```bash
npm install
npm start
```

### Docker

Add to .env WEB_PORT and run:

```bash
docker compose up -d --build
```

Then open http://localhost:3000.

## Configuration

| Variable       | Default | Description                                                 |
| -------------- | ------- | ----------------------------------------------------------- |
| `PORT`         | `3000`  | HTTP port (with Docker Compose update the .env ${WEB_PORT}) |
| `CHECK_HOURS`  | `6`     | Hours between automatic checks                              |
| `GITHUB_TOKEN` | none    | Raises the GitHub API rate limit above 60 requests per hour |

With Docker Compose, put `GITHUB_TOKEN=...` in a `.env` file next to `docker-compose.yml`. Change `CHECK_HOURS` directly in `docker-compose.yml`. Never commit your token.

## Usage

1. Enter a name (e.g. `Immich`), a repository (`immich-app/immich` or its GitHub URL) and your installed tag.
2. Click **Add app**.
3. After upgrading, click **Change version** and enter the new tag.

## API

| Method   | Path            | Description                                   |
| -------- | --------------- | --------------------------------------------- |
| `GET`    | `/api/apps`     | List apps with their update status            |
| `POST`   | `/api/apps`     | Add an app: `{ "name", "repo", "installed" }` |
| `PATCH`  | `/api/apps/:id` | Update the version: `{ "installed" }`         |
| `DELETE` | `/api/apps/:id` | Remove an app                                 |
| `POST`   | `/api/check`    | Check all apps now                            |

## Backup

Stop the app and copy the `data` folder.

## Troubleshooting

- **`Cannot GET /`**: make sure `index.html` is inside `public/` and that you start the app from the project folder.
- **GitHub rate limit error**: set `GITHUB_TOKEN`.
- **Repository not found or no releases**: check the repository name. Repositories that only publish tags are not supported.

## Limitations

- No authentication. Do not expose the app to the internet without a VPN or a password-protected reverse proxy.
- Pre-releases and drafts are ignored.
- Unusual tag formats may not compare correctly.
