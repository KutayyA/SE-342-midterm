CREATE VIEW technician_view AS
SELECT t.tech_id AS tech_id, t.tech_name AS tech_name, t.tech_surname AS tech_surname, t.tech_mail AS tech_mail,
sr.serv_id AS service_request, qr.q_id AS quote_request FROM TECHNICIAN t LEFT JOIN SERVICE_REQUEST sr ON t.service_request = sr.serv_id
LEFT JOIN SERVICE_QUOTE qr ON t.quote_request = qr.q_id;

CREATE VIEW waiting_requests AS
SELECT * FROM SERVICE_QUOTE WHERE q_state = 'WAITING';