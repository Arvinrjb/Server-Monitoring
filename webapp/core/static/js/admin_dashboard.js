const API = {
    servers: "/api/servers/",
    add: "/api/addserver/",
    logs: "/api/logs/",
    alerts: "/api/alerts/",
    profiles: "/api/profile/",
    addTask: "/api/addtask/",
    viewTask: "/api/viewtask/"
};

let selectedProfile = null;
const serversCursors = { next: null, prev: null, current: null, stack: [] };
const metricsCursors = { next: null, prev: null, stack: [] };
let currentServersPage = 1;
let currentMetricsServersPage = 1;
let selectedMetricsServerId = null;
let metricsServersRequest = 0;
let currentManagedServersPage = 1;
let totalManagedServersPages = 1;
let detailRefreshRequest = 0;
let performanceChart = null;
let selectedServerForEdit = null;
let currentServerId = null;
let alertsRequest = 0;
let serversRequest = 0;
let managedServersRequest = 0;
let profilesRequest = 0;
let logsRequest = 0;
let chartRequest = 0;
const SPEED_UNIT_STORAGE_KEY = "networkSpeedUnit";
let speedUnit = localStorage.getItem(SPEED_UNIT_STORAGE_KEY) || "MB";

function getCookie(name) {
    for (const c of (document.cookie || "").split(";")) {
        const t = c.trim();
        if (t.startsWith(`${name}=`)) return decodeURIComponent(t.slice(name.length + 1));
    }
    return null;
}

async function fetchJSON(url, options = {}) {
    const csrf = getCookie("csrftoken");
    const config = {
        ...options,
        credentials: "same-origin",
        headers: {
            Accept: "application/json",
            ...(options.body ? { "Content-Type": "application/json" } : {}),
            ...(csrf ? { "X-CSRFToken": csrf } : {}),
            ...(options.headers || {})
        }
    };
    const res = await fetch(url, config);
    let data = null;
    if (res.status !== 204) {
        const ct = res.headers.get("content-type") || "";
        if (ct.includes("application/json")) data = await res.json();
        else data = await res.text();
    }
    if (!res.ok) {
        const error = new Error(
            (data && typeof data === "object"
                ? data.detail || data.message || JSON.stringify(data)
                : data) || `Request failed with status ${res.status}`
        );
        error.status = res.status;
        throw error;
    }
    return data;
}

const norm = (v, fb = "N/A") => (v == null || v === "" ? fb : String(v));
const clamp = v => Math.min(100, Math.max(0, Number(v) || 0));
const list = d => (Array.isArray(d) ? d : Array.isArray(d?.results) ? d.results : []);
const profileList = d => (Array.isArray(d) ? d : Array.isArray(d?.results) ? d.results : d?.id ? [d] : []);

async function fetchAlertsPreview() {
    try {
        return list(await fetchJSON(API.alerts));
    } catch (error) {
        console.error("Error loading alerts:", error);
        return [];
    }
}

function el(tag, cls, txt) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt !== undefined) e.textContent = txt;
    return e;
}

const $ = id => document.getElementById(id);
const clear = element => element?.replaceChildren();

function setTableMessage(tbodyId, message, colspan, cls = "empty-state") {
    const tbody = $(tbodyId);
    if (!tbody) return;
    clear(tbody);
    const cell = el("td", cls, message);
    cell.colSpan = colspan;
    const row = document.createElement("tr");
    row.appendChild(cell);
    tbody.appendChild(row);
}

function setTableMsg(message, cls) {
    setTableMessage("tableBody", message, 11, cls);
}

function setProfilesMsg(message, cls) {
    setTableMessage("profilesTableBody", message, 5, cls);
}

function setManagedServersMsg(message, cls) {
    setTableMessage("managedServersTableBody", message, 7, cls);
}

function setStatus(id, msg, type) {
    const s = $(id);
    if (!s) return;
    s.textContent = msg || "";
    s.classList.remove("success", "error");
    if (type) s.classList.add(type);
}

function syncBodyScroll() {
    const anyOpen = ["detailModal", "profileModal", "serverEditModal"].some(id => {
        const modal = $(id);
        return modal && !modal.hidden;
    });
    document.body.style.overflow = anyOpen ? "hidden" : "";
}

function toggleModal(id, open) {
    const m = $(id);
    if (!m) return;
    if (open) {
        m.hidden = false;
        m.classList.add("show");
        m.setAttribute("aria-hidden", "false");
    } else {
        m.classList.remove("show");
        m.hidden = true;
        m.setAttribute("aria-hidden", "true");
    }
    syncBodyScroll();
}

function getOwnerName(server) {
    if (server.user && typeof server.user === "object") {
        const full = `${norm(server.user.first_name, "")} ${norm(server.user.last_name, "")}`.trim();
        return full || norm(server.user.username);
    }
    return norm(server.user);
}

function createCell(text, cls) {
    const td = el("td", cls);
    td.textContent = norm(text);
    return td;
}

function createUsageCell(value, fillCls) {
    const pct = clamp(value);
    const td = document.createElement("td");
    const fill = el("div", `usage-fill ${fillCls}`);
    fill.style.width = `${pct}%`;
    const bar = el("div", "usage-bar");
    bar.appendChild(fill);
    const wrap = el("div", "usage-cell");
    wrap.appendChild(bar);
    wrap.appendChild(el("span", null, `${pct}%`));
    td.appendChild(wrap);
    return td;
}

