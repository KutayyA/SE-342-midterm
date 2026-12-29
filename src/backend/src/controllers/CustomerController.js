const customerService = require('../services/CustomerServices');

const ALLOWED_QUOTE_STATES = new Set(['ACCEPTED', 'REJECTED']);

const createServiceRequest = async (req, res, next) => {
  try {
    const {
      request_text,
      customer_name,
      customer_surname,
    } = req.body;

    if (!request_text || !request_text.trim()) {
      return res.status(400).json({ error: 'request_text is required' });
    }

    const mail = req.user?.email;
    if (!mail) {
      return res.status(401).json({ error: 'Customer email is missing from token' });
    }

    const created = await customerService.CreateServiceRequest(
      customer_name ?? req.user?.name ?? '',
      customer_surname ?? req.user?.surname ?? '',
      mail,
      request_text.trim()
    );

    // Handle raw pg result if CustomerServices returns `request` instead of `request.rows[0]`
    const record = created?.rows ? created.rows[0] : created;
    return res.status(201).json({ data: record ?? null });
  } catch (err) {
    return next(err);
  }
};

const viewServiceRequests = async (req, res, next) => {
  try {
    const mail = req.user?.email;
    if (!mail) {
      return res.status(400).json({ error: 'Customer email is required' });
    }

    const rows = await customerService.ViewServiceRequests(mail);
    return res.status(200).json({ data: rows });
  } catch (err) {
    return next(err);
  }
};

const viewServiceQuote = async (req, res, next) => {
  try {
    const servId = Number(req.params.servId);
    if (!Number.isInteger(servId) || servId <= 0) {
      return res.status(400).json({ error: 'Invalid service request id' });
    }

    const rows = await customerService.ViewServiceQuote(servId, req.user.email);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Quote not found for this request' });
    }
    return res.status(200).json({ data: rows });
  } catch (err) {
    return next(err);
  }
};

const decideServiceQuote = async (req, res, next) => {
  try {
    const quoteId = Number(req.params.quoteId);
    const { quote_state } = req.body;

    if (!Number.isInteger(quoteId) || quoteId <= 0) {
      return res.status(400).json({ error: 'Invalid quote id' });
    }
    if (!ALLOWED_QUOTE_STATES.has(quote_state)) {
      return res.status(400).json({
        error: 'quote_state must be ACCEPTED or REJECTED',
      });
    }

    const rows = await customerService.DecideServiceQuote(
      quote_state,
      quoteId,
      req.user.email
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Waiting quote not found for this customer' });
    }
    return res.status(200).json({ data: rows });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  createServiceRequest,
  viewServiceRequests,
  viewServiceQuote,
  decideServiceQuote,
};
