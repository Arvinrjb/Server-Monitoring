# Architecture

## Overview

Server Monitoring is a push-based monitoring system. Agents installed on monitored servers collect system metrics and log entries, then send them over HTTP to the Django REST API. The backend validates and stores the incoming data in PostgreSQL, uses Redis for caching and Celery, updates alerts, and serves both the web interface and the REST API.

## System Components

### Agents

- **Python agent (`agent/`)**: Collects CPU, RAM, disk, network, process, and uptime metrics using `psutil`, then sends status updates to `/api/agent/status/report/`. It also tails `agent.log` incrementally (tracking its position in `offset.txt`) and sends new log entries to `/api/agent/logs/report/`.
- **Rust agent (`agent_rust/`)**: An alternative agent built with Rust and `sysinfo` that reports the same status fields and tails `agent.log` using `offset.txt`.
- Both agents authenticate with the `X-Agent-Token` header. The token must match the `agent_token` of a server in the database.

### Backend (`webapp/`)

The backend is a Django 4.2 application using Django REST Framework.

- **`accounts`**: Custom `User` model (email is the login identifier), login/signup views, profile API, group creation command, and signal-based user/group/token setup.
- **`system`**: Server model, home/dashboard/servers pages, server management API, and the offline-server check command/task.
- **`monitoring`**: `ServerStatus` model, agent status ingestion endpoint, 24-hour chart endpoint, and status cleanup task.
- **`logs`**: `Logs` model, batch log ingestion endpoint, logs API, and log cleanup task.
- **`alerts`**: `Alert` model, read-only alerts API, and alert cleanup task.
- **`core`**: Shared permission classes, pagination classes, alert engine, admin dashboard view, and OpenAPI/schema routes.
- **`utils`**: Utility monitoring helpers.

### Storage and background processing

- **PostgreSQL**: Primary database for users, servers, statuses, logs, and alerts.
- **Redis**: Cache backend (`REDIS_URL`) and Celery broker/result backend.
- **Celery worker and beat**:
  - `check_offline_servers` runs every 1800 seconds. Servers whose `lastseen` is older than 5 minutes are marked `offline` and get an active `ERROR` alert titled `Server Offline`; servers seen within the last 5 minutes are marked `online`, and any active `Server Offline` alert for them is deactivated. Because the check runs every 30 minutes, an offline transition may be detected up to 30 minutes after the five-minute threshold.
  - Cleanup tasks run daily at 01:00, 01:10, and 01:20 (in the configured `TIME_ZONE`) and delete statuses, logs, and alerts older than one week, respectively.
  - Docker Compose defines the worker and beat services as commented-out examples, so scheduled tasks do not run in the default Compose stack.
- **Frontend**: Django templates with static CSS/JS for the home page, login/signup, user dashboard, servers page, and admin dashboard.
- **API documentation**: `drf-spectacular` provides the OpenAPI schema and Swagger/ReDoc interfaces.

## Data Flow and Alerting

1. A user signs up or logs in. Newly created users are automatically added to the `Client` group (after `create_groups` has created the groups).
2. An authenticated user registers a server through the web dashboard or the API. Each server receives a unique `agent_token`.
3. An agent sends a status report with `X-Agent-Token` to `/api/agent/status/report/`. The API updates `Server.lastseen`, stores a `ServerStatus`, and evaluates resource alerts:
   - CPU, RAM, or disk usage `>= 90%` creates an active `WARNING` alert (`High CPU Usage`, `High RAM Usage`, or `High DISK Usage`) if one is not already active.
   - When usage drops below `90%`, the matching active alert is deactivated.
4. The agent sends new log lines to `/api/agent/logs/report/`, and the API stores them as `Logs` rows associated with that server.
5. The user views server lists, latest status/log information, alerts, and 24-hour charts in the web UI or through the API.
6. Celery Beat periodically checks for offline servers and removes data older than one week.

## Authentication and Permissions