function formatNetworkSpeed(value) {
    if (value == null || value === "") return "N/A";
    const speed = Number(value);
    if (!Number.isFinite(speed)) return "N/A";
    const divisor = speedUnit === "GB" ? 1024 ** 3 : 1024 ** 2;
    return `${(speed / divisor).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${speedUnit}/s`;
}

function formatUptime(value) {
    if (value == null || value === "") return "N/A";
    const seconds = Number(value);
    if (!Number.isFinite(seconds) || seconds < 0) return "N/A";
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor(seconds % 86400 / 3600);
    const minutes = Math.floor(seconds % 3600 / 60);
    const remainingSeconds = Math.floor(seconds % 60);
    return `${days}d ${hours}h ${minutes}m ${remainingSeconds}s`;
}

const cleanupTasks = {
    statuses: {
        label: "statuses",
        registry: "delete_statuses",
        statusId: "cleanupStatusesStatus"
    },
    logs: {
        label: "logs",
        registry: "delete_logs",
        statusId: "cleanupLogsStatus"
    },
    alerts: {
        label: "alerts",
        registry: "delete_alerts",
        statusId: "cleanupAlertsStatus"
    }
};

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function findCreatedTask(name) {
    for (let attempt = 0; attempt < 10; attempt += 1) {
        const tasks = list(await fetchJSON(API.viewTask));
        const task = tasks.find(item => item.name === name);
        if (task?.id) return task;
        await delay(300);
    }
    throw new Error("The queued task could not be found.");
}

async function waitForTask(taskId) {
    for (let attempt = 0; attempt < 60; attempt += 1) {
        const task = await fetchJSON(`${API.viewTask}${taskId}/`);
        if (task.status === "SUCCESS") return task;
        if (task.status === "FAILED") throw new Error(task.error || "Task failed.");
        await delay(1000);
    }
    throw new Error("Task is still running. Check it later in /api/viewtask/.");
}

async function queueCleanupTask(taskType, button) {
    const task = cleanupTasks[taskType];
    if (!task) return;

    const originalText = button.textContent;
    button.disabled = true;
    button.textContent = "Queuing...";
    setStatus(task.statusId, "Creating cleanup task...");

    const name = `admin_cleanup_${taskType}_${Date.now()}`;
    try {
        const created = await fetchJSON(API.addTask, {
            method: "POST",
            body: JSON.stringify({
                name,
                registry: task.registry,
                args: [],
                kwargs: {}
            })
        });
        const queuedTask = created?.id ? created : await findCreatedTask(name);
        setStatus(task.statusId, "Task queued. Waiting for result...");
        const completedTask = await waitForTask(queuedTask.id);
        setStatus(task.statusId, completedTask.result || "Cleanup completed.", "success");
    } catch (err) {
        setStatus(task.statusId, err.message || "Failed to run cleanup.", "error");
    } finally {
        button.disabled = false;
        button.textContent = originalText;
    }
}

function createNetworkSpeedCell(value, direction) {
    const td = document.createElement("td");
    const speed = value == null || value === "" ? NaN : Number(value);
    const metric = el("span", `network-speed ${direction}`);
    const icon = el("span", "network-speed-icon", direction === "download" ? "↓" : "↑");
    icon.setAttribute("aria-hidden", "true");
    metric.appendChild(icon);
    metric.appendChild(el("span", "network-speed-value", formatNetworkSpeed(speed)));
    if (Number.isFinite(speed)) metric.title = `${direction === "download" ? "Download" : "Upload"} speed`;
    td.appendChild(metric);
    return td;
}

function createStatusCell(status) {
    const td = document.createElement("td");
    const s = norm(status, "offline").toLowerCase();
    td.appendChild(el("span", `status-badge ${s}`, s));
    return td;
}

function createAlertCell(hasAlert) {
    const td = document.createElement("td");
    if (hasAlert) {
        const icon = el("span", "alert-icon", "!");
        icon.title = "Active alert";
        td.appendChild(icon);
    } else {
        td.textContent = "-";
    }
    return td;
}

function hasActiveAlert(alerts, server) {
    const hn = norm(server.hostname, "").trim().toLowerCase();
    return alerts.some(a => {
        const an = norm(a.server_name, "").trim().toLowerCase();
        return an && hn && an === hn && a.is_active === true;
    });
}

function updateCursorPagination(state, data, prefix, page) {
    const cap = prefix[0].toUpperCase() + prefix.slice(1);
    const status = $(`${prefix}PageStatus`);
    const previousButton = $(`previous${cap}PageBtn`);
    const nextButton = $(`next${cap}PageBtn`);
    state.next = data?.next || null;
    state.prev = data?.previous || null;
    if (status) status.textContent = `Page ${page}`;
    if (previousButton) previousButton.disabled = !state.stack.length;
    if (nextButton) nextButton.disabled = !state.next;
}

function cursorFrom(url) {
    if (!url) return null;
    try {
        return new URL(url, window.location.origin).searchParams.get("cursor");
    } catch {
        return null;
    }
}

