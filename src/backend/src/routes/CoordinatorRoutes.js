const express = require('express');
const { requireRole } = require('../middleware/requireRole');

function createCoordinatorRouter(verifyJwt, coordinatorController) {
  const router = express.Router();

  router.use(verifyJwt, requireRole('COORDINATOR'));

  router.get('/technicians/available', coordinatorController.getAvailableTechnicians);
  router.get('/requests/pending', coordinatorController.getPendingRequests);
  router.post('/requests/:servId/assign', coordinatorController.assignTechnician);

  return router;
}

module.exports = { createCoordinatorRouter };
