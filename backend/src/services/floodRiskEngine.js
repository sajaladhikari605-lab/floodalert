const WATER_LEVEL_TO_METERS = {
  m: 1,
  cm: 0.01,
  ft: 0.3048,
};

const RAINFALL_TO_MILLIMETERS = {
  mm: 1,
  in: 25.4,
};

const SEVERITY_RANK = {
  low: 0,
  moderate: 1,
  high: 2,
  critical: 3,
};

const toDate = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const getFreshReadings = (readings, now, maxAgeMs) => readings
  .map((reading) => ({ reading, recordedAt: toDate(reading.recordedAt) }))
  .filter(({ recordedAt }) => (
    recordedAt
    && recordedAt.getTime() <= now.getTime()
    && now.getTime() - recordedAt.getTime() < maxAgeMs
  ))
  .sort((left, right) => right.recordedAt.getTime() - left.recordedAt.getTime());

const latestWithValue = (readings, field) => readings.find(({ reading }) => (
  Number.isFinite(reading[field])
));

const createObservation = (entry, valueField, unitField) => {
  if (!entry) {
    return null;
  }

  return {
    value: entry.reading[valueField],
    unit: entry.reading[unitField],
    source: entry.reading.source,
    recordedAt: entry.recordedAt,
    dataQuality: entry.reading.dataQuality,
  };
};

const classifyThreshold = (value, warningThreshold, dangerThreshold) => {
  if (value >= dangerThreshold) {
    return { severity: 'high', condition: 'at_or_above_danger' };
  }
  if (value >= warningThreshold) {
    return { severity: 'moderate', condition: 'at_or_above_warning' };
  }
  return { severity: 'low', condition: 'below_warning' };
};

const getRisingTrend = (freshReadings) => {
  const pointsByTime = new Map();

  for (const entry of freshReadings) {
    const { reading, recordedAt } = entry;
    if (!Number.isFinite(reading.riverWaterLevel)) {
      continue;
    }

    const valueInMeters = WATER_LEVEL_TO_METERS[reading.riverWaterLevelUnit];
    if (valueInMeters === undefined) {
      continue;
    }

    const timestamp = recordedAt.getTime();
    const confidence = reading.dataQuality?.confidence ?? 0;
    const existing = pointsByTime.get(timestamp);
    if (!existing || confidence > existing.confidence) {
      pointsByTime.set(timestamp, {
        timestamp,
        value: reading.riverWaterLevel * valueInMeters,
        confidence,
      });
    }
  }

  const points = [...pointsByTime.values()].sort((left, right) => left.timestamp - right.timestamp);
  if (points.length < 3) {
    return {
      direction: 'insufficient_data',
      observationsCount: points.length,
      unit: 'm',
    };
  }

  const firstTimestamp = points[0].timestamp;
  const xValues = points.map((point) => (point.timestamp - firstTimestamp) / 3600000);
  const meanX = xValues.reduce((total, value) => total + value, 0) / xValues.length;
  const meanY = points.reduce((total, point) => total + point.value, 0) / points.length;
  let numerator = 0;
  let denominator = 0;

  for (let index = 0; index < points.length; index += 1) {
    numerator += (xValues[index] - meanX) * (points[index].value - meanY);
    denominator += (xValues[index] - meanX) ** 2;
  }

  if (denominator === 0) {
    return {
      direction: 'insufficient_data',
      observationsCount: points.length,
      unit: 'm',
    };
  }

  const slopePerHour = numerator / denominator;
  return {
    direction: slopePerHour > 0 ? 'rising' : slopePerHour < 0 ? 'falling' : 'stable',
    observationsCount: points.length,
    netChange: points[points.length - 1].value - points[0].value,
    slopePerHour,
    unit: 'm',
  };
};

const summarizeDataQuality = (entries) => {
  const qualities = entries
    .map(({ reading }) => reading.dataQuality)
    .filter(Boolean);
  if (qualities.length === 0) {
    return null;
  }

  const quality = qualities.some((item) => item.quality === 'simulated')
    ? 'simulated'
    : qualities.some((item) => item.quality === 'low')
      ? 'low'
      : qualities.some((item) => item.quality === 'medium')
        ? 'medium'
        : 'high';

  return {
    quality,
    confidence: Math.min(...qualities.map((item) => item.confidence)),
  };
};

