# Installation

These instructions are for local development. The Docker Compose web service runs Django's development server, and its Celery worker and beat services are commented out by default; this is not a production deployment configuration.

## Prerequisites

- Python 3.12 (the project is pinned to 3.12.4 in `.python-version`)
- PostgreSQL server
- Redis server (Docker Compose uses Redis 7; the Python `redis` client is 8.x)
- Git (required during `pip install` because `requirements.txt` installs `orbittask` from GitHub)

Django 4.2, Django REST Framework, Celery, and the other Python dependencies are installed from `requirements.txt`. PostgreSQL and Redis are not installed by the setup commands and must be running before running migrations or starting Celery.

## Local Setup

1. Clone the repository and enter the project directory:

```bash
git clone https://github.com/Arvinrjb/Server-Monitoring.git
cd Server-Monitoring
```

2. Create and configure the root `.env` file (see [Configurations](configurations.md)) and make sure PostgreSQL and Redis are running. The PostgreSQL database and user named in `.env` must exist.

3. Create a virtual environment and install dependencies:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

4. From the `webapp/` directory, prepare the database and groups:

```bash
cd webapp
python manage.py migrate
python manage.py create_groups
```

Migrations are tracked in Git, so a fresh clone only needs `migrate`. If you change models during development, generate new migrations with `python manage.py makemigrations` and commit them. `create_groups` creates the `Admin`, `Support`, and `Client` groups and assigns their permissions. Optionally create a superuser for Django admin and admin access (`email` is used as the username):

```bash
python manage.py createsuperuser
```

5. In three separate terminals (with the virtual environment activated and the `webapp/` directory as the working directory), start the Celery worker, Celery Beat, and the Django development server:

```bash
celery -A webapp worker --loglevel=INFO
```

```bash
celery -A webapp beat --loglevel=INFO
```

```bash
python manage.py runserver
```

The web interface is available at `http://127.0.0.1:8000/`, and Swagger API documentation is available at `http://127.0.0.1:8000/api/swagger/`. Celery worker and Beat are needed for offline detection and the daily cleanup tasks; high CPU/RAM/disk alerts are created synchronously when a status report is received.

## Docker Compose Setup

The repository includes a `Dockerfile` and `docker-compose.yml` with PostgreSQL, Redis, and the web service.

1. Create the root `.env` file with `DJANGO_SECRET_KEY`, `TIME_ZONE`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` (see [Configurations](configurations.md)). Docker Compose overrides `DB_HOST`, `DB_PORT`, and the Redis/Celery URLs for the containers.
2. Start the stack:

```bash
docker compose up --build
```

The `web` service waits for PostgreSQL and Redis health checks, then runs `migrate`, `create_groups`, and `runserver 0.0.0.0:8000`. The application is available at `http://127.0.0.1:8000/`. PostgreSQL and Redis are exposed only on `127.0.0.1` by default.

To create a superuser in the running container:

```bash
docker compose exec web python manage.py createsuperuser
```

The `worker` and `beat` services are defined in `docker-compose.yml` but are commented out, so background tasks (offline detection and weekly cleanup) do not run in the default Compose stack. To run them without editing the active services, start them from the `web` container in separate terminals:

```bash
docker compose exec web celery -A webapp worker --loglevel=INFO
```

```bash
docker compose exec web celery -A webapp beat --loglevel=INFO
```

The Docker image only contains the Django application (`webapp/`); install and run the agents separately on the monitored servers as described in [Configurations](configurations.md).

## Agent Installation

### Python Agent

Copy the `agent/` directory to the target server, create `agent/.env` from `agent/.env.example` with the server's `TOKEN` and the monitoring server's `BASE_URL`, install the agent dependencies (`requests`, `psutil`, `python-dotenv`), and run it from the `agent/` directory:

```bash
python main.py
```

### Rust Agent

Build the Rust agent from `agent_rust/` with `cargo build --release`, copy the binary (`target/release/agent_rust`) and a configured `.env` (with `token`, `status_url`, and `logs_url`) to the target server, and run it from a writable directory. See [Configurations](configurations.md) for the exact agent variables.

[← Configurations](configurations.md) · [Project overview](../README.md) · [Roles and Permissions →](roles-and-permissions.md)
