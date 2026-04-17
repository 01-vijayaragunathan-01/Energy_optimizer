import { getAI } from './aiClient.js';
import cache from '../cache.js';
import WeatherCache from '../models/WeatherCache.js';
import { getDBStatus } from '../db.js';

const CACHE_KEY = 'weather:today';
const TTL = 30 * 60_000;

export const getWeather = async (req, res) => {
  try {
    const fresh = cache.get(CACHE_KEY, TTL);
    if (fresh) {
      return res.json({ ...fresh, cached: true });
    }

    if (getDBStatus()) {
      const cached = await WeatherCache.findOne({ city: 'Salem, Tamil Nadu' }).sort({ fetched_at: -1 });
      const isFresh = cached && cached.fetched_at && (Date.now() - new Date(cached.fetched_at).getTime()) < 30 * 60_000;
      if (isFresh) {
        const payload = { ...cached.toObject(), cached: true };
        cache.set(CACHE_KEY, payload);
        return res.json(payload);
      }
    }

    const data = await getAI('/api/weather');
    cache.set(CACHE_KEY, data);

    if (getDBStatus()) {
      const cacheEntry = new WeatherCache({
        city: data.city || 'Salem, Tamil Nadu',
        temp_c: data.temp_c,
        feels_like: data.feels_like,
        humidity: data.humidity,
        description: data.description,
        source: data.source,
        forecast: Array.isArray(data.forecast) ? data.forecast : [],
        fetched_at: new Date(),
      });
      await cacheEntry.save();
    }

    res.json({ ...data, cached: false });
  } catch (e) {
    const fallback = cache.peek(CACHE_KEY);
    if (fallback) {
      return res.json({ ...fallback, cached: true, stale: true });
    }
    res.status(500).json({ error: e.message });
  }
};
