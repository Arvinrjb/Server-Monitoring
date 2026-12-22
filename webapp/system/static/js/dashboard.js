const serversAPI = "/api/servers/";
const API_ALERTS = "/api/alerts/";
const SPEED_UNIT_STORAGE_KEY = "networkSpeedUnit";
const PAGE_IDS = ["dashboardView", "metricsPage", "settingsPage"];
const dashboardCursors = { next: null, prev: null, stack: [] };
const metricsCursors = { next: null, prev: null, stack: [] };

let performanceChart = null;
let speedUnit = localStorage.getItem(SPEED_UNIT_STORAGE_KEY) || "MB";
let currentDashboardServersPage = 1;
let currentMetricsServersPage = 1;
let selectedDashboardServer = null;
let selectedMetricsServerId = null;
let dashboardServersRequest = 0;
let metricsServersRequest = 0;
let chartRequest = 0;

const $ = id => document.getElementById(id);
const clamp = value => Math.min(100, Math.max(0, Number(value) || 0));
const list = data => Array.isArray(data) ? data : Array.isArray(data?.results) ? data.results : [];

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function setText(selector, value) {
    const node = document.querySelector(selector);
    if (node) node.textContent = value;
}

function setWidth(selector, value) {
    const node = document.querySelector(selector);
    if (node) node.style.width = value;
}

async function fetchJSON(url) {
    const response = await fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`Request failed (${response.status})`);
    return response.json();
}

async function loadAlerts() {
    try {
        showAlerts(list(await fetchJSON(API_ALERTS)));
    } catch (error) {
        console.error("Error fetching alerts:", error);
    }
}

function formatSpeed(value) {
    if (value == null || value === "") return "N/A";
    const bytesPerSecond = Number(value);
    if (!Number.isFinite(bytesPerSecond)) return `0 ${speedUnit}/s`;
    const divisor = speedUnit === "GB" ? 1024 ** 3 : 1024 ** 2;
    return `${(bytesPerSecond / divisor).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${speedUnit}/s`;
}

function formatUptime(value) {
    if (value == null || value === "") return "N/A";
    const seconds = Number(value);
    if (!Number.isFinite(seconds) || seconds < 0) return "N/A";
    return `${Math.floor(seconds / 86400)}d ${Math.floor(seconds % 86400 / 3600)}h ${Math.floor(seconds % 3600 / 60)}m ${Math.floor(seconds % 60)}s`;
}

function showAlerts(alerts) {
    const container = $("alertsContainer");
    if (!container) return;

    const activeAlerts = alerts.filter(alert => alert.is_active);
    container.replaceChildren();
    if (!activeAlerts.length) return;

    const toolbar = el("div", "alerts-toolbar");
    const summary = el("div", "alerts-summary");
    const dot = el("span", "alerts-summary-dot");
    dot.setAttribute("aria-hidden", "true");
    const countLabel = el("span", "alerts-count", `${activeAlerts.length} active alert${activeAlerts.length === 1 ? "" : "s"}`);
    countLabel.setAttribute("aria-live", "polite");
    summary.append(dot, countLabel);

    const dismissAll = el("button", "dismiss-all-btn");
    dismissAll.type = "button";
    dismissAll.setAttribute("aria-label", "Dismiss all active alerts");
    const dismissIcon = el("span", "dismiss-all-icon", "✕");
    dismissIcon.setAttribute("aria-hidden", "true");
    dismissAll.append(dismissIcon, el("span", null, "Dismiss all"));

    const alertList = el("div", "alerts-list");
    const removeAlert = alertEl => {
        alertEl.remove();
        const remaining = alertList.querySelectorAll(".alert-item").length;
        if (!remaining) {
            container.replaceChildren();
            return;
        }
        countLabel.textContent = `${remaining} active alert${remaining === 1 ? "" : "s"}`;
    };

    dismissAll.addEventListener("click", () => container.replaceChildren());
    toolbar.append(summary, dismissAll);
    container.append(toolbar, alertList);

    activeAlerts.forEach(alert => {
        const alertEl = el("div", `alert-item ${alert.level}`);
        const icon = el("span", "alert-icon", "⚠️");
        const content = el("div", "alert-content");
        [["alert-title", alert.title], ["alert-server", `Server: ${alert.server_name || "N/A"}`], ["alert-message", alert.message]].forEach(([className, value]) => {
            content.append(el("div", className, value || ""));
        });
        const close = el("button", "close-alert", "×");
        close.type = "button";
        close.setAttribute("aria-label", `Dismiss ${alert.title || "alert"}`);
        close.addEventListener("click", () => removeAlert(alertEl));
        alertEl.append(icon, content, close);
        alertList.append(alertEl);
    });
}

