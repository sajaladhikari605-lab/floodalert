const { z } = require('zod');

const objectId = z.string()
  .regex(/^[a-f\d]{24}$/i, 'A valid MongoDB ID is required')
  .transform((value) => value.toLowerCase());

const locationFields = {
  locationName: z.string().trim().min(2).max(120),
  district: z.string().trim().min(2).max(100),
  province: z.string().trim().min(2).max(100),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  riverName: z.string().trim().min(2).max(120),
  warningThreshold: z.number().finite().optional(),
  dangerThreshold: z.number().finite().optional(),
  waterLevelUnit: z.enum(['m', 'cm', 'ft']),
  rainfallWarningThreshold: z.number().finite().min(0).optional(),
  rainfallDangerThreshold: z.number().finite().min(0).optional(),
  rainfallThresholdUnit: z.enum(['mm', 'in']).optional(),
  rainfallThresholdPeriodMinutes: z.number().int().min(1).max(10080).optional(),
  monitored: z.boolean(),
};

const createLocationSchema = z.object({
  ...locationFields,
  waterLevelUnit: locationFields.waterLevelUnit.default('m'),
  monitored: locationFields.monitored.default(false),
}).strict().superRefine((location, context) => {
  validateLocationThresholds(location, context);
});

const updateLocationSchema = z.object({
  ...Object.fromEntries(
    Object.entries(locationFields).map(([key, schema]) => [key, schema.optional()])
  ),
}).strict().superRefine((location, context) => {
  if (Object.keys(location).length === 0) {
    context.addIssue({
      code: 'custom',
      path: [],
      message: 'At least one location field is required',
    });
  }
  if (
    location.warningThreshold !== undefined
    && location.dangerThreshold !== undefined
    && location.warningThreshold >= location.dangerThreshold
  ) {
    context.addIssue({
      code: 'custom',
      path: ['warningThreshold'],
      message: 'Warning threshold must be lower than danger threshold',
    });
  }
  if (
    location.rainfallWarningThreshold !== undefined
    && location.rainfallDangerThreshold !== undefined
    && location.rainfallWarningThreshold >= location.rainfallDangerThreshold
  ) {
    context.addIssue({
      code: 'custom',
      path: ['rainfallWarningThreshold'],
      message: 'Rainfall warning threshold must be lower than danger threshold',
    });
  }
  if (location.waterLevelUnit !== undefined && (
    location.warningThreshold === undefined
    || location.dangerThreshold === undefined
  )) {
    context.addIssue({
      code: 'custom',
      path: ['waterLevelUnit'],
      message: 'Changing the water-level unit requires both thresholds to be supplied in that unit',
    });
  }
  if ((
    location.rainfallThresholdUnit !== undefined
    || location.rainfallThresholdPeriodMinutes !== undefined
  ) && (
    location.rainfallWarningThreshold === undefined
    || location.rainfallDangerThreshold === undefined
  )) {
    context.addIssue({
      code: 'custom',
      path: ['rainfallThresholdUnit'],
      message: 'Changing rainfall threshold units or period requires both thresholds in the new configuration',
    });
  }
});

function validateLocationThresholds(location, context) {
  const hasWarningThreshold = location.warningThreshold !== undefined;
  const hasDangerThreshold = location.dangerThreshold !== undefined;
  if (hasWarningThreshold !== hasDangerThreshold) {
    context.addIssue({
      code: 'custom',
      path: hasWarningThreshold ? ['dangerThreshold'] : ['warningThreshold'],
      message: 'Both water-level thresholds must be configured together',
    });
  }
  if (location.monitored && (!hasWarningThreshold || !hasDangerThreshold)) {
    context.addIssue({
      code: 'custom',
      path: ['warningThreshold'],
      message: 'Monitored locations require warning and danger water-level thresholds',
    });
  }
  if (
    hasWarningThreshold
    && hasDangerThreshold
    && location.warningThreshold >= location.dangerThreshold
  ) {
    context.addIssue({
      code: 'custom',
      path: ['warningThreshold'],
      message: 'Warning threshold must be lower than danger threshold',
    });
  }
  if (
    location.rainfallWarningThreshold !== undefined
    && location.rainfallDangerThreshold !== undefined
    && location.rainfallWarningThreshold >= location.rainfallDangerThreshold
  ) {
    context.addIssue({
      code: 'custom',
      path: ['rainfallWarningThreshold'],
      message: 'Rainfall warning threshold must be lower than danger threshold',
    });
  }
  if (
    (location.rainfallWarningThreshold === undefined)
    !== (location.rainfallDangerThreshold === undefined)
  ) {
    context.addIssue({
      code: 'custom',
      path: ['rainfallDangerThreshold'],
      message: 'Both rainfall thresholds must be configured together',
    });
  }
  const hasRainfallThresholds = (
    location.rainfallWarningThreshold !== undefined
    && location.rainfallDangerThreshold !== undefined
  );
  if (hasRainfallThresholds && (
    !location.rainfallThresholdUnit
    || !location.rainfallThresholdPeriodMinutes
  )) {
    context.addIssue({
      code: 'custom',
      path: ['rainfallThresholdPeriodMinutes'],
      message: 'Rainfall unit and accumulation period are required with rainfall thresholds',
    });
  }
  if (!hasRainfallThresholds && (
    location.rainfallThresholdUnit !== undefined
    || location.rainfallThresholdPeriodMinutes !== undefined
  )) {
    context.addIssue({
      code: 'custom',
      path: ['rainfallThresholdUnit'],
      message: 'Rainfall threshold metadata requires both rainfall thresholds',
    });
  }
}

