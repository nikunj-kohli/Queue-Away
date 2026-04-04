import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { mockBusinesses } from '../utils/mockData.js';
import { createTimestamp, reviveTimestamp } from '../utils/localTimestamp.js';
import { useAuth } from './AuthContext.jsx';
import { createAppointment, decideAppointment, fetchAppointments, reviewAppointment } from '../services/appointmentService.js';

const QueueContext = createContext(undefined);
const BUSINESSES_KEY = 'queue-away-businesses';
const APPOINTMENTS_KEY = 'queue-away-appointments';
let lastAppointmentsSyncAt = 0;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const toDateSafe = (value) => {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (value?.toDate) return value.toDate();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const minutesBetween = (start, end) => {
  if (!start || !end) return 0;
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / (1000 * 60)));
};

const stdDev = (values) => {
  if (!values.length) return 0;
  const mean = values.reduce((sum, item) => sum + item, 0) / values.length;
  const variance = values.reduce((sum, item) => sum + (item - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
};

export const useQueue = () => {
  const context = useContext(QueueContext);
  if (context === undefined) {
    throw new Error('useQueue must be used within a QueueProvider');
  }
  return context;
};

export const QueueProvider = ({ children }) => {
  const { currentUser, accessToken } = useAuth();
  const location = useLocation();
  const [appointments, setAppointments] = useState([]);
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);

  const shouldSyncAppointments = useMemo(
    () => ['/', '/dashboard', '/businesses', '/profile'].includes(location.pathname),
    [location.pathname]
  );

  const serializeAppointments = (items) =>
    JSON.stringify(
      items.map((item) => ({
        ...item,
        appointmentDate: item.appointmentDate?.toJSON?.() || item.appointmentDate,
        createdAt: item.createdAt?.toJSON?.() || item.createdAt,
        acceptedAt: item.acceptedAt?.toJSON?.() || item.acceptedAt,
        declinedAt: item.declinedAt?.toJSON?.() || item.declinedAt,
        completedAt: item.completedAt?.toJSON?.() || item.completedAt,
        reviewAt: item.reviewAt?.toJSON?.() || item.reviewAt,
      }))
    );

  const hydrateAppointment = (appointment) => ({
    ...appointment,
    appointmentDate: reviveTimestamp(appointment.appointmentDate),
    createdAt: reviveTimestamp(appointment.createdAt),
    acceptedAt: appointment.acceptedAt ? reviveTimestamp(appointment.acceptedAt) : null,
    declinedAt: appointment.declinedAt ? reviveTimestamp(appointment.declinedAt) : null,
    completedAt: appointment.completedAt ? reviveTimestamp(appointment.completedAt) : null,
    reviewAt: appointment.reviewAt ? reviveTimestamp(appointment.reviewAt) : null,
  });

  const mapBackendStatusToUi = (status) => {
    switch (status) {
      case 'confirmed':
        return 'accepted';
      case 'cancelled':
      case 'no_show':
        return 'not-completed';
      default:
        return status;
    }
  };

  const mapUiStatusToBackend = (status) => {
    switch (status) {
      case 'accepted':
        return 'confirmed';
      case 'not-completed':
        return 'cancelled';
      default:
        return status;
    }
  };

  useEffect(() => {
    const storedBusinesses = localStorage.getItem(BUSINESSES_KEY);
    const storedAppointments = localStorage.getItem(APPOINTMENTS_KEY);

    if (storedBusinesses) {
      setBusinesses(JSON.parse(storedBusinesses));
    } else {
      setBusinesses(mockBusinesses);
      localStorage.setItem(BUSINESSES_KEY, JSON.stringify(mockBusinesses));
    }

    if (storedAppointments) {
      const parsedAppointments = JSON.parse(storedAppointments);
      setAppointments(parsedAppointments.map(hydrateAppointment));
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    if (!accessToken || !shouldSyncAppointments) return undefined;

    let active = true;
    let lastSnapshot = '';
    let timerId = null;
    let failureCount = 0;

    const scheduleNext = () => {
      if (!active) return;

      const base = document.visibilityState === 'visible' ? 30000 : 120000;
      const backoffMultiplier = Math.min(2 ** failureCount, 8);
      timerId = window.setTimeout(loadAppointments, base * backoffMultiplier);
    };

    const loadAppointments = async () => {
      if (!active) return;

      const now = Date.now();
      if (now - lastAppointmentsSyncAt < 5000) {
        scheduleNext();
        return;
      }

      try {
        const remoteAppointments = await fetchAppointments(accessToken);
        if (!active) return;

        lastAppointmentsSyncAt = now;

        const hydrated = remoteAppointments.map(hydrateAppointment);
        const nextSnapshot = serializeAppointments(hydrated);

        if (nextSnapshot !== lastSnapshot) {
          lastSnapshot = nextSnapshot;
          setAppointments(hydrated);
          localStorage.setItem(APPOINTMENTS_KEY, nextSnapshot);
        }

        failureCount = 0;
      } catch (error) {
        if (active) {
          console.error('Failed to sync appointments:', error);
          failureCount += 1;
        }
      } finally {
        scheduleNext();
      }
    };

    loadAppointments();
    const handleFocus = () => loadAppointments();
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadAppointments();
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      active = false;
      if (timerId) window.clearTimeout(timerId);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [accessToken, shouldSyncAppointments]);

  const persistAppointments = (nextAppointments) => {
    setAppointments(nextAppointments);
    localStorage.setItem(APPOINTMENTS_KEY, JSON.stringify(nextAppointments));
  };

  const getResolvedStatus = (appointment) => {
    const appointmentDate = toDateSafe(appointment.appointmentDate);
    if (appointment.status === 'accepted' && appointmentDate && appointmentDate <= new Date()) {
      return 'completed';
    }
    if (appointment.status === 'not-completed') {
      return 'not-completed';
    }
    return appointment.status;
  };

  const appointmentsWithResolvedStatus = useMemo(
    () =>
      appointments.map((appointment) => {
        const resolvedStatus = getResolvedStatus({
          ...appointment,
          status: mapBackendStatusToUi(appointment.status),
        });
        if (resolvedStatus === appointment.status) return appointment;
        return {
          ...appointment,
          status: resolvedStatus,
          completedAt:
            resolvedStatus === 'completed' && !appointment.completedAt
              ? createTimestamp(new Date())
              : appointment.completedAt,
        };
      }),
    [appointments]
  );

  const initializeMockData = async () => {
    localStorage.setItem(BUSINESSES_KEY, JSON.stringify(mockBusinesses));
    setBusinesses(mockBusinesses);
  };

  const userAppointments = useMemo(
    () => appointmentsWithResolvedStatus.filter((appointment) => appointment.userId === currentUser?.uid),
    [appointmentsWithResolvedStatus, currentUser?.uid]
  );

  const ownerAppointments = useMemo(
    () => appointmentsWithResolvedStatus.filter((appointment) => appointment.businessId === currentUser?.uid),
    [appointmentsWithResolvedStatus, currentUser?.uid]
  );

  const getCurrentQueuePosition = (appointmentId) => {
    const appointment = appointmentsWithResolvedStatus.find((item) => item.id === appointmentId);
    if (!appointment) return 0;

    const appointmentDate = toDateSafe(appointment.appointmentDate);
    if (!appointmentDate) return 0;

    const businessAppointments = appointmentsWithResolvedStatus.filter(
      (item) =>
        item.businessId === appointment.businessId &&
        item.status === 'accepted' &&
        toDateSafe(item.appointmentDate) &&
        toDateSafe(item.appointmentDate) <= appointmentDate
    );

    return businessAppointments.length;
  };

  const getEstimatedWaitTime = (appointmentId) => {
    const position = getCurrentQueuePosition(appointmentId);
    const appointment = appointmentsWithResolvedStatus.find((item) => item.id === appointmentId);
    const business = businesses.find((item) => item.id === appointment?.businessId || item.ownerId === appointment?.businessId);

    if (!business) return 0;
    return position * (business.averageServiceTime || business.metrics?.avgServiceMinutes || 20);
  };

  const getQueueInsight = (appointment) => {
    if (!appointment) {
      return {
        queueAhead: 0,
        etaMinMinutes: 0,
        etaMaxMinutes: 0,
        confidence: 75,
        recommendedAction: 'No appointment selected',
      };
    }

    const appointmentDate = toDateSafe(appointment.appointmentDate);
    const now = new Date();

    const businessHistory = appointmentsWithResolvedStatus.filter((item) => item.businessId === appointment.businessId);
    const serviceDurations = businessHistory
      .filter((item) => item.status === 'completed' && item.acceptedAt && item.completedAt)
      .map((item) => {
        const accepted = toDateSafe(item.acceptedAt);
        const completed = toDateSafe(item.completedAt);
        return minutesBetween(accepted, completed);
      })
      .filter((minutes) => minutes > 0 && minutes < 360);

    const avgServiceMinutes =
      serviceDurations.length > 0
        ? Math.round(serviceDurations.reduce((sum, value) => sum + value, 0) / serviceDurations.length)
        : 20;

    const variability = serviceDurations.length > 1 ? stdDev(serviceDurations) / Math.max(avgServiceMinutes, 1) : 0.2;

    const queueAhead = appointmentsWithResolvedStatus.filter((item) => {
      if (item.businessId !== appointment.businessId) return false;
      if (!['accepted', 'confirmed', 'in_progress'].includes(item.status)) return false;

      const itemDate = toDateSafe(item.appointmentDate);
      if (!itemDate || !appointmentDate) return false;
      return itemDate <= appointmentDate;
    }).length;

    const waitFromQueue = queueAhead * avgServiceMinutes;
    const waitUntilSlot = appointmentDate ? minutesBetween(now, appointmentDate) : 0;
    const baseWait = Math.max(waitFromQueue, waitUntilSlot);
    const uncertainty = Math.round(baseWait * (0.16 + clamp(variability, 0.08, 0.55)));
    const etaMinMinutes = Math.max(0, baseWait - uncertainty);
    const etaMaxMinutes = baseWait + uncertainty;
    const confidence = clamp(Math.round(95 - variability * 45 - queueAhead * 2.5), 56, 97);

    const travelMinutes = 15;
    const leaveInMinutes = etaMinMinutes - travelMinutes;

    let recommendedAction = 'You are on track';
    if (leaveInMinutes <= 5) {
      recommendedAction = 'Leave now to stay on time';
    } else if (leaveInMinutes <= 20) {
      recommendedAction = `Leave in ${leaveInMinutes} min for smoother arrival`;
    } else if (etaMinMinutes > 60) {
      recommendedAction = 'Plenty of time left before service starts';
    }

    return {
      queueAhead,
      avgServiceMinutes,
      etaMinMinutes,
      etaMaxMinutes,
      confidence,
      leaveInMinutes,
      recommendedAction,
    };
  };

  const getAppointmentTimeline = (appointment) => {
    if (!appointment) return [];

    const createdAt = toDateSafe(appointment.createdAt);
    const acceptedAt = toDateSafe(appointment.acceptedAt);
    const declinedAt = toDateSafe(appointment.declinedAt);
    const completedAt = toDateSafe(appointment.completedAt);
    const appointmentDate = toDateSafe(appointment.appointmentDate);
    const reviewAt = toDateSafe(appointment.reviewAt);

    const events = [
      {
        key: 'requested',
        title: 'Request created',
        at: createdAt,
        done: Boolean(createdAt),
      },
      {
        key: 'decision',
        title:
          appointment.status === 'not-completed' || appointment.status === 'cancelled'
            ? 'Request declined'
            : acceptedAt
            ? 'Request accepted'
            : 'Awaiting business decision',
        at: acceptedAt || declinedAt,
        done: Boolean(acceptedAt || declinedAt),
      },
      {
        key: 'scheduled',
        title: 'Service window',
        at: appointmentDate,
        done: Boolean(appointmentDate),
      },
      {
        key: 'completed',
        title: completedAt ? 'Service completed' : 'Completion pending',
        at: completedAt,
        done: Boolean(completedAt),
      },
      {
        key: 'review',
        title: reviewAt ? 'Review submitted' : 'Review optional',
        at: reviewAt,
        done: Boolean(reviewAt),
      },
    ];

    return events;
  };

  const getUserNotifications = () => {
    if (!currentUser?.uid) return [];

    const now = new Date();

    const notifications = appointmentsWithResolvedStatus.flatMap((appointment) => {
      const appointmentDate = toDateSafe(appointment.appointmentDate);
      const acceptedAt = toDateSafe(appointment.acceptedAt);
      const declinedAt = toDateSafe(appointment.declinedAt);
      const createdAt = toDateSafe(appointment.createdAt);

      if (appointment.userId === currentUser.uid) {
        if (['accepted', 'confirmed'].includes(appointment.status)) {
          return [
            {
              id: `${appointment.id}:accepted`,
              type: 'accepted',
              title: 'Booking accepted',
              message: `${appointment.businessName || 'Business'} accepted your booking request.`,
              at: acceptedAt || appointmentDate || createdAt || now,
            },
          ];
        }

        if (['not-completed', 'cancelled'].includes(appointment.status)) {
          return [
            {
              id: `${appointment.id}:declined`,
              type: 'declined',
              title: 'Booking declined',
              message: `${appointment.businessName || 'Business'} declined your request.`,
              at: declinedAt || appointmentDate || createdAt || now,
            },
          ];
        }

        if (appointment.status === 'pending' && appointmentDate && appointmentDate < now) {
          return [
            {
              id: `${appointment.id}:retry`,
              type: 'retry',
              title: 'TRY AGAIN',
              message: `No business response was received in time for ${appointment.businessName || 'this booking'}.`,
              at: appointmentDate,
            },
          ];
        }
      }

      if (appointment.businessId === currentUser.uid && appointment.status === 'pending') {
        return [
          {
            id: `${appointment.id}:pending-business`,
            type: 'pending',
            title: 'New booking request',
            message: `${appointment.userName || 'A customer'} requested ${appointment.service || 'a booking'}.`,
            at: createdAt || appointmentDate || now,
          },
        ];
      }

      return [];
    });

    return notifications.sort((a, b) => toDateSafe(b.at).getTime() - toDateSafe(a.at).getTime());
  };

  const updateAppointment = (appointmentId, updater) => {
    const nextAppointments = appointmentsWithResolvedStatus.map((appointment) => {
      if (appointment.id !== appointmentId) return appointment;
      return updater(appointment);
    });
    persistAppointments(nextAppointments);
  };

  const createAppointmentRequest = async (appointmentPayload) => {
    if (appointmentPayload.userAccountType === 'business') {
      throw new Error('Business accounts are not allowed to book appointments');
    }

    if (appointmentPayload.userId === appointmentPayload.businessId) {
      throw new Error('You cannot book your own business');
    }

    if (accessToken) {
      const created = await createAppointment(accessToken, {
        ...appointmentPayload,
        appointmentDate:
          appointmentPayload.appointmentDate instanceof Date
            ? appointmentPayload.appointmentDate.toISOString()
            : appointmentPayload.appointmentDate,
        status: mapUiStatusToBackend(appointmentPayload.status || 'pending'),
      });
      const hydrated = hydrateAppointment(created);
      setAppointments((previous) => [hydrated, ...previous.filter((item) => item.id !== hydrated.id)]);
      return hydrated;
    }

    const appointmentId = saveLocalAppointment(appointmentPayload);
    return { id: appointmentId };
  };

  const acceptAppointment = async (appointmentId) => {
    if (accessToken) {
      const updated = await decideAppointment(accessToken, appointmentId, 'accept');
      const hydrated = hydrateAppointment(updated);
      setAppointments((previous) => previous.map((item) => (item.id === appointmentId ? hydrated : item)));
      return;
    }

    updateAppointment(appointmentId, (appointment) => ({
      ...appointment,
      status: 'accepted',
      acceptedAt: createTimestamp(new Date()),
      declinedAt: null,
    }));
  };

  const declineAppointment = async (appointmentId) => {
    if (accessToken) {
      const updated = await decideAppointment(accessToken, appointmentId, 'decline');
      const hydrated = hydrateAppointment(updated);
      setAppointments((previous) => previous.map((item) => (item.id === appointmentId ? hydrated : item)));
      return;
    }

    updateAppointment(appointmentId, (appointment) => ({
      ...appointment,
      status: 'not-completed',
      declinedAt: createTimestamp(new Date()),
    }));
  };

  const leaveAppointmentReview = async (appointmentId, review) => {
    if (accessToken) {
      const updated = await reviewAppointment(accessToken, appointmentId, review);
      const hydrated = hydrateAppointment(updated);
      setAppointments((previous) => previous.map((item) => (item.id === appointmentId ? hydrated : item)));
      return;
    }

    updateAppointment(appointmentId, (appointment) => ({
      ...appointment,
      review: {
        rating: Math.max(1, Math.min(5, Number(review.rating) || 5)),
        comment: String(review.comment || '').trim(),
      },
      reviewAt: createTimestamp(new Date()),
    }));
  };

  const value = {
    appointments: appointmentsWithResolvedStatus,
    businesses,
    loading,
    userAppointments,
    ownerAppointments,
    getCurrentQueuePosition,
    getEstimatedWaitTime,
    createAppointmentRequest,
    acceptAppointment,
    declineAppointment,
    leaveAppointmentReview,
    getQueueInsight,
    getAppointmentTimeline,
    getUserNotifications,
    initializeMockData,
  };

  return <QueueContext.Provider value={value}>{children}</QueueContext.Provider>;
};

const saveLocalAppointment = (appointment) => {
  if (appointment.userAccountType === 'business') {
    throw new Error('Business accounts are not allowed to book appointments');
  }

  if (appointment.userId && appointment.businessId && appointment.userId === appointment.businessId) {
    throw new Error('You cannot book your own business');
  }

  const existing = JSON.parse(localStorage.getItem(APPOINTMENTS_KEY) || '[]');
  const nextAppointment = {
    ...appointment,
    id: crypto.randomUUID(),
    status: appointment.status || 'pending',
    createdAt: createTimestamp(new Date()),
    appointmentDate: appointment.appointmentDate,
    acceptedAt: null,
    declinedAt: null,
    completedAt: null,
    reviewAt: null,
    review: null,
  };
  existing.push(nextAppointment);
  localStorage.setItem(APPOINTMENTS_KEY, JSON.stringify(existing));
  return nextAppointment.id;
};