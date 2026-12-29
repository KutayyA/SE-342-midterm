const REPAIR_STATUSES = new Set([
  'WAITING',
  'REJECTED',
  'IN_REPAIR',
  'FINISHED',
]);

function createTechnicianService(pool) {
  /**
   * View the service request(s) assigned to a technician,
   * including linked customer, quote, and repair details.
   */
  async function getAssignedServiceRequests(techId) {
    const sql = `
      SELECT
        t.tech_id,
        t.tech_mail,
        t.quote_request AS technician_quote_id,
        sr.serv_id,
        sr.request_text,
        sr.co_id,
        sr.cu_id,
        c.cu_name,
        c.cu_surname,
        c.cu_mail,
        sq.q_id,
        sq.q_text,
        sq.q_state,
        r.rep_id,
        r.rep_status
      FROM TECHNICIAN t
      JOIN SERVICE_REQUEST sr ON sr.serv_id = t.service_request
      LEFT JOIN CUSTOMER c ON c.cu_id = sr.cu_id
      LEFT JOIN SERVICE_QUOTE sq ON sq.q_id = sr.q_id
      LEFT JOIN REPAIR r ON r.rep_id = sr.rep_id
      WHERE t.tech_id = $1
    `;

    const { rows } = await pool.query(sql, [techId]);
    return rows;
  }

  /**
   * Create a quote for a service request assigned to this technician,
   * attach it to SERVICE_REQUEST.q_id, and update TECHNICIAN.quote_request.
   */
  async function createQuoteForRequest({ techId, servId, quoteText }) {
    if (!quoteText || !quoteText.trim()) {
      throw new Error('quoteText is required');
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Verify assignment and lock the technician row
      const techRes = await client.query(
        `
        SELECT tech_id, service_request
        FROM TECHNICIAN
        WHERE tech_id = $1
        FOR UPDATE
        `,
        [techId]
      );

      if (techRes.rowCount === 0) {
        throw new Error('Technician not found');
      }
      if (techRes.rows[0].service_request !== servId) {
        throw new Error('Service request is not assigned to this technician');
      }

      // Lock the service request row
      const reqRes = await client.query(
        `
        SELECT serv_id, q_id
        FROM SERVICE_REQUEST
        WHERE serv_id = $1
        FOR UPDATE
        `,
        [servId]
      );

      if (reqRes.rowCount === 0) {
        throw new Error('Service request not found');
      }
      if (reqRes.rows[0].q_id != null) {
        const error = new Error('A quote has already been submitted for this request');
        error.statusCode = 409;
        throw error;
      }

      // Insert new quote (q_state defaults to 'WAITING')
      const quoteRes = await client.query(
        `
        INSERT INTO SERVICE_QUOTE (q_text)
        VALUES ($1)
        RETURNING q_id, q_text, q_state
        `,
        [quoteText.trim()]
      );
      const quote = quoteRes.rows[0];

      // Link quote to the service request
      await client.query(
        `
        UPDATE SERVICE_REQUEST
        SET q_id = $1
        WHERE serv_id = $2
        `,
        [quote.q_id, servId]
      );

      // Keep TECHNICIAN.quote_request in sync with the schema column
      await client.query(
        `
        UPDATE TECHNICIAN
        SET quote_request = $1
        WHERE tech_id = $2
        `,
        [quote.q_id, techId]
      );

      await client.query('COMMIT');
      return { serv_id: servId, quote };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Update the repair_status for a service request assigned to this technician.
   * Creates the REPAIR row if the service request does not have one yet.
   */
  async function updateRepairStatus({ techId, servId, status }) {
    if (!REPAIR_STATUSES.has(status)) {
      throw new Error(`Invalid repair_status: ${status}`);
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const assignmentRes = await client.query(
        `
        SELECT sr.serv_id, sr.rep_id
        FROM TECHNICIAN t
        JOIN SERVICE_REQUEST sr ON sr.serv_id = t.service_request
        WHERE t.tech_id = $1 AND sr.serv_id = $2
        FOR UPDATE OF sr
        `,
        [techId, servId]
      );

      if (assignmentRes.rowCount === 0) {
        throw new Error('Service request is not assigned to this technician');
      }

      let { rep_id: repId } = assignmentRes.rows[0];
      let repair;

      if (repId == null) {
        const insertRes = await client.query(
          `
          INSERT INTO REPAIR (rep_status)
          VALUES ($1::repair_status)
          RETURNING rep_id, rep_status
          `,
          [status]
        );
        repair = insertRes.rows[0];
        repId = repair.rep_id;

        await client.query(
          `
          UPDATE SERVICE_REQUEST
          SET rep_id = $1
          WHERE serv_id = $2
          `,
          [repId, servId]
        );
      } else {
        const updateRes = await client.query(
          `
          UPDATE REPAIR
          SET rep_status = $1::repair_status
          WHERE rep_id = $2
          RETURNING rep_id, rep_status
          `,
          [status, repId]
        );
        repair = updateRes.rows[0];
      }

      if (status === 'FINISHED' || status === 'REJECTED') {
        await client.query(
          `
          UPDATE TECHNICIAN
          SET service_request = NULL
          WHERE tech_id = $1 AND service_request = $2
          `,
          [techId, servId]
        );
      }

      await client.query('COMMIT');
      return { serv_id: servId, repair };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  return {
    getAssignedServiceRequests,
    createQuoteForRequest,
    updateRepairStatus,
  };
}

module.exports = { createTechnicianService };
