import type { Language } from './i18n';

export type Theme = 'light' | 'dark' | 'system';
export type Role = 'Super Admin' | 'Manager' | 'Member' | 'Pending';
export type Slot = 'breakfast' | 'lunch' | 'dinner';
export type SlotCounts = Record<Slot, number>;
export type ExpenseType = 'Meal' | 'Joint' | 'Single';

export const PERMISSIONS = [
  'canManageMeals',
  'canManageExpenses',
  'canManageDeposits',
  'canManageNotices',
  'canManageBazaar',
] as const;
export type Permission = (typeof PERMISSIONS)[number];
export type Permissions = Record<Permission, boolean>;

export type TabKey = 'addMeal' | 'addExpense' | 'addDeposit' | 'history' | 'ledger';
export type VisibleTabs = Record<TabKey, boolean>;

export type Result<T = object> = ({ success: true } & T) | { success: false; error: string };

export interface Me {
  _id: string;
  name: string;
  email: string;
  role: Role;
  photoURL?: string;
  permissions: Permissions;
  mess: {
    _id: string;
    name: string;
    code: string;
    suspended: boolean;
    visibleTabs: VisibleTabs;
    /** Latest time to ask for today's meals, as HH:MM. Empty means any time. */
    mealCutoff: string;
    subscribed: boolean;
    subscriptionExpiresAt: string | null;
  } | null;
  language?: Language;
  theme?: Theme;
  announcement: string;
}

export interface Person {
  _id: string;
  name: string;
  role?: Role;
  photoURL?: string;
}

export interface Member extends Person {
  email: string;
  role: Role;
  permissions: Permissions;
  /** Only for the manager: whether a phone or browser of this person receives notifications. */
  reachable?: boolean;
}

export interface MemberStat {
  _id: string;
  name: string;
  photoURL?: string;
  role: Role;
  totalMeal: number;
  mealCost: number;
  singleCost: number;
  jointCost: number;
  totalCost: number;
  deposit: number;
  balance: number;
}

export interface MonthStats {
  monthId: string;
  monthName: string;
  startDate: string;
  isActive: boolean;
  totalMeals: number;
  totalDeposit: number;
  totalExpense: number;
  balance: number;
  mealExpenses: number;
  jointExpenses: number;
  singleExpenses: number;
  mealRate: number;
}

export interface MonthReport {
  stats: MonthStats;
  members: MemberStat[];
  /** Entries of people who are no longer in the mess, in one row. */
  former: MemberStat | null;
}

export type DaybookKind = ExpenseType | 'Deposit' | 'Meals';
export interface DaybookLine {
  /** YYYY-MM-DD in Dhaka. */
  day: string;
  kind: DaybookKind;
  /** What the money was spent on. Empty for meals and deposits. */
  text: string;
  /** Whom it belongs to. Empty when it is for the whole mess. */
  people: string[];
  /** Taka, or the number of meals. */
  amount: number;
}
/** The running month day by day, oldest first. */
export interface Daybook {
  monthName: string;
  lines: DaybookLine[];
}

export interface Month {
  _id: string;
  name: string;
  startDate: string;
  createdAt: string;
  isActive: boolean;
}

export interface Expense {
  _id: string;
  type: ExpenseType;
  amount: number;
  description: string;
  date: string;
  userId?: string | null;
  sharedBetween: string[];
}

export interface LedgerEntry {
  _id: string;
  kind: 'meal' | 'deposit' | 'expense';
  expenseType?: ExpenseType;
  date: string;
  memberName: string;
  description: string;
  amount: number;
  slots?: SlotCounts;
  userId?: string | null;
}

export interface Notice {
  _id: string;
  title: string;
  content: string;
  createdAt: string;
  createdBy: Person | null;
  acknowledgedBy: Person[];
}

export interface Notification {
  _id: string;
  title: string;
  message: string;
  url: string;
  createdAt: string;
  read: boolean;
}

