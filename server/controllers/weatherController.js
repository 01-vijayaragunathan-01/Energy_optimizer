import { getAI } from './aiClient.js';
import WeatherCache from '../models/WeatherCache.js';
import { getDBStatus } from '../db.js';

export const getWeather = async (req, res) => {
  try {
    if (getDBStatus()) {
      // Check cache
      const cached = await WeatherCache.findOne({ city: 'Salem, Tamil Nadu' }).sort({ fetched_at: -1 });
      if (cached) {
        return res.json({ ...cached.toObject(), cached: true });
      }
    }
    
    // Fetch from python AI engine (which pulls from OWM or simulates)
    const data = await getAI('/api/weather');
    
    if (getDBStatus()) {
      const cacheEntry = new WeatherCache({
        city: data.city || 'Salem, Tamil Nadu',
        temp_c: data.temp_c,
        feels_like: data.feels_like,
        humidity: data.humidity,
        description: data.description,
        source: data.source,
      });
      await cacheEntry.save();
    }
    
    res.json({ ...data, cached: false });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