function stepPage(state, direction, page) {
    if (direction > 0) {
        if (!state.next) return null;
        state.stack.push(page);
        return { cursor: cursorFrom(state.next), page: page + 1 };
    }
    if (!state.stack.length) return null;
    const target = state.stack.pop();
    return { cursor: target > 1 ? cursorFrom(state.prev) : null, page: target };
}

function goToServersPage(direction) {
    const step = stepPage(serversCursors, direction, currentServersPage);
    if (step) loadServers(step.cursor, step.page);
}

function goToMetricsServersPage(direction) {
    const step = stepPage(metricsCursors, direction, currentMetricsServersPage);
    if (step) generateServerSelector(step.cursor, step.page);
}

async function loadServers(cursor = null, page = 1) {
    const requestId = ++serversRequest;
    currentServersPage = page;
    serversCursors.current = cursor;
    if (!cursor) serversCursors.stack.length = 0;
    setTableMsg("Loading servers...");
    try {
        const serversUrl = new URL(API.servers, window.location.origin);
        if (cursor) serversUrl.searchParams.set("cursor", cursor);
        const [sd, alerts] = await Promise.all([fetchJSON(serversUrl), fetchAlertsPreview()]);
        if (requestId !== serversRequest) return;
        const servers = list(sd);
        updateCursorPagination(serversCursors, sd, "servers", page);
        if (!servers.length && page > 1) {
            serversCursors.stack.pop();
            return loadServers();
        }
        const tb = $("tableBody");
        if (!tb) return;
        clear(tb);
        if (!servers.length) { setTableMsg("No servers found."); return; }
        servers.forEach(server => {
            const row = document.createElement("tr");
            const activeAlert = hasActiveAlert(alerts, server);
            if (activeAlert) row.classList.add("has-alert");
            const cpu = server.latest_status?.cpu_usage ?? 0;
            const ram = server.latest_status?.ram_usage ?? 0;
            const disk = server.latest_status?.disk_usage ?? 0;
            const downloadSpeed = server.latest_status?.network_in;
            const uploadSpeed = server.latest_status?.network_out;
            row.appendChild(createCell(server.hostname ?? ""));
            row.appendChild(createCell(server.ipaddress ?? ""));
            row.appendChild(createCell(getOwnerName(server)));
            row.appendChild(createStatusCell(server.status));
            row.appendChild(createUsageCell(cpu, "cpu-fill"));
            row.appendChild(createUsageCell(ram, "ram-fill"));
            row.appendChild(createUsageCell(disk, "disk-fill"));
            row.appendChild(createNetworkSpeedCell(downloadSpeed, "download"));
            row.appendChild(createNetworkSpeedCell(uploadSpeed, "upload"));
            row.appendChild(createAlertCell(activeAlert));
            const td = document.createElement("td");
            const actions = el("div", "server-actions");
            const detBtn = el("button", "view-btn", "Details");
            detBtn.type = "button";
            detBtn.addEventListener("click", e => { e.stopPropagation(); showServerDetails(server.id, server); });
            const editBtn = el("button", "edit-btn", "Edit");
            editBtn.type = "button";
            editBtn.addEventListener("click", e => { e.stopPropagation(); showServerEditModal(server); });
            actions.appendChild(detBtn);
            actions.appendChild(editBtn);
            td.appendChild(actions);
            row.appendChild(td);
            row.addEventListener("click", () => showServerDetails(server.id, server));
            tb.appendChild(row);
        });
    } catch (err) {
        if (requestId !== serversRequest) return;
        console.error("Error loading servers:", err);
        setTableMsg("Error loading servers.", "error-state");
    }
}

async function loadProfiles() {
    const requestId = ++profilesRequest;
    setProfilesMsg("Loading profiles...");
    try {
        const profiles = profileList(await fetchJSON(API.profiles));
        if (requestId !== profilesRequest) return;
        const tb = $("profilesTableBody");
        if (!tb) return;
        clear(tb);
        if (!profiles.length) { setProfilesMsg("No profiles found."); return; }
        profiles.forEach(profile => {
            const row = document.createElement("tr");
            ["email", "first_name", "last_name", "phone_number", "telegram_id"].forEach(k => row.appendChild(createCell(profile[k])));
            row.addEventListener("click", () => {
                document.querySelectorAll("#profilesTable tbody tr").forEach(r => r.classList.remove("active"));
                row.classList.add("active");
                showProfileDetails(profile);
            });
            tb.appendChild(row);
        });
    } catch {
        if (requestId !== profilesRequest) return;
        setProfilesMsg("Error loading profiles.", "error-state");
    }
}

function updateManagedServersPagination(count) {
    totalManagedServersPages = Math.max(1, Math.ceil(count / 10));
    currentManagedServersPage = Math.min(currentManagedServersPage, totalManagedServersPages);
    const pageStatus = $("managedServersPageStatus");
    const previousButton = $("previousManagedServersPageBtn");
    const nextButton = $("nextManagedServersPageBtn");
    if (pageStatus) pageStatus.textContent = `Page ${currentManagedServersPage} of ${totalManagedServersPages}`;
    if (previousButton) previousButton.disabled = currentManagedServersPage <= 1;
    if (nextButton) nextButton.disabled = currentManagedServersPage >= totalManagedServersPages;
}

