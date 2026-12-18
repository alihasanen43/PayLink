import Decimal from 'decimal.js';

/** Business rules from brief section 2.6. Values come from the environment, not code. */
export interface PaymentRules {
  dailyLimit: { BASIC: Decimal; VERIFIED: Decimal };
  minimumPayment: Decimal;
  maximumPayment: Decimal;
  velocity: { maxPayments: number; windowSeconds: number; blockMinutes: number };
  billerTimeoutMs: number;
  requeryDelaysMinutes: number[];
  /** How long a TopUpNet payment may wait for its callback before it becomes Unknown (Q-24). */
  callbackWindowMinutes: number;
  businessDayTimeZone: string;
}

type Env = Record<string, string | undefined>;

function decimalFrom(env: Env, key: string, fallback: string): Decimal {
  const raw = env[key] ?? fallback;
  try {
    const value = new Decimal(raw);
    if (!value.isFinite() || value.isNegative()) throw new Error();
    return value;
  } catch {
    throw new Error(`Invalid ${key}: expected a non-negative decimal, got "${raw}"`);
  }
}

function positiveIntFrom(env: Env, key: string, fallback: number): number {
  const raw = env[key];
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`Invalid ${key}: expected a positive integer, got "${raw}"`);
  }
  return value;
}

export function loadPaymentRules(env: Env = process.env): PaymentRules {
  return {
    dailyLimit: {
      BASIC: decimalFrom(env, 'PAYMENT_DAILY_LIMIT_BASIC', '5000'),
      VERIFIED: decimalFrom(env, 'PAYMENT_DAILY_LIMIT_VERIFIED', '30000'),
    },
    minimumPayment: decimalFrom(env, 'PAYMENT_MIN_AMOUNT', '5'),
    maximumPayment: decimalFrom(env, 'PAYMENT_MAX_AMOUNT', '10000'),
    velocity: {
      maxPayments: positiveIntFrom(env, 'PAYMENT_VELOCITY_MAX', 5),
      windowSeconds: positiveIntFrom(env, 'PAYMENT_VELOCITY_WINDOW_SECONDS', 60),
      blockMinutes: positiveIntFrom(env, 'PAYMENT_BLOCK_MINUTES', 10),
    },
    billerTimeoutMs: positiveIntFrom(env, 'BILLER_REQUEST_TIMEOUT_MS', 10_000),
    requeryDelaysMinutes: [1, 5, 15],
    callbackWindowMinutes: positiveIntFrom(env, 'PAYMENT_CALLBACK_WINDOW_MINUTES', 10),
    businessDayTimeZone: env.PAYMENT_BUSINESS_TIMEZONE ?? 'Africa/Cairo',
  };
}

function zonedParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
    second: get('second'),
  };
}

function offsetMs(date: Date, timeZone: string): number {
  const p = zonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** The instant at which the current business day (in the given zone) began. */
export function startOfBusinessDay(now: Date, timeZone: string): Date {
  const p = zonedParts(now, timeZone);
  const localMidnightAsUtc = Date.UTC(p.year, p.month - 1, p.day);
  let guess = new Date(localMidnightAsUtc - offsetMs(now, timeZone));
  // Re-evaluate the offset at the candidate instant to cope with DST changes.
  guess = new Date(localMidnightAsUtc - offsetMs(guess, timeZone));
  return guess;
}
