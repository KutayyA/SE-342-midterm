const TOKEN_KEY = "fieldwork-api-token";
const elements = {
  app: document.querySelector("#app-shell"),
  login: document.querySelector("#login-screen"),
  loginForm: document.querySelector("#login-form"),
  loginButton: document.querySelector("#login-button"),
  loginNotice: document.querySelector("#login-notice"),
  email: document.querySelector("#login-email"),
  dashboardTitle: document.querySelector("#dashboard-title"),
  pageTitle: document.querySelector("#page-title"),
  pageSubtitle: document.querySelector("#page-subtitle"),
  stats: document.querySelector("#stats-grid"),
  primary: document.querySelector("#primary-column"),
  notice: document.querySelector("#notice"),
  profile: document.querySelector("#profile-info"),
  role: document.querySelector("#user-role"),
  emailDisplay: document.querySelector("#user-email"),
};

const state = {
  token: sessionStorage.getItem(TOKEN_KEY) || "",
  user: null,
};

document.querySelector("#today-date").textContent = new Intl.DateTimeFormat(
  "en",
  { weekday: "short", month: "short", day: "numeric", year: "numeric" }
).format(new Date());
elements.loginForm.addEventListener("submit", login);
document.querySelector("#logout-button").addEventListener("click", logout);
document.querySelector("#refresh-button").addEventListener("click", loadWorkspace);
elements.primary.addEventListener("submit", handleFormSubmit);
elements.primary.addEventListener("click", handlePrimaryClick);

if (state.token) restoreSession();

async function login(event) {
  event.preventDefault();
  const email = elements.email.value.trim();
  if (!email) return;

  elements.loginButton.disabled = true;
  showNotice(elements.loginNotice, "Checking your account…", "loading");
  try {
    const result = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email }),
      authenticated: false,
    });
    state.token = result.token;
    state.user = result.user;
    sessionStorage.setItem(TOKEN_KEY, state.token);
    elements.loginNotice.hidden = true;
    elements.login.hidden = true;
    elements.app.hidden = false;
    await loadWorkspace();
  } catch (error) {
    showNotice(elements.loginNotice, error.message, "error");
  } finally {
    elements.loginButton.disabled = false;
  }
}

async function restoreSession() {
  try {
    const result = await request("/api/auth/session");
    state.user = result.user;
    elements.login.hidden = true;
    elements.app.hidden = false;
    await loadWorkspace();
  } catch {
    clearSession();
  }
}

async function request(path, options = {}) {
  const headers = { ...options.headers };
  if (options.body) headers["Content-Type"] = "application/json";
  if (options.authenticated !== false && state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }

  const response = await fetch(path, { ...options, headers });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && options.authenticated !== false) {
      clearSession();
      elements.app.hidden = true;
      elements.login.hidden = false;
      showNotice(elements.loginNotice, "Your session expired. Sign in again.", "error");
    }
    throw new Error(body.error || `Request failed (${response.status}).`);
  }
  return body.data;
}

async function loadWorkspace() {
  if (!state.user) return;
  const refresh = document.querySelector("#refresh-button");
  refresh.disabled = true;
  showNotice(elements.notice, "Loading your workspace…", "loading");

  try {
    const role = state.user.role;
    let rows;
    let availableTechnicians = [];

    if (role === "CUSTOMER") {
      rows = await request("/api/customer/requests");
    } else if (role === "TECHNICIAN") {
      rows = await request("/api/technician/requests");
    } else if (role === "COORDINATOR") {
      [rows, availableTechnicians] = await Promise.all([
        request("/api/coordinator/requests/pending"),
        request("/api/coordinator/technicians/available"),
      ]);
    } else {
      throw new Error("This account does not have a supported workspace role.");
    }

    renderWorkspace(rows || [], availableTechnicians);
    elements.notice.hidden = true;
  } catch (error) {
    showNotice(elements.notice, error.message, "error");
  } finally {
    refresh.disabled = false;
  }
}