async function loadManagedServers(page = currentManagedServersPage) {
    const requestId = ++managedServersRequest;
    currentManagedServersPage = page;
    const status = $("managedServersStatus");
    if (status) {
        status.textContent = "";
        status.classList.remove("success", "error");
    }
    setManagedServersMsg("Loading servers...");
    try {
        const serversUrl = new URL(API.add, window.location.origin);
        serversUrl.searchParams.set("page_size", String(page));
        serversUrl.searchParams.set("size", "10");
        const response = await fetchJSON(serversUrl);
        if (requestId !== managedServersRequest) return;
        const servers = list(response);
        updateManagedServersPagination(Number.isFinite(Number(response?.count)) ? Number(response.count) : servers.length);
        if (!servers.length && page > 1) {
            return loadManagedServers(page - 1);
        }
        const tb = $("managedServersTableBody");
        if (!tb) return;
        clear(tb);
        if (!servers.length) {
            setManagedServersMsg("No servers found.");
            return;
        }
        servers.forEach(server => {
            const row = document.createElement("tr");
            row.appendChild(createCell(server.id));
            row.appendChild(createCell(server.hostname));
            row.appendChild(createCell(server.ipaddress));
            row.appendChild(createCell(server.os));
            row.appendChild(createCell(getOwnerName(server)));
            row.appendChild(createStatusCell(server.status));
            const actionsCell = document.createElement("td");
            const actions = el("div", "server-actions");
            const editButton = el("button", "edit-btn", "Edit");
            editButton.type = "button";
            editButton.addEventListener("click", () => showServerEditModal(server));
            const deleteButton = el("button", "delete-server-btn", "Delete");
            deleteButton.type = "button";
            deleteButton.addEventListener("click", () => deleteManagedServer(server, deleteButton));
            actions.append(editButton, deleteButton);
            actionsCell.appendChild(actions);
            row.appendChild(actionsCell);
            tb.appendChild(row);
        });
    } catch (err) {
        if (requestId !== managedServersRequest) return;
        if (err.status === 404 && page > 1) {
            return loadManagedServers(page - 1);
        }
        setManagedServersMsg("Error loading servers.", "error-state");
        if (status) {
            status.textContent = err.message || "Error loading servers.";
            status.classList.add("error");
        }
    }
}

async function goToManagedServersPage(page) {
    if (page < 1 || page > totalManagedServersPages) return;
    const scrollTop = window.scrollY;
    const scrollLeft = window.scrollX;
    await loadManagedServers(page);
    window.scrollTo(scrollLeft, scrollTop);
}

async function deleteManagedServer(server, button) {
    const name = server.hostname || `Server #${server.id}`;
    if (!window.confirm(`Are you sure you want to delete "${name}"?\n\nThis action cannot be undone.`)) return;
    button.disabled = true;
    button.textContent = "Deleting...";
    const status = $("managedServersStatus");
    if (status) {
        status.textContent = "Deleting server...";
        status.classList.remove("success", "error");
    }
    const tbody = $("managedServersTableBody");
    const isLastRowOnPage = tbody ? tbody.querySelectorAll("tr").length <= 1 : false;
    const targetPage = isLastRowOnPage && currentManagedServersPage > 1
        ? currentManagedServersPage - 1
        : currentManagedServersPage;
    try {
        await fetchJSON(`${API.add}${encodeURIComponent(server.id)}/`, { method: "DELETE" });
        await Promise.all([
            loadManagedServers(targetPage),
            loadServers(serversCursors.current, currentServersPage)
        ]);
        if ($("metricsPage") && !$("metricsPage").hidden) await generateServerSelector();
        if (status) {
            status.textContent = "Server deleted successfully.";
            status.classList.remove("error");
            status.classList.add("success");
        }
    } catch (err) {
        if (status) {
            status.textContent = err.message || "Failed to delete server.";
            status.classList.add("error");
        }
        button.disabled = false;
        button.textContent = "Delete";
    }
}

function showProfileDetails(profile) {
    selectedProfile = profile;
    const ids = ["profileDetailEmail", "profileDetailId", "profileFirstNameInput", "profileLastNameInput", "profileBioInput", "profilePhoneInput", "profileTelegramInput"];
    const [email, pid, fn, ln, bio, phone, tg] = ids.map($);
    if (!email) return;
    email.textContent = norm(profile.email, "Profile");
    pid.textContent = `Profile ID: ${norm(profile.id)}`;
    fn.value = norm(profile.first_name, "");
    ln.value = norm(profile.last_name, "");
    bio.value = norm(profile.bio, "");
    phone.value = norm(profile.phone_number, "");
    tg.value = norm(profile.telegram_id, "");
    setStatus("profileSaveStatus", "");
    toggleModal("profileModal", true);
}

function closeProfileModal() {
    toggleModal("profileModal", false);
    setStatus("profileSaveStatus", "");
    selectedProfile = null;
}

