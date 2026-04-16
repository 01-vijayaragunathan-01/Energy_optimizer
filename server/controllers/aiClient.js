import axios from 'axios';

const AI_ENGINE_URL = process.env.AI_ENGINE_URL || 'http://localhost:8000';

export const getAI = (path, params = {}) =>
  axios.get(`${AI_ENGINE_URL}${path}`, { params, timeout: 8000 }).then(r => r.data);

export const postAI = (path, body = {}) =>
  axios.post(`${AI_ENGINE_URL}${path}`, body, { timeout: 15000 }).then(r => r.data);