function renderWorkspace(rows, availableTechnicians) {
  const role = state.user.role;
  const title = {
    CUSTOMER: "Your service requests",
    TECHNICIAN: "Your assigned request",
    COORDINATOR: "Requests waiting for assignment",
  }[role];
  const subtitle = {
    CUSTOMER: "Review your service requests and respond to quotes.",
    TECHNICIAN: "See the request assigned to you and quote the work.",
    COORDINATOR: "Assign each pending request to an available technician.",
  }[role];

  elements.dashboardTitle.textContent = title;
  elements.pageTitle.textContent = `Welcome${state.user.email ? `, ${state.user.email.split("@")[0]}` : ""}.`;
  elements.pageSubtitle.textContent = subtitle;
  elements.role.textContent = role.toLowerCase();
  elements.emailDisplay.textContent = state.user.email || "";
  document.querySelector("#breadcrumb-role").textContent = title;
  elements.profile.innerHTML = `
    <div class="profile-role">${escapeHtml(role.toLowerCase())}</div>
    <div class="profile-email">${escapeHtml(state.user.email || "")}</div>`;

  renderStats(rows, availableTechnicians, role);
  if (role === "CUSTOMER") renderCustomer(rows);
  else if (role === "TECHNICIAN") renderTechnician(rows);
  else renderCoordinator(rows, availableTechnicians);
}

function renderStats(rows, technicians, role) {
  const cards = role === "CUSTOMER"
    ? [
        ["YOUR REQUESTS", rows.length, "Service requests on your account"],
        ["QUOTES TO REVIEW", rows.filter((row) => row.q_state === "WAITING").length, "Waiting for your decision"],
        ["REPAIRS UNDERWAY", rows.filter((row) => row.rep_status === "IN_REPAIR").length, "Currently in repair"],
      ]
    : role === "TECHNICIAN"
      ? [
          ["ASSIGNED REQUESTS", rows.length, "Requests assigned to you"],
          ["QUOTE NEEDED", rows.filter((row) => !row.q_id).length, "No quote submitted yet"],
          ["QUOTES SUBMITTED", rows.filter((row) => row.q_id).length, "Already quoted"],
        ]
      : [
          ["PENDING REQUESTS", rows.length, "Waiting for an assignment"],
          ["AVAILABLE TECHS", technicians.length, "No active assignment"],
          ["QUOTES ATTACHED", rows.filter((row) => row.q_id).length, "On pending requests"],
        ];

  elements.stats.innerHTML = cards.map(([label, value, caption], index) => `
    <article class="stat-card stat-${index + 1}">
      <div class="stat-top"><span>${label}</span><span class="stat-mark">${["↗", "◌", "✳"][index]}</span></div>
      <div class="stat-value">${value}</div>
      <div class="stat-caption">${caption}</div>
    </article>`).join("");
}

function renderCustomer(rows) {
  const content = rows.length
    ? rows.map(customerRequestCard).join("")
    : emptyState("No service requests yet", "Requests linked to your account will appear here.");

  elements.primary.innerHTML = `
    <section class="panel list-panel">
      <div class="panel-heading">
        <div><div class="panel-kicker">REQUEST HISTORY</div><h3>Your requests</h3></div>
        <div class="request-heading-actions">
          <span class="count-pill">${rows.length} ${rows.length === 1 ? "request" : "requests"}</span>
          <button class="button button-small button-dark" type="button" data-request-toggle aria-expanded="false">New request <span>+</span></button>
        </div>
      </div>
      <form class="inline-form request-create-form" data-action="create-request" hidden>
        <label for="new-request-text">What do you need help with?
          <textarea id="new-request-text" name="requestText" rows="3" maxlength="2000" required placeholder="Describe the issue with your device or service"></textarea>
        </label>
        <button class="button button-small button-dark" type="submit">Create request <span>→</span></button>
      </form>
      <div>${content}</div>
    </section>`;
}

function customerRequestCard(row) {
  const quote = row.q_id
    ? `<div class="quote-box">
        <div class="quote-heading"><span>TECHNICIAN QUOTE</span><span>#${row.q_id}</span></div>
        <p>${escapeHtml(row.q_text || "Quote available")}</p>
        <span class="quote-state">Quote status: ${escapeHtml(row.q_state || "WAITING")}</span>
        ${row.q_state === "WAITING" ? `<div class="quote-actions">
          <button class="button button-small button-outline" type="button" data-quote-action="REJECTED" data-quote-id="${row.q_id}">Reject</button>
          <button class="button button-small button-green" type="button" data-quote-action="ACCEPTED" data-quote-id="${row.q_id}">Accept quote</button>
        </div>` : ""}
      </div>`
    : `<div class="no-quote">A technician has not added a quote yet.</div>`;
  const status = row.rep_status
    || (row.q_state === "WAITING" ? "QUOTE READY" : row.q_state || "WAITING");

  return `<article class="request-row">
    <div class="request-row-top">
      <div><span class="request-id">REQUEST #${Number(row.serv_id)}</span><span class="status-badge ${badgeClass(status)}">${escapeHtml(status)}</span></div>
    </div>
    <p class="request-description">${escapeHtml(row.request_text || "Service request")}</p>
    ${quote}
  </article>`;
}