async function updateSelectedProfile(event) {
    event.preventDefault();
    if (!selectedProfile?.id) { setStatus("profileSaveStatus", "No profile selected.", "error"); return; }
    const payload = {
        first_name: $("profileFirstNameInput")?.value.trim() || "",
        last_name: $("profileLastNameInput")?.value.trim() || "",
        bio: $("profileBioInput")?.value.trim() || "",
        phone_number: $("profilePhoneInput")?.value.trim() || "",
        telegram_id: $("profileTelegramInput")?.value.trim() || ""
    };
    setStatus("profileSaveStatus", "Saving...");
    try {
        const updated = await fetchJSON(`${API.profiles}${encodeURIComponent(selectedProfile.id)}/`, {
            method: "PATCH", body: JSON.stringify(payload)
        });
        selectedProfile = { ...selectedProfile, ...updated, ...payload };
        setStatus("profileSaveStatus", "Saved successfully.", "success");
        await loadProfiles();
    } catch (err) {
        setStatus("profileSaveStatus", err.message || "Error saving profile.", "error");
    }
}

async function deleteSelectedProfile() {
    if (!selectedProfile?.id) {
        setStatus("profileSaveStatus", "No profile selected.", "error");
        return;
    }
    const profileId = selectedProfile.id;
    const profileName = selectedProfile.email ||
        `${selectedProfile.first_name || ""} ${selectedProfile.last_name || ""}`.trim() ||
        `Profile #${profileId}`;
    if (!window.confirm(`Are you sure you want to delete "${profileName}"?\n\nThis action cannot be undone.`)) return;

    const deleteButton = $("deleteProfileBtn");
    const saveButton = $("profileEditForm")?.querySelector('button[type="submit"]');
    if (deleteButton) {
        deleteButton.disabled = true;
        deleteButton.textContent = "Deleting...";
    }
    if (saveButton) saveButton.disabled = true;
    setStatus("profileSaveStatus", "Deleting profile...");
    try {
        await fetchJSON(`${API.profiles}${encodeURIComponent(profileId)}/`, { method: "DELETE" });
        selectedProfile = null;
        setStatus("profileSaveStatus", "Profile deleted successfully.", "success");
        await loadProfiles();
        setTimeout(() => {
            if (!selectedProfile && $("profileModal") && !$("profileModal").hidden) closeProfileModal();
        }, 500);
    } catch (err) {
        console.error("Failed to delete profile:", err);
        setStatus("profileSaveStatus", err.message || "Failed to delete profile.", "error");
    } finally {
        if (deleteButton) {
            deleteButton.disabled = false;
            deleteButton.textContent = "Delete Profile";
        }
        if (saveButton) saveButton.disabled = false;
    }
}

function showPage(active) {
    ["mainDashboardView", "metricsPage", "profilesPage", "settingsPage"].forEach(id => {
        const el = $(id);
        if (el) el.hidden = id !== active;
    });
    document.querySelectorAll(".menu a").forEach(a => a.classList.remove("active"));
}

function showDashboardPage() {
    showPage("mainDashboardView");
    $("dashboardMenuBtn")?.classList.add("active");
}

function showMetricsPage() {
    showPage("metricsPage");
    $("metricsMenuBtn")?.classList.add("active");
    generateServerSelector();
}

function showProfilesPage() {
    showPage("profilesPage");
    $("profilesMenuBtn")?.classList.add("active");
    loadProfiles();
    loadManagedServers();
}

function showSettingsPage() {
    showPage("settingsPage");
    $("settingsMenuBtn")?.classList.add("active");
    $("speedUnitSelect").value = speedUnit;
}

function showServerDetails(id, server) {
    detailRefreshRequest += 1;
    currentServerId = id;
    const modal = $("detailModal");
    const name = $("modalServerName");
    if (!modal || !name) return;
    name.textContent = norm(server.hostname, "Server Details");
    toggleModal("detailModal", true);
    setStatus("detailRefreshStatus", "");
    const refreshButton = $("refreshDetailBtn");
    if (refreshButton) {
        refreshButton.disabled = false;
        refreshButton.textContent = "Refresh";
    }
    openTab(0);
    renderOverview(server);
    loadServerLogs(id);
    loadServerAlerts(norm(server.hostname, ""));
}

async function refreshServerDetails() {
    if (!currentServerId) return;
    const serverId = currentServerId;
    const requestId = ++detailRefreshRequest;
    const button = $("refreshDetailBtn");
    if (button) {
        button.disabled = true;
        button.textContent = "Refreshing...";
    }
    setStatus("detailRefreshStatus", "Refreshing server details...");
    try {
        const server = await fetchJSON(`${API.servers}${encodeURIComponent(serverId)}/`);
        if (requestId !== detailRefreshRequest || serverId !== currentServerId) return;
        $("modalServerName").textContent = norm(server.hostname, "Server Details");
        renderOverview(server);
        setStatus("detailRefreshStatus", "Server details refreshed.", "success");
        await Promise.all([
            loadServerLogs(serverId),
            loadServerAlerts(norm(server.hostname, ""))
        ]);
    } catch (err) {
        if (requestId === detailRefreshRequest && serverId === currentServerId) {
            setStatus("detailRefreshStatus", err.message || "Failed to refresh server details.", "error");
        }
    } finally {
        if (requestId === detailRefreshRequest) {
            if (button) {
                button.disabled = false;
                button.textContent = "Refresh";
            }
        }
    }
}

function closeDetailModal() {
    detailRefreshRequest += 1;
    alertsRequest += 1;
    logsRequest += 1;
    currentServerId = null;
    toggleModal("detailModal", false);
}

