export class LocalTimestamp {
  constructor(value) {
    this.iso = value instanceof Date ? value.toISOString() : value;
  }

  toDate() {
    return new Date(this.iso);
  }

  toJSON() {
    return this.iso;
  }
}

export const createTimestamp = (value) => new LocalTimestamp(value);

export const reviveTimestamp = (value) => {
  if (typeof value === 'string') {
    return new LocalTimestamp(value);
  }

  if (value && typeof value === 'object' && 'iso' in value) {
    return new LocalTimestamp(value.iso);
  }

  return value;
};