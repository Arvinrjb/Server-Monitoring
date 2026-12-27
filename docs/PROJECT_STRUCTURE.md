# Project Structure

```mermaid
flowchart TD
    User([User]) --> Accounts[Accounts]
    Accounts --> Login[Login]
    Accounts --> SignUp[Sign Up]
    User --> Servers[Servers]
    Servers --> Monitoring[Monitoring]
    Servers --> Logs[Logs]
    Servers --> Alerts[Alerts]
    Monitoring --> Dashboard["Web Dashboard"]
    Monitoring --> AdminDashboard["Admin Dashboard"]
    Monitoring --> AgentStatus["Agent Status API"]
    Monitoring --> ServerChart["Server Chart API"]
    Logs --> ShowLogs["Logs API"]
    Logs --> AgentLogs["Agent Logs API"]
    Alerts --> ViewAlerts["Alerts API"]
    Alerts --> AlertEngine["Alert Engine / Offline Check"]
```

## Repository Layout

- `webapp/` — Django 4.2 project (`manage.py`, `webapp/` settings, URLs, Celery configuration)
  - `accounts/` — custom email-based `User` model, login/signup views, profile API, groups command, signals
  - `system/` — `Server` model, web pages, server management API, offline-server check command
  - `monitoring/` — `ServerStatus` model, agent status ingestion, chart API, cleanup command
  - `logs/` — `Logs` model, batch log ingestion, logs API, cleanup command
  - `alerts/` — `Alert` model, alerts API, cleanup command
  - `core/` — shared permissions, pagination, alert engine, admin dashboard, API schema routes, static/templates
  - `utils/` — monitoring utilities
- `agent/` — Python push agent (`main.py`, `core/`, `.env.example`)
- `agent_rust/` — Rust push agent (`Cargo.toml`, `src/`, `.env.example`)
- `docs/` — project documentation
- `README.md` — project overview
- `requirements.txt` — Python dependencies
- `Dockerfile`, `docker-compose.yml` — container setup for the web application, PostgreSQL, and Redis
- `LICENSE` — AGPL-3.0 license

[← Roles and Permissions](roles-and-permissions.md) · [Project overview](../README.md)