function openTab(idx) {
    document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    $(`tab${idx}`)?.classList.add("active");
    document.querySelector(`.tab-btn[data-tab="${idx}"]`)?.classList.add("active");
}

function addInfoItem(container, label, value) {
    const item = el("div", "info-item");
    item.appendChild(el("span", "info-label", label));
    item.appendChild(el("span", "info-value", norm(value)));
    container.appendChild(item);
}

function renderOverview(server) {
    const oc = $("overviewContent");
    if (!oc) return;
    const grid = el("div", "overview-grid");
    clear(oc);
    addInfoItem(grid, "IP Address", server.ipaddress);
    addInfoItem(grid, "Owner", getOwnerName(server));
    addInfoItem(grid, "OS", server.os);
    addInfoItem(grid, "Status", server.status || "offline");
    addInfoItem(grid, "CPU Usage", server.latest_status?.cpu_usage == null ? "N/A" : `${clamp(server.latest_status.cpu_usage)}%`);
    addInfoItem(grid, "RAM Usage", server.latest_status?.ram_usage == null ? "N/A" : `${clamp(server.latest_status.ram_usage)}%`);
    addInfoItem(grid, "Disk Usage", server.latest_status?.disk_usage == null ? "N/A" : `${clamp(server.latest_status.disk_usage)}%`);
    addInfoItem(grid, "Download Speed", formatNetworkSpeed(server.latest_status?.network_in));
    addInfoItem(grid, "Upload Speed", formatNetworkSpeed(server.latest_status?.network_out));
    addInfoItem(grid, "Uptime", formatUptime(server.latest_status?.uptime_seconds));
    addInfoItem(grid, "Processes", server.latest_status?.process_count ?? "N/A");
    addInfoItem(grid, "Last Seen", formatDate(server.lastseen));
    addInfoItem(grid, "Agent Token", server.agent_token);
    addInfoItem(grid, "Latest Log", server.lastest_log?.message ?? "No logs");
    oc.appendChild(grid);
}

function renderLogsToolbar(serverId, limit) {
    const wrap = el("div", "logs-toolbar");
    const sel = el("select", "select-control");
    sel.id = "logLimitSelect";
    [10, 20, 50, 100].forEach(v => {
        const opt = el("option", null, `${v} Logs`);
        opt.value = String(v);
        if (Number(limit) === v) opt.selected = true;
        sel.appendChild(opt);
    });
    sel.addEventListener("change", () => loadServerLogs(serverId, Number(sel.value)));
    const controls = document.createElement("div");
    const label = el("label", null, "Show: ");
    label.htmlFor = "logLimitSelect";
    controls.appendChild(label);
    controls.appendChild(sel);
    wrap.appendChild(el("h3", null, "Server Logs"));
    wrap.appendChild(controls);
    return wrap;
}

function formatDate(v) {
    if (!v) return "N/A";
    const d = new Date(v);
    return isNaN(d.getTime()) ? "N/A" : d.toLocaleString();
}

function getLevelColor(level) {
    if (level === "ERROR" || level === "CRITICAL") return "#ef4444";
    if (level === "WARNING") return "#f59e0b";
    return "#38bdf8";
}

async function loadServerLogs(serverId, limit = 20) {
    const lc = $("logsContent");
    if (!lc) return;
    const requestId = ++logsRequest;
    clear(lc);
    lc.appendChild(renderLogsToolbar(serverId, limit));
    const container = document.createElement("div");
    container.appendChild(el("p", null, "Loading logs..."));
    lc.appendChild(container);
    try {
        const logs = list(await fetchJSON(`${API.logs}?server=${encodeURIComponent(serverId)}&limit=${encodeURIComponent(limit)}&ordering=-created_at`));
        if (requestId !== logsRequest) return;
        clear(container);
        if (!logs.length) { container.appendChild(el("p", "empty-state", "No logs found for this server.")); return; }
        const table = el("table", "table-lite");
        const thead = document.createElement("thead");
        const tbody = document.createElement("tbody");
        const hr = document.createElement("tr");
        ["Level", "Message", "Time"].forEach(t => hr.appendChild(el("th", null, t)));
        thead.appendChild(hr);
        logs.forEach(log => {
            const row = document.createElement("tr");
            const lc2 = createCell(log.level);
            const tc = createCell(formatDate(log.created_at));
            lc2.style.color = getLevelColor(log.level);
            lc2.style.fontWeight = "700";
            tc.style.color = "#94a3b8";
            tc.style.direction = "ltr";
            tc.style.textAlign = "right";
            row.appendChild(lc2);
            row.appendChild(createCell(log.message));
            row.appendChild(tc);
            tbody.appendChild(row);
        });
        table.appendChild(thead);
        table.appendChild(tbody);
        container.appendChild(table);
    } catch {
        if (requestId !== logsRequest) return;
        clear(container);
        container.appendChild(el("p", "error-state", "Error loading logs."));
    }
}

