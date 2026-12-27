const { collectMonitoredReadings } = require('./floodDataCollectionService');
const { synchronizeAutomaticAlerts } = require('./floodAlertService');

const startFloodDataScheduler = () => {
  const configuredInterval = process.env.FLOOD_COLLECTION_INTERVAL_MINUTES;
  if (!configuredInterval) {
    console.info(
      'Flood data collection is disabled; configure FLOOD_COLLECTION_INTERVAL_MINUTES to enable polling'
    );
    return () => {};
  }

  const intervalMinutes = Number(configuredInterval);
  if (!Number.isInteger(intervalMinutes) || intervalMinutes < 1 || intervalMinutes > 1440) {
    throw new Error('FLOOD_COLLECTION_INTERVAL_MINUTES must be an integer from 1 to 1440');
  }

  let isRunning = false;
  let isStopped = false;

  const runCollection = async () => {
    if (isRunning || isStopped) {
      return;
    }

    isRunning = true;
    try {
      const collectionSummary = await collectMonitoredReadings();
      if (collectionSummary.locationsFound === 0) {
        console.info('Flood data collection skipped: no monitored locations are configured');
      } else if (
        collectionSummary.status === 'partial_failure'
        || collectionSummary.status === 'failed'
      ) {
        console.error(
          `Flood data collection ${collectionSummary.status}: ${collectionSummary.failures.map((failure) => failure.code).join(', ')}`
        );
      } else {
        console.log(
          `Flood data collection completed: ${collectionSummary.createdCount} new, ${collectionSummary.duplicateCount} duplicate`
        );
      }

      const alertSummary = await synchronizeAutomaticAlerts();
      console.log(
        `Automatic alerts: ${alertSummary.createdCount} created, ${alertSummary.updatedCount} updated, ${alertSummary.resolvedCount} resolved, ${alertSummary.expiredCount} expired`
      );
    } catch (error) {
      console.error(`Flood data collection failed: ${error.code || error.name || 'Error'}`);
    } finally {
      isRunning = false;
    }
  };

  const interval = setInterval(runCollection, intervalMinutes * 60 * 1000);
  interval.unref();
  void runCollection();

  return () => {
    isStopped = true;
    clearInterval(interval);
  };
};

module.exports = startFloodDataScheduler;
