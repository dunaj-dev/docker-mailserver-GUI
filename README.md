# Docker Mailserver GUI

[![Docker Pulls](https://img.shields.io/docker/pulls/dunajdev/docker-mailserver-gui)](https://hub.docker.com/r/dunajdev/docker-mailserver-gui)

A graphical user interface for managing [Docker Mailserver](https://github.com/docker-mailserver/docker-mailserver). The
application manages email accounts and aliases, provides DKIM domain onboarding, and monitors server status.

## Features

- 📊 Dashboard with server status and resource monitoring
- 👤 Email account management (add, delete)
- ↔️ Email alias management
- 🌐 Domain onboarding with DKIM key generation and DNS guidance
- 🌐 Multilingual support (English, Polish, German)

## Requirements

- Node.js 24 LTS (for local development)
- npm
- Docker Mailserver v16–v18.1.0 (cross-version DKIM record-layout support)

## Project Structure

The application consists of two parts:

- **Backend**: Node.js/Express API for communicating with Docker Mailserver
- **Frontend**: React user interface with i18n support

## Installation

### Backend

```bash
cd backend
npm install
```

Configure the `.env` file with the appropriate environment variables:

```
PORT=3001
DOCKER_CONTAINER=mailserver
ADMIN_USER=admin
ADMIN_PASS=replace-with-a-long-random-password
```

`ADMIN_USER` and `ADMIN_PASS` are required. The backend protects every route with HTTP Basic authentication and fails
closed if either value is missing. The web UI keeps the login for the current browser tab; use HTTPS, including when TLS
is terminated by a reverse proxy.

### Frontend

```bash
cd frontend
npm install
```

## Running the Application

### Backend

```bash
cd backend
npm run dev
```

### Frontend

```bash
cd frontend
npm start
```

After running both parts, the application will be available at http://localhost:3000

## Configuration

Set `DOCKER_CONTAINER` to the name of the running Docker Mailserver container before starting the backend. The Settings
page explains this deployment-time configuration; it is not editable from the web UI.

## Language Support

The application supports multiple languages:

- English
- Polish
- German

Languages can be switched using the language selector in the top navigation bar.

## Docker Deployment

There are two ways to deploy using Docker:

### Testing the GHCR image

Run the **Publish image to GHCR** workflow from the GitHub Actions tab using **Run workflow**. Manual runs publish a
`manual` tag, so you can test the result with:

```bash
docker pull ghcr.io/lexfuturorum/docker-mailserver-gui:manual
```

The image name uses the owner and repository where the workflow runs, lowercased, so this fork publishes to
`ghcr.io/lexfuturorum/docker-mailserver-gui`. The workflow also publishes on pushes to `master` and version tags;
`latest` tracks the default branch. GHCR packages may be private by default, in which case authenticate with GitHub
Packages or change the package visibility in GitHub settings before pulling. If publishing fails with
`permission_denied: read_package`, open the package's **Settings** → **Manage Actions access** and grant this repository
**Write** access; the workflow already requests the `packages: write` token permission. If the package does not exist or
the repository token still cannot access it, check that the package is linked to this repository and that its Actions
access grants this repository **Write** permission. The workflow logs in with the repository's `GITHUB_TOKEN`; no
additional registry token secrets are used.

### Option 1: Using the pre-built image from Docker Hub (Recommended)

Create a `.env` file from `.env.example` and replace the sample password before running the container.

```bash
docker run -d \
  --name mailserver-gui \
  -p 80:80 \
  --env-file .env \
  -v /var/run/docker.sock:/var/run/docker.sock:ro \
  dunajdev/docker-mailserver-gui:latest
```

**Note:** Replace `mailserver` with the name of your docker-mailserver container.

### Option 2: Building locally with Docker Compose

```bash
# Copy .env.example to .env and set a unique ADMIN_USER and strong ADMIN_PASS.
# Build and start the container
docker compose up -d
```

The application will be available at http://localhost

### Environment Variables

- `DOCKER_CONTAINER`: Name of your docker-mailserver container (required)
- `ADMIN_USER`: Required administrator username
- `ADMIN_PASS`: Required administrator password
- `PORT`: Internal port for the Node.js server (defaults to 3001)
- `NODE_ENV`: Node.js environment (defaults to production)

## Domain onboarding and DMS upgrades

The Domains page creates a DKIM key with DMS's `setup config dkim domain` command and displays the public DNS TXT data.
It does not create DNS records or register domains for mail delivery: configure accounts/aliases (or LDAP) and MX, SPF,
DKIM, and DMARC records separately. Existing keys are shown rather than rotated.

The DKIM record reader supports the OpenDKIM and Rspamd layouts used by DMS v16 through v18.1.0. DMS v16 changed the
base system to Debian 13 and Dovecot 2.4; v18 made Rspamd the default. Review
the [upstream upgrade notes](https://github.com/docker-mailserver/docker-mailserver/releases) before upgrading,
especially if you use custom config or legacy OpenDKIM keys. The GUI does not migrate keys or change DMS's anti-spam
configuration.

## Security

The UI uses HTTP Basic authentication configured with `ADMIN_USER` and `ADMIN_PASS`. Use HTTPS because Basic credentials
are encoded, not encrypted, and restrict access to the UI and Docker socket. Mounting the Docker socket as read-only
does not restrict Docker API operations to read-only access.

### Docker Features

- Single container with both frontend and backend
- Nginx serves the React frontend and proxies API requests
- Communication with docker-mailserver via Docker API
- No need for shared networks between containers
- Only the Docker socket needs to be mounted
- Minimal configuration (just set the container name)

For detailed Docker setup instructions, please refer to:

- [README.docker.md](README.docker.md) - Detailed Docker setup guide
- [README.dockerhub.md](README.dockerhub.md) - Docker Hub specific information

## Code Formatting

This project uses [Prettier](https://prettier.io/) for consistent code formatting. Configuration is defined in the root
`.prettierrc.json` file.

### Automatic Formatting

Formatting is automatically applied to staged files before each commit using [Husky](https://typicode.github.io/husky/)
and [lint-staged](https://github.com/okonet/lint-staged). This ensures that all committed code adheres to the defined
style guide.

### Manual Formatting

You can also manually format the code using the npm scripts available in both the `backend` and `frontend` directories:

```bash
# Navigate to the respective directory (backend or frontend)
cd backend # or cd frontend

# Format all relevant files
npm run format

# Check if all relevant files are formatted correctly
npm run format:check
```

## License

MIT
