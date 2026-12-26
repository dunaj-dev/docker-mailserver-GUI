# Docker Mailserver GUI

A graphical user interface for managing [Docker Mailserver](https://github.com/docker-mailserver/docker-mailserver). The
application manages email accounts and aliases, provides DKIM domain onboarding, and monitors server status.

[![Docker Pulls](https://img.shields.io/docker/pulls/dunajdev/docker-mailserver-gui)](https://hub.docker.com/r/dunajdev/docker-mailserver-gui)

## Features

- 📊 Dashboard with server status information
- 👤 Email account management (add, delete)
- ↔️ Email alias management
- 🌐 Domain onboarding with DKIM key generation and DNS guidance
- 🌐 Multilingual support (English, Polish, German)

## Quick Start

Create a `.env` file from `.env.example` and replace the sample password before running the container.

```bash
docker run -d \
  --name mailserver-gui \
  -p 80:80 \
  --env-file .env \
  -v /var/run/docker.sock:/var/run/docker.sock:ro \
  dunajdev/docker-mailserver-gui:latest
```

The application will be available at http://localhost

The Domains page generates a DKIM key and displays its public DNS record. DNS changes and mail-account/domain
registration remain manual. The DKIM record reader supports DMS v16–v18.1.0 layouts.

## Configuration

### Environment Variables

- `DOCKER_CONTAINER`: Name of your docker-mailserver container (required)
- `ADMIN_USER`: Administrator username (required)
- `ADMIN_PASS`: Administrator password (required)
- `PORT`: Internal port for the Node.js server (defaults to 3001)
- `NODE_ENV`: Node.js environment (defaults to production)

### Prerequisites

- Running docker-mailserver container
- Docker socket access

## Security Considerations

The web UI uses HTTP Basic authentication configured by `ADMIN_USER` and `ADMIN_PASS`. Use HTTPS because Basic
credentials are encoded, not encrypted, and restrict network access; a read-only socket mount does not restrict Docker
API operations to read-only.

## How It Works

The Docker image includes:

- React frontend served by Nginx
- Node.js backend API
- Docker client for communicating with docker-mailserver

When the container starts:

1. The backend Node.js server runs on port 3001 inside the container
2. Nginx serves the frontend static files
3. Nginx proxies API requests (/api/*) to the Node.js backend
4. The backend communicates with your docker-mailserver container via Docker API

## Troubleshooting

### Connection to docker-mailserver fails

- Ensure the docker-mailserver container is running
- Check that the container name matches the `DOCKER_CONTAINER` environment variable
- Check that the `/var/run/docker.sock` volume is correctly mounted
- Verify that your host user has permissions to access the Docker socket

### Docker API connection issues

- Check that the Docker socket is correctly mounted in the container
- Ensure your user has permissions to access the Docker socket

## Security Considerations

- The container has access to the Docker socket, which is a security risk. Make sure to restrict access to the
  container.
- Terminate HTTPS at a trusted reverse proxy before exposing the service.

## License

MIT

## Links

- [GitHub Repository](https://github.com/dunaj-dev/docker-mailserver-GUI)
- [Bug Reports](https://github.com/dunajdev/docker-mailserver-GUI/issues)