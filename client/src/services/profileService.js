const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

const profileRequest = async (path, accessToken, options = {}) => {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      ...(options.headers || {}),
    },
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(payload?.message || 'Profile request failed');
  }

  return payload.profile;
};

export const fetchMyProfile = (accessToken) => profileRequest('/profile/me', accessToken);

export const saveMyProfile = (accessToken, profileData) =>
  profileRequest('/profile/me', accessToken, {
    method: 'PUT',
    body: JSON.stringify(profileData),
  });