function renderTechnician(rows) {
  const content = rows.length
    ? rows.map(technicianRequestCard).join("")
    : emptyState("No request assigned", "A coordinator will add your request here when one is assigned.");

  elements.primary.innerHTML = `
    <section class="panel list-panel">
      <div class="panel-heading">
        <div><div class="panel-kicker">YOUR ASSIGNMENT</div><h3>Assigned service request</h3></div>
        <span class="count-pill">${rows.length} ${rows.length === 1 ? "request" : "requests"}</span>
      </div>
      <div>${content}</div>
    </section>`;
}

function technicianRequestCard(row) {
  const quoteContent = row.q_id
    ? `<div class="existing-quote"><span>QUOTE SUBMITTED</span><p>${escapeHtml(row.q_text || "Your quote is on this request.")}</p><small>${escapeHtml(row.q_state || "WAITING")}</small></div>`
    : `<form class="inline-form" data-action="quote" data-serv-id="${Number(row.serv_id)}">
        <label>Your quote<textarea name="quoteText" rows="3" maxlength="2000" required placeholder="Describe the proposed work and cost"></textarea></label>
        <button class="button button-small button-dark" type="submit">Submit quote <span>→</span></button>
      </form>`;
  const customer = [row.cu_name, row.cu_surname].filter(Boolean).join(" ");
  const status = row.rep_status || null;
  const nextStatuses = status === null
    ? ["WAITING"]
    : status === "WAITING"
      ? ["IN_REPAIR", "REJECTED"]
      : status === "IN_REPAIR"
        ? ["FINISHED"]
        : [];
  const statusContent = nextStatuses.length
    ? `<form class="inline-form status-form" data-action="repair-status" data-serv-id="${Number(row.serv_id)}">
        <label>Repair status<select name="status" required>
          ${status ? `<option value="" selected disabled>Current: ${escapeHtml(status.replace("_", " "))}</option>` : `<option value="" selected disabled>Choose next status</option>`}
          ${nextStatuses.map((nextStatus) => `<option value="${nextStatus}">${nextStatus.replace("_", " ")}</option>`).join("")}
        </select></label>
        <button class="button button-small button-outline" type="submit">Update status</button>
      </form>`
    : `<div class="repair-line"><span class="repair-dot"></span>Repair ${escapeHtml(status.toLowerCase().replace("_", " "))} · this request is closed.</div>`;

  return `<article class="request-row">
    <div class="request-row-top">
      <div><span class="request-id">REQUEST #${Number(row.serv_id)}</span><span class="status-badge ${badgeClass(status || "NOT STARTED")}">${escapeHtml(status || "NOT STARTED")}</span></div>
      <span class="customer-name">${escapeHtml(customer || "Customer")}</span>
    </div>
    <p class="request-description">${escapeHtml(row.request_text || "Service request")}</p>
    ${row.cu_mail ? `<a class="customer-mail" href="mailto:${escapeHtml(row.cu_mail)}">${escapeHtml(row.cu_mail)}</a>` : ""}
    ${quoteContent}
    ${statusContent}
  </article>`;
}

function renderCoordinator(rows, technicians) {
  const content = rows.length
    ? rows.map((row) => coordinatorRequestCard(row, technicians)).join("")
    : emptyState("No pending requests", "New requests that need a technician will appear here.");

  elements.primary.innerHTML = `
    <section class="panel list-panel">
      <div class="panel-heading">
        <div><div class="panel-kicker">OPEN QUEUE</div><h3>Requests to assign</h3></div>
        <span class="count-pill">${rows.length} pending</span>
      </div>
      <div>${content}</div>
    </section>`;
}

