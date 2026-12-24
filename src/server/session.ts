import 'server-only';
import { cookies } from 'next/headers';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import connectToDatabase from '@/lib/mongoose';
import User from '@/models/User';
import Mess from '@/models/Mess';
import type { Language } from '@/lib/i18n';
import type { Permission, Permissions, Role, Theme } from '@/lib/types';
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
  /** When the person typed their password or chose their Google account, in ms. */
  signedInAt: number;
}

const isBadToken = (error: { code?: string }) => /^ERR_(JW[ST]_|JWKS_NO_MATCHING|JWKS_MULTIPLE|JOSE_ALG|JOSE_NOT)/.test(error.code ?? '');

/** Checks that a Firebase ID token was really issued by Google for this project. */
export async function verifyIdToken(token: string): Promise<TokenIdentity> {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error('NEXT_PUBLIC_FIREBASE_PROJECT_ID is not set');
  const verify = () =>
    jwtVerify(token, googleKeys, {
      algorithms: ['RS256'],
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      clockTolerance: 10,
    });
  const { payload } = await verify().catch((error) => {
    if (isBadToken(error)) throw error;
    // Google's keys could not be loaded. That says nothing about the person, so try once more.
    return verify().catch((again) => {
      if (isBadToken(again)) throw again;
      throw new AppError('The server is busy. Try again in a moment.', 503);
    });
  });
  if (!payload.sub || typeof payload.email !== 'string') throw new AppError('The login details are incomplete.', 401);
  return {
    uid: payload.sub,
    email: payload.email.toLowerCase(),
    emailVerified: payload.email_verified === true,
    name: typeof payload.name === 'string' ? payload.name : '',
    picture: typeof payload.picture === 'string' ? payload.picture : undefined,
    expiresAt: payload.exp ?? 0,
    signedInAt: typeof payload.auth_time === 'number' ? payload.auth_time * 1000 : 0,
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
  readRev: number;
  language?: Language;
  theme?: Theme;
  mess: {
    id: string;
    name: string;
    code: string;
    suspended: boolean;
    subscribed: boolean;
    subscriptionExpiresAt: Date | null;
    subscriptionReminded: string;
    visibleTabs: Record<string, boolean>;
    mealCutoff: string;
    rev: number;
    chatRev: number;
    noteRev: number;
  } | null;
}

/** The end date alone decides. */
export const isSubscribed = (mess: { subscriptionExpiresAt?: Date | null }) =>
  !!mess.subscriptionExpiresAt && new Date(mess.subscriptionExpiresAt) > new Date();

export const toPermissions = (value?: Partial<Permissions> | null) =>
  Object.fromEntries(PERMISSIONS.map((key) => [key, value?.[key] === true])) as Permissions;

/** The signed-in user, read from the verified cookie. Never trust an id sent by the browser. */
export async function getActor(): Promise<Actor> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) throw new AppError('Log in again.', 401);

  let identity: TokenIdentity;
  try {
    identity = await verifyIdToken(token);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('Your session has ended. Log in again.', 401);
  }
  const actor = await findActor(identity);
  if (!actor) throw new AppError('Account not found.', 401);
  return actor;
}

/** Loads Google's keys and connects to the database, so that the login that follows does not wait for it. */
export const warmUp = () => Promise.all([connectToDatabase(), googleKeys.fresh ? null : googleKeys.reload().catch(() => {})]);

/** The account that belongs to a verified login, or null when there is none yet. */
export async function findActor(identity: TokenIdentity): Promise<Actor | null> {
  await connectToDatabase();
  // The person and their mess in one trip to the database. This runs for every request.
  const [user] = await User.aggregate([
    { $match: { firebaseUid: identity.uid } },
    { $lookup: { from: Mess.collection.name, localField: 'messId', foreignField: '_id', as: 'mess' } },
  ]);
  if (!user) return null;

  if (user.blocked) throw new AppError('This account has been blocked. Contact support.', 403);

  const mess = user.mess[0] ?? null;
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
    readRev: user.readRev ?? 0,
    language: user.language,
    theme: user.theme,
    mess: mess && {
      id: String(mess._id),
      name: mess.name,
      code: mess.code,
      suspended: mess.status === 'Suspended',
      subscribed: isSubscribed(mess),
      subscriptionExpiresAt: mess.subscriptionExpiresAt ?? null,
      subscriptionReminded: mess.subscriptionReminded ?? '',
      visibleTabs: mess.visibleTabs ?? {},
      mealCutoff: mess.mealCutoff ?? '',
      rev: mess.rev ?? 0,
      chatRev: mess.chatRev ?? 0,
      noteRev: mess.noteRev ?? 0,
    },
  };
}

export type MessActor = Actor & { mess: NonNullable<Actor['mess']> };

/** An approved member of a mess that is not suspended. */
export function requireMess(actor: Actor): asserts actor is MessActor {
  if (!actor.mess || actor.role === 'Pending') throw new AppError('You are not a member of a mess yet.', 403);
  if (actor.mess.suspended && !actor.isSuperAdmin) throw new AppError('Your mess is suspended.', 403);
}

export function requireManager(actor: Actor): asserts actor is MessActor {
  requireMess(actor);
  if (!actor.isManager && !actor.isSuperAdmin) throw new AppError('Only the manager can do this.', 403);
}

export function requirePermission(actor: Actor, permission: Permission): asserts actor is MessActor {
  requireMess(actor);
  if (!actor.isManager && !actor.isSuperAdmin && !actor.permissions[permission]) {
    throw new AppError('You do not have permission to do this.', 403);
  }
}

export function requireSuperAdmin(actor: Actor) {
  if (!actor.isSuperAdmin) throw new AppError('Only a super admin can do this.', 403);
}

/** Accounts stay readable without a subscription, but cannot be changed. */
export function requireSubscription(actor: MessActor) {
  if (!actor.mess.subscribed && !actor.isSuperAdmin) {
    throw new AppError('This mess has no active subscription. Renew it to add or change entries.', 402);
  }
}
