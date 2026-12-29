-- Showcase accounts for the Fieldwork role-based demo.
-- Safe to run more than once: accounts are matched by email.
BEGIN;

INSERT INTO COORDINATOR(co_name, co_surname, co_mail)
SELECT 'Mehmet', 'Inanc', 'mehmetinanc@gmail.com'
WHERE NOT EXISTS (
    SELECT 1 FROM COORDINATOR WHERE LOWER(co_mail) = LOWER('mehmetinanc@gmail.com')
);

INSERT INTO CUSTOMER(cu_name, cu_surname, cu_mail)
SELECT 'Kutay', 'Atlas', 'kutayyatlass@gmail.com'
WHERE NOT EXISTS (
    SELECT 1 FROM CUSTOMER WHERE LOWER(cu_mail) = LOWER('kutayyatlass@gmail.com')
);

INSERT INTO CUSTOMER(cu_name, cu_surname, cu_mail)
SELECT 'Ali', 'Mehmet', 'alimehmet@gmail.com'
WHERE NOT EXISTS (
    SELECT 1 FROM CUSTOMER WHERE LOWER(cu_mail) = LOWER('alimehmet@gmail.com')
);

INSERT INTO TECHNICIAN(tech_mail, tech_name, tech_surname)
SELECT 'keremunal@gmail.com', 'Kerem', 'Unal'
WHERE NOT EXISTS (
    SELECT 1 FROM TECHNICIAN WHERE LOWER(tech_mail) = LOWER('keremunal@gmail.com')
);

INSERT INTO TECHNICIAN(tech_mail, tech_name, tech_surname)
SELECT 'gokberkaydin@gmail.com', 'Gokberk', 'Aydin'
WHERE NOT EXISTS (
    SELECT 1 FROM TECHNICIAN WHERE LOWER(tech_mail) = LOWER('gokberkaydin@gmail.com')
);

INSERT INTO COORDINATOR(co_name, co_surname, co_mail)
SELECT 'Casey', 'Coordinator', 'showcase.coordinator@example.com'
WHERE NOT EXISTS (
    SELECT 1 FROM COORDINATOR
    WHERE LOWER(co_mail) = LOWER('showcase.coordinator@example.com')
);

INSERT INTO CUSTOMER(cu_name, cu_surname, cu_mail)
SELECT 'Taylor', 'Customer', 'showcase.customer@example.com'
WHERE NOT EXISTS (
    SELECT 1 FROM CUSTOMER
    WHERE LOWER(cu_mail) = LOWER('showcase.customer@example.com')
);

INSERT INTO CUSTOMER(cu_name, cu_surname, cu_mail)
SELECT 'Jordan', 'Customer', 'showcase.customer2@example.com'
WHERE NOT EXISTS (
    SELECT 1 FROM CUSTOMER
    WHERE LOWER(cu_mail) = LOWER('showcase.customer2@example.com')
);

INSERT INTO TECHNICIAN(tech_mail, tech_name, tech_surname)
SELECT 'showcase.tech1@example.com', 'Morgan', 'Repair'
WHERE NOT EXISTS (
    SELECT 1 FROM TECHNICIAN
    WHERE LOWER(tech_mail) = LOWER('showcase.tech1@example.com')
);

INSERT INTO TECHNICIAN(tech_mail, tech_name, tech_surname)
SELECT 'showcase.tech2@example.com', 'Riley', 'Repair'
WHERE NOT EXISTS (
    SELECT 1 FROM TECHNICIAN
    WHERE LOWER(tech_mail) = LOWER('showcase.tech2@example.com')
);

INSERT INTO TECHNICIAN(tech_mail, tech_name, tech_surname)
SELECT 'showcase.tech3@example.com', 'Avery', 'Repair'
WHERE NOT EXISTS (
    SELECT 1 FROM TECHNICIAN
    WHERE LOWER(tech_mail) = LOWER('showcase.tech3@example.com')
);

INSERT INTO TECHNICIAN(tech_mail, tech_name, tech_surname)
SELECT 'showcase.tech4@example.com', 'Quinn', 'Repair'
WHERE NOT EXISTS (
    SELECT 1 FROM TECHNICIAN
    WHERE LOWER(tech_mail) = LOWER('showcase.tech42@example.com')
);

COMMIT;

-- Login with any of these emails (the demo currently has no password):
-- Coordinator: showcase.coordinator@example.com
-- Customers:   showcase.customer@example.com, showcase.customer2@example.com
-- Technicians: showcase.tech1@example.com, showcase.tech2@example.com,
--              showcase.tech3@example.com, showcase.tech4@example.com
