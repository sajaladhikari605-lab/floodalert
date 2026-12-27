const Alert = require('../models/alertModel');
const { evaluateMonitoredLocationRisks } = require('./floodRiskService');
const { instructions: EMERGENCY_INSTRUCTIONS } = require('./emergencyInstructions');
const { notifyLocationAlert } = require('./realtimeNotificationService');

const getAlertTtlMinutes = () => {
  const ttlMinutes = Number(process.env.FLOOD_ALERT_TTL_MINUTES || 60);
  if (!Number.isInteger(ttlMinutes) || ttlMinutes < 1 || ttlMinutes > 10080) {
    throw new Error('FLOOD_ALERT_TTL_MINUTES must be an integer from 1 to 10080');
  }
  return ttlMinutes;
};

const getExpiryForRisk = (risk, now, ttlMinutes, maxAgeMinutes) => {
  const evidence = risk.severity === 'critical'
    ? risk.indicators.filter((indicator) => indicator.severity === 'high')
    : risk.indicators.filter((indicator) => indicator.severity === risk.severity);
  const evidenceExpiryTimes = evidence.map((indicator) => (
    new Date(indicator.recordedAt).getTime() + maxAgeMinutes * 60 * 1000
  ));
  if (evidenceExpiryTimes.length === 0) {
    throw new Error('Risk assessment has no evidence for its alert severity');
  }

  const ttlExpiry = now.getTime() + ttlMinutes * 60 * 1000;
  const evidenceExpiry = Math.min(...evidenceExpiryTimes);
  const expiresAt = new Date(Math.min(ttlExpiry, evidenceExpiry));
  if (expiresAt.getTime() <= now.getTime()) {
    throw new Error('Risk assessment evidence has expired');
  }
  return expiresAt;
};

const createAlertContent = (location, risk) => {
  const title = `${location.locationName} flood risk: ${risk.severity}`;
  const signals = risk.indicators.map((indicator) => (
    `${indicator.indicator.replace(/_/g, ' ')} ${indicator.condition.replace(/_/g, ' ')}`
  ));
  const sources = [...new Set(risk.indicators.map((indicator) => indicator.source))];
  const descriptionParts = [
    `Automated assessment detected ${signals.join('; ')}.`,
    `Data source(s): ${sources.join(', ')}.`,
    'This assessment uses configured local thresholds and is not an official government warning.',
  ];
  if (risk.risingTrend.direction === 'rising') {
    descriptionParts.push('A rising river-level trend is also present.');
  }
  const description = descriptionParts.join(' ');

  return { title, description };
};

const shouldNotifyAlertUpdate = (existing, updatedFields) => (
  !existing
  || existing.severity !== updatedFields.severity
  || existing.description !== updatedFields.description
  || existing.dataQuality?.quality !== updatedFields.dataQuality?.quality
  || existing.dataQuality?.confidence !== updatedFields.dataQuality?.confidence
);

const shouldCreateAutomaticAlert = (risk) => risk.dataQuality?.quality !== 'simulated';

const expireOutdatedAlerts = async (now = new Date()) => {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new Error('now must be a valid Date');
  }

  const outdatedAlerts = await Alert.find({
    status: 'active',
    expiresAt: { $lte: now },
  }).select('_id locationId');
  let expiredCount = 0;

  for (const outdatedAlert of outdatedAlerts) {
    const expiredAlert = await Alert.findOneAndUpdate(
      { _id: outdatedAlert._id, status: 'active', expiresAt: { $lte: now } },
      { $set: { status: 'expired', expiredAt: now } },
      { new: true, runValidators: true }
    );
    if (expiredAlert) {
      expiredCount += 1;
      notifyLocationAlert(expiredAlert, 'alert:expired');
    }
  }
  return expiredCount;
};

