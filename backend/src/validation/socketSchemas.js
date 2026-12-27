const { z } = require('zod');

const locationSubscriptionSchema = z.object({
  locationId: z.string().regex(/^[a-f\d]{24}$/i, 'A valid location ID is required'),
}).strict();

module.exports = {
  locationSubscriptionSchema,
};