function cursorFrom(url) {
    if (!url) return null;
    try {
        return new URL(url, window.location.origin).searchParams.get("cursor");
    } catch {
        return null;
    }
}

function updateCursorPagination(state, data, prefix, page) {
    state.next = data?.next || null;
    state.prev = data?.previous || null;
    const cap = prefix[0].toUpperCase() + prefix.slice(1);
    setText(`${prefix}ServersPageStatus`, `Page ${page}`);
    const previous = $(`previous${cap}ServersPageBtn`);
    const next = $(`next${cap}ServersPageBtn`);
    if (previous) previous.disabled = !state.prev && page <= 1;
    if (next) next.disabled = !state.next;
}

function stepPage(state, direction, page) {
    if (direction > 0 && state.next) {
        state.stack.push(page);
        return { cursor: cursorFrom(state.next), page: page + 1 };
    }
    if (direction < 0 && state.stack.length) {
        const previousPage = state.stack.pop();
        return { cursor: previousPage > 1 ? cursorFrom(state.prev) : null, page: previousPage };
    }
    return null;
}

function goToDashboardServersPage(direction) {
    const step = stepPage(dashboardCursors, direction, currentDashboardServersPage);
    if (step) generateDashboardServerSelector(step.cursor, step.page);
}

function goToMetricsServersPage(direction) {
    const step = stepPage(metricsCursors, direction, currentMetricsServersPage);
    if (step) generateMetricsServerSelector(step.cursor, step.page);
}

function renderServerButtons(container, servers, selectedId, onSelect) {
    container.replaceChildren();
    servers.forEach((server, index) => {
        const button = el("button", "selector-btn", server.hostname || `Server ${index + 1}`);
        button.type = "button";
        if (String(server.id) === String(selectedId)) button.classList.add("active");
        button.addEventListener("click", () => {
            container.querySelectorAll(".selector-btn").forEach(item => item.classList.remove("active"));
            button.classList.add("active");
            onSelect(server);
        });
        container.append(button);
    });
}

async function generateDashboardServerSelector(cursor = null, page = 1) {
    const container = $("dashboardServerSelectorContainer");
    if (!container) return;
    const requestId = ++dashboardServersRequest;
    currentDashboardServersPage = page;
    if (!cursor) dashboardCursors.stack.length = 0;
    container.replaceChildren(el("p", "loading-state", "Loading servers..."));
    try {
        const url = new URL(serversAPI, window.location.origin);
        if (cursor) url.searchParams.set("cursor", cursor);
        const data = await fetchJSON(url);
        if (requestId !== dashboardServersRequest) return;
        const servers = list(data);
        updateCursorPagination(dashboardCursors, data, "dashboard", page);
        if (!servers.length) {
            container.replaceChildren(el("p", "empty-state", "No servers found."));
            return;
        }
        renderServerButtons(container, servers, selectedDashboardServer?.id, server => {
            selectedDashboardServer = server;
            updateUI(server);
        });
        if (!selectedDashboardServer) container.querySelector(".selector-btn")?.click();
    } catch (error) {
        if (requestId !== dashboardServersRequest) return;
        container.replaceChildren(el("p", "error-state", "Error loading servers."));
        console.error("Error loading servers:", error);
    }
}

async function generateMetricsServerSelector(cursor = null, page = 1) {
    const container = $("serverSelectorContainer");
    if (!container) return;
    const requestId = ++metricsServersRequest;
    currentMetricsServersPage = page;
    if (!cursor) metricsCursors.stack.length = 0;
    container.replaceChildren(el("p", "loading-state", "Loading servers..."));
    try {
        const url = new URL(serversAPI, window.location.origin);
        if (cursor) url.searchParams.set("cursor", cursor);
        const data = await fetchJSON(url);
        if (requestId !== metricsServersRequest) return;
        const servers = list(data);
        updateCursorPagination(metricsCursors, data, "metrics", page);
        if (!servers.length) {
            container.replaceChildren(el("p", "empty-state", "No servers found."));
            return;
        }
        renderServerButtons(container, servers, selectedMetricsServerId, server => {
            selectedMetricsServerId = server.id;
            loadChartData(server.id);
        });
        if (!selectedMetricsServerId) {
            container.querySelector(".selector-btn")?.click();
        } else if (servers.some(server => String(server.id) === String(selectedMetricsServerId))) {
            loadChartData(selectedMetricsServerId);
        }
    } catch (error) {
        if (requestId !== metricsServersRequest) return;
        container.replaceChildren(el("p", "error-state", "Error loading servers."));
        console.error("Error loading servers:", error);
    }
}

