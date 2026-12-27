const { z } = require('zod');

const objectId = z.string()
  .regex(/^[a-f\d]{24}$/i, 'A valid MongoDB ID is required')
  .transform((value) => value.toLowerCase());

const locationListQuerySchema = z.object({
  province: z.string().trim().min(2).max(100).optional(),
  district: z.string().trim().min(2).max(100).optional(),
  monitored: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  beforeId: objectId.optional(),
}).strict();

const locationIdParamsSchema = z.object({
  locationId: objectId,
}).strict();

module.exports = {
  locationListQuerySchema,
  locationIdParamsSchema,
};
