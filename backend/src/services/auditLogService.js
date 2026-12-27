const AuditLog = require('../models/auditLogModel');

const recordAdminAction = (entry) => AuditLog.create(entry);

module.exports = { recordAdminAction };
