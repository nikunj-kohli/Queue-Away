const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';
const APPOINTMENTS_CACHE_TTL_MS = 8000;
const appointmentsCache = new Map();
const appointmentsInFlight = new Map();

const request = async (path, accessToken, options = {}) => {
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
    throw new Error(payload?.message || 'Appointment request failed');
  }

  return payload;
};

export const fetchAppointments = async (accessToken) => {
  const cacheKey = accessToken || 'anonymous';
  const cached = appointmentsCache.get(cacheKey);
  if (cached && Date.now() - cached.at < APPOINTMENTS_CACHE_TTL_MS) {
    return cached.data;
  }

  if (appointmentsInFlight.has(cacheKey)) {
    return appointmentsInFlight.get(cacheKey);
  }

  const pending = request('/appointments', accessToken)
    .then((payload) => {
      const data = payload.appointments || [];
      appointmentsCache.set(cacheKey, { at: Date.now(), data });
      return data;
    })
    .finally(() => {
      appointmentsInFlight.delete(cacheKey);
    });

  appointmentsInFlight.set(cacheKey, pending);
  return pending;
};

export const createAppointment = async (accessToken, appointmentData) => {
  const payload = await request('/appointments', accessToken, {
    method: 'POST',
    body: JSON.stringify(appointmentData),
  });

  appointmentsCache.delete(accessToken || 'anonymous');

  return payload.appointment;
};

export const decideAppointment = async (accessToken, appointmentId, decision) => {
  const payload = await request(`/appointments/${appointmentId}/decision`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify({ decision }),
  });

  appointmentsCache.delete(accessToken || 'anonymous');

  return payload.appointment;
};

export const reviewAppointment = async (accessToken, appointmentId, review) => {
  const payload = await request(`/appointments/${appointmentId}/review`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify(review),
  });

  appointmentsCache.delete(accessToken || 'anonymous');

  return payload.appointment;
};
