const serversAPI = "/api/servers/";
const API_ALERTS = "/api/alerts/";

let performanceChart = null;
const SPEED_UNIT_STORAGE_KEY = "networkSpeedUnit";
let speedUnit = localStorage.getItem(SPEED_UNIT_STORAGE_KEY) || "MB";

const dashboardCursors = { next: null, prev: null, stack: [] };
const metricsCursors = { next: null, prev: null, stack: [] };
let currentDashboardServersPage = 1;
let currentMetricsServersPage = 1;
let selectedDashboardServer = null;
let selectedMetricsServerId = null;

function $(id) { return document.getElementById(id); }
function el(tag, cls, txt) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt !== undefined) e.textContent = txt;
    return e;
}
function clear(elem) { while (elem.firstChild) elem.removeChild(elem.firstChild); }
function list(d) { return Array.isArray(d) ? d : Array.isArray(d?.results) ? d.results : []; }

async function fetchAllAlerts() {
    const alerts = [];
    const seenCursors = new Set();
    let cursor = null;
    while (true) {
        const url = new URL(API_ALERTS, window.location.origin);
        if (cursor) url.searchParams.set("cursor", cursor);
        const response = await fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" } });
        if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
        const data = await response.json();
        alerts.push(...list(data));
        const nextCursor = cursorFrom(data?.next);
        if (!nextCursor || seenCursors.has(nextCursor)) break;
        seenCursors.add(nextCursor);
        cursor = nextCursor;
    }
    return alerts;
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

async function loadAlerts() {
    try {
        const alerts = await fetchAllAlerts();
        if (alerts.length > 0) {
            showAlerts(alerts);
        }
    } catch (error) {
        console.error("Error fetching alerts:", error);
    }
}

function showAlerts(alerts) {
    const container = $('alertsContainer');
    if (!container) return;

    const activeAlerts = alerts.filter(alert => alert.is_active);
    clear(container);
    if (!activeAlerts.length) return;

    const toolbar = el("div", "alerts-toolbar");
    const summary = el("div", "alerts-summary");
    const dot = el("span", "alerts-summary-dot");
    dot.setAttribute("aria-hidden", "true");
    const countLabel = el(
        "span",
        "alerts-count",
        `${activeAlerts.length} active alert${activeAlerts.length === 1 ? "" : "s"}`
    );
    countLabel.setAttribute("aria-live", "polite");
    summary.append(dot, countLabel);

    const dismissAll = el("button", "dismiss-all-btn");
    dismissAll.type = "button";
    dismissAll.setAttribute("aria-label", "Dismiss all active alerts");
    const dismissIcon = el("span", "dismiss-all-icon", "✕");
    dismissIcon.setAttribute("aria-hidden", "true");
    dismissAll.append(dismissIcon, el("span", null, "Dismiss all"));

    const alertList = el("div", "alerts-list");

    const removeAlert = (alertEl) => {
        alertEl.remove();
        const remaining = alertList.querySelectorAll(".alert-item").length;
        if (!remaining) {
            clear(container);
            return;
        }
        countLabel.textContent = `${remaining} active alert${remaining === 1 ? "" : "s"}`;
    };

    dismissAll.addEventListener("click", () => clear(container));
    toolbar.append(summary, dismissAll);
    container.append(toolbar, alertList);

    activeAlerts.forEach(alert => {
        const alertEl = document.createElement('div');
        alertEl.className = `alert-item ${alert.level}`;
        const icon = document.createElement("span");
        icon.className = "alert-icon";
        icon.textContent = "⚠️";
        const content = document.createElement("div");
        content.className = "alert-content";
        [["alert-title", alert.title], ["alert-server", `Server: ${alert.server_name || "N/A"}`], ["alert-message", alert.message]].forEach(([className, value]) => {
            const line = document.createElement("div");
            line.className = className;
            line.textContent = value || "";
            content.appendChild(line);
        });
        const close = document.createElement("button");
        close.className = "close-alert";
        close.type = "button";
        close.setAttribute("aria-label", `Dismiss ${alert.title || "alert"}`);
        close.textContent = "×";
        close.addEventListener("click", () => removeAlert(alertEl));
        alertEl.append(icon, content, close);
        alertList.appendChild(alertEl);
    });
}

function cursorFrom(urlStr) {
    if (!urlStr) return null;
    try {
        const u = new URL(urlStr, window.location.origin);
        return u.searchParams.get("cursor");
    } catch {
        return null;
    }
}

function updateCursorPagination(state, data, prefix, page) {
    state.next = data?.next || null;
    state.prev = data?.previous || null;
    const status = $(`${prefix}ServersPageStatus`);
    const prevBtn = $(`previous${prefix.charAt(0).toUpperCase() + prefix.slice(1)}ServersPageBtn`);
    const nextBtn = $(`next${prefix.charAt(0).toUpperCase() + prefix.slice(1)}ServersPageBtn`);
    if (status) status.textContent = `Page ${page}`;
    if (prevBtn) prevBtn.disabled = !state.prev && page <= 1;
    if (nextBtn) nextBtn.disabled = !state.next;
}

function stepPage(state, direction, page) {
    if (direction > 0 && state.next) {
        state.stack.push(page);
        return { cursor: cursorFrom(state.next), page: page + 1 };
    }
    if (direction < 0 && state.stack.length > 0) {
        const prevPage = state.stack.pop();
        return { cursor: prevPage > 1 ? cursorFrom(state.prev) : null, page: prevPage };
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

async function generateDashboardServerSelector(cursor = null, page = 1) {
    const container = $("dashboardServerSelectorContainer");
    if (!container) return;
    currentDashboardServersPage = page;
    if (!cursor) dashboardCursors.stack.length = 0;
    clear(container);
    container.appendChild(el("p", null, "Loading servers..."));
    try {
        const url = new URL(serversAPI, window.location.origin);
        if (cursor) url.searchParams.set("cursor", cursor);
        const res = await fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error(`Request failed with status ${res.status}`);
        const data = await res.json();
        const servers = list(data);
        updateCursorPagination(dashboardCursors, data, "dashboard", page);
        clear(container);
        if (!servers.length) {
            container.appendChild(el("p", "empty-state", "No servers found."));
            return;
        }
        servers.forEach((server, i) => {
            const btn = el("button", "selector-btn", server.hostname || `Server ${i + 1}`);
            btn.type = "button";
            btn.style.padding = "6px 12px";
            btn.style.background = "#1f2937";
            btn.style.color = "#fff";
            btn.style.border = "1px solid #374151";
            btn.style.borderRadius = "6px";
            btn.style.cursor = "pointer";
            btn.addEventListener("click", () => {
                container.querySelectorAll("button").forEach(b => {
                    b.style.background = "#1f2937";
                    b.style.borderColor = "#374151";
                });
                btn.style.background = "#3b82f6";
                btn.style.borderColor = "#60a5fa";
                selectedDashboardServer = server;
                updateUI(server);
            });
            container.appendChild(btn);
            if (selectedDashboardServer && String(server.id) === String(selectedDashboardServer.id)) {
                btn.style.background = "#3b82f6";
                btn.style.borderColor = "#60a5fa";
            }
        });
        if (!selectedDashboardServer && servers.length > 0) {
            selectedDashboardServer = servers[0];
            container.querySelector("button")?.click();
        } else if (selectedDashboardServer) {
            const activeBtn = Array.from(container.querySelectorAll("button")).find((b, idx) => String(servers[idx]?.id) === String(selectedDashboardServer.id));
            if (activeBtn) {
                activeBtn.style.background = "#3b82f6";
                activeBtn.style.borderColor = "#60a5fa";
            }
        }
    } catch (err) {
        clear(container);
        container.appendChild(el("p", "error-state", "Error loading servers."));
    }
}

async function generateMetricsServerSelector(cursor = null, page = 1) {
    const container = $("serverSelectorContainer");
    if (!container) return;
    currentMetricsServersPage = page;
    if (!cursor) metricsCursors.stack.length = 0;
    clear(container);
    container.appendChild(el("p", null, "Loading servers..."));
    try {
        const url = new URL(serversAPI, window.location.origin);
        if (cursor) url.searchParams.set("cursor", cursor);
        const res = await fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error(`Request failed with status ${res.status}`);
        const data = await res.json();
        const servers = list(data);
        updateCursorPagination(metricsCursors, data, "metrics", page);
        clear(container);
        if (!servers.length) {
            container.appendChild(el("p", "empty-state", "No servers found."));
            return;
        }
        servers.forEach((server, i) => {
            const btn = el("button", "selector-btn", server.hostname || `Server ${i + 1}`);
            btn.type = "button";
            btn.style.padding = "6px 12px";
            btn.style.background = "#1f2937";
            btn.style.color = "#fff";
            btn.style.border = "1px solid #374151";
            btn.style.borderRadius = "6px";
            btn.style.cursor = "pointer";
            btn.addEventListener("click", () => {
                container.querySelectorAll("button").forEach(b => {
                    b.style.background = "#1f2937";
                    b.style.borderColor = "#374151";
                });
                btn.style.background = "#3b82f6";
                btn.style.borderColor = "#60a5fa";
                selectedMetricsServerId = server.id;
                loadChartData(server.id);
            });
            container.appendChild(btn);
            if (String(server.id) === String(selectedMetricsServerId)) {
                btn.style.background = "#3b82f6";
                btn.style.borderColor = "#60a5fa";
            }
        });
        if (!selectedMetricsServerId && servers.length > 0) {
            selectedMetricsServerId = servers[0].id;
            container.querySelector("button")?.click();
        } else if (selectedMetricsServerId) {
            const activeBtn = Array.from(container.querySelectorAll("button")).find((b, idx) => String(servers[idx]?.id) === String(selectedMetricsServerId));
            if (activeBtn) {
                activeBtn.style.background = "#3b82f6";
                activeBtn.style.borderColor = "#60a5fa";
                loadChartData(selectedMetricsServerId);
            }
        }
    } catch (err) {
        clear(container);
        container.appendChild(el("p", "error-state", "Error loading servers."));
    }
}

function updateUI(item) {
    if (!item) return;
    const server = item.latest_status;
    const statusEl = document.querySelector(".status");
    const percent = value => value == null || value === "" || !Number.isFinite(Number(value)) ? "N/A" : `${Math.min(100, Math.max(0, Number(value)))}%`;
    const progress = value => value == null || value === "" || !Number.isFinite(Number(value)) ? "0%" : percent(value);
    
    if (item.status === "online"){
        statusEl.innerText = "online";
        statusEl.style.color = "#22c55e"; 
    } else {
        statusEl.innerText = "offline";
        statusEl.style.color = "#ef4444";
    }

    if (server) {
        document.querySelector(".cpu-progress").style.width = progress(server.cpu_usage);
        document.querySelector(".ram-progress").style.width = progress(server.ram_usage);
        document.querySelector(".disk-progress").style.width = progress(server.disk_usage);
        document.querySelector(".cards .card:nth-child(1) p").innerText = percent(server.cpu_usage);
        document.querySelector(".cards .card:nth-child(2) p").innerText = percent(server.ram_usage);
        document.querySelector(".cards .card:nth-child(3) p").innerText = percent(server.disk_usage);
        document.querySelector(".cards .card:nth-child(4) p").innerText = formatSpeed(server.network_in);
        document.querySelector(".cards .card:nth-child(5) p").innerText = formatSpeed(server.network_out);
        document.querySelector(".info-box:nth-child(3) p").innerText = formatUptime(server.uptime_seconds);
        document.querySelector(".info-box:nth-child(4) p").innerText = server.process_count ?? "0";
    } else {
        document.querySelector(".cpu-progress").style.width = 0;
        document.querySelector(".ram-progress").style.width = 0;
        document.querySelector(".disk-progress").style.width = 0;
        document.querySelector(".cards .card:nth-child(1) p").innerText = "0%";
        document.querySelector(".cards .card:nth-child(2) p").innerText = "0%";
        document.querySelector(".cards .card:nth-child(3) p").innerText = "0%";
        document.querySelector(".cards .card:nth-child(4) p").innerText = formatSpeed(0);
        document.querySelector(".cards .card:nth-child(5) p").innerText = formatSpeed(0);
        document.querySelector(".info-box:nth-child(3) p").innerText = "0d 0h 0m 0s";
        document.querySelector(".info-box:nth-child(4) p").innerText = 0;
    }

    document.querySelector(".server-header h2").innerText = item.hostname;
    document.querySelector(".server-header h3").innerText = "Agent Token: " + (item.agent_token || "-");
    document.querySelector(".info-box:nth-child(1) p").innerText = item.ipaddress;
    document.querySelector(".info-box:nth-child(2) p").innerText = item.os;
}

function showDashboardPage() {
    $('metricsPage').style.display = 'none';
    $('settingsPage').style.display = 'none';
    $('dashboardView').style.display = 'block';
    document.querySelectorAll('.menu a').forEach(a => a.classList.remove('active'));
    $('dashboardMenuBtn').classList.add('active');
    generateDashboardServerSelector();
}

function showMetricsPage() {
    $('dashboardView').style.display = 'none';
    $('metricsPage').style.display = 'block';
    $('settingsPage').style.display = 'none';
    document.querySelectorAll('.menu a').forEach(a => a.classList.remove('active'));
    $('metricsMenuBtn').classList.add('active');
    generateMetricsServerSelector();
}

function showSettingsPage() {
    $('dashboardView').style.display = 'none';
    $('metricsPage').style.display = 'none';
    $('settingsPage').style.display = 'block';
    document.querySelectorAll('.menu a').forEach(a => a.classList.remove('active'));
    $('settingsMenuBtn').classList.add('active');
    $('speedUnitSelect').value = speedUnit;
}

async function loadChartData(serverId) {
    const canvas = $('metricsChart');
    if (!canvas || typeof Chart === "undefined") return;
    try {
        const res = await fetch(`${serversAPI}${encodeURIComponent(serverId)}/chart/`, { credentials: "same-origin", headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error(`Request failed with status ${res.status}`);
        const data = await res.json();
        const items = Array.isArray(data) ? data : list(data);
        if (performanceChart) {
            performanceChart.destroy();
        }
        performanceChart = new Chart(canvas.getContext('2d'), {
            type: 'line', 
            data: {
                labels: items.map(i => i.time),
                datasets: [
                    {
                        label: 'CPU Usage (%)',
                        data: items.map(i => Math.min(100, Math.max(0, Number(i.cpu) || 0))),
                        borderColor: '#f59e0b', 
                        backgroundColor: 'rgba(245, 158, 11, 0.1)',
                        borderWidth: 2,
                        tension: 0.3 
                    },
                    {
                        label: 'RAM Usage (%)',
                        data: items.map(i => Math.min(100, Math.max(0, Number(i.ram) || 0))),
                        borderColor: '#10b981', 
                        backgroundColor: 'rgba(16, 185, 129, 0.1)',
                        borderWidth: 2,
                        tension: 0.3
                    },
                    {
                        label: 'Disk Usage (%)',
                        data: items.map(i => Math.min(100, Math.max(0, Number(i.disk) || 0))),
                        borderColor: '#0ea5e9',
                        backgroundColor: 'rgba(14, 165, 233, 0.1)',
                        borderWidth: 2,
                        tension: 0.3
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { labels: { color: '#e2e8f0' } }
                },
                scales: {
                    x: {
                        grid: { color: '#334155' }, 
                        ticks: { color: '#94a3b8' }
                    },
                    y: {
                        min: 0,
                        max: 100, 
                        grid: { color: '#334155' },
                        ticks: { color: '#94a3b8' }
                    }
                }
            }
        });
    } catch (error) {
        console.error("Error loading chart data:", error);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const unitSelect = document.getElementById('speedUnitSelect');
    if (unitSelect) {
        unitSelect.value = speedUnit;
        unitSelect.addEventListener('change', () => {
            speedUnit = unitSelect.value;
            localStorage.setItem(SPEED_UNIT_STORAGE_KEY, speedUnit);
        });
    }

    const prevDashBtn = $("previousDashboardServersPageBtn");
    const nextDashBtn = $("nextDashboardServersPageBtn");
    if (prevDashBtn) prevDashBtn.addEventListener("click", () => goToDashboardServersPage(-1));
    if (nextDashBtn) nextDashBtn.addEventListener("click", () => goToDashboardServersPage(1));

    const prevMetBtn = $("previousMetricsServersPageBtn");
    const nextMetBtn = $("nextMetricsServersPageBtn");
    if (prevMetBtn) prevMetBtn.addEventListener("click", () => goToMetricsServersPage(-1));
    if (nextMetBtn) nextMetBtn.addEventListener("click", () => goToMetricsServersPage(1));

    loadAlerts();
    generateDashboardServerSelector();

    if (window.location.hash === '#metricsPage') {
        showMetricsPage();
    }
});
