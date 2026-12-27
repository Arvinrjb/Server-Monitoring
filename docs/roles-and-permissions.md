# Roles and Permissions

The project creates three Django auth groups with `python manage.py create_groups`:

- `Admin`
- `Support`
- `Client`

New users (signup or `User.objects.create_user`) are automatically added to the `Client` group by the `post_save` signal in `accounts/signals.py`. Run `create_groups` after migrations and before creating users so the group exists.

## Role Summary

| Role | Group permissions | Intended account flags | Access |
| --- | --- | --- | --- |
| Admin | All permissions currently in the database; `create_groups` resets the group to all permissions each time it runs | Superuser and staff (`is_superuser=True`, `is_staff=True`) | Full access to all users, servers, statuses, logs, alerts, Django admin, and the admin dashboard |
| Support | Custom `view_all_*` and `manage_*` permissions for accounts, alerts, logs, monitoring, and system (listed below) | Staff (`is_staff=True`) | View all users/profiles, servers, statuses, logs, and alerts; manage user profiles and servers through the available APIs |
| Client | `accounts.view_user`, `alerts.view_alert`, `logs.view_logs`, `monitoring.view_serverstatus`, `system.view_server` | Regular user | View/update/delete own profile, manage own servers, and view own servers, statuses, logs, alerts, and charts |

Group membership does not automatically set `is_staff` or `is_superuser`; assign those flags separately when creating an Admin or Support account. New accounts get the `Client` group via signal even if created as superuser by `createsuperuser`; superusers have all permissions regardless.

## Group Permissions

`Admin` receives every `Permission` object found in the database when `create_groups` runs (standard Django model permissions plus the project's custom permissions). Re-run `create_groups` after adding new permissions to sync the Admin group.

`Support` receives these ten custom permissions:

- `accounts`: `view_all_users`, `manage_users`
- `alerts`: `view_all_alerts`, `manage_alerts`
- `logs`: `view_all_logs`, `manage_logs`
- `monitoring`: `view_all_statuses`, `manage_statuses`
- `system`: `view_all_servers`, `manage_servers`

`Client` receives:

- `accounts`: `view_user`
- `alerts`: `view_alert`
- `logs`: `view_logs`
- `monitoring`: `view_serverstatus`
- `system`: `view_server`

The custom permissions are defined on the models' `Meta.permissions`. The `view_all_*` permissions control list visibility for servers, statuses, logs, and alerts; `ProfileViewSet` requires both `accounts.view_all_users` and `accounts.manage_users` to list all profiles. The `manage_*` permissions are checked by the admin dashboard view, but they do not themselves grant staff status or add write endpoints. The API viewsets for statuses, logs, and alerts are read-only.

## API and Page Access Rules

- **Owner scoping**: List/retrieve querysets return all records when the user has the relevant `view_all_*` permission; otherwise they return only records owned by that user (servers owned by the user, or logs/alerts/statuses for those servers). `ProfileViewSet` requires both `accounts.view_all_users` and `accounts.manage_users` to list all profiles.
- **Object-level checks**: `ServerOwnerOrAdmin`, `ProfileOwnerOrAdmin`, `AlertOwnerOrAdmin`, `LogsOwnerOrAdmin`, and `ServersWonerOrAdmin` in `core/Permissions.py` require authentication, and then allow access if the user is `is_staff`, is `is_superuser`, or owns the object. Any staff or superuser account passes these object-level checks.
- **Client access**: A Client user can view and update/delete their own profile, list/create and update/delete their own servers through `/api/addserver/`, view their own servers through `/api/servers/`, view their own logs and alerts, and fetch charts for their own servers. The `/dashboard/` and `/dashboard/servers/` pages require login and `system.view_server`.
- **Admin and Support access**: Both groups receive the ten custom `view_all_*` and `manage_*` permissions. Staff status lets Support access other users' profiles and servers through the available write APIs; statuses, logs, and alerts have read-only API viewsets. An Admin account configured as a superuser has full Django permissions. The `/admin-dashboard` page checks all ten custom permissions; the home page shows its link only to staff/superuser users.
- **Django admin**: `/admin/` requires a staff account and Django model permissions; a superuser has all permissions.
- **Agent endpoints**: `/api/agent/status/report/` and `/api/agent/logs/report/` do not use user authentication; they authenticate the server with the `X-Agent-Token` header.
- **Public pages and API exceptions**: `/`, `/login/`, and `/signup/` are public. The agent ingestion endpoints use `X-Agent-Token`; `/api/token/` and `/api/token/refresh` are token endpoints. The remaining data API viewsets require session authentication.


[← Installation](installation.md) · [Project overview](../README.md) · [Project Structure →](PROJECT_STRUCTURE.md)
