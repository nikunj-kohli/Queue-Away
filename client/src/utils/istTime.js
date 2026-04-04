const IST_TIME_ZONE = 'Asia/Kolkata';
const IST_OFFSET_MINUTES = 330;

const pad = (value) => String(value).padStart(2, '0');

export const getISTNowParts = (baseDate = new Date()) => {
  const utcTime = baseDate.getTime() + baseDate.getTimezoneOffset() * 60000;
  const istDate = new Date(utcTime + IST_OFFSET_MINUTES * 60000);

  return {
    year: istDate.getUTCFullYear(),
    month: istDate.getUTCMonth() + 1,
    day: istDate.getUTCDate(),
    dayOfWeek: istDate.getUTCDay(),
    hours: istDate.getUTCHours(),
    minutes: istDate.getUTCMinutes(),
  };
};

export const formatISTDateTime = (dateValue, options = {}) =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIME_ZONE,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    ...options,
  }).format(new Date(dateValue));

export const toISTDateString = (dateValue = new Date()) => {
  const { year, month, day } = getISTNowParts(dateValue);
  return `${year}-${pad(month)}-${pad(day)}`;
};

export const parseISTDateTime = (dateString, timeString) => new Date(`${dateString}T${timeString}:00+05:30`);

export const generateISTSlots = (dateString, slotMinutes = 30) => {
  const date = dateString || toISTDateString();
  const slots = [];

  for (let hour = 9; hour < 21; hour += 1) {
    for (let minute = 0; minute < 60; minute += slotMinutes) {
      if (hour === 20 && minute > 30) continue;
      const slotHour = pad(hour);
      const slotMinute = pad(minute);
      const dateTime = new Date(`${date}T${slotHour}:${slotMinute}:00+05:30`);
      slots.push({
        value: `${slotHour}:${slotMinute}`,
        label: new Intl.DateTimeFormat('en-IN', {
          timeZone: IST_TIME_ZONE,
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        }).format(dateTime),
        dateTime,
      });
    }
  }

  return slots;
};