- Web pages use Django session authentication.
- API endpoints use Django REST Framework `SessionAuthentication` in the current configuration. JWT token endpoints (`/api/token/`, `/api/token/refresh`) are mounted, but JWT authentication is not enabled in the default REST framework settings and the API viewsets explicitly use session authentication.
- Agent ingestion endpoints are unauthenticated by session but require a valid `X-Agent-Token` header.
- List visibility is controlled by queryset filtering: users with the relevant `view_all_*` permission see all records; other users see only their own records. Object-level checks also allow any `is_staff` or `is_superuser` user to access an individual object. A staff account without the relevant `view_all_*` permission can still have an owner-scoped list.
- Scoped rate limits configured in `REST_FRAMEWORK` are `250/min` (`server_owner`) and `12/min` (`agent`). The `register` scope is set to `20/min`, but the `RegisterApiView` that uses it is not currently mounted in the URL configuration; web signup is at `/signup/`.

## API Endpoints

All API routes are rooted at `/api/`.

### Servers and monitoring

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/addserver/` | List servers (all if user has `system.view_all_servers`, otherwise own servers) |
| `POST` | `/api/addserver/` | Create a server owned by the authenticated user |
| `GET` | `/api/addserver/{id}/` | Retrieve a server |
| `PUT`, `PATCH` | `/api/addserver/{id}/` | Update a server |
| `DELETE` | `/api/addserver/{id}/` | Delete a server |
| `GET` | `/api/servers/` | List servers with `latest_status`, `lastest_log`, and `agent_token` fields |
| `GET` | `/api/servers/{id}/` | Retrieve one server with latest status/log |
| `GET` | `/api/servers/{server_id}/chart/` | Get 24-hour CPU/RAM/disk chart data grouped into 10-minute averages |

The chart endpoint returns entries like `{"time": "HH:MM", "cpu": 10.2, "ram": 42.1, "disk": 55.0}` and caches results for 600 seconds.

### Alert and log viewing

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/alerts/` | List alerts (all if user has `alerts.view_all_alerts`, otherwise own servers' alerts) |
| `GET` | `/api/alerts/{id}/` | Retrieve an alert |
| `GET` | `/api/logs/` | List logs (all if user has `logs.view_all_logs`, otherwise own servers' logs) |
| `GET` | `/api/logs/{id}/` | Retrieve a log entry |

The logs endpoint supports filtering by `server` and `level`, searching by server hostname/IP, message, and level, and ordering by `created_at`.

### Profiles

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/profile/` | List profiles (all if user has both `accounts.view_all_users` and `accounts.manage_users`, otherwise own profile) |
| `GET` | `/api/profile/{user_id}/` | Retrieve a profile |
| `PUT`, `PATCH` | `/api/profile/{user_id}/` | Update a profile |
| `DELETE` | `/api/profile/{user_id}/` | Delete a profile |

There is no profile create endpoint; users are created through signup or Django management commands.

### Agent ingestion

These endpoints accept `POST` only and require the `X-Agent-Token` header.

| Method | Endpoint | Payload |
| --- | --- | --- |
| `POST` | `/api/agent/status/report/` | `uptime_seconds`, `process_count`, `cpu_usage`, `ram_usage`, `disk_usage`, `network_in`, `network_out`, `lastupdate` |
| `POST` | `/api/agent/logs/report/` | `{"logs": [{"level": "INFO" \| "WARNING" \| "ERROR", "message": "..."}]}` |

A successful report returns HTTP `201` with `{"status": "ok"}`. An invalid or missing token returns HTTP `401`.

### Authentication, documentation, and health

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/token/` | Obtain JWT access and refresh tokens using `email` and `password` |
| `POST` | `/api/token/refresh` | Refresh an access token (note: no trailing slash) |
| `GET` | `/api/schema/` | OpenAPI schema |
| `GET` | `/api/swagger/` | Swagger UI |
| `GET` | `/api/redoc/` | ReDoc UI |
| `GET` | `/health` or `/health/` | Health check returning `OK` |

The third-party `orbittask` package is also included under `/api/` and exposes staff-only task routes at `/api/addtask/` and `/api/viewtask/`.

### Web pages

- `/` — Home page
- `/login/`, `/signup/` — Login and registration
- `/dashboard/`, `/dashboard/servers/` — User dashboard and servers page (requires `system.view_server`)
- `/admin-dashboard` — Admin dashboard (requires all custom view/manage permissions; no trailing slash)
- `/admin/` — Django admin (requires staff access)

[Project overview](../README.md) · [Configurations →](configurations.md)
