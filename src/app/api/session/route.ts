import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongoose';
import { SUPPORT_EMAIL } from '@/lib/config';
import User from '@/models/User';
import { AppError, SESSION_COOKIE, verifyIdToken } from '@/server/session';
import { notifySuperAdmins } from '@/server/notify';
import { wasRemoved } from '@/server/remove-user';
import { getPlatform } from '@/server/platform';

const superAdminEmail = (process.env.SUPER_ADMIN_EMAIL || SUPPORT_EMAIL).toLowerCase();

/** Exchanges a Firebase ID token for an httpOnly cookie, creating the account on first login. */
export async function POST(request: NextRequest) {
  try {
    const { token, name } = await request.json();
    if (typeof token !== 'string') throw new AppError('No login details were received.', 401);
    const identity = await verifyIdToken(token).catch(() => {
      throw new AppError('Your login could not be verified.', 401);
    });

    await connectToDatabase();
    const exists = await User.exists({ firebaseUid: identity.uid });
    if (!exists) await createUser(identity, typeof name === 'string' ? name.trim().slice(0, 60) : '');

    const response = NextResponse.json({ success: true, expiresAt: identity.expiresAt * 1000 });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      expires: new Date(identity.expiresAt * 1000),
    });
    return response;
  } catch (error) {
    if (error instanceof AppError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error(error);
    return NextResponse.json({ error: 'Could not reach the server.' }, { status: 500 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.delete(SESSION_COOKIE);
  return response;
}

async function createUser(identity: Awaited<ReturnType<typeof verifyIdToken>>, chosenName: string) {
  // 410 tells the browser to sign out.
  if (await wasRemoved(identity)) throw new AppError('This account was deleted by an admin.', 410);
  const name = chosenName || identity.name || identity.email.split('@')[0];

  // The same person may return with a new Firebase account. Only a verified email proves that.
  const existing = await User.findOne({ email: identity.email });
  if (existing) {
    if (!identity.emailVerified) throw new AppError('An account with this email already exists. Verify your email.', 409);
    existing.firebaseUid = identity.uid;
    await existing.save();
    return;
  }

  const isSuperAdmin = identity.emailVerified && identity.email === superAdminEmail;
  if (!isSuperAdmin && !(await getPlatform()).signupsOpen) throw new AppError('New sign-ups are closed for now.', 403);
  try {
    await User.create({
      firebaseUid: identity.uid,
      name,
      email: identity.email,
      photoURL: identity.picture,
      role: isSuperAdmin ? 'Super Admin' : 'Pending',
    });
  } catch (error) {
    // Two tabs can sign up at once. The unique index lets only one of them create the user.
    if ((error as { code?: number }).code === 11000) return;
    throw error;
  }
  if (!isSuperAdmin) await notifySuperAdmins('New sign-up', `${name} (${identity.email}) signed up.`);
}
