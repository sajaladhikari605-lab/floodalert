const { z } = require('zod');

const objectId = z.string()
  .regex(/^[a-f\d]{24}$/i, 'A valid MongoDB ID is required')
  .transform((value) => value.toLowerCase());

const pushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(2048).refine(
    (endpoint) => endpoint.startsWith('https://'),
    { message: 'Push endpoint must use HTTPS' }
  ),
  keys: z.object({
    p256dh: z.string().min(20).max(200),
    auth: z.string().min(10).max(100),
  }).strict(),
}).strict();

const updateNotificationSubscriptionSchema = z.object({
  emailEnabled: z.boolean().optional(),
  pushSubscription: z.union([pushSubscriptionSchema, z.null()]).optional(),
}).strict().superRefine((input, context) => {
  if (!Object.keys(input).length) {
    context.addIssue({
      code: 'custom',
      path: [],
      message: 'Provide an email preference or push subscription update',
    });
  }
});

const locationIdParamsSchema = z.object({
  locationId: objectId,
}).strict();

module.exports = {
  updateNotificationSubscriptionSchema,
  locationIdParamsSchema,
};
