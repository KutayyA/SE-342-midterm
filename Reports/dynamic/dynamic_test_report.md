# Dynamic Test Report — Repair Status Management

## Scope and execution setup

- **Module under test:** repair status management (Option 1), including persisted states, legal transitions, and rejection of illegal transitions.
- **Existing behavior covered:** email sign-in, customer request/quote operations, technician assignments/quotes, and coordinator assignment.
- **Environment:** local Node.js/Express backend and PostgreSQL, using a newly created disposable database with the project schema and isolated test fixtures. The configured project database is not used.
- **Execution date:** 2026-12-29 (started 11:59:32 UTC / 14:59:32 +03:00).
- **Expected results below were written before executing the test cases.**
- **Jira defect IDs:** `N/A` means no Jira defect was filed during this test run.

## Test cases and expected results

### DSM-01 — New repair receives the initial state

- **Requirement ID:** REQ-STATUS-01
- **Test type:** Normal, boundary, database
- **Preconditions:** Disposable database has `schema.sql` applied. No application request is required.
- **Test data:** Insert a repair with no explicit `rep_status`.
- **Steps:** Insert using `INSERT INTO REPAIR DEFAULT VALUES`; select the inserted row.
- **Expected result:** Insert succeeds and the persisted `rep_status` is exactly `WAITING`.
- **Actual result:** Default repair persisted with status `WAITING`.
- **Status:** PASS
- **Evidence:** `INSERT ... DEFAULT VALUES RETURNING rep_status -> WAITING` (see [dynamic_test_evidence.json](./dynamic_test_evidence.json)).
- **Jira defect ID:** N/A

### DSM-02 — Valid path from waiting through repair completion

- **Requirement ID:** REQ-STATUS-01
- **Test type:** Normal, integration, persistence
- **Preconditions:** A technician and an assigned service request exist; the request has a repair row in `WAITING`.
- **Test data:** `WAITING → IN_REPAIR → FINISHED`.
- **Steps:** PATCH the technician repair-status endpoint with `IN_REPAIR`; PATCH the same request with `FINISHED`; query the repair and technician rows.
- **Expected result:** Both PATCH requests return HTTP 200. The database retains `FINISHED`; the technician's active assignment is released after completion.
- **Actual result:** `WAITING → IN_REPAIR → FINISHED` succeeded; `FINISHED` persisted and the technician assignment was released.
- **Status:** PASS
- **Evidence:** PATCH `IN_REPAIR`=200; PATCH `FINISHED`=200; DB `rep_status=FINISHED`; DB technician `service_request=NULL` (see [dynamic_test_evidence.json](./dynamic_test_evidence.json)).
- **Jira defect ID:** N/A

### DSM-03 — Valid rejection branch from waiting

- **Requirement ID:** REQ-STATUS-01
- **Test type:** Normal, integration, alternate transition
- **Preconditions:** A second technician and assigned service request exist; the request has a repair row in `WAITING`.
- **Test data:** `WAITING → REJECTED`.
- **Steps:** PATCH the assigned request's repair-status endpoint with `REJECTED`; query repair and technician rows.
- **Expected result:** PATCH returns HTTP 200, persisted repair status is `REJECTED`, and the technician assignment is released.
- **Actual result:** `WAITING → REJECTED` succeeded; `REJECTED` persisted and the technician assignment was released.
- **Status:** PASS
- **Evidence:** PATCH `REJECTED`=200; DB `rep_status=REJECTED`; DB technician `service_request=NULL` (see [dynamic_test_evidence.json](./dynamic_test_evidence.json)).
- **Jira defect ID:** N/A

### DSM-04 — Reject a skipped transition and preserve the current state

- **Requirement ID:** REQ-STATUS-02
- **Test type:** Negative, integration, persistence
- **Preconditions:** Technician is assigned to a request with an existing repair in `WAITING`.
- **Test data:** Attempt `WAITING → FINISHED`.
- **Steps:** PATCH the technician repair-status endpoint with `FINISHED`; read the repair and technician rows afterward.
- **Expected result:** API returns HTTP 400; repair remains `WAITING`; technician remains assigned. No partial status or assignment change is persisted.
- **Actual result:** Skipped `WAITING → FINISHED` was rejected; persisted status and assignment were unchanged.
- **Status:** PASS
- **Evidence:** PATCH `FINISHED`=400 (`Invalid repair status transition: WAITING -> FINISHED`); DB `rep_status=WAITING`; technician `service_request=5` (see [dynamic_test_evidence.json](./dynamic_test_evidence.json)).
- **Jira defect ID:** N/A

