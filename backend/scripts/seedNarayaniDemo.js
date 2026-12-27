require('dotenv').config();

const dns = require('dns');
const mongoose = require('mongoose');
const connectDB = require('../src/config/db');
const Location = require('../src/models/locationModel');
const { collectLocationReading } = require('../src/services/floodDataCollectionService');

dns.setServers(['8.8.8.8', '1.1.1.1']);

const demoLocation = {
  locationName: 'DEMO ONLY - Narayani River (not an official gauge)',
  district: 'Chitwan',
  province: 'Bagmati',
  latitude: 27.69,
  longitude: 84.43,
  riverName: 'Narayani River - synthetic demo site',
  warningThreshold: 1.5,
  dangerThreshold: 2.5,
  waterLevelUnit: 'm',
  monitored: true,
};

const seedNarayaniDemo = async () => {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Narayani demo data cannot be seeded in production');
  }
  if (process.env.FLOOD_DATA_MODE !== 'simulation') {
    throw new Error('Set FLOOD_DATA_MODE=simulation before seeding demo data');
  }

  await connectDB();
  try {
    const location = await Location.findOneAndUpdate(
      {
        locationName: demoLocation.locationName,
        district: demoLocation.district,
        province: demoLocation.province,
        riverName: demoLocation.riverName,
      },
      { $set: demoLocation },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );
    const result = await collectLocationReading(location);
    console.log(
      `Seeded synthetic Narayani demo reading for ${location.locationName}: ${result.reading.dataQuality.quality}`
    );
  } finally {
    await mongoose.disconnect();
  }
};

seedNarayaniDemo().catch((error) => {
  console.error(`Narayani demo seeding failed: ${error.message}`);
  process.exitCode = 1;
});
