function createCoordinatorService(pool) {
  async function getAvailableTechnicians() {
    const { rows } = await pool.query(`
      SELECT tech_id, tech_name, tech_surname, tech_mail
      FROM TECHNICIAN
      WHERE service_request IS NULL
      ORDER BY tech_name ASC, tech_surname ASC, tech_id ASC
    `);
    return rows;
  }

  /**
   * View pending service requests (unassigned or waiting repair),
   * optionally scoped to a coordinator's own requests plus unclaimed ones.
   */
  async function getPendingServiceRequests({
    coId = null,
    onlyUnassigned = true,
  } = {}) {
    const conditions = [
      `(r.rep_status IS NULL OR r.rep_status = 'WAITING')`,
    ];
    const params = [];

    if (onlyUnassigned) {
      conditions.push(`t.tech_id IS NULL`);
    }

    if (coId != null) {
      params.push(coId);
      conditions.push(`(sr.co_id = $${params.length} OR sr.co_id IS NULL)`);
    }

    const sql = `
      SELECT
        sr.serv_id,
        sr.request_text,
        sr.co_id,
        co.co_name,
        co.co_surname,
        co.co_mail,
        sr.cu_id,
        cu.cu_name,
        cu.cu_surname,
        cu.cu_mail,
        sq.q_id,
        sq.q_text,
        sq.q_state,
        r.rep_id,
        r.rep_status,
        t.tech_id,
        t.tech_name,
        t.tech_surname,
        t.tech_mail
      FROM SERVICE_REQUEST sr
      LEFT JOIN COORDINATOR co ON co.co_id = sr.co_id
      LEFT JOIN CUSTOMER cu ON cu.cu_id = sr.cu_id
      LEFT JOIN SERVICE_QUOTE sq ON sq.q_id = sr.q_id
      LEFT JOIN REPAIR r ON r.rep_id = sr.rep_id
      LEFT JOIN TECHNICIAN t ON t.service_request = sr.serv_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY sr.serv_id ASC
    `;

    const { rows } = await pool.query(sql, params);
    return rows;
  }

  /**
   * Assign a technician to a service request and claim/link the request
   * to the coordinator inside a transaction.
   */
  async function assignTechnician({ coId, servId, techId }) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const coRes = await client.query(
        `SELECT co_id FROM COORDINATOR WHERE co_id = $1`,
        [coId]
      );
      if (coRes.rowCount === 0) {
        throw new Error('Coordinator not found');
      }

      const reqRes = await client.query(
        `
        SELECT serv_id, co_id
        FROM SERVICE_REQUEST
        WHERE serv_id = $1
        FOR UPDATE
        `,
        [servId]
      );
      if (reqRes.rowCount === 0) {
        throw new Error('Service request not found');
      }
      if (reqRes.rows[0].co_id != null && reqRes.rows[0].co_id !== coId) {
        const error = new Error('Service request belongs to another coordinator');
        error.statusCode = 403;
        throw error;
      }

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

      const currentTechReq = techRes.rows[0].service_request;
      if (currentTechReq != null) {
        const error = new Error(
          `Technician ${techId} already has an assigned service request`
        );
        error.statusCode = 409;
        throw error;
      }

      const existingHolderRes = await client.query(
        `
        SELECT tech_id
        FROM TECHNICIAN
        WHERE service_request = $1 AND tech_id <> $2
        FOR UPDATE
        `,
        [servId, techId]
      );
      if (existingHolderRes.rowCount > 0) {
        const error = new Error(
          `Service request ${servId} is already assigned to another technician`
        );
        error.statusCode = 409;
        throw error;
      }

      // Assign technician to the service request
      const updatedTechRes = await client.query(
        `
        UPDATE TECHNICIAN
        SET service_request = $1
        WHERE tech_id = $2
        RETURNING tech_id, tech_name, tech_surname, tech_mail, service_request, quote_request
        `,
        [servId, techId]
      );

      // Link coordinator to the service request (and keep co_id if already set by this coordinator)
      const updatedReqRes = await client.query(
        `
        UPDATE SERVICE_REQUEST
        SET co_id = COALESCE(co_id, $1)
        WHERE serv_id = $2
        RETURNING serv_id, co_id, cu_id, q_id, rep_id
        `,
        [coId, servId]
      );

      await client.query('COMMIT');
      return {
        service_request: updatedReqRes.rows[0],
        technician: updatedTechRes.rows[0],
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  return {
    getAvailableTechnicians,
    getPendingServiceRequests,
    assignTechnician,
  };
}

module.exports = { createCoordinatorService };
