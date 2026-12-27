const presentAlert = (alert) => {
  const correction = alert.adminCorrection;
  const presented = { ...alert };
  if (
    presented.locationId
    && typeof presented.locationId === 'object'
    && 'locationName' in presented.locationId
  ) {
    presented.location = presented.locationId;
  }
  if (!correction) {
    return presented;
  }
  if (correction.title) {
    presented.title = correction.title;
  }
  if (correction.description) {
    presented.description = correction.description;
  }
  if (correction.severity) {
    presented.severity = correction.severity;
  }
  if (correction.safetyInstructions) {
    presented.safetyInstructions = correction.safetyInstructions;
  }
  presented.adminCorrection = { correctedAt: correction.correctedAt };
  return presented;
};

module.exports = { presentAlert };
