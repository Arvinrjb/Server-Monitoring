const serverSelect = document.getElementById("serverSelect");
const serversAPI = "/api/servers/";
const API_ALERTS = "/api/alerts/";

let cachedData = [];
let performanceChart = null;
const SPEED_UNIT_STORAGE_KEY = "networkSpeedUnit";
let speedUnit = localStorage.getItem(SPEED_UNIT_STORAGE_KEY) || "MB";

function formatSpeed(value) {
    if (value == null || value === "") return "N/A";
    const bytesPerSecond = Number(value);
    if (!Number.isFinite(bytesPerSecond)) return `0 ${speedUnit}/s`;
    const divisor = speedUnit === "GB" ? 1024 ** 3 : 1024 ** 2;
    return `${(bytesPerSecond / divisor).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${speedUnit}/s`;
}

async function loadAlerts() {
    try {
        const response = await fetch(API_ALERTS, { credentials: "same-origin", headers: { Accept: "application/json" } });
        if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
        const data = await response.json();
        const alerts = data.results || data; 
        if (alerts.length > 0) {
            showAlerts(alerts);
        }
    } catch (error) {
        console.error("Error fetching alerts:", error);
    }
}

function showAlerts(alerts) {
    const container = document.getElementById('alertsContainer');
    container.innerHTML = '';
    alerts.forEach(alert => {
        if (alert.is_active){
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
            close.textContent = "×";
            close.addEventListener("click", () => alertEl.remove());
            alertEl.append(icon, content, close);
            container.appendChild(alertEl);
        }
    });
}

async function fetchAllServers() {
    const servers = [];
    let url = serversAPI;
    while (url) {
        const response = await fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" } });
        if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
        const data = await response.json();
        servers.push(...(data.results || data));
        url = data.next;
    }
    return servers;
}

async function loadData() {
    try {
        cachedData = await fetchAllServers();
        setupServers(cachedData);
        if (cachedData.length > 0) {
            updateUI(cachedData[0]);
        }
    } catch (err) {
        console.error("API Error:", err);
    }
}

function setupServers(data) {
    serverSelect.innerHTML = "";
    data.forEach((server, index) => {
        const option = document.createElement("option");
        option.value = index; 
        option.textContent = `${server.hostname} (${server.ipaddress})`;
        serverSelect.appendChild(option);
    });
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
    }else{
        document.querySelector(".cpu-progress").style.width = 0;
        document.querySelector(".ram-progress").style.width = 0;
        document.querySelector(".disk-progress").style.width = 0;
        document.querySelector(".cards .card:nth-child(1) p").innerText = 0 + "%";
        document.querySelector(".cards .card:nth-child(2) p").innerText = 0 + "%";
        document.querySelector(".cards .card:nth-child(3) p").innerText = 0 + "%";
        document.querySelector(".cards .card:nth-child(4) p").innerText = formatSpeed(0);
        document.querySelector(".cards .card:nth-child(5) p").innerText = formatSpeed(0);
        document.querySelector(".info-box:nth-child(3) p").innerText = "0d 0h 0m 0s";
        document.querySelector(".info-box:nth-child(4) p").innerText = 0;
    }

    document.querySelector(".server-header h2").innerText = item.hostname;
    console.log(item)
    document.querySelector(".server-header h3").innerText = "Agent Token: " + item.agent_token;
    document.querySelector(".info-box:nth-child(1) p").innerText = item.ipaddress;
    document.querySelector(".info-box:nth-child(2) p").innerText = item.os;
}

function showDashboardPage() {
    document.getElementById('metricsPage').style.display = 'none';
    document.getElementById('settingsPage').style.display = 'none';
    document.getElementById('dashboardView').style.display = 'block';
    document.querySelectorAll('.menu a').forEach(a => a.classList.remove('active'));
    document.getElementById('dashboardMenuBtn').classList.add('active');
}

