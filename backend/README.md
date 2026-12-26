# Backend GUI for Docker Mailserver

This is a backend API for the [Docker Mailserver](https://github.com/docker-mailserver/docker-mailserver) user
interface, enabling management of email accounts, aliases, and domain DKIM onboarding.

## Installation

```bash
npm install
```

## Running the server

Development:

```bash
npm run dev
```

Production:

```bash
npm start
```

## Configuration

Configure the `.env` file with the appropriate environment variables:

```
PORT=3001
HOST=127.0.0.1
DOCKER_CONTAINER=mailserver
ADMIN_USER=admin
ADMIN_PASS=replace-with-a-long-random-password
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

`ADMIN_USER` and `ADMIN_PASS` are required; all backend routes use HTTP Basic authentication and return `503` until both
are configured. The frontend stores the credentials for the current browser tab only. Use HTTPS (or a trusted
TLS-terminating reverse proxy) so credentials are encrypted in transit. `HOST` defaults to loopback so the backend is
not directly reachable from other containers or machines; the bundled Nginx proxy shares its network namespace. Set it
to `0.0.0.0` only when a separate frontend or proxy must connect, and restrict that network path. `CORS_ORIGINS` is an
optional comma-separated allowlist for browser clients on a different origin. Same-origin deployments do not need it.
JSON request bodies are limited to 16 KiB, and invalid or oversized requests are rejected.

## Security

This API can administer the Docker Mailserver through the Docker socket. Built-in authentication does not replace HTTPS
or network restrictions; restrict access to the UI and Docker socket. CORS is a browser policy, not authentication.
Debug and error logs intentionally omit command arguments and command output to avoid disclosing credentials or mailbox
data.

## Available endpoints

- `GET /api/status` - Server status
- `GET /api/auth` - Verify administrator authentication
- `GET /api/accounts` - List of email accounts
- `POST /api/accounts` - Add a new account
- `DELETE /api/accounts/:email` - Delete an account
- `GET /api/aliases` - List of aliases
- `POST /api/aliases` - Add a new alias
- `DELETE /api/aliases/:source/:destination` - Delete an alias
- `GET /api/domains` - List domains from accounts, alias sources, and DKIM configuration
- `POST /api/domains` - Create a DKIM key for a domain, or return its existing record

Domain onboarding uses the DMS `setup config dkim domain` command and supports the OpenDKIM and Rspamd DNS-record file
layouts used by DMS v16–v18.1.0. It does not configure DNS or register a mail domain; add accounts/aliases or configure
the domain with your account provider separately.
