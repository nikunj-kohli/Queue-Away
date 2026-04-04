const normalizeBaseUrl = (value) => String(value || '').trim().replace(/\/+$/, '');

const envBaseUrl = import.meta.env.VITE_API_BASE_URL;
const defaultBaseUrl = import.meta.env.DEV ? 'http://localhost:5000/api' : '/api';

export const API_BASE_URL = normalizeBaseUrl(envBaseUrl || defaultBaseUrl);

if (import.meta.env.PROD && !envBaseUrl) {
  // In production, prefer explicitly setting VITE_API_BASE_URL.
  console.warn('VITE_API_BASE_URL is not set. Falling back to /api.');
}
