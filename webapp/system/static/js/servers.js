const $ = id => document.getElementById(id);
const serverContainer = $("serverContainer");
const serverModal = $("serverModal");
const editServerModal = $("editServerModal");
const logsModal = $("logsModal");
const logsContainer = $("logsContainer");
const logsServerName = $("logsServerName");
const prevPageBtn = $("prevPageBtn");
const nextPageBtn = $("nextPageBtn");
const pageStatus = $("pageStatus");
const pageSize = 100;

let currentPage = 1;
let totalPages = 1;
let serversRequest = 0;
let logsRequest = 0;

function getCookie(name) {
    const cookie = document.cookie
        .split(";")
        .map(value => value.trim())
        .find(value => value.startsWith(`${name}=`));
    return cookie ? decodeURIComponent(cookie.slice(name.length + 1)) : null;
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

async function api(url, options = {}) {
    const csrf = getCookie("csrftoken");
    const headers = {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(csrf ? { "X-CSRFToken": csrf } : {}),
        ...options.headers
    };
    const response = await fetch(url, { credentials: "same-origin", ...options, headers });
    const data = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.detail || `Request failed (${response.status})`);
    return data;
}

function createServerActions(server) {
    const actions = el("div", "actions");
    const editButton = el("button", "edit-btn", "Edit");
    const logsButton = el("button", "view-btn", "Logs");
    const deleteButton = el("button", "delete-btn", "Delete");
    [editButton, logsButton, deleteButton].forEach(button => button.type = "button");
    editButton.addEventListener("click", () => openEditModal(server));
    logsButton.addEventListener("click", () => showLogs(server));
    deleteButton.addEventListener("click", () => deleteServer(server.id));
    actions.append(editButton, logsButton, deleteButton);
    return actions;
}

function createServerRow(server) {
    const status = server.status || "offline";
    const row = el("div", "server-row");
    row.append(
        el("span", "server-hostname", server.hostname || "N/A"),
        el("span", null, server.ipaddress || "N/A"),
        el("span", status.toLowerCase(), status),
        createServerActions(server)
    );
    return row;
}

async function loadServers(page = 1) {
    const requestId = ++serversRequest;
    currentPage = page;
    try {
        const query = new URLSearchParams({ page_size: page, size: pageSize });
        const data = await api(`/api/addserver/?${query}`);
        if (requestId !== serversRequest) return;
        const servers = data.results || data;
        totalPages = Math.max(1, Math.ceil((data.count ?? servers.length) / pageSize));
        pageStatus.textContent = `Page ${currentPage} of ${totalPages}`;
        prevPageBtn.disabled = currentPage <= 1;
        nextPageBtn.disabled = currentPage >= totalPages;

        serverContainer.replaceChildren();
        if (!servers.length && currentPage > 1) return loadServers(currentPage - 1);
        if (!servers.length) {
            serverContainer.append(el("p", "empty-state", "No servers found."));
            return;
        }
        servers.forEach(server => serverContainer.append(createServerRow(server)));
    } catch (error) {
        if (requestId !== serversRequest) return;
        serverContainer.replaceChildren(el("p", "error-state", "Error loading servers."));
        console.error("Error loading servers:", error);
    }
}

function openModal(modal) {
    if (!modal) return;
    modal.style.display = "flex";
    modal.setAttribute("aria-hidden", "false");
}

function closeModal(modal) {
    if (!modal) return;
    modal.style.display = "none";
    modal.setAttribute("aria-hidden", "true");
}

function openEditModal(server) {
    $("editServerId").value = server.id;
    $("editHostname").value = server.hostname || "";
    $("editOs").value = server.os || "";
    $("editStatus").value = server.status || "offline";
    openModal(editServerModal);
}

async function showLogs(server) {
    const requestId = ++logsRequest;
    logsServerName.textContent = `Recent Logs - ${server.hostname || "Server"}`;
    openModal(logsModal);
    logsContainer.replaceChildren(el("p", "loading-state", "Loading..."));
    try {
        const query = new URLSearchParams({ server: server.id, ordering: "-created_at" });
        const data = await api(`/api/logs/?${query}`);
        if (requestId !== logsRequest) return;
        const logs = data.results || data;
        logsContainer.replaceChildren();
        if (!logs.length) {
            logsContainer.append(el("p", "empty-state", "No logs found for this server."));
            return;
        }
        logs.forEach(log => {
            const item = el("div", `log-item ${(log.level || "info").toLowerCase()}`);
            if (log.created_at) item.append(el("div", "log-time", new Date(log.created_at).toLocaleString()));
            item.append(el("div", "log-message", log.message || ""));
            logsContainer.append(item);
        });
    } catch (error) {
        if (requestId !== logsRequest) return;
        logsContainer.replaceChildren(el("p", "error-state", "Error loading logs."));
        console.error("Error loading logs:", error);
    }
}

async function deleteServer(id) {
    if (!confirm("Are you sure you want to delete this server?")) return;
    const targetPage = serverContainer.querySelectorAll(".server-row").length <= 1 && currentPage > 1
        ? currentPage - 1
        : currentPage;
    try {
        await api(`/api/addserver/${encodeURIComponent(id)}/`, { method: "DELETE" });
        await loadServers(targetPage);
    } catch (error) {
        alert(error.message || "Failed to delete server.");
    }
}

$("serverForm").addEventListener("submit", async event => {
    event.preventDefault();
    try {
        await api("/api/addserver/", {
            method: "POST",
            body: JSON.stringify({
                hostname: $("hostname").value.trim(),
                ipaddress: $("ipaddress").value.trim(),
                os: $("os").value.trim()
            })
        });
        closeModal(serverModal);
        event.target.reset();
        await loadServers(1);
    } catch (error) {
        alert(error.message || "Failed to add server.");
    }
});

$("editServerForm").addEventListener("submit", async event => {
    event.preventDefault();
    try {
        await api(`/api/addserver/${encodeURIComponent($("editServerId").value)}/`, {
            method: "PATCH",
            body: JSON.stringify({
                hostname: $("editHostname").value.trim(),
                os: $("editOs").value.trim(),
                status: $("editStatus").value
            })
        });
        closeModal(editServerModal);
        await loadServers(currentPage);
    } catch (error) {
        alert(error.message || "Failed to update server.");
    }
});

$("addServerBtn").addEventListener("click", () => openModal(serverModal));
prevPageBtn.addEventListener("click", () => currentPage > 1 && loadServers(currentPage - 1));
nextPageBtn.addEventListener("click", () => currentPage < totalPages && loadServers(currentPage + 1));

document.querySelectorAll("[data-close]").forEach(button => {
    button.addEventListener("click", () => closeModal($(button.dataset.close)));
});

window.addEventListener("click", event => {
    [serverModal, editServerModal, logsModal].forEach(modal => {
        if (event.target === modal) closeModal(modal);
    });
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape") [serverModal, editServerModal, logsModal].forEach(closeModal);
});

document.addEventListener("DOMContentLoaded", () => loadServers());
