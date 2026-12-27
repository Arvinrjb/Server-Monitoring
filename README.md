# Server Monitoring

Server Monitoring is a push-based server monitoring tool designed for both personal and organizational use. Lightweight agents installed on monitored servers push system metrics and logs to a central Django REST API, which stores the data, serves dashboards, and generates alerts.

## Technology Stack

| Area | Technologies |
| --- | --- |
| Backend and API | Python 3.12, Django 4.2, Django REST Framework |
| Web interface | Django templates, JavaScript, CSS, Chart.js |
| Agents | Python with `psutil`; Rust with `sysinfo` |
| Data and background services | PostgreSQL, Redis, Celery |
| API reference | OpenAPI, Swagger UI, and ReDoc via `drf-spectacular` |

## Features

- Monitor one or multiple servers
- Push-based agents in Python (`agent/`) and Rust (`agent_rust/`)
- View current server status: CPU, RAM, disk, network traffic, process count, and uptime
- View resource usage charts for the last 24 hours
- Collect and view server-specific logs
- Alerts for high resource usage (CPU, RAM, and disk at `>= 90%`) and offline servers
- Role-based access control for `Admin`, `Support`, and `Client` users, with owner-scoped API access
- REST API with OpenAPI schema, Swagger UI, and ReDoc
- Celery tasks for offline detection and cleanup of old data (worker and beat must be started; they are disabled by default in Docker Compose)
- Docker Compose setup for PostgreSQL, Redis, and the web application

## Use Cases

- Personal server monitoring
- Small team infrastructure monitoring
- Organization-level server supervision

## Roles

- **Admin**: Full access to the application and its data
- **Support**: Staff who can view all users and monitoring data, and manage user profiles and servers through the available APIs
- **Client**: Regular user with access to their own profile, servers, and monitoring data

See [Roles and Permissions](docs/roles-and-permissions.md) for details.

## Clone the Repository

```bash
git clone https://github.com/Arvinrjb/Server-Monitoring.git
cd Server-Monitoring
```

## Quick Start

The Docker Compose setup is intended for local development. Create a `.env` file in the repository root with these values, replacing both placeholder secrets:

```dotenv
DJANGO_SECRET_KEY="replace-with-a-long-random-secret"
TIME_ZONE="UTC"
DB_NAME="monitoring_db"
DB_USER="monitoring_user"
DB_PASSWORD="replace-with-a-strong-password"
```

Then start the application:

```bash
docker compose up --build
```

Open the web app at [http://localhost:8000/](http://localhost:8000/) and Swagger at [http://localhost:8000/api/swagger/](http://localhost:8000/api/swagger/). Create an administrator account in another terminal with:

```bash
docker compose exec web python manage.py createsuperuser
```

The default Compose stack does not start Celery worker or beat, so scheduled offline checks and data cleanup are inactive until those services are started. See [Installation](docs/installation.md) for local setup and the worker/beat commands, and [Configurations](docs/configurations.md) for all environment variables and agent setup.

The Docker Compose and local setup instructions use Django's development server and are intended for development. They are not a production deployment configuration.

## Documentation

- [Architecture](docs/architecture.md)
- [Configurations](docs/configurations.md)
- [Installation](docs/installation.md)
- [Roles and Permissions](docs/roles-and-permissions.md)
- [Project Structure](docs/PROJECT_STRUCTURE.md)

## License

This project is licensed under the [GNU Affero General Public License v3.0 (AGPL-3.0)](https://www.gnu.org/licenses/agpl-3.0.html).

### What this means

- You are free to use, modify, and distribute this software.
- If you modify this software and provide it as a service over a network (like a web-based monitoring tool), you are **required** to make your modified source code available to the users of your service.
- All modifications must also be licensed under the same AGPL-3.0 terms.

For more details, see the [LICENSE](LICENSE) file in this repository.
