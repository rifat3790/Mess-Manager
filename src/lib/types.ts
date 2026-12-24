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
    subscribed: boolean;
  } | null;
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
}

export interface MemberStat {
  _id: string;
  name: string;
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
}

export interface Live {
  notifications: Notification[];
  unreadChat: number;
}

export interface ChatMessage {
  _id: string;
  senderId: Person | null;
  receiverId?: Person | null;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface Chat {
  group: ChatMessage[];
  direct: ChatMessage[];
}

export interface SubscriptionRequest {
  _id: string;
  messId: { _id: string; name: string; code: string } | null;
  userId: { _id: string; name: string; email: string } | null;
  paymentMethod: string;
  senderPhone: string;
  trxId: string;
  amount: number;
  months: number;
  status: 'Pending' | 'Approved' | 'Rejected';
  adminNote?: string;
  createdAt: string;
  messages: { senderRole: 'Super Admin' | 'User'; senderName: string; text: string; createdAt: string }[];
}

export interface Subscription {
  active: boolean;
  expired: boolean;
  expiresAt: string | null;
  daysLeft: number;
  request: SubscriptionRequest | null;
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
  subscribed: boolean;
}

export interface AdminUser {
  _id: string;
  name: string;
  email: string;
  role: Role;
  messName: string | null;
  createdAt: string;
}

export interface AdminData {
  totals: { messes: number; users: number; meals: number; deposits: number; expenses: number };
  messes: AdminMess[];
  users: AdminUser[];
  requests: SubscriptionRequest[];
  db: { dataSize: number; storageSize: number; indexSize: number; objects: number; collections: number };
}