async function loadServerAlerts(serverName) {
    const ac = $("alertsContent");
    if (!ac) return;
    const requestId = ++alertsRequest;
    clear(ac);
    ac.appendChild(el("p", null, "Loading alerts..."));
    try {
        const sn = norm(serverName, "").trim().toLowerCase();
        const alerts = (await fetchAlertsPreview())
            .filter(a => norm(a.server_name, "").trim().toLowerCase() === sn && sn);
        if (requestId !== alertsRequest) return;
        clear(ac);
        if (!alerts.length) { ac.appendChild(el("p", "empty-state", "No alerts recorded for this server.")); return; }
        const listEl = el("div", "alert-list");
        alerts.forEach(a => listEl.appendChild(createAlertCard(a)));
        ac.appendChild(listEl);
    } catch {
        if (requestId !== alertsRequest) return;
        clear(ac);
        ac.appendChild(el("p", "error-state", "Error loading alert details."));
    }
}

function createAlertCard(alert) {
    const isActive = alert.is_active === true;
    const stateClass = isActive ? (alert.level === "WARNING" ? "warning" : "critical") : "resolved";
    const card = el("div", `alert-card ${stateClass}`);
    const header = el("div", "alert-card-header");
    header.appendChild(el("h4", null, alert.title || "Notification"));
    header.appendChild(el("span", `alert-badge ${stateClass}`, isActive ? `Active (${norm(alert.level, "ALERT")})` : "Resolved"));
    const meta = el("div", "alert-meta");
    meta.appendChild(el("span", null, `Target: ${norm(alert.server_name)}`));
    if (alert.level) meta.appendChild(el("span", null, `Severity: ${alert.level}`));
    card.appendChild(header);
    card.appendChild(el("p", null, alert.message || "No message provided."));
    card.appendChild(meta);
    return card;
}

async function generateServerSelector(cursor = null, page = 1) {
    const container = $("serverSelectorContainer");
    if (!container) return;
    currentMetricsServersPage = page;
    if (!cursor) metricsCursors.stack.length = 0;
    const requestId = ++metricsServersRequest;
    clear(container);
    container.appendChild(el("p", null, "Loading servers..."));
    try {
        const serversUrl = new URL(API.servers, window.location.origin);
        if (cursor) serversUrl.searchParams.set("cursor", cursor);
        const response = await fetchJSON(serversUrl);
        if (requestId !== metricsServersRequest) return;
        const servers = list(response);
        updateCursorPagination(metricsCursors, response, "metricsServers", page);
        clear(container);
        if (!servers.length) { container.appendChild(el("p", "empty-state", "No servers found.")); return; }
        servers.forEach((server, i) => {
            const btn = el("button", "selector-btn", norm(server.hostname, `Server ${i + 1}`));
            btn.type = "button";
            btn.addEventListener("click", () => {
                container.querySelectorAll(".selector-btn").forEach(b => b.classList.remove("active"));
                btn.classList.add("active");
                selectedMetricsServerId = server.id;
                loadChartData(server.id);
            });
            container.appendChild(btn);
            if (String(server.id) === String(selectedMetricsServerId)) btn.classList.add("active");
        });
        const selectedButton = Array.from(container.querySelectorAll(".selector-btn")).find((button, index) => String(servers[index]?.id) === String(selectedMetricsServerId));
        if (selectedButton) {
            if (servers.some(server => String(server.id) === String(selectedMetricsServerId))) loadChartData(selectedMetricsServerId);
        } else {
            container.querySelector(".selector-btn")?.click();
        }
    } catch {
        if (requestId !== metricsServersRequest) return;
        clear(container);
        container.appendChild(el("p", "error-state", "Error loading servers."));
    }
}

async function loadChartData(serverId) {
    const canvas = $("metricsChart");
    if (!canvas || typeof Chart === "undefined") return;
    const requestId = ++chartRequest;
    try {
        const data = await fetchJSON(`${API.servers}${encodeURIComponent(serverId)}/chart/`);
        if (requestId !== chartRequest) return;
        const items = Array.isArray(data) ? data : list(data);
        if (performanceChart) performanceChart.destroy();
        performanceChart = new Chart(canvas.getContext("2d"), {
            type: "line",
            data: {
                labels: items.map(i => i.time),
                datasets: [
                    { label: "CPU Usage (%)", data: items.map(i => clamp(i.cpu)), borderColor: "#f59e0b", backgroundColor: "rgba(245,158,11,0.1)", borderWidth: 2, tension: 0.3 },
                    { label: "RAM Usage (%)", data: items.map(i => clamp(i.ram)), borderColor: "#22c55e", backgroundColor: "rgba(34,197,94,0.1)", borderWidth: 2, tension: 0.3 },
                    { label: "Disk Usage (%)", data: items.map(i => clamp(i.disk)), borderColor: "#38bdf8", backgroundColor: "rgba(56,189,248,0.1)", borderWidth: 2, tension: 0.3 }
                ]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                interaction: { mode: "index", intersect: false },
                plugins: { legend: { labels: { color: "#e2e8f0" } } },
                scales: {
                    x: { grid: { color: "#334155" }, ticks: { color: "#94a3b8" } },
                    y: { min: 0, max: 100, grid: { color: "#334155" }, ticks: { color: "#94a3b8" } }
                }
            }
        });
    } catch (error) {
        if (requestId === chartRequest) console.error("Error loading chart data:", error);
    }
}

function closeServerEditModal() {
    toggleModal("serverEditModal", false);
    selectedServerForEdit = null;
    setStatus("serverEditSaveStatus", "");
}

