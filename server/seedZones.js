import 'dotenv/config';
import mongoose from 'mongoose';
import Zone from './models/Zone.js';

const URI = process.env.MONGODB_URI;

const zones = [
  { zone_id: 'Z1', name: 'Open Office Floor 1', area_sqft: 4200, floor: 1, max_occupancy: 120, zone_type: 'office', sensors: ['SENS-OF1-T', 'SENS-OF1-H', 'SENS-OF1-O'] },
  { zone_id: 'Z2', name: 'Seminar Hall', area_sqft: 1800, floor: 2, max_occupancy: 80, zone_type: 'seminar', sensors: ['SENS-SH1-T', 'SENS-SH1-O'] },
  { zone_id: 'Z3', name: 'Server Room', area_sqft: 600, floor: 0, max_occupancy: 5, zone_type: 'server', sensors: ['SENS-SR1-T', 'SENS-SR1-H', 'SENS-SR1-P'] },
  { zone_id: 'Z4', name: 'Executive Cabin Wing', area_sqft: 2100, floor: 3, max_occupancy: 15, zone_type: 'executive', sensors: ['SENS-EX1-T', 'SENS-EX1-O'] },
  { zone_id: 'Z5', name: 'Cafeteria', area_sqft: 2400, floor: 1, max_occupancy: 150, zone_type: 'cafeteria', sensors: ['SENS-CA1-T', 'SENS-CA1-H', 'SENS-CA1-O'] },
  { zone_id: 'Z6', name: 'Reception & Lobby', area_sqft: 1200, floor: 0, max_occupancy: 40, zone_type: 'reception', sensors: ['SENS-RL1-T', 'SENS-RL1-O'] },
  { zone_id: 'Z7', name: 'Restrooms & Common Area', area_sqft: 800, floor: 0, max_occupancy: 20, zone_type: 'restroom', sensors: ['SENS-RC1-T', 'SENS-RC1-H'] },
  { zone_id: 'Z8', name: 'Parking Basement', area_sqft: 5000, floor: -1, max_occupancy: 0, zone_type: 'parking', sensors: ['SENS-PK1-T', 'SENS-PK1-V'] },
];

async function seed() {
  if (!URI) {
    console.error('MONGODB_URI not set');
    process.exit(1);
  }
  try {
    await mongoose.connect(URI);
    console.log('Connected to DB');
    
    // Clear and insert
    await Zone.deleteMany({});
    await Zone.insertMany(zones.map(z => ({ ...z, _id: new mongoose.Types.ObjectId() })));
    console.log(`Seeded ${zones.length} zones successfully`);
    process.exit(0);
  } catch (e) {
    console.error('Seeding failed:', e);
    process.exit(1);
  }
}

seed();
