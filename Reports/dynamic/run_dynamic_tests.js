const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "../..");
const backend = path.join(root, "src", "backend");
const envPath = path.join(backend, ".env");
require(path.join(backend, "node_modules", "dotenv")).config({
  path: envPath,
  quiet: true,
});

const psql = process.env.PSQL_PATH
  || "C:\\Program Files\\PostgreSQL\\18\\bin\\psql.exe";
const adminDatabase = process.env.DYNAMIC_TEST_ADMIN_DB || "postgres";
const database = `dynamic_repair_${process.pid}_${Date.now()}`;
const records = [];
let server;
let baseUrl;
let serverOutput = "";
let customerToken;
let otherCustomerToken;
let technicianToken;
let coordinatorToken;

function runPsql(args, { allowFailure = false } = {}) {
  const result = spawnSync(psql, [
    "-X",
    "-h", process.env.DB_HOST || "localhost",
    "-p", process.env.DB_PORT || "5432",
    "-U", process.env.DB_USER || process.env.USER,
    "-d", database,
    "-v", "ON_ERROR_STOP=1",
    ...args,
  ], {
    encoding: "utf8",
    env: {
      ...process.env,
      PGPASSWORD: process.env.DB_PASSWORD || "",
      PGCLIENTENCODING: "UTF8",
    },
  });

  if (!allowFailure && result.status !== 0) {
    throw new Error(result.stderr || `psql exited with ${result.status}`);
  }
  return {
    status: result.status,
    stdout: (result.stdout || "").trim(),
    stderr: (result.stderr || "").trim(),
  };
}

function query(sql) {
  return runPsql(["-A", "-t", "-q", "-c", sql]).stdout;
}

