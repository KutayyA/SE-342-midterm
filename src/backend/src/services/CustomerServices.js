const pool = require("../db");


const CreateServiceRequest = async (customer_name, customer_surname, customer_mail, request_text) => {
    const check_if_exists = await pool.query("SELECT * FROM CUSTOMER WHERE cu_mail = $1",
        [customer_mail]);
    let customerRow;
    if (check_if_exists.rowCount === 0) {
        const customer = await pool.query(
            "INSERT INTO CUSTOMER(cu_name, cu_surname, cu_mail) VALUES($1, $2, $3) RETURNING cu_id",
            [customer_name, customer_surname, customer_mail]
        );
        customerRow = customer.rows[0];
    } else {
        customerRow = check_if_exists.rows[0];
    }

    const request = await pool.query(
        "INSERT INTO SERVICE_REQUEST(request_text, cu_id) VALUES($1, $2) RETURNING *",
        [request_text, customerRow.cu_id]
    );
    return request.rows[0];
}

const ViewServiceRequests = async (customer_mail) =>{
    const requests = await pool.query(
        `SELECT sr.*, sq.q_text, sq.q_state, r.rep_status
         FROM SERVICE_REQUEST sr
         JOIN CUSTOMER c ON sr.cu_id = c.cu_id
         LEFT JOIN SERVICE_QUOTE sq ON sq.q_id = sr.q_id
         LEFT JOIN REPAIR r ON r.rep_id = sr.rep_id
         WHERE LOWER(c.cu_mail) = LOWER($1)
         ORDER BY sr.serv_id DESC`,
        [customer_mail]);
    return requests.rows;
}

const ViewServiceQuote = async (service_request_id, customer_mail) => {
    const quote = await pool.query(
        `SELECT sq.*
         FROM SERVICE_QUOTE sq
         JOIN SERVICE_REQUEST sr ON sq.q_id = sr.q_id
         JOIN CUSTOMER c ON c.cu_id = sr.cu_id
         WHERE sr.serv_id = $1 AND LOWER(c.cu_mail) = LOWER($2)`,
        [service_request_id, customer_mail]);
    return quote.rows;
}

const DecideServiceQuote = async (quote_state, service_quote_id, customer_mail) => {
    const quote = await pool.query(
        `UPDATE SERVICE_QUOTE sq
         SET q_state = $1::quote_state
         FROM SERVICE_REQUEST sr
         JOIN CUSTOMER c ON c.cu_id = sr.cu_id
         WHERE sr.q_id = sq.q_id
           AND sq.q_id = $2
           AND sq.q_state = 'WAITING'
           AND LOWER(c.cu_mail) = LOWER($3)
         RETURNING sq.*`,
        [quote_state, service_quote_id, customer_mail]
    );
    return quote.rows;
}

module.exports = {
    CreateServiceRequest,
    ViewServiceQuote,
    ViewServiceRequests,
    DecideServiceQuote
}