### DSM-05 — Database trigger rejects a transition from a terminal state

- **Requirement ID:** REQ-STATUS-02
- **Test type:** Negative, database, regression
- **Preconditions:** A repair row exists in terminal state `FINISHED` or `REJECTED`.
- **Test data:** Attempt to change the terminal repair back to `WAITING` using direct SQL, bypassing the API.
- **Steps:** Execute the update inside a PL/pgSQL exception assertion; query the row afterward.
- **Expected result:** Database raises check-violation SQLSTATE `23514`; the stored terminal status is unchanged.
- **Actual result:** Direct SQL attempt to change `FINISHED → WAITING` raised SQLSTATE `23514`; stored status remained `FINISHED`.
- **Status:** PASS
- **Evidence:** PL/pgSQL assertion expecting a check violation exited 0; follow-up query returned `FINISHED` (see [dynamic_test_evidence.json](./dynamic_test_evidence.json)).
- **Jira defect ID:** N/A

### DSM-06 — Reject an unknown status value

- **Requirement ID:** REQ-STATUS-02
- **Test type:** Negative, invalid input
- **Preconditions:** A technician is assigned to a request; request has no repair row.
- **Test data:** Status string `BROKEN`.
- **Steps:** PATCH the technician repair-status endpoint with `BROKEN`; query `SERVICE_REQUEST.rep_id`.
- **Expected result:** API returns HTTP 400 with a status-validation error; no repair is created or linked.
- **Actual result:** Unknown status `BROKEN` returned HTTP 400 and no repair record was linked.
- **Status:** PASS
- **Evidence:** PATCH `BROKEN`=400 (status validation error); DB `SERVICE_REQUEST.rep_id=NULL` (see [dynamic_test_evidence.json](./dynamic_test_evidence.json)).
- **Jira defect ID:** N/A

### EX-01 — Email login for each role and unknown-email rejection

- **Requirement ID:** REQ-AUTH-01
- **Test type:** Normal, negative, boundary, integration, regression
- **Preconditions:** Disposable database has one customer, one technician, one coordinator, and one unregistered email.
- **Test data:** Each registered email; customer email with surrounding spaces and uppercase letters; an unregistered email.
- **Steps:** POST `/api/auth/login` for each registered email; POST with the normalized customer email variant; POST with the unregistered address.
- **Expected result:** Each registered account returns HTTP 200 with a JWT and its correct role/profile ID; case/space variation resolves to the same customer; an unknown email returns HTTP 404 without a token.
- **Actual result:** Registered customer, technician, and coordinator emails returned tokens with the correct role and profile ID; uppercase/space-padded customer email succeeded; unknown email returned HTTP 404.
- **Status:** PASS
- **Evidence:** Login results: CUSTOMER=200/profile ID 1, TECHNICIAN=200/profile ID 1, COORDINATOR=200/profile ID 1, unknown email=404 (see [dynamic_test_evidence.json](./dynamic_test_evidence.json)).
- **Jira defect ID:** N/A

### EX-02 — Customer request list and quote decision ownership

- **Requirement ID:** REQ-CUSTOMER-01
- **Test type:** Normal, negative, integration, regression
- **Preconditions:** Two customers each own a request with a `WAITING` quote; customer A has a valid login token.
- **Test data:** Customer A accepts their own quote, then attempts to decide customer B's quote.
- **Steps:** GET `/api/customer/requests`; PATCH customer A's quote to `ACCEPTED`; PATCH customer B's quote to `REJECTED` using customer A's token.
- **Expected result:** Customer A's list contains only their request and its quote. Own quote decision returns HTTP 200 and persists `ACCEPTED`; another customer's quote decision returns HTTP 404 and leaves the foreign quote unchanged.
- **Actual result:** Customer saw only their own requests; own quote changed to `ACCEPTED`; another customer's quote decision returned HTTP 404 and the foreign quote remained `WAITING`.
- **Status:** PASS
- **Evidence:** Customer request list=200, IDs `7,6,5,4,3,1`; own quote PATCH=200/`ACCEPTED`; foreign quote PATCH=404; foreign DB quote=`WAITING` (see [dynamic_test_evidence.json](./dynamic_test_evidence.json)).
- **Jira defect ID:** N/A