async function findPort() {
  return new Promise((resolve, reject) => {
    const listener = net.createServer();
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", () => {
      const { port } = listener.address();
      listener.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

async function waitForServer() {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error(`Backend exited before becoming ready: ${serverOutput.trim()}`);
    }
    try {
      const response = await fetch(`${baseUrl}/health`);
      if (response.ok) return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  throw new Error("Backend did not become ready within 15 seconds.");
}

async function api(route, { token, method = "GET", body } = {}) {
  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const json = await response.json();
  return { status: response.status, body: json };
}

async function record(id, execute) {
  try {
    const result = await execute();
    records.push({
      testId: id,
      status: "PASS",
      actual: result.actual,
      evidence: result.evidence,
      jiraDefectId: "N/A",
    });
  } catch (error) {
    records.push({
      testId: id,
      status: "FAIL",
      actual: error.message,
      evidence: error.evidence || "Assertion failed during execution.",
      jiraDefectId: "N/A",
    });
  }
}

async function createDatabase() {
  const result = spawnSync(psql, [
    "-X",
    "-h", process.env.DB_HOST || "localhost",
    "-p", process.env.DB_PORT || "5432",
    "-U", process.env.DB_USER || process.env.USER,
    "-d", adminDatabase,
    "-v", "ON_ERROR_STOP=1",
    "-c", `CREATE DATABASE ${database}`,
  ], {
    encoding: "utf8",
    env: {
      ...process.env,
      PGPASSWORD: process.env.DB_PASSWORD || "",
      PGCLIENTENCODING: "UTF8",
    },
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || "Could not create disposable database.");
  }

  runPsql(["-f", path.join(root, "database", "schema.sql")]);
  runPsql(["-c", `
    INSERT INTO CUSTOMER (cu_name, cu_surname, cu_mail) VALUES
      ('Dynamic', 'Customer', 'dynamic.customer@example.test'),
      ('Other', 'Customer', 'other.customer@example.test');
    INSERT INTO COORDINATOR (co_name, co_surname, co_mail)
      VALUES ('Dynamic', 'Coordinator', 'dynamic.coordinator@example.test');
    INSERT INTO TECHNICIAN (tech_name, tech_surname, tech_mail) VALUES
      ('Busy', 'Technician', 'busy.tech@example.test'),
      ('Reject', 'Technician', 'reject.tech@example.test'),
      ('Invalid', 'Transition', 'transition.tech@example.test'),
      ('Input', 'Technician', 'input.tech@example.test'),
      ('Free', 'Technician', 'free.tech@example.test');
    INSERT INTO SERVICE_QUOTE (q_text) VALUES
      ('First quote for customer A'),
      ('Private quote for customer B');
    INSERT INTO SERVICE_REQUEST (request_text, cu_id, q_id) VALUES
      ('Customer A quoted request', 1, 1),
      ('Customer B quoted request', 2, 2),
      ('Completion path request', 1, NULL),
      ('Rejection path request', 1, NULL),
      ('Invalid transition request', 1, NULL),
      ('Invalid status request', 1, NULL),
      ('Coordinator assignment request', 1, NULL),
      ('Second pending request', 2, NULL);
    INSERT INTO REPAIR DEFAULT VALUES;
    INSERT INTO REPAIR DEFAULT VALUES;
    INSERT INTO REPAIR DEFAULT VALUES;
    UPDATE SERVICE_REQUEST SET rep_id = 1 WHERE serv_id = 3;
    UPDATE SERVICE_REQUEST SET rep_id = 2 WHERE serv_id = 4;
    UPDATE SERVICE_REQUEST SET rep_id = 3 WHERE serv_id = 5;
    UPDATE TECHNICIAN SET service_request = 3 WHERE tech_id = 1;
    UPDATE TECHNICIAN SET service_request = 4 WHERE tech_id = 2;
    UPDATE TECHNICIAN SET service_request = 5 WHERE tech_id = 3;
    UPDATE TECHNICIAN SET service_request = 6 WHERE tech_id = 4;
  `]);

  const port = await findPort();
  baseUrl = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [path.join(backend, "src", "app.js")], {
    cwd: backend,
    env: {
      ...process.env,
      DB_NAME: database,
      PORT: String(port),
      JWT_SECRET: process.env.JWT_SECRET || "dynamic-test-only-secret",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", (chunk) => {
    serverOutput += chunk.toString();
  });
  server.stderr.on("data", (chunk) => {
    serverOutput += chunk.toString();
  });
  server.once("exit", (code) => {
    serverOutput += `\n[backend exit code ${code}]`;
  });
  await waitForServer();
}

async function runTests() {
  await record("EX-01", async () => {
    const customer = await api("/api/auth/login", {
      method: "POST",
      body: { email: " DYNAMIC.CUSTOMER@EXAMPLE.TEST " },
    });
    const technician = await api("/api/auth/login", {
      method: "POST",
      body: { email: "busy.tech@example.test" },
    });
    const coordinator = await api("/api/auth/login", {
      method: "POST",
      body: { email: "dynamic.coordinator@example.test" },
    });
    const unknown = await api("/api/auth/login", {
      method: "POST",
      body: { email: "missing@example.test" },
    });

    assert.equal(customer.status, 200);
    assert.equal(customer.body.data.user.role, "CUSTOMER");
    assert.equal(customer.body.data.user.customerId, 1);
    assert.ok(customer.body.data.token);
    assert.equal(technician.body.data.user.role, "TECHNICIAN");
    assert.equal(technician.body.data.user.technicianId, 1);
    assert.ok(technician.body.data.token);
    assert.equal(coordinator.body.data.user.role, "COORDINATOR");
    assert.equal(coordinator.body.data.user.coordinatorId, 1);
    assert.ok(coordinator.body.data.token);
    assert.equal(unknown.status, 404);
    customerToken = customer.body.data.token;
    otherCustomerToken = (await api("/api/auth/login", {
      method: "POST",
      body: { email: "other.customer@example.test" },
    })).body.data.token;
    technicianToken = technician.body.data.token;
    coordinatorToken = coordinator.body.data.token;

    return {
      actual: "All three registered roles received tokens with the correct role and profile ID; normalized customer email succeeded; unknown email returned 404.",
      evidence: "POST /api/auth/login: CUSTOMER=200/profile 1, TECHNICIAN=200/profile 1, COORDINATOR=200/profile 1, unknown email=404.",
    };
  });

  await record("DSM-01", async () => {
    const inserted = query("INSERT INTO REPAIR DEFAULT VALUES RETURNING rep_status");
    assert.equal(inserted, "WAITING");
    return {
      actual: "Default repair persisted with status WAITING.",
      evidence: `INSERT ... DEFAULT VALUES RETURNING rep_status -> ${inserted}.`,
    };
  });

  await record("EX-02", async () => {
    const list = await api("/api/customer/requests", { token: customerToken });
    assert.equal(list.status, 200);
    assert.deepEqual(list.body.data.map((row) => row.serv_id).sort(), [1, 3, 4, 5, 6, 7]);
    assert.equal(list.body.data.find((row) => row.serv_id === 1).q_text, "First quote for customer A");

    const ownDecision = await api("/api/customer/quotes/1", {
      token: customerToken,
      method: "PATCH",
      body: { quote_state: "ACCEPTED" },
    });
    const foreignDecision = await api("/api/customer/quotes/2", {
      token: customerToken,
      method: "PATCH",
      body: { quote_state: "REJECTED" },
    });
    const foreignState = query("SELECT q_state FROM SERVICE_QUOTE WHERE q_id = 2");
    assert.equal(ownDecision.status, 200);
    assert.equal(ownDecision.body.data[0].q_state, "ACCEPTED");
    assert.equal(foreignDecision.status, 404);
    assert.equal(foreignState, "WAITING");

    return {
      actual: "Customer saw only their requests; own quote changed to ACCEPTED; foreign quote decision returned 404 and remained WAITING.",
      evidence: `GET requests=200 (IDs ${list.body.data.map((row) => row.serv_id).join(",")}); own PATCH=200/ACCEPTED; foreign PATCH=${foreignDecision.status}; foreign DB q_state=${foreignState}.`,
    };
  });

  await record("EX-04", async () => {
    const availableBefore = await api("/api/coordinator/technicians/available", {
      token: coordinatorToken,
    });
    assert.equal(availableBefore.status, 200);
    assert.deepEqual(availableBefore.body.data.map((row) => row.tech_id), [5]);

    const busyAttempt = await api("/api/coordinator/requests/7/assign", {
      token: coordinatorToken,
      method: "POST",
      body: { techId: 1 },
    });
    assert.equal(busyAttempt.status, 409);

    const assigned = await api("/api/coordinator/requests/7/assign", {
      token: coordinatorToken,
      method: "POST",
      body: { techId: 5 },
    });
    assert.equal(assigned.status, 200);
    const availableAfter = await api("/api/coordinator/technicians/available", {
      token: coordinatorToken,
    });
    const pendingAfter = await api("/api/coordinator/requests/pending", {
      token: coordinatorToken,
    });
    assert.deepEqual(availableAfter.body.data, []);
    assert.ok(!pendingAfter.body.data.some((row) => row.serv_id === 7));

    return {
      actual: "Busy technician was rejected; available technician was assigned; assigned technician and request disappeared from the respective available/pending lists.",
      evidence: `Available before=[${availableBefore.body.data.map((row) => row.tech_id)}]; busy assignment=${busyAttempt.status}; valid assignment=${assigned.status}; available after=${availableAfter.body.data.length}; request 7 pending=${pendingAfter.body.data.some((row) => row.serv_id === 7)}.`,
    };
  });

  await record("EX-03", async () => {
    const techLogin = await api("/api/auth/login", {
      method: "POST",
      body: { email: "free.tech@example.test" },
    });
    assert.equal(techLogin.status, 200);
    technicianToken = techLogin.body.data.token;

    const whitespace = await api("/api/technician/requests/7/quote", {
      token: technicianToken,
      method: "POST",
      body: { quoteText: "   " },
    });
    assert.equal(whitespace.status, 400);
    assert.equal(query("SELECT q_id FROM SERVICE_REQUEST WHERE serv_id = 7"), "");

    const first = await api("/api/technician/requests/7/quote", {
      token: technicianToken,
      method: "POST",
      body: { quoteText: "  Replace the valve; total $125  " },
    });
    assert.equal(first.status, 201);
    const duplicate = await api("/api/technician/requests/7/quote", {
      token: technicianToken,
      method: "POST",
      body: { quoteText: "A second quote" },
    });
    assert.equal(duplicate.status, 409);

    const techList = await api("/api/technician/requests", { token: technicianToken });
    const customerList = await api("/api/customer/requests", { token: customerToken });
    assert.equal(techList.body.data[0].q_text, "Replace the valve; total $125");
    assert.equal(customerList.body.data.find((row) => row.serv_id === 7).q_state, "WAITING");

    return {
      actual: "Whitespace quote was rejected; valid trimmed quote was saved; duplicate returned 409; quote appeared in both technician and customer views.",
      evidence: `Whitespace POST=${whitespace.status}; valid POST=${first.status}; duplicate POST=${duplicate.status}; technician/customer q_text="${techList.body.data[0].q_text}"; customer q_state=${customerList.body.data.find((row) => row.serv_id === 7).q_state}.`,
    };
  });

  await record("DSM-02", async () => {
    const token = (await api("/api/auth/login", {
      method: "POST",
      body: { email: "busy.tech@example.test" },
    })).body.data.token;
    const progress = await api("/api/technician/requests/3/repair-status", {
      token,
      method: "PATCH",
      body: { status: "IN_REPAIR" },
    });
    assert.equal(progress.status, 200);
    const finished = await api("/api/technician/requests/3/repair-status", {
      token,
      method: "PATCH",
      body: { status: "FINISHED" },
    });
    assert.equal(finished.status, 200);
    assert.equal(query("SELECT rep_status FROM REPAIR WHERE rep_id = 1"), "FINISHED");
    assert.equal(query("SELECT service_request FROM TECHNICIAN WHERE tech_id = 1"), "");

    return {
      actual: "WAITING → IN_REPAIR → FINISHED succeeded; FINISHED persisted and technician assignment was released.",
      evidence: `PATCH IN_REPAIR=${progress.status}; PATCH FINISHED=${finished.status}; DB rep_status=FINISHED; DB tech service_request=NULL.`,
    };
  });

  await record("DSM-03", async () => {
    const rejected = await api("/api/technician/requests/4/repair-status", {
      token: (await api("/api/auth/login", {
        method: "POST",
        body: { email: "reject.tech@example.test" },
      })).body.data.token,
      method: "PATCH",
      body: { status: "REJECTED" },
    });
    assert.equal(rejected.status, 200);
    assert.equal(query("SELECT rep_status FROM REPAIR WHERE rep_id = 2"), "REJECTED");
    assert.equal(query("SELECT service_request FROM TECHNICIAN WHERE tech_id = 2"), "");
    return {
      actual: "WAITING → REJECTED succeeded; REJECTED persisted and technician assignment was released.",
      evidence: `PATCH REJECTED=${rejected.status}; DB rep_status=REJECTED; DB tech service_request=NULL.`,
    };
  });

  await record("DSM-04", async () => {
    const response = await api("/api/technician/requests/5/repair-status", {
      token: (await api("/api/auth/login", {
        method: "POST",
        body: { email: "transition.tech@example.test" },
      })).body.data.token,
      method: "PATCH",
      body: { status: "FINISHED" },
    });
    assert.equal(response.status, 400);
    const status = query("SELECT rep_status FROM REPAIR WHERE rep_id = 3");
    const assignment = query("SELECT service_request FROM TECHNICIAN WHERE tech_id = 3");
    assert.equal(status, "WAITING");
    assert.equal(assignment, "5");
    return {
      actual: "Skipped WAITING → FINISHED was rejected; persisted status and assignment were unchanged.",
      evidence: `PATCH FINISHED=${response.status} (${response.body.error}); DB rep_status=${status}; DB tech service_request=${assignment}.`,
    };
  });

  await record("DSM-05", async () => {
    const assertion = runPsql(["-c", `
      DO $$
      BEGIN
        BEGIN
          UPDATE REPAIR SET rep_status = 'WAITING' WHERE rep_id = 1;
          RAISE EXCEPTION 'Invalid transition unexpectedly succeeded';
        EXCEPTION WHEN check_violation THEN
          NULL;
        END;
      END $$;
    `]);
    const status = query("SELECT rep_status FROM REPAIR WHERE rep_id = 1");
    assert.equal(assertion.status, 0);
    assert.equal(status, "FINISHED");
    return {
      actual: "Direct SQL attempt to change FINISHED → WAITING raised SQLSTATE 23514 and the stored value remained FINISHED.",
      evidence: `PL/pgSQL assertion exited ${assertion.status}; follow-up SELECT rep_status=${status}.`,
    };
  });

  await record("DSM-06", async () => {
    const token = (await api("/api/auth/login", {
      method: "POST",
      body: { email: "input.tech@example.test" },
    })).body.data.token;
    const response = await api("/api/technician/requests/6/repair-status", {
      token,
      method: "PATCH",
      body: { status: "BROKEN" },
    });
    const repairId = query("SELECT rep_id FROM SERVICE_REQUEST WHERE serv_id = 6");
    assert.equal(response.status, 400);
    assert.equal(repairId, "");
    return {
      actual: "Unknown status BROKEN returned HTTP 400 and no repair record was linked.",
      evidence: `PATCH BROKEN=${response.status} (${response.body.error}); DB service_request.rep_id=NULL.`,
    };
  });

  await record("DSM-07", async () => {
    const assertion = runPsql(["-c", `
      DO $$
      BEGIN
        BEGIN
          INSERT INTO REPAIR (rep_status) VALUES ('IN_REPAIR');
          RAISE EXCEPTION 'Non-WAITING initial status unexpectedly succeeded';
        EXCEPTION WHEN check_violation THEN
          NULL;
        END;
      END $$;
    `]);
    const count = query("SELECT COUNT(*) FROM REPAIR WHERE rep_status = 'IN_REPAIR'");
    assert.equal(assertion.status, 0);
    assert.equal(count, "0");
    return {
      actual: "Direct SQL insert with initial status IN_REPAIR was rejected; no row was persisted with that initial status.",
      evidence: `PL/pgSQL assertion exited ${assertion.status}; count(rep_status=IN_REPAIR)=${count}.`,
    };
  });

  await record("EX-05", async () => {
    const token = (await api("/api/auth/login", {
      method: "POST",
      body: { email: "transition.tech@example.test" },
    })).body.data.token;
    const zero = await api("/api/technician/requests/0/repair-status", {
      token,
      method: "PATCH",
      body: { status: "IN_REPAIR" },
    });
    const negative = await api("/api/technician/requests/-1/repair-status", {
      token,
      method: "PATCH",
      body: { status: "IN_REPAIR" },
    });
    assert.equal(zero.status, 400);
    assert.equal(negative.status, 400);
    assert.equal(query("SELECT rep_status FROM REPAIR WHERE rep_id = 3"), "WAITING");
    return {
      actual: "Boundary IDs 0 and -1 both returned HTTP 400; valid request's status remained WAITING.",
      evidence: `PATCH ID 0=${zero.status}; PATCH ID -1=${negative.status}; DB rep_status=${query("SELECT rep_status FROM REPAIR WHERE rep_id = 3")}.`,
    };
  });
}

async function cleanup() {
  if (server && server.exitCode === null) {
    server.kill();
  }
  if (database) {
    const result = spawnSync(psql, [
      "-X",
      "-h", process.env.DB_HOST || "localhost",
      "-p", process.env.DB_PORT || "5432",
      "-U", process.env.DB_USER || process.env.USER,
      "-d", adminDatabase,
      "-v", "ON_ERROR_STOP=1",
      "-c", `DROP DATABASE IF EXISTS ${database} WITH (FORCE)`,
    ], {
      encoding: "utf8",
      env: {
        ...process.env,
        PGPASSWORD: process.env.DB_PASSWORD || "",
      },
    });
    if (result.status !== 0) {
      process.stderr.write(result.stderr || "Could not drop disposable database.\n");
    }
  }
}

(async () => {
  let setupError = null;
  try {
    await createDatabase();
    await runTests();
  } catch (error) {
    setupError = error.message;
    process.stderr.write(`SETUP/EXECUTION ERROR: ${setupError}\n`);
  } finally {
    await cleanup();
  }

  const output = {
    executionDate: new Date().toISOString(),
    environment: "Local Node.js/Express + disposable PostgreSQL database",
    testDatabase: "Disposable; dropped after execution",
    setupError,
    summary: {
      total: records.length,
      passed: records.filter((item) => item.status === "PASS").length,
      failed: records.filter((item) => item.status === "FAIL").length,
      blocked: records.filter((item) => item.status === "BLOCKED").length,
    },
    records,
  };
  const outputPath = path.join(__dirname, "dynamic_test_evidence.json");
  fs.writeFileSync(outputPath, `${JSON.stringify(output, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
  if (setupError || output.summary.failed || output.summary.blocked) {
    process.exitCode = 1;
  }
})();