const evaluateFloodRisk = ({ location, readings, now = new Date(), maxAgeMs }) => {
  const evaluatedAt = toDate(now);
  if (!evaluatedAt || !Number.isFinite(maxAgeMs) || maxAgeMs <= 0) {
    throw new Error('A valid evaluation time and positive maxAgeMs are required');
  }
  if (!location || !Array.isArray(readings)) {
    throw new Error('A location and readings array are required');
  }

  const freshReadings = getFreshReadings(readings, evaluatedAt, maxAgeMs);
  const waterEntry = latestWithValue(freshReadings, 'riverWaterLevel');
  const rainfallEntry = latestWithValue(freshReadings, 'rainfall');
  const riverWaterLevel = createObservation(waterEntry, 'riverWaterLevel', 'riverWaterLevelUnit');
  const rainfall = createObservation(rainfallEntry, 'rainfall', 'rainfallUnit');
  const indicators = [];
  const diagnostics = [];

  if (waterEntry) {
    const thresholdUnit = WATER_LEVEL_TO_METERS[location.waterLevelUnit];
    const readingUnit = WATER_LEVEL_TO_METERS[waterEntry.reading.riverWaterLevelUnit];
    if (
      !Number.isFinite(location.warningThreshold)
      || !Number.isFinite(location.dangerThreshold)
      || thresholdUnit === undefined
      || readingUnit === undefined
    ) {
      diagnostics.push('river_threshold_or_unit_unavailable');
    } else {
      const valueInMeters = waterEntry.reading.riverWaterLevel * readingUnit;
      const warningInMeters = location.warningThreshold * thresholdUnit;
      const dangerInMeters = location.dangerThreshold * thresholdUnit;
      const classification = classifyThreshold(valueInMeters, warningInMeters, dangerInMeters);
      indicators.push({
        indicator: 'river_water_level',
        ...classification,
        value: waterEntry.reading.riverWaterLevel,
        unit: waterEntry.reading.riverWaterLevelUnit,
        warningThreshold: location.warningThreshold,
        dangerThreshold: location.dangerThreshold,
        thresholdUnit: location.waterLevelUnit,
        recordedAt: waterEntry.recordedAt,
        source: waterEntry.reading.source,
      });
    }
  } else {
    diagnostics.push('no_fresh_river_water_level');
  }

  if (rainfallEntry) {
    const hasRainfallThresholds = Number.isFinite(location.rainfallWarningThreshold)
      && Number.isFinite(location.rainfallDangerThreshold)
      && Number.isInteger(location.rainfallThresholdPeriodMinutes);

    if (!hasRainfallThresholds) {
      diagnostics.push('rainfall_thresholds_not_configured');
    } else if (
      rainfallEntry.reading.rainfallPeriodMinutes !== location.rainfallThresholdPeriodMinutes
    ) {
      diagnostics.push('rainfall_period_mismatch');
    } else {
      const readingUnit = RAINFALL_TO_MILLIMETERS[rainfallEntry.reading.rainfallUnit];
      const thresholdUnit = RAINFALL_TO_MILLIMETERS[location.rainfallThresholdUnit];
      if (readingUnit === undefined || thresholdUnit === undefined) {
        diagnostics.push('rainfall_threshold_or_unit_unavailable');
      } else {
        const valueInMillimeters = rainfallEntry.reading.rainfall * readingUnit;
        const warningInMillimeters = location.rainfallWarningThreshold * thresholdUnit;
        const dangerInMillimeters = location.rainfallDangerThreshold * thresholdUnit;
        const classification = classifyThreshold(
          valueInMillimeters,
          warningInMillimeters,
          dangerInMillimeters
        );
        indicators.push({
          indicator: 'rainfall',
          ...classification,
          value: rainfallEntry.reading.rainfall,
          unit: rainfallEntry.reading.rainfallUnit,
          periodMinutes: rainfallEntry.reading.rainfallPeriodMinutes,
          warningThreshold: location.rainfallWarningThreshold,
          dangerThreshold: location.rainfallDangerThreshold,
          thresholdUnit: location.rainfallThresholdUnit,
          thresholdPeriodMinutes: location.rainfallThresholdPeriodMinutes,
          recordedAt: rainfallEntry.recordedAt,
          source: rainfallEntry.reading.source,
        });
      }
    }
  } else {
    diagnostics.push('no_fresh_rainfall');
  }

  if (indicators.length === 0) {
    return {
      status: 'insufficient_data',
      severity: null,
      evaluatedAt,
      observations: { riverWaterLevel, rainfall },
      risingTrend: getRisingTrend(freshReadings),
      dataQuality: summarizeDataQuality([waterEntry, rainfallEntry].filter(Boolean)),
      indicators,
      diagnostics,
    };
  }

  const riverIsHigh = indicators.some(
    (item) => item.indicator === 'river_water_level' && item.severity === 'high'
  );
  const rainfallIsHigh = indicators.some(
    (item) => item.indicator === 'rainfall' && item.severity === 'high'
  );
  const severity = riverIsHigh && rainfallIsHigh
    ? 'critical'
    : indicators.reduce(
      (highest, item) => (
        SEVERITY_RANK[item.severity] > SEVERITY_RANK[highest] ? item.severity : highest
      ),
      'low'
    );
  const hasRiverIndicator = indicators.some((item) => item.indicator === 'river_water_level');
  const rainfallThresholdsConfigured = Number.isFinite(location.rainfallWarningThreshold)
    && Number.isFinite(location.rainfallDangerThreshold)
    && Number.isInteger(location.rainfallThresholdPeriodMinutes);
  const hasRainfallIndicator = indicators.some((item) => item.indicator === 'rainfall');
  const hasIncompleteIndicators = !hasRiverIndicator
    || (rainfallThresholdsConfigured && !hasRainfallIndicator);
  const hasElevatedIndicator = indicators.some((item) => item.severity !== 'low');

  return {
    status: hasIncompleteIndicators && !hasElevatedIndicator ? 'partial_data' : 'evaluated',
    severity,
    evaluatedAt,
    observations: { riverWaterLevel, rainfall },
    risingTrend: getRisingTrend(freshReadings),
    dataQuality: summarizeDataQuality(indicators.map((item) => (
      item.indicator === 'river_water_level' ? waterEntry : rainfallEntry
    ))),
    indicators,
    diagnostics,
  };
};

module.exports = evaluateFloodRisk;