export interface Schedule {
  _id: string;
  userId: Person | null;
  fromDate: string;
  toDate: string;
  status: 'Pending' | 'Approved' | 'Completed';
}

export interface ChecklistItem {
  _id: string;
  item: string;
  isCompleted: boolean;
}

export interface Contact {
  _id: string;
  designation: string;
  name: string;
  phone: string;
}

export interface MealRequest extends SlotCounts {
  _id: string;
  date: string;
  userId: Person | null;
}

export interface DayMeals {
  day: string;
  meals: SlotCounts;
  pending: SlotCounts | null;
}

export interface MenuInfo {
  menu: Record<Slot, string>;
  averages: SlotCounts;
  mine: SlotCounts;
  raters: ({ name: string } & SlotCounts)[];
}

export interface Home {
  report: MonthReport | null;
  schedules: Schedule[];
  checklist: ChecklistItem[];
  contacts: Contact[];
  notices: Notice[];
  menu: MenuInfo;
  myMeals: { today: DayMeals; tomorrow: DayMeals };
  mealRequests: MealRequest[];
  days: DayStat[];
  activity: LedgerEntry[];
  openPolls: number;
}

export interface DayStat {
  day: string;
  meals: number;
  breakfast: number;
  lunch: number;
  dinner: number;
  mine: number;
  spent: number;
  deposited: number;
}

export interface Insights {
  report: MonthReport | null;
  days: DayStat[];
  topExpenses: { label: string; total: number; count: number }[];
  months: MonthStats[];
}

export interface Poll {
  _id: string;
  question: string;
  closed: boolean;
  createdAt: string;
  createdBy: { _id: string; name: string } | null;
  options: { _id: string; text: string; votes: { _id: string; name: string }[] }[];
}

/** What changed: everything, only the chat, or only the notifications. */
export type LiveKind = 'all' | 'chat' | 'note';

export interface CallInfo {
  _id: string;
  isGroup: boolean;
  caller: Person;
  /** Ids of those in the call. */
  people: string[];
  invited: string[];
}
/** Connection details that two phones exchange. */
export interface CallSignal {
  /** Tells a repeated signal from a new one. */
  id?: string;
  /** The connection it belongs to. */
  link?: string;
  sdp?: { type: 'offer' | 'answer'; sdp?: string };
  candidates?: { candidate?: string; sdpMid?: string | null; sdpMLineIndex?: number | null }[];
  /** The other side should connect again. */
  restart?: boolean;
}
export type CallEvent = { kind: 'call' } & (
  | { type: 'ring'; call: CallInfo }
  | { type: 'answered'; callId: string; device: string }
  | { type: 'joined'; callId: string; userId: string }
  | { type: 'left'; callId: string; userId: string }
  | { type: 'signal'; callId: string; from: string; data: CallSignal }
  | { type: 'ended'; callId: string; reason: 'ended' | 'declined' | 'missed' }
);

/** What the open connection to the server can say. */
export type LiveEvent =
  | { kind: LiveKind }
  | { kind: 'message'; message: ChatMessage }
  | { kind: 'read'; by: string }
  | { kind: 'typing'; by: string; name: string; room: string }
  | { kind: 'support'; userId: string; message?: SupportMessage }
  | CallEvent;

export interface SupportMessage {
  _id: string;
  clientId: string;
  fromSupport: boolean;
  text: string;
  isRead: boolean;
  createdAt: string;
  /** Only in old messages, and only for support. */
  senderName?: string;
}
export interface SupportThread {
  _id: string;
  name: string;
  email: string;
  photoURL?: string;
  messName: string | null;
  text: string;
  fromSupport: boolean;
  at: string;
  unread: number;
}

export interface Live {
  notifications: Notification[];
  unreadChat: number;
  unreadSupport: number;
}