function coordinatorRequestCard(row, technicians) {
  const customer = [row.cu_name, row.cu_surname].filter(Boolean).join(" ");
  const options = technicians.map((technician) => {
    const label = [technician.tech_name, technician.tech_surname].filter(Boolean).join(" ");
    return `<option value="${Number(technician.tech_id)}">${escapeHtml(label || `Technician #${technician.tech_id}`)}${technician.tech_mail ? ` · ${escapeHtml(technician.tech_mail)}` : ""}</option>`;
  }).join("");
  const assignment = technicians.length
    ? `<form class="inline-form assign-form" data-action="assign" data-serv-id="${Number(row.serv_id)}">
        <label>Available technician<select name="techId" required>
          <option value="" selected disabled>Select a technician</option>${options}
        </select></label>
        <button class="button button-small button-dark" type="submit">Assign request <span>→</span></button>
      </form>`
    : `<div class="no-quote">No technicians are available right now.</div>`;

  return `<article class="request-row">
    <div class="request-row-top">
      <div><span class="request-id">REQUEST #${Number(row.serv_id)}</span><span class="status-badge ${badgeClass(row.rep_status || "WAITING")}">${escapeHtml(row.rep_status || "WAITING")}</span></div>
      <span class="customer-name">${escapeHtml(customer || row.cu_mail || "Customer")}</span>
    </div>
    <p class="request-description">${escapeHtml(row.request_text || "Service request")}</p>
    ${row.cu_mail ? `<a class="customer-mail" href="mailto:${escapeHtml(row.cu_mail)}">${escapeHtml(row.cu_mail)}</a>` : ""}
    ${row.q_text ? `<div class="existing-quote"><span>QUOTE ON FILE</span><p>${escapeHtml(row.q_text)}</p></div>` : ""}
    ${assignment}
  </article>`;
}

async function handleFormSubmit(event) {
  const form = event.target.closest("form[data-action]");
  if (!form) return;
  event.preventDefault();

  const formData = new FormData(form);
  const servId = Number(form.dataset.servId);
  const submitButton = form.querySelector('button[type="submit"]');
  if (submitButton) submitButton.disabled = true;
  try {
    let successMessage;
    if (form.dataset.action === "create-request") {
      await request("/api/customer/requests", {
        method: "POST",
        body: JSON.stringify({ request_text: formData.get("requestText").trim() }),
      });
      successMessage = "Service request created.";
    } else if (form.dataset.action === "quote") {
      await request(`/api/technician/requests/${servId}/quote`, {
        method: "POST",
        body: JSON.stringify({ quoteText: formData.get("quoteText").trim() }),
      });
      successMessage = "Quote submitted.";
    } else if (form.dataset.action === "repair-status") {
      await request(`/api/technician/requests/${servId}/repair-status`, {
        method: "PATCH",
        body: JSON.stringify({ status: formData.get("status") }),
      });
      successMessage = "Repair status updated.";
    } else if (form.dataset.action === "assign") {
      await request(`/api/coordinator/requests/${servId}/assign`, {
        method: "POST",
        body: JSON.stringify({ techId: Number(formData.get("techId")) }),
      });
      successMessage = "Request assigned.";
    } else {
      return;
    }
    await loadWorkspace();
    showNotice(elements.notice, successMessage, "success");
  } catch (error) {
    if (submitButton) submitButton.disabled = false;
    showNotice(elements.notice, error.message, "error");
  }
}

async function handlePrimaryClick(event) {
  const toggleButton = event.target.closest("button[data-request-toggle]");
  if (toggleButton) {
    const form = elements.primary.querySelector('[data-action="create-request"]');
    if (!form) return;
    form.hidden = !form.hidden;
    toggleButton.setAttribute("aria-expanded", String(!form.hidden));
    toggleButton.firstChild.textContent = form.hidden ? "New request " : "Cancel ";
    toggleButton.querySelector("span").textContent = form.hidden ? "+" : "×";
    if (!form.hidden) form.querySelector("textarea").focus();
    return;
  }

  const button = event.target.closest("button[data-quote-action]");
  if (!button) return;
  button.disabled = true;
  try {
    await request(`/api/customer/quotes/${Number(button.dataset.quoteId)}`, {
      method: "PATCH",
      body: JSON.stringify({ quote_state: button.dataset.quoteAction }),
    });
    showNotice(
      elements.notice,
      `Quote ${button.dataset.quoteAction.toLowerCase()}.`,
      "success"
    );
    await loadWorkspace();
  } catch (error) {
    button.disabled = false;
    showNotice(elements.notice, error.message, "error");
  }
}

function logout() {
  clearSession();
  elements.login.hidden = false;
  elements.app.hidden = true;
  elements.loginForm.reset();
  elements.loginNotice.hidden = true;
}

function clearSession() {
  state.token = "";
  state.user = null;
  sessionStorage.removeItem(TOKEN_KEY);
}

function emptyState(title, message) {
  return `<div class="empty-state"><span class="empty-mark">✳</span><h4>${title}</h4><p>${message}</p></div>`;
}

function badgeClass(status) {
  return String(status).toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function showNotice(element, message, type) {
  element.textContent = message;
  element.className = `notice notice-${type}`;
  element.hidden = false;
}
