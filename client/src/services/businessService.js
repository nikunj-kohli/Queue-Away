const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

export const fetchBusinesses = async () => {
  const response = await fetch(`${API_BASE_URL}/businesses`);
  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(payload?.message || 'Failed to load businesses');
  }

  return payload.businesses || [];
};
