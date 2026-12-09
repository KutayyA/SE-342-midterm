--create dummy entities--
INSERT INTO COORDINATOR(co_name, co_surname, co_mail) VALUES('Mehmet', 'İnanç', 'mehmetinanc@gmail.com');
INSERT INTO CUSTOMER(cu_name, cu_surname, cu_mail) VALUES('Kutay', 'Atlas', 'kutayyatlass@gmail.com');
INSERT INTO CUSTOMER(cu_name, cu_surname, cu_mail) VALUES('Ali', 'Mehmet', 'alimehmet@gmail.com');
INSERT INTO TECHNICIAN(tech_mail, tech_name, tech_surname) VALUES('Kerem', 'Ünal', 'keremunal@gmail.com');
INSERT INTO TECHNICIAN(tech_mail, tech_name, tech_surname) VALUES('Gökberk', 'Aydın', 'gokberkaydin@gmail.com');



--technician edits the quote
--UPDATE SERVICE_QUOTE SET q_text = 'sure bro its 50$' WHERE q_id = 1;

--customer accepts the quote
--UPDATE SERVICE_QUOTE SET q_state = 'ACCEPTED' WHERE q_id = 1;

--repair gets updated
--UPDATE REPAIR SET rep_status = 'IN_REPAIR';
--UPDATE REPAIR SET rep_status = 'FINISHED';

--technician is available again
--UPDATE TECHNICIAN SET service_request = NULL, quote_request = NULL WHERE tech_id = 1;