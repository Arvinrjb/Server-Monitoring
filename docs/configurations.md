# Configurations for Setup

## Web Application Environment

Create a `.env` file in the repository root (next to the `webapp/` directory). The Django settings load it with `python-dotenv`; Docker Compose also reads it from the root directory.

Example:

```dotenv
DJANGO_SECRET_KEY="replace-with-a-long-random-secret"
DJANGO_DEBUG=
TIME_ZONE="Asia/Tehran"
DB_NAME="monitoring_db"
DB_USER="monitoring_user"
DB_PASSWORD="replace-with-a-strong-password"
DB_HOST="127.0.0.1"
DB_PORT="5432"
REDIS_URL="redis://127.0.0.1:6379/0"
CELERY_BROKER_URL="redis://127.0.0.1:6379/0"
CELERY_RESULT_BACKEND="redis://127.0.0.1:6379/1"
```

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `DJANGO_SECRET_KEY` | Yes | — | Django secret key. The application raises an error on startup if it is not set. |
| `DJANGO_DEBUG` | No | Empty (disabled) | Any non-empty value enables debug mode (`bool(os.getenv("DJANGO_DEBUG"))`). Leave it empty to disable debug mode; do not use `DJANGO_DEBUG="False"` because it is still a non-empty string. |
| `TIME_ZONE` | Yes | — | IANA time zone used by Django, Celery Beat, and chart aggregation (for example `UTC` or `Asia/Tehran`). |
| `DB_NAME` | Yes | — | PostgreSQL database name. |
| `DB_USER` | Yes | — | PostgreSQL username. |
| `DB_PASSWORD` | Yes | — | PostgreSQL password. Required by Docker Compose as well. |
| `DB_HOST` | Yes | — | PostgreSQL host (`127.0.0.1` for local setup; Docker Compose overrides it to `postgres`). |
| `DB_PORT` | Yes | — | PostgreSQL port (usually `5432`; Docker Compose overrides it to `5432`). |
| `REDIS_URL` | No | `redis://127.0.0.1:6379/0` | Redis URL used for Django cache. Docker Compose overrides it to `redis://redis:6379/1`. |
| `CELERY_BROKER_URL` | No | `redis://localhost:6379/1` | Celery broker URL. Docker Compose overrides it to `redis://redis:6379/0`. |
| `CELERY_RESULT_BACKEND` | No | `redis://localhost:6379/1` | Celery result backend URL. Docker Compose overrides it to `redis://redis:6379/1`. |

Keep `.env` out of version control (it is listed in `.gitignore`); it contains secrets. The values in the example are placeholders and must be changed.

## Python Agent Configuration (`agent/`)

Copy the entire `agent/` directory to the target server (including `main.py` and the `core/` package). Create an `agent/.env` file (you can copy `agent/.env.example`):

```dotenv
TOKEN="your-server-agent-token"
BASE_URL="http://your-monitoring-host:8000"
```

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `TOKEN` | Yes | — | The target server's `agent_token`. `main.py` reads it with `os.environ["TOKEN"]`. |
| `BASE_URL` | No | `http://127.0.0.1:8000` | Base URL of the monitoring server. The agent sends statuses to `{BASE_URL}/api/agent/status/report/` and logs to `{BASE_URL}/api/agent/logs/report/`. |

The agent reads these values with `python-dotenv`; do not edit the constants in `main.py`. To obtain the server token, create the server first and read its `agent_token` field from the dashboard or the `/api/servers/` API. Each server has its own token, and the token is sent in the `X-Agent-Token` header.

Install the agent dependencies (`requests`, `psutil`, `python-dotenv`) on the target server and run the agent from the `agent/` directory:

```bash
python main.py
```

The agent writes `agent.log` and `offset.txt` in its working directory, so that directory must be writable. It sends status and logs periodically, waits 7 seconds after a cycle that returns normally, and waits 20 seconds if an exception interrupts the cycle.

## Rust Agent Configuration (`agent_rust/`)

The repository also contains an optional Rust agent. Create an `agent_rust/.env` file (or copy `agent_rust/.env.example`):

```dotenv
token = "your-server-agent-token"
status_url = "http://your-monitoring-host:8000/api/agent/status/report/"
logs_url = "http://your-monitoring-host:8000/api/agent/logs/report/"
```

| Variable | Required | Description |
| --- | --- | --- |
| `token` | Yes | The target server's `agent_token`. Keys are lowercase and case-sensitive. |
| `status_url` | Yes | Full URL of the status report endpoint. |
| `logs_url` | Yes | Full URL of the logs report endpoint. |

Build the release binary from the `agent_rust/` directory (requires a Rust toolchain supporting edition 2024):

```bash
cargo build --release
```

Copy the resulting binary (`target/release/agent_rust`) and the `.env` file to the target server, and run the binary from a writable working directory containing `.env`; it writes `agent.log` and `offset.txt` there. It sleeps 5 seconds after a successful status report and 10 seconds after errors. Network statistics are read from the `eno1` interface in `monitoring_core.rs` and report `0` if that interface is not present.

[← Architecture](architecture.md) · [Project overview](../README.md) · [Installation →](installation.md)