export interface ChatMessage {
  _id: string;
  senderId: Person | null;
  receiverId?: Person | null;
  message: string;
  isRead: boolean;
  createdAt: string;
  /** Made by the sender's browser, so that a message sent twice is saved once. */
  clientId?: string;
  replyTo?: { _id: string; name: string; text: string };
  /** This line stands for a call. */
  call?: { answered: boolean; seconds: number };
  deletedAt?: string;
}

export interface Chat {
  group: ChatMessage[];
  direct: ChatMessage[];
  /** When this person last read the group chat. */
  groupRead: string;
}

export interface SubscriptionRequest {
  _id: string;
  messId: { _id: string; name: string; code: string } | null;
  userId: { _id: string; name: string; email: string } | null;
  paymentMethod: string;
  senderPhone: string;
  trxId: string;
  amount: number;
  /** What was paid for. */
  months: number;
  /** What the admin gave. Missing in old payments. */
  grantedMonths?: number;
  status: 'Pending' | 'Approved' | 'Rejected';
  adminNote?: string;
  createdAt: string;
}

export interface Subscription {
  active: boolean;
  expired: boolean;
  expiresAt: string | null;
  request: SubscriptionRequest | null;
  history: SubscriptionEntry[];
  plans: Plan[];
  paymentNumber: string;
}

/** A payment or a change of the end date. */
export interface SubscriptionEntry {
  _id: string;
  kind: 'payment' | 'trial' | 'added' | 'reduced' | 'set' | 'ended';
  at: string;
  before: string | null;
  after: string | null;
  months: number | null;
  days: number | null;
  /** Only for payments. */
  status: SubscriptionRequest['status'] | null;
  amount: number | null;
  method: string | null;
  trxId: string | null;
  note: string;
  by: string;
}

export interface Plan {
  months: number;
  price: number;
}

export interface PlatformSettings {
  paymentNumber: string;
  plans: Plan[];
  signupsOpen: boolean;
  /** Free days for a new mess. */
  trialDays: number;
  /** Shown at the top of every page. Empty means none. */
  announcement: string;
}

export interface AdminMess {
  _id: string;
  name: string;
  code: string;
  status: 'Active' | 'Suspended';
  createdAt: string;
  memberCount: number;
  creator: { name: string; email: string } | null;
  subscriptionExpiresAt: string | null;
  /** Date of the newest meal, or null when there are none. */
  lastMeal: string | null;
}

export interface AdminMessDetail {
  members: { _id: string; name: string; email: string; role: Role }[];
  report: MonthReport | null;
  days: DayStat[];
  history: SubscriptionEntry[];
}

export interface AdminUserDetail {
  meals: number;
  deposits: number;
  expenses: number;
  messages: number;
  /** Members who can take over, when the mess would be left without a manager. */
  heirs: { _id: string; name: string }[];
}

export interface AdminUser {
  _id: string;
  name: string;
  email: string;
  role: Role;
  photoURL?: string;
  blocked: boolean;
  messId: string | null;
  messName: string | null;
  createdAt: string;
}

export interface AdminData {
  messes: AdminMess[];
  users: AdminUser[];
  requests: SubscriptionRequest[];
}

export interface AdminMonth {
  /** YYYY-MM */
  month: string;
  users: number;
  messes: number;
  revenue: number;
  payments: number;
}

export interface AdminInsights {
  totals: { meals: number; deposits: number; expenses: number; messages: number; revenue: number; devices: number };
  months: AdminMonth[];
  /** The last 30 days. */
  days: { day: string; meals: number; messages: number; spent: number }[];
  methods: { label: string; count: number; total: number }[];
  plans: { months: number; count: number; total: number }[];
  topMesses: { _id: string; name: string; meals: number }[];
}

export interface AdminLogRow {
  _id: string;
  actorName: string;
  action: string;
  detail: string;
  createdAt: string;
}

export interface AdminSystem {
  /** Round trip to the database in milliseconds. */
  latency: number;
  uptime: number;
  dataSize: number;
  storageSize: number;
  indexSize: number;
  collections: { name: string; count: number; size: number }[];
}