function showMetricsPage() {
    document.getElementById('dashboardView').style.display = 'none';
    document.getElementById('metricsPage').style.display = 'block';
    document.getElementById('settingsPage').style.display = 'none';
    document.querySelectorAll('.menu a').forEach(a => a.classList.remove('active'));
    document.getElementById('metricsMenuBtn').classList.add('active');
    generateServerSelector();
}

function formatUptime(value) {
    if (value == null || value === "") return "N/A";
    const seconds = Number(value);
    if (!Number.isFinite(seconds) || seconds < 0) return "N/A";
    return `${Math.floor(seconds / 86400)}d ${Math.floor(seconds % 86400 / 3600)}h ${Math.floor(seconds % 3600 / 60)}m ${Math.floor(seconds % 60)}s`;
}

function showSettingsPage() {
    document.getElementById('dashboardView').style.display = 'none';
    document.getElementById('metricsPage').style.display = 'none';
    document.getElementById('settingsPage').style.display = 'block';
    document.querySelectorAll('.menu a').forEach(a => a.classList.remove('active'));
    document.getElementById('settingsMenuBtn').classList.add('active');
    document.getElementById('speedUnitSelect').value = speedUnit;
}

async function generateServerSelector() {
    const container = document.getElementById('serverSelectorContainer');
    container.innerHTML = '<p style="color: #94a3b8;">Loading servers...</p>';
    try {
        const serverList = await fetchAllServers();
        container.innerHTML = '';
        
        serverList.forEach((server, index) => {
            const btn = document.createElement('button');
            btn.textContent = server.hostname;
            btn.className = 'view-btn';
            btn.onclick = () => {
                document.querySelectorAll('#serverSelectorContainer .view-btn').forEach(b => {
                    b.style.background = '#1e293b';
                    b.style.color = '#cbd5e1';
                });
                btn.style.background = '#0ea5e9'; 
                btn.style.color = '#ffffff';
                loadChartData(server.id);
            };
            container.appendChild(btn);
            if (index === 0) btn.click();
        });
    } catch (error) {
        console.error("Error generating server selector:", error);
    }
}

async function loadChartData(serverId) {
    try {
        const res = await fetch(`${serversAPI}${encodeURIComponent(serverId)}/chart/`, { credentials: "same-origin", headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error(`Request failed with status ${res.status}`);
        const data = await res.json();
        const labels = data.map(item => item.time);
        const cpuData = data.map(item => item.cpu);
        const ramData = data.map(item => item.ram);
        const diskData = data.map(item => item.disk);
        const ctx = document.getElementById('metricsChart').getContext('2d');
        
        if (performanceChart) {
            performanceChart.destroy();
        }
        
        performanceChart = new Chart(ctx, {
            type: 'line', 
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'CPU Usage (%)',
                        data: cpuData,
                        borderColor: '#f59e0b', 
                        backgroundColor: 'rgba(245, 158, 11, 0.1)',
                        borderWidth: 2,
                        tension: 0.3 
                    },
                    {
                        label: 'RAM Usage (%)',
                        data: ramData,
                        borderColor: '#10b981', 
                        backgroundColor: 'rgba(16, 185, 129, 0.1)',
                        borderWidth: 2,
                        tension: 0.3
                    },
                    {
                        label: 'Disk Usage (%)',
                        data: diskData,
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

serverSelect.addEventListener("change", (e) => {
    const index = e.target.value;
    const serverList = cachedData.results || cachedData;
    updateUI(serverList[index]);
});

document.addEventListener('DOMContentLoaded', () => {
    const unitSelect = document.getElementById('speedUnitSelect');
    unitSelect.value = speedUnit;
    unitSelect.addEventListener('change', () => {
        speedUnit = unitSelect.value;
        localStorage.setItem(SPEED_UNIT_STORAGE_KEY, speedUnit);
        const serverList = cachedData.results || cachedData;
        if (serverList.length) updateUI(serverList[serverSelect.value || 0]);
    });
    loadAlerts();
    loadData();
    if (window.location.hash === '#metricsPage') {
        showMetricsPage();
    }
});