### EX-03 — Technician can quote an assigned request only once

- **Requirement ID:** REQ-TECHNICIAN-01
- **Test type:** Normal, negative, boundary, integration, regression
- **Preconditions:** Technician has one assigned request without a quote.
- **Test data:** Valid quote text; whitespace-only quote; a second quote after the first was saved.
- **Steps:** POST whitespace-only quote; POST a valid quote; POST another quote for the same request; GET technician assignments and customer requests.
- **Expected result:** Whitespace-only quote returns HTTP 400 and creates nothing. First valid quote returns HTTP 201 and is visible in both role views. Duplicate quote returns HTTP 409 and does not create a second quote.
- **Actual result:** Whitespace quote was rejected; valid trimmed quote was saved; duplicate quote returned HTTP 409; saved quote appeared in both technician and customer views.
- **Status:** PASS
- **Evidence:** Whitespace POST=400; valid POST=201; duplicate POST=409; customer and technician views returned `Replace the valve; total $125` (see [dynamic_test_evidence.json](./dynamic_test_evidence.json)).
- **Jira defect ID:** N/A

### EX-04 — Coordinator assigns only available technicians

- **Requirement ID:** REQ-COORDINATOR-01
- **Test type:** Normal, negative, integration, regression
- **Preconditions:** Coordinator has two pending requests; two technicians exist, one already assigned and one unassigned.
- **Test data:** Available-technician list; attempt to assign busy technician; assign available technician.
- **Steps:** GET `/api/coordinator/technicians/available`; attempt to assign the busy technician; assign the unassigned technician to a pending request; reload both lists.
- **Expected result:** Available list excludes the busy technician. Busy-tech assignment returns HTTP 409 without changing assignments. Valid assignment returns HTTP 200; assigned request leaves pending list and technician leaves available list.
- **Actual result:** Busy technician was rejected; available technician was assigned; assigned request and technician disappeared from their respective pending/available lists.
- **Status:** PASS
- **Evidence:** Available before=`[5]`; busy assignment=409; valid assignment=200; available after=0; request 7 pending=false (see [dynamic_test_evidence.json](./dynamic_test_evidence.json)).
- **Jira defect ID:** N/A

### EX-05 — Reject invalid and out-of-range request identifiers

- **Requirement ID:** REQ-STATUS-02
- **Test type:** Negative, boundary, invalid input
- **Preconditions:** Technician is authenticated and has one assigned request.
- **Test data:** Request IDs `0` and `-1`.
- **Steps:** PATCH each identifier with an otherwise valid status `IN_REPAIR`.
- **Expected result:** Both requests return HTTP 400 before modifying database rows.
- **Actual result:** Boundary request IDs `0` and `-1` both returned HTTP 400; the valid request's status remained `WAITING`.
- **Status:** PASS
- **Evidence:** PATCH ID 0=400; PATCH ID -1=400; DB `rep_status=WAITING` (see [dynamic_test_evidence.json](./dynamic_test_evidence.json)).
- **Jira defect ID:** N/A

## Execution summary

- **Executed:** 12
- **PASS:** 12
- **FAIL:** 0
- **BLOCKED:** 0
- **Defects filed:** 0 (all Jira defect IDs are `N/A`).
- **Evidence output:** [dynamic_test_evidence.json](./dynamic_test_evidence.json)
- **Reusable runner:** [run_dynamic_tests.js](./run_dynamic_tests.js)
- **Reproduction:** From `src/backend`, run `node ..\\..\\Reports\\dynamic\\run_dynamic_tests.js`. The runner creates a uniquely named disposable PostgreSQL database, starts a local backend on an available port, executes the scenarios, writes the JSON evidence file, and drops the test database.
