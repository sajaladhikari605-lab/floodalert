const Location = require('../../models/locationModel');

const publicLocationFields = [
  'locationName',
  'district',
  'province',
  'latitude',
  'longitude',
  'riverName',
  'monitored',
  'createdAt',
  'updatedAt',
].join(' ');

const listLocations = async (req, res) => {
  const { province, district, monitored, limit, beforeId } = req.validated.query;
  const filter = {};
  if (province) filter.province = province;
  if (district) filter.district = district;
  if (monitored !== undefined) filter.monitored = monitored;

  if (beforeId) {
    const cursor = await Location.findOne({ ...filter, _id: beforeId })
      .select('_id updatedAt')
      .lean();
    if (!cursor) {
      return res.status(404).json({ message: 'Location cursor not found' });
    }
    filter.$or = [
      { updatedAt: { $lt: cursor.updatedAt } },
      { updatedAt: cursor.updatedAt, _id: { $lt: cursor._id } },
    ];
  }

  const locations = await Location.find(filter)
    .select(publicLocationFields)
    .sort({ updatedAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();
  const hasMore = locations.length > limit;
  const data = locations.slice(0, limit);
  return res.status(200).json({
    data,
    hasMore,
    nextBeforeId: hasMore && data.length ? data[data.length - 1]._id.toString() : null,
    serverTime: new Date(),
  });
};

const getLocation = async (req, res) => {
  const location = await Location.findById(req.validated.params.locationId)
    .select(publicLocationFields)
    .lean();
  if (!location) {
    return res.status(404).json({ message: 'Location not found' });
  }
  return res.status(200).json({ location, serverTime: new Date() });
};

module.exports = {
  listLocations,
  getLocation,
};
