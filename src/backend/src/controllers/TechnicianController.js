const REPAIR_STATUSES = new Set([
  'WAITING',
  'REJECTED',
  'IN_REPAIR',
  'FINISHED',
]);

function createTechnicianController(technicianService) {
  const getAssignedRequests = async (req, res, next) => {
    try {
      const techId = Number(req.user?.technicianId ?? req.params.techId);
      if (!Number.isInteger(techId) || techId <= 0) {
        return res.status(400).json({ error: 'Invalid technician id' });
      }

      const requests = await technicianService.getAssignedServiceRequests(techId);
      return res.status(200).json({ data: requests });
    } catch (err) {
      return next(err);
    }
  };

  const createQuote = async (req, res, next) => {
    try {
      const techId = Number(req.user?.technicianId);
      const servId = Number(req.params.servId);
      const quoteText = req.body?.quoteText ?? req.body?.quote_text;

      if (!Number.isInteger(techId) || techId <= 0) {
        return res.status(403).json({ error: 'Technician profile not found in token' });
      }
      if (!Number.isInteger(servId) || servId <= 0) {
        return res.status(400).json({ error: 'Invalid service request id' });
      }
      if (typeof quoteText !== 'string' || !quoteText.trim()) {
        return res.status(400).json({ error: 'quoteText is required' });
      }

      const result = await technicianService.createQuoteForRequest({
        techId,
        servId,
        quoteText,
      });
      return res.status(201).json({ data: result });
    } catch (err) {
      if (err.statusCode === 409) {
        return res.status(409).json({ error: err.message });
      }
      if (err.message.includes('not assigned')) {
        return res.status(403).json({ error: err.message });
      }
      if (err.message.includes('not found')) {
        return res.status(404).json({ error: err.message });
      }
      return next(err);
    }
  };

  const updateRepairStatus = async (req, res, next) => {
    try {
      const techId = Number(req.user?.technicianId);
      const servId = Number(req.params.servId);
      const status = req.body?.status ?? req.body?.rep_status;

      if (!Number.isInteger(techId) || techId <= 0) {
        return res.status(403).json({ error: 'Technician profile not found in token' });
      }
      if (!Number.isInteger(servId) || servId <= 0) {
        return res.status(400).json({ error: 'Invalid service request id' });
      }
      if (!REPAIR_STATUSES.has(status)) {
        return res.status(400).json({
          error: 'status must be one of WAITING, REJECTED, IN_REPAIR, FINISHED',
        });
      }

      const result = await technicianService.updateRepairStatus({
        techId,
        servId,
        status,
      });
      return res.status(200).json({ data: result });
    } catch (err) {
      if (err.code === '23514') {
        return res.status(400).json({ error: err.message });
      }
      if (err.message.includes('not assigned')) {
        return res.status(403).json({ error: err.message });
      }
      if (err.message.includes('not found')) {
        return res.status(404).json({ error: err.message });
      }
      return next(err);
    }
  };

  return {
    getAssignedRequests,
    createQuote,
    updateRepairStatus,
  };
}

module.exports = { createTechnicianController };
