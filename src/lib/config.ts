export const APP_NAME = 'মেস ম্যানেজার';
export const SUPPORT_EMAIL = 'mdrifayethossen@gmail.com';
export const PAYMENT_NUMBER = '01952321390';
export const PAYMENT_METHODS = ['bKash', 'Nagad', 'Rocket'] as const;

/** Prices are looked up on the server, never taken from the browser. */
export const PLANS = [
  { months: 1, price: 20 },
  { months: 2, price: 30 },
  { months: 3, price: 35 },
  { months: 4, price: 40 },
  { months: 5, price: 50 },
  { months: 6, price: 60 },
  { months: 12, price: 100 },
] as const;

/** Older months are deleted when a new month starts. */
export const MONTHS_KEPT = 3;
