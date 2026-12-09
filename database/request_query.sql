--create a request, repair and its quote--
INSERT INTO SERVICE_QUOTE(q_text) VALUES('');
INSERT INTO REPAIR DEFAULT VALUES;
INSERT INTO SERVICE_REQUEST(request_text, cu_id, co_id, q_id, rep_id) VALUES('fix my stuff!', 1, 1, 1, 1);

--create a request, repair and its quote--
INSERT INTO SERVICE_QUOTE(q_text) VALUES('');
INSERT INTO REPAIR DEFAULT VALUES;
INSERT INTO SERVICE_REQUEST(request_text, cu_id, co_id, q_id, rep_id) VALUES('fix my stuff!', 2, 1, 2, 2);

--coordinator assigns it to technician
UPDATE TECHNICIAN SET service_request = 1, quote_request = 1 WHERE tech_id = 1;
UPDATE TECHNICIAN SET service_request = 2, quote_request = 2 WHERE tech_id = 2;


--see assigned table
SELECT * FROM technician_view;