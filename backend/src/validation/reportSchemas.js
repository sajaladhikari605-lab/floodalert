const { z } = require('zod');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'A valid MongoDB ID is required');

const reportLocationSchema = z.object({
  locationId: objectId.optional(),
  latitude: z.number().finite().min(-90).max(90).optional(),
  longitude: z.number().finite().min(-180).max(180).optional(),
  placeName: z.string().trim().min(2).max(160).optional(),
  district: z.string().trim().min(2).max(100).optional(),
  province: z.string().trim().min(2).max(100).optional(),
}).strict().superRefine((location, context) => {
  const hasLatitude = location.latitude !== undefined;
  const hasLongitude = location.longitude !== undefined;
  const hasCoordinates = hasLatitude && hasLongitude;
  const hasLocationDescription = (
    location.placeName !== undefined
    || location.district !== undefined
    || location.province !== undefined
  );

  if (hasLatitude !== hasLongitude) {
    context.addIssue({
      code: 'custom',
      path: [hasLatitude ? 'longitude' : 'latitude'],
      message: 'Latitude and longitude must be provided together',
    });
  }
  if (!location.locationId && !hasCoordinates && !hasLocationDescription) {
    context.addIssue({
      code: 'custom',
      path: ['locationId'],
      message: 'Provide a known locationId, both coordinates, or district/province details',
    });
  }
  if (location.locationId && (hasCoordinates || hasLocationDescription)) {
    context.addIssue({
      code: 'custom',
      path: ['locationId'],
      message: 'Use a known locationId or custom location details, not both',
    });
  }
});

const reportInputSchema = z.object({
  clientReportId: z.string().uuid(),
  location: reportLocationSchema,
  description: z.string().trim().min(10).max(2000),
  reportType: z.enum([
    'flooding',
    'rising_water',
    'heavy_rainfall',
    'road_blocked',
    'infrastructure_damage',
    'other',
  ]),
}).strict();

const createReportSchema = reportInputSchema;

const syncReportsSchema = z.object({
  reports: z.array(reportInputSchema).min(1).max(50),
}).strict().superRefine(({ reports }, context) => {
  const seenIds = new Set();
  reports.forEach((report, index) => {
    const clientReportId = report.clientReportId.toLowerCase();
    if (seenIds.has(clientReportId)) {
      context.addIssue({
        code: 'custom',
        path: ['reports', index, 'clientReportId'],
        message: 'Each clientReportId must be unique in a sync request',
      });
    }
    seenIds.add(clientReportId);
  });
});

const sosLocationSchema = z.object({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
}).strict();

const sosReportIdParamsSchema = z.object({
  reportId: objectId,
}).strict();

module.exports = {
  createReportSchema,
  syncReportsSchema,
  sosLocationSchema,
  sosReportIdParamsSchema,
};
