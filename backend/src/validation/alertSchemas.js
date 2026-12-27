const { z } = require('zod');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'A valid MongoDB ID is required');

const alertIdParamsSchema = z.object({
  alertId: objectId,
}).strict();

const locationIdParamsSchema = z.object({
  locationId: objectId,
}).strict();

const createAlertQuerySchema = ({ includeStatus }) => {
  const shape = {
    locationId: objectId.optional(),
    updatedSince: z.string().datetime({ offset: true }).transform((value) => new Date(value)).optional(),
    afterId: objectId.optional(),
    beforeUpdatedAt: z.string().datetime({ offset: true }).transform((value) => new Date(value)).optional(),
    beforeId: objectId.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  };
  if (includeStatus) {
    shape.status = z.enum(['active', 'resolved', 'expired']).optional();
  }

  return z.object(shape).strict().superRefine((query, context) => {
    if (Boolean(query.afterId) !== Boolean(query.updatedSince)) {
      context.addIssue({
        code: 'custom',
        path: ['afterId'],
        message: 'afterId and updatedSince must be provided together',
      });
    }
    if (Boolean(query.beforeId) !== Boolean(query.beforeUpdatedAt)) {
      context.addIssue({
        code: 'custom',
        path: ['beforeId'],
        message: 'beforeId and beforeUpdatedAt must be provided together',
      });
    }
    if (query.updatedSince && query.beforeUpdatedAt) {
      context.addIssue({
        code: 'custom',
        path: ['updatedSince'],
        message: 'Forward and backward cursors cannot be used together',
      });
    }
  });
};

const alertQuerySchema = createAlertQuerySchema({ includeStatus: true });
const activeAlertQuerySchema = createAlertQuerySchema({ includeStatus: false });

module.exports = {
  alertIdParamsSchema,
  locationIdParamsSchema,
  alertQuerySchema,
  activeAlertQuerySchema,
};