function updateUI(item) {
    if (!item) return;
    const server = item.latest_status;
    const statusEl = document.querySelector(".status");
    if (statusEl) {
        const online = item.status === "online";
        statusEl.textContent = online ? "online" : "offline";
        statusEl.classList.toggle("online", online);
        statusEl.classList.toggle("offline", !online);
    }

    const percent = value => value == null || value === "" || !Number.isFinite(Number(value)) ? "N/A" : `${clamp(value)}%`;
    const progress = value => value == null || value === "" || !Number.isFinite(Number(value)) ? "0%" : percent(value);
    const usage = server ? [server.cpu_usage, server.ram_usage, server.disk_usage] : [0, 0, 0];

    [".cpu-progress", ".ram-progress", ".disk-progress"].forEach((selector, index) => {
        setWidth(selector, progress(usage[index]));
    });
    [".cards .card:nth-child(1) p", ".cards .card:nth-child(2) p", ".cards .card:nth-child(3) p"].forEach((selector, index) => {
        setText(selector, percent(usage[index]));
    });

    setText(".cards .card:nth-child(4) p", formatSpeed(server?.network_in ?? 0));
    setText(".cards .card:nth-child(5) p", formatSpeed(server?.network_out ?? 0));
    setText(".info-box:nth-child(3) p", formatUptime(server?.uptime_seconds ?? 0));
    setText(".info-box:nth-child(4) p", server?.process_count ?? 0);
    setText(".server-header h2", item.hostname || "N/A");
    setText(".server-header h3", `Agent Token: ${item.agent_token || "-"}`);
    setText(".info-box:nth-child(1) p", item.ipaddress || "N/A");
    setText(".info-box:nth-child(2) p", item.os || "N/A");
}

function showPage(pageId, menuId) {
    PAGE_IDS.forEach(id => {
        const page = $(id);
        if (page) page.hidden = id !== pageId;
    });
    document.querySelectorAll(".menu a").forEach(link => {
        link.classList.toggle("active", link.id === menuId);
    });
}

function showDashboardPage() {
    showPage("dashboardView", "dashboardMenuBtn");
    generateDashboardServerSelector();
}

function showMetricsPage() {
    showPage("metricsPage", "metricsMenuBtn");
    generateMetricsServerSelector();
}

function showSettingsPage() {
    showPage("settingsPage", "settingsMenuBtn");
    const select = $("speedUnitSelect");
    if (select) select.value = speedUnit;
}

async function loadChartData(serverId) {
    const canvas = $("metricsChart");
    if (!canvas || typeof Chart === "undefined") return;
    const requestId = ++chartRequest;
    try {
        const items = list(await fetchJSON(`${serversAPI}${encodeURIComponent(serverId)}/chart/`));
        if (requestId !== chartRequest) return;
        if (performanceChart) performanceChart.destroy();
        const series = [
            ["CPU Usage (%)", "cpu", "#f59e0b", "rgba(245, 158, 11, 0.1)"],
            ["RAM Usage (%)", "ram", "#10b981", "rgba(16, 185, 129, 0.1)"],
            ["Disk Usage (%)", "disk", "#0ea5e9", "rgba(14, 165, 233, 0.1)"]
        ];
        performanceChart = new Chart(canvas.getContext("2d"), {
            type: "line",
            data: {
                labels: items.map(item => item.time),
                datasets: series.map(([label, key, borderColor, backgroundColor]) => ({
                    label,
                    data: items.map(item => clamp(item[key])),
                    borderColor,
                    backgroundColor,
                    borderWidth: 2,
                    tension: 0.3
                }))
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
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

document.addEventListener("DOMContentLoaded", () => {
    const unitSelect = $("speedUnitSelect");
    if (unitSelect) {
        unitSelect.value = speedUnit;
        unitSelect.addEventListener("change", () => {
            speedUnit = unitSelect.value;
            localStorage.setItem(SPEED_UNIT_STORAGE_KEY, speedUnit);
            if (selectedDashboardServer) updateUI(selectedDashboardServer);
        });
    }

    const bindClick = (id, handler) => $(id)?.addEventListener("click", event => {
        event.preventDefault();
        handler();
    });
    bindClick("dashboardMenuBtn", showDashboardPage);
    bindClick("metricsMenuBtn", showMetricsPage);
    bindClick("settingsMenuBtn", showSettingsPage);
    $("previousDashboardServersPageBtn")?.addEventListener("click", () => goToDashboardServersPage(-1));
    $("nextDashboardServersPageBtn")?.addEventListener("click", () => goToDashboardServersPage(1));
    $("previousMetricsServersPageBtn")?.addEventListener("click", () => goToMetricsServersPage(-1));
    $("nextMetricsServersPageBtn")?.addEventListener("click", () => goToMetricsServersPage(1));

    loadAlerts();

    if (window.location.hash === "#metricsPage") showMetricsPage();
    else if (window.location.hash === "#settingsPage") showSettingsPage();
    else showDashboardPage();
});