const usersQuerySchema = z.object({
  userRole: z.enum(['user', 'admin']).optional(),
  isVerified: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  beforeId: objectId.optional(),
}).strict();

const locationsQuerySchema = z.object({
  province: z.string().trim().min(2).max(100).optional(),
  district: z.string().trim().min(2).max(100).optional(),
  monitored: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  beforeId: objectId.optional(),
}).strict();

const reportsQuerySchema = z.object({
  verificationStatus: z.enum(['pending', 'verified', 'rejected']).optional(),
  reportType: z.enum([
    'flooding',
    'rising_water',
    'heavy_rainfall',
    'road_blocked',
    'infrastructure_damage',
    'other',
    'sos',
  ]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  beforeId: objectId.optional(),
}).strict();

const reportReviewSchema = z.object({
  verificationStatus: z.enum(['pending', 'verified', 'rejected']),
}).strict();
const resolveSosSchema = z.object({}).strict();

const readingsQuerySchema = z.object({
  locationId: objectId.optional(),
  recordedAfter: z.string().datetime({ offset: true }).transform((value) => new Date(value)).optional(),
  recordedBefore: z.string().datetime({ offset: true }).transform((value) => new Date(value)).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  beforeId: objectId.optional(),
}).strict().superRefine((query, context) => {
  if (
    query.recordedAfter
    && query.recordedBefore
    && query.recordedAfter >= query.recordedBefore
  ) {
    context.addIssue({
      code: 'custom',
      path: ['recordedBefore'],
      message: 'recordedBefore must be later than recordedAfter',
    });
  }
});

const alertsQuerySchema = z.object({
  status: z.enum(['active', 'resolved', 'expired']).optional(),
  locationId: objectId.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  beforeId: objectId.optional(),
}).strict();

const createAlertSchema = z.object({
  locationId: objectId,
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().min(10).max(2000),
  severity: z.enum(['low', 'moderate', 'high', 'critical']),
  expiresInHours: z.coerce.number().int().min(1).max(72),
  safetyInstructions: z.array(z.string().trim().min(1).max(500)).min(1).max(10).optional(),
}).strict();

const reportIdParamsSchema = z.object({ reportId: objectId }).strict();
const locationIdParamsSchema = z.object({ locationId: objectId }).strict();
const alertIdParamsSchema = z.object({ alertId: objectId }).strict();

const resolveAlertSchema = z.object({
  reason: z.string().trim().min(10).max(500),
}).strict();

const correctAlertSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().min(10).max(2000).optional(),
  severity: z.enum(['low', 'moderate', 'high', 'critical']).optional(),
  safetyInstructions: z.array(z.string().trim().min(1).max(500)).min(1).max(10).optional(),
}).strict().superRefine((correction, context) => {
  if (!Object.keys(correction).length) {
    context.addIssue({
      code: 'custom',
      path: [],
      message: 'At least one alert field must be corrected',
    });
  }
});

const activityQuerySchema = z.object({
  targetType: z.enum(['location', 'report', 'alert']).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  beforeId: objectId.optional(),
}).strict();

const notificationDeliveriesQuerySchema = z.object({
  channel: z.enum(['email', 'push']).optional(),
  status: z.enum(['pending', 'sending', 'sent', 'failed']).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  beforeId: objectId.optional(),
}).strict();

module.exports = {
  createLocationSchema,
  updateLocationSchema,
  usersQuerySchema,
  locationsQuerySchema,
  reportsQuerySchema,
  reportReviewSchema,
  resolveSosSchema,
  readingsQuerySchema,
  alertsQuerySchema,
  createAlertSchema,
  reportIdParamsSchema,
  locationIdParamsSchema,
  alertIdParamsSchema,
  resolveAlertSchema,
  correctAlertSchema,
  activityQuerySchema,
  notificationDeliveriesQuerySchema,
};
