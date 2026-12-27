const instructions = [
  'Follow instructions and evacuation guidance from local authorities and emergency services.',
  'Move to higher ground if water is rising or evacuation is advised.',
  'Never walk, swim, or drive through floodwater.',
  'Keep away from rivers, drains, and flooded roads.',
  'If trapped, move to the highest safe place and contact local emergency services if possible.',
];

const getEmergencyInstructions = () => ({
  source: 'General safety guidance; follow instructions from local authorities',
  retrievedAt: new Date(),
  instructions,
});

module.exports = {
  instructions,
  getEmergencyInstructions,
};
