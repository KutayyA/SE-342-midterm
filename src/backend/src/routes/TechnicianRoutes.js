const express = require('express');
const { requireRole } = require('../middleware/requireRole');

function createTechnicianRouter(verifyJwt, technicianController) {
  const router = express.Router();

  router.use(verifyJwt, requireRole('TECHNICIAN'));

  router.get('/requests', technicianController.getAssignedRequests);
  router.post('/requests/:servId/quote', technicianController.createQuote);
  router.patch('/requests/:servId/repair-status', technicianController.updateRepairStatus);

  return router;
}

module.exports = { createTechnicianRouter };
