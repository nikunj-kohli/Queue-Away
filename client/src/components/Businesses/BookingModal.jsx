import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CalendarDays, Clock3, MapPin, X, BadgeIndianRupee } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useQueue } from '../../contexts/QueueContext.jsx';
import { formatISTDateTime, generateISTSlots, parseISTDateTime, toISTDateString } from '../../utils/istTime.js';

const MIN_BOOKING_LEAD_MS = 60 * 60 * 1000;

const BookingModal = ({ business, onClose, onBooked }) => {
  const { currentUser } = useAuth();
  const { createAppointmentRequest } = useQueue();
  const [date, setDate] = useState(toISTDateString());
  const [slot, setSlot] = useState('09:00');
  const [service, setService] = useState('General Booking');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const slots = useMemo(() => generateISTSlots(date), [date]);
  const minimumBookTime = useMemo(() => new Date(now + MIN_BOOKING_LEAD_MS), [now]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNow(Date.now());
    }, 30000);

    return () => window.clearInterval(intervalId);
  }, []);

  const isSlotUnavailable = (slotValue) => parseISTDateTime(date, slotValue) < minimumBookTime;

  const firstAvailableSlot = useMemo(
    () => slots.find((item) => !isSlotUnavailable(item.value))?.value || '',
    [slots, date, minimumBookTime]
  );

  useEffect(() => {
    if (!slots.find((item) => item.value === slot) || isSlotUnavailable(slot)) {
      setSlot(firstAvailableSlot);
    }
  }, [date, slots, slot, firstAvailableSlot, minimumBookTime]);

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!currentUser) {
      toast.error('Please sign in to book a business');
      return;
    }

    if (currentUser.accountType === 'business') {
      toast.error('Business accounts cannot book appointments');
      return;
    }

    if (!slot || isSlotUnavailable(slot)) {
      toast.error('Please pick an available slot at least 1 hour from now');
      return;
    }

    setSubmitting(true);

    try {
      const selectedDateTime = parseISTDateTime(date, slot);
      const appointment = await createAppointmentRequest({
        userId: currentUser.uid,
        userName: currentUser.displayName || currentUser.email || 'Customer',
        userAccountType: currentUser.accountType || 'customer',
        businessId: business.ownerId,
        businessName: business.name,
        service,
        notes,
        status: 'pending',
        queuePosition: 1,
        appointmentDate: selectedDateTime,
      });

      toast.success(`Booked for ${formatISTDateTime(selectedDateTime)} IST`);
      onBooked?.(appointment?.id || null);
      onClose();
    } catch (error) {
      toast.error(error.message || 'Failed to book slot');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="apple-glass-card w-full max-w-2xl overflow-hidden"
      >
        <div className="flex items-start justify-between gap-4 border-b px-6 py-5" style={{ borderColor: 'var(--border-color)' }}>
          <div>
            <div className="inline-flex items-center space-x-2 rounded-full px-3 py-1 text-xs mb-3" style={{ background: 'rgba(59,130,246,0.12)', color: 'var(--accent-primary)' }}>
              <BadgeIndianRupee className="w-3 h-3" />
              <span>IST booking</span>
            </div>
            <h2 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
              Book {business.name}
            </h2>
            <p className="mt-1" style={{ color: 'var(--text-secondary)' }}>
              Pick a day and slot in Indian Standard Time.
            </p>
          </div>
          <button type="button" onClick={onClose} className="apple-button-secondary p-2">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-6 px-6 py-6">
          <div className="space-y-5">
            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>Business</label>
              <div className="apple-input flex items-center space-x-3">
                <MapPin className="w-4 h-4" style={{ color: 'var(--text-tertiary)' }} />
                <span>{business.address || 'Address not listed'}</span>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>Select Date</label>
              <div className="relative">
                <CalendarDays className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: 'var(--text-tertiary)' }} />
                <input
                  type="date"
                  min={toISTDateString()}
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  className="apple-input w-full pl-10"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>Service</label>
              <input
                type="text"
                value={service}
                onChange={(event) => setService(event.target.value)}
                className="apple-input w-full"
                placeholder="General booking"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>Notes</label>
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                className="apple-input w-full"
                rows={4}
                placeholder="Any preferences or special instructions"
              />
            </div>
          </div>

          <div className="space-y-5">
            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: 'var(--text-primary)' }}>Select Slot</label>
              <div className="grid grid-cols-3 gap-2 max-h-[260px] overflow-y-auto pr-1">
                {slots.map((item) => (
                  (() => {
                    const unavailable = isSlotUnavailable(item.value);
                    return (
                  <button
                    key={item.value}
                    type="button"
                    disabled={unavailable}
                    onClick={() => setSlot(item.value)}
                    className={`rounded-lg border px-3 py-2 text-sm transition-all duration-200 ${
                      unavailable
                        ? 'border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed opacity-75'
                        : slot === item.value
                        ? 'border-blue-500 bg-blue-50 text-blue-700'
                        : 'border-gray-200 bg-white text-gray-700'
                    }`}
                  >
                    <Clock3 className="mx-auto mb-1 w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                    );
                  })()
                ))}
              </div>
              <p className="mt-2 text-xs" style={{ color: 'var(--text-tertiary)' }}>
                Slots less than 1 hour from current IST time are unavailable.
              </p>
            </div>

            <div className="apple-glass-card p-4">
              <p className="text-sm uppercase tracking-wide mb-2" style={{ color: 'var(--text-tertiary)' }}>Summary</p>
              <div className="space-y-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
                <div className="flex justify-between gap-4">
                  <span>Date</span>
                  <span>{date}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span>Slot</span>
                  <span>{slots.find((item) => item.value === slot)?.label || slot}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span>Time zone</span>
                  <span>IST</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span>Booked by</span>
                  <span>{currentUser?.displayName || currentUser?.email || 'User'}</span>
                </div>
              </div>
            </div>

            <button type="submit" disabled={submitting || !slot} className="apple-button w-full disabled:opacity-60 disabled:cursor-not-allowed">
              {submitting ? 'Booking...' : 'Confirm Booking'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

export default BookingModal;
