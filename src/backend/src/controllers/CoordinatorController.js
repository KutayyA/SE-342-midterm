function createCoordinatorController(coordinatorService) {
  const getAvailableTechnicians = async (req, res, next) => {
    try {
      const rows = await coordinatorService.getAvailableTechnicians();
      return res.status(200).json({ data: rows });
    } catch (err) {
      return next(err);
    }
  };

  const getPendingRequests = async (req, res, next) => {
    try {
      const coId = req.user?.coordinatorId != null
        ? Number(req.user.coordinatorId)
        : null;

      const onlyUnassigned =
        req.query.onlyUnassigned === undefined
          ? true
          : req.query.onlyUnassigned === 'true';

      const rows = await coordinatorService.getPendingServiceRequests({
        coId,
        onlyUnassigned,
      });
      return res.status(200).json({ data: rows });
    } catch (err) {
      return next(err);
    }
  };

  const assignTechnician = async (req, res, next) => {
    try {
      const coId = Number(req.user?.coordinatorId);
      const servId = Number(req.params.servId);
      const techId = Number(req.body?.techId ?? req.body?.tech_id);
      if (!Number.isInteger(coId) || coId <= 0) {
        return res.status(403).json({ error: 'Coordinator profile not found in token' });
      }
      if (!Number.isInteger(servId) || servId <= 0) {
        return res.status(400).json({ error: 'Invalid service request id' });
      }
      if (!Number.isInteger(techId) || techId <= 0) {
        return res.status(400).json({ error: 'Valid techId is required' });
      }

      const result = await coordinatorService.assignTechnician({
        coId,
        servId,
        techId,
      });
      return res.status(200).json({ data: result });
    } catch (err) {
      if (err.statusCode === 403) {
        return res.status(403).json({ error: err.message });
      }
      if (err.statusCode === 409) {
        return res.status(409).json({ error: err.message });
      }
      if (err.message.includes('not found')) {
        return res.status(404).json({ error: err.message });
      }
      if (err.message.includes('already assigned')) {
        return res.status(409).json({ error: err.message });
      }
      return next(err);
    }
  };

  return {
    getAvailableTechnicians,
    getPendingRequests,
    assignTechnician,
  };
}

module.exports = { createCoordinatorController };
