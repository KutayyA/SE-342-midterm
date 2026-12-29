const express = require('express');
const customerController = require('../controllers/CustomerController');
const { requireRole } = require('../middleware/requireRole');

function createCustomerRouter(verifyJwt) {
  const router = express.Router();

  router.use(verifyJwt, requireRole('CUSTOMER'));

  router.post('/requests', customerController.createServiceRequest);
  router.get('/requests', customerController.viewServiceRequests);
  router.get('/requests/:servId/quote', customerController.viewServiceQuote);
  router.patch('/quotes/:quoteId', customerController.decideServiceQuote);

  return router;
}

module.exports = { createCustomerRouter };
