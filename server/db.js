import mongoose from 'mongoose';

let isConnected = false;

export const connectDB = async () => {
  const uri = process.env.MONGODB_URI?.trim();

  if (!uri || uri === 'YOUR_MONGODB_ATLAS_URI_HERE') {
    throw new Error('MONGODB_URI is required (MongoDB is configured as mandatory)');
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8000,
      socketTimeoutMS: 45000,
    });
    isConnected = true;
    console.log('[DB] MongoDB Atlas connected:', mongoose.connection.name);
    return true;
  } catch (err) {
    console.error('[DB] Connection failed:', err.message);
    throw err;
  }
};

export const getDBStatus = () => isConnected;

export default mongoose;
