# SE Midterm-Final Project

## Team Members
Kutay Atlas

## Link to jira and github
-- https://kuatya-jiraproject.atlassian.net/jira/software/projects/SM/boards/3/timeline
-- https://github.com/KutayyA/SE-342-midterm 

## Database Engine
-- postgresql

## Order in which queries should run
1- create_database.sql
2- schema.sql
3- seed.sql
4- views.sql
5- request_query.sql
6- view_quotes.sql

`database/seed.sql` creates repeatable showcase accounts only; it does not
create service requests, quotes, repairs, or assignments. Run it after
`schema.sql` to add missing accounts without deleting or resetting existing
data. Create workflow records through the app during the showcase.

For an existing database created before repair-status transitions were added,
run `database/repair_status_transitions.sql` once after `schema.sql`'s enum and
repair table have been created. Fresh databases receive the same setup from
`schema.sql`.

For databases seeded with the earlier technician rows, run
`database/fix_technician_seed_emails.sql` once so the sample technicians can
sign in with their email addresses. Fresh databases receive the corrected rows
from `seed.sql`.

Repair status transitions are stored in `REPAIR_STATUS_TRANSITION`:
`WAITING` can move to `IN_REPAIR` or `REJECTED`, and `IN_REPAIR` can move to
`FINISHED`. New repairs must start in `WAITING`; the database rejects all
other transitions, including updates from terminal states.
When a technician marks a repair `FINISHED` or `REJECTED`, their active
assignment is released so a coordinator can assign them another pending
request.

## Frontend

Start the backend with `npm run dev` from `src/backend`, then open
`http://localhost:3000`. The backend serves the UI from `src/frontend`.
Sign in using the email address on a customer, technician, or coordinator
record. Customers can review requests and decide waiting quotes; technicians
can review their assignment and submit a quote; coordinators can assign
pending requests to technicians without an existing assignment.

Sign-in currently identifies accounts by email alone, as requested for this
project workflow. Add password or another verified identity factor before
using this authentication approach outside a trusted demo environment.

Showcase login emails (there is no password prompt):

- Coordinator: `showcase.coordinator@example.com`
- Customers: `showcase.customer@example.com`, `showcase.customer2@example.com`
- Technicians: `showcase.tech1@example.com`, `showcase.tech2@example.com`,
  `showcase.tech3@example.com`, `showcase.tech4@example.com`

The seed script adds accounts only. Create requests, quotes, assignments, and
repair-status examples through the app during the video walkthrough.

--how to run: psql -h localhost -p <port_number> -U <user> -d tech_database -f <path/to/sql/file>

## Required Files
All the required files are under the Reports folder

## Needed Packages
- cors 2.8.6
- dotenv 18.0.10
- ejs 7.0.2
- express 5.3.0
- jsonwebtoken 9.0.3
- multer 2.5.0
- nodemon 1.19.4
- pg 8.23.1

## How to Run
change your directory to src/backend and run
```
npm run dev
```
opening any browser and going to localhost:3000 starts the app
on your local machine. Assuming that the postgres server with the schema was initialized.