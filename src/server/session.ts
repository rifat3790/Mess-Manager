import 'server-only';
import { cookies } from 'next/headers';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import connectToDatabase from '@/lib/mongoose';
import User from '@/models/User';
import Mess from '@/models/Mess';
import type { Permission, Permissions, Role } from '@/lib/types';
import { PERMISSIONS } from '@/lib/types';

export const SESSION_COOKIE = 'mess_session';

/** An error whose message is safe and useful to show to the user. */
export class AppError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const googleKeys = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);

export interface TokenIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture?: string;
  expiresAt: number;
}

/** Checks that a Firebase ID token was really issued by Google for this project. */
export async function verifyIdToken(token: string): Promise<TokenIdentity> {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error('NEXT_PUBLIC_FIREBASE_PROJECT_ID is not set');
  const { payload } = await jwtVerify(token, googleKeys, {
    algorithms: ['RS256'],
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
  });
  if (!payload.sub || typeof payload.email !== 'string') throw new AppError('লগইন তথ্য অসম্পূর্ণ।', 401);
  return {
    uid: payload.sub,
    email: payload.email.toLowerCase(),
    emailVerified: payload.email_verified === true,
    name: typeof payload.name === 'string' ? payload.name : '',
    picture: typeof payload.picture === 'string' ? payload.picture : undefined,
    expiresAt: payload.exp ?? 0,
  };
}

export interface Actor {
  id: string;
  name: string;
  email: string;
  role: Role;
  photoURL?: string;
  permissions: Permissions;
  isSuperAdmin: boolean;
  isManager: boolean;
  lastGroupChatRead: Date;
  mess: {
    id: string;
    name: string;
    code: string;
    suspended: boolean;
    subscribed: boolean;
    visibleTabs: Record<string, boolean>;
  } | null;
}

export const isSubscribed = (mess: { subscriptionStatus?: string; subscriptionExpiresAt?: Date | null }) =>
  mess.subscriptionStatus === 'Active' &&
  !!mess.subscriptionExpiresAt &&
  new Date(mess.subscriptionExpiresAt) > new Date();

export const toPermissions = (value?: Partial<Permissions> | null) =>
  Object.fromEntries(PERMISSIONS.map((key) => [key, value?.[key] === true])) as Permissions;

/** The signed-in user, read from the verified cookie. Never trust an id sent by the browser. */
export async function getActor(): Promise<Actor> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) throw new AppError('আবার লগইন করুন।', 401);

  let identity: TokenIdentity;
  try {
    identity = await verifyIdToken(token);
  } catch {
    throw new AppError('সেশনের মেয়াদ শেষ। আবার লগইন করুন।', 401);
  }

  await connectToDatabase();
  const user = await User.findOne({ firebaseUid: identity.uid }).populate({ path: 'messId', model: Mess }).lean();
  if (!user) throw new AppError('অ্যাকাউন্ট পাওয়া যায়নি।', 401);

  const mess = user.messId;
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    photoURL: user.photoURL ?? identity.picture,
    permissions: toPermissions(user.permissions),
    isSuperAdmin: user.role === 'Super Admin',
    isManager: user.role === 'Manager',
    lastGroupChatRead: user.lastGroupChatRead ?? new Date(0),
    mess: mess && {
      id: String(mess._id),
      name: mess.name,
      code: mess.code,
      suspended: mess.status === 'Suspended',
      subscribed: isSubscribed(mess),
      visibleTabs: mess.visibleTabs ?? {},
    },
  };
}

export type MessActor = Actor & { mess: NonNullable<Actor['mess']> };

/** An approved member of a mess that is not suspended. */
export function requireMess(actor: Actor): asserts actor is MessActor {
  if (!actor.mess || actor.role === 'Pending') throw new AppError('আপনি এখনো কোনো মেসের সদস্য নন।', 403);
  if (actor.mess.suspended && !actor.isSuperAdmin) throw new AppError('আপনার মেসটি স্থগিত আছে।', 403);
}

export function requireManager(actor: Actor): asserts actor is MessActor {
  requireMess(actor);
  if (!actor.isManager && !actor.isSuperAdmin) throw new AppError('শুধু ম্যানেজার এটি করতে পারবেন।', 403);
}

export function requirePermission(actor: Actor, permission: Permission): asserts actor is MessActor {
  requireMess(actor);
  if (!actor.isManager && !actor.isSuperAdmin && !actor.permissions[permission]) {
    throw new AppError('এই কাজের অনুমতি আপনার নেই।', 403);
  }
}

export function requireSuperAdmin(actor: Actor) {
  if (!actor.isSuperAdmin) throw new AppError('শুধু সুপার অ্যাডমিন এটি করতে পারবেন।', 403);
}

/** Accounts stay readable without a subscription, but cannot be changed. */
export function requireSubscription(actor: MessActor) {
  if (!actor.mess.subscribed && !actor.isSuperAdmin) {
    throw new AppError('মেসের সাবস্ক্রিপশন সচল নেই। হিসাব যোগ বা বদল করতে রিনিউ করুন।', 402);
  }
}