function showServerEditModal(server) {
    if (!server?.id || !$("serverEditModal")) return;
    selectedServerForEdit = server;
    $("serverEditTitle").textContent = server.hostname || "Edit Server";
    $("serverEditId").textContent = `Server ID: ${server.id}`;
    $("serverHostnameInput").value = norm(server.hostname);
    $("serverIpInput").value = norm(server.ipaddress);
    $("serverOsInput").value = norm(server.os);
    $("serverStatusInput").value = norm(server.status).toLowerCase() === "online" ? "online" : "offline";
    setStatus("serverEditSaveStatus", "");
    toggleModal("serverEditModal", true);
}

async function updateSelectedServer(event) {
    event.preventDefault();
    if (!selectedServerForEdit?.id) {
        setStatus("serverEditSaveStatus", "No server selected.", "error");
        return;
    }
    const hostname = $("serverHostnameInput").value.trim();
    const ipaddress = $("serverIpInput").value.trim();
    const os = $("serverOsInput").value.trim();
    const status = $("serverStatusInput").value || "offline";
    if (!hostname || !ipaddress || !os) {
        setStatus("serverEditSaveStatus", "Hostname, IP address and OS are required.", "error");
        return;
    }
    if (!["online", "offline"].includes(status)) {
        setStatus("serverEditSaveStatus", "Invalid status value.", "error");
        return;
    }
    setStatus("serverEditSaveStatus", "Saving...");
    try {
        const updated = await fetchJSON(`${API.add}${selectedServerForEdit.id}/`, {
            method: "PATCH",
            body: JSON.stringify({ hostname, ipaddress, os, status })
        });
        selectedServerForEdit = updated || { ...selectedServerForEdit, hostname, ipaddress, os, status };
        const editedServer = selectedServerForEdit;
        setStatus("serverEditSaveStatus", "Saved successfully.", "success");
        await Promise.all([
            loadServers(serversCursors.current, currentServersPage),
            loadManagedServers()
        ]);
        if ($("metricsPage") && !$("metricsPage").hidden) await generateServerSelector();
        setTimeout(() => {
            if (selectedServerForEdit === editedServer) closeServerEditModal();
        }, 500);
    } catch (err) {
        setStatus("serverEditSaveStatus", err.message || "Failed to save server.", "error");
    }
}

function bindEvents() {
    const on = (id, ev, fn) => $(id)?.addEventListener(ev, fn);
    on("metricsMenuBtn", "click", e => { e.preventDefault(); showMetricsPage(); });
    on("profilesMenuBtn", "click", e => { e.preventDefault(); showProfilesPage(); });
    on("settingsMenuBtn", "click", e => { e.preventDefault(); showSettingsPage(); });
    on("dashboardMenuBtn", "click", e => { e.preventDefault(); showDashboardPage(); });
    on("previousServersPageBtn", "click", () => goToServersPage(-1));
    on("nextServersPageBtn", "click", () => goToServersPage(1));
    on("refreshServersBtn", "click", () => loadServers(serversCursors.current, currentServersPage));
    on("refreshProfilesBtn", "click", () => Promise.all([loadProfiles(), loadManagedServers()]));
    on("previousManagedServersPageBtn", "click", () => goToManagedServersPage(currentManagedServersPage - 1));
    on("nextManagedServersPageBtn", "click", () => goToManagedServersPage(currentManagedServersPage + 1));
    on("previousMetricsServersPageBtn", "click", () => goToMetricsServersPage(-1));
    on("nextMetricsServersPageBtn", "click", () => goToMetricsServersPage(1));
    document.querySelectorAll(".cleanup-btn").forEach(button => {
        button.addEventListener("click", () => queueCleanupTask(button.dataset.cleanupTask, button));
    });
    on("profileEditForm", "submit", updateSelectedProfile);
    on("deleteProfileBtn", "click", deleteSelectedProfile);
    on("serverEditForm", "submit", updateSelectedServer);
    on("closeDetailModalBtn", "click", closeDetailModal);
    on("refreshDetailBtn", "click", refreshServerDetails);
    on("closeProfileModalBtn", "click", closeProfileModal);
    on("closeServerEditModalBtn", "click", closeServerEditModal);
    const backdrop = (id, fn) => $(id)?.addEventListener("click", e => { if (e.target === $(id)) fn(); });
    backdrop("detailModal", closeDetailModal);
    backdrop("profileModal", closeProfileModal);
    backdrop("serverEditModal", closeServerEditModal);
    document.querySelectorAll(".tab-btn").forEach(btn => {
        btn.addEventListener("click", () => openTab(Number(btn.dataset.tab)));
    });
    document.addEventListener("keydown", e => {
        if (e.key === "Escape") { closeDetailModal(); closeProfileModal(); closeServerEditModal(); }
    });
}

document.addEventListener("DOMContentLoaded", () => {
    const unitSelect = $("speedUnitSelect");
    if (unitSelect) {
        unitSelect.value = speedUnit;
        unitSelect.addEventListener("change", () => {
            speedUnit = unitSelect.value;
            localStorage.setItem(SPEED_UNIT_STORAGE_KEY, speedUnit);
            loadServers();
        });
    }
    bindEvents();
    showDashboardPage();
    loadServers();
});