const upsertAutomaticAlert = async ({ locationId, locationName, risk, now, expiresAt }) => {
  const eventKey = `flood-risk:${locationId}`;
  const filter = {
    locationId,
    eventKey,
    source: 'automatic',
    status: 'active',
  };
  const content = createAlertContent({ locationName }, risk);
  const fieldsToUpdate = {
    ...content,
    severity: risk.severity,
    dataQuality: risk.dataQuality,
    safetyInstructions: EMERGENCY_INSTRUCTIONS,
    expiresAt,
    status: 'active',
  };
  const update = {
    $set: fieldsToUpdate,
    $setOnInsert: {
      locationId,
      eventKey,
      source: 'automatic',
      generatedAt: now,
    },
  };
  const existing = await Alert.findOne(filter)
    .select('_id severity description dataQuality')
    .lean();
  const shouldNotify = shouldNotifyAlertUpdate(existing, fieldsToUpdate);
  if (shouldNotify) {
    update.$unset = { adminCorrection: 1 };
  }

  try {
    const alert = await Alert.findOneAndUpdate(filter, update, {
      new: true,
      upsert: true,
      runValidators: true,
      setDefaultsOnInsert: true,
    });
    return { alert, created: !existing, shouldNotify };
  } catch (error) {
    if (error.code !== 11000 || existing) {
      throw error;
    }

    const alert = await Alert.findOneAndUpdate(filter, { $set: fieldsToUpdate }, {
      new: true,
      runValidators: true,
    });
    if (!alert) {
      throw error;
    }
    return { alert, created: false, shouldNotify: false };
  }
};

const resolveAutomaticAlert = async (locationId, now) => Alert.findOneAndUpdate(
  {
    locationId,
    eventKey: `flood-risk:${locationId}`,
    source: 'automatic',
    status: 'active',
  },
  { $set: { status: 'resolved', resolvedAt: now } },
  { new: true, runValidators: true }
);

const synchronizeAutomaticAlerts = async (now = new Date()) => {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new Error('now must be a valid Date');
  }

  const expiredCount = await expireOutdatedAlerts(now);
  const riskSummary = await evaluateMonitoredLocationRisks({ now });
  const ttlMinutes = getAlertTtlMinutes();
  const results = [];
  let createdCount = 0;
  let updatedCount = 0;
  let resolvedCount = 0;
  let ignoredCount = 0;

  for (const result of riskSummary.results) {
    const { locationId, locationName, risk } = result;
    if (risk.status !== 'evaluated') {
      ignoredCount += 1;
      results.push({ locationId, status: 'insufficient_data' });
      continue;
    }

    if (!shouldCreateAutomaticAlert(risk)) {
      ignoredCount += 1;
      results.push({ locationId, status: 'simulation_only' });
      continue;
    }

    if (risk.severity === 'low') {
      const alert = await resolveAutomaticAlert(locationId, now);
      if (alert) {
        notifyLocationAlert(alert, 'alert:resolved');
        resolvedCount += 1;
        results.push({ locationId, alertId: alert._id.toString(), status: 'resolved' });
      } else {
        ignoredCount += 1;
        results.push({ locationId, status: 'no_active_alert' });
      }
      continue;
    }

    const expiresAt = getExpiryForRisk(
      risk,
      now,
      ttlMinutes,
      riskSummary.maxAgeMinutes
    );
    const { alert, created, shouldNotify } = await upsertAutomaticAlert({
      locationId,
      locationName,
      risk,
      now,
      expiresAt,
    });
    if (shouldNotify) {
      notifyLocationAlert(alert, created ? 'alert:created' : 'alert:updated');
    }
    if (created) {
      createdCount += 1;
    } else {
      updatedCount += 1;
    }
    results.push({
      locationId,
      alertId: alert._id.toString(),
      status: created ? 'created' : 'updated',
      severity: risk.severity,
      notified: shouldNotify,
    });
  }

  return {
    evaluatedAt: now,
    locationCount: riskSummary.locationCount,
    createdCount,
    updatedCount,
    resolvedCount,
    expiredCount,
    ignoredCount,
    results,
  };
};

module.exports = {
  EMERGENCY_INSTRUCTIONS,
  shouldNotifyAlertUpdate,
  shouldCreateAutomaticAlert,
  expireOutdatedAlerts,
  synchronizeAutomaticAlerts,
};
