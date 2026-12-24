import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongoose';
import { SUPPORT_EMAIL } from '@/lib/config';
import User from '@/models/User';
import { AppError, SESSION_COOKIE, verifyIdToken } from '@/server/session';
import { notifySuperAdmins } from '@/server/notify';

const superAdminEmail = (process.env.SUPER_ADMIN_EMAIL || SUPPORT_EMAIL).toLowerCase();

/** Exchanges a Firebase ID token for an httpOnly cookie, creating the account on first login. */
export async function POST(request: NextRequest) {
  try {
    const { token, name } = await request.json();
    if (typeof token !== 'string') throw new AppError('লগইন তথ্য পাওয়া যায়নি।', 401);
    const identity = await verifyIdToken(token).catch(() => {
      throw new AppError('লগইন যাচাই করা যায়নি।', 401);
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
    return NextResponse.json({ error: 'সার্ভারের সাথে সংযোগ করা যায়নি।' }, { status: 500 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.delete(SESSION_COOKIE);
  return response;
}

async function createUser(identity: Awaited<ReturnType<typeof verifyIdToken>>, chosenName: string) {
  const name = chosenName || identity.name || identity.email.split('@')[0];

  // The same person may return with a new Firebase account. Only a verified email proves that.
  const existing = await User.findOne({ email: identity.email });
  if (existing) {
    if (!identity.emailVerified) throw new AppError('এই ইমেইলে আগে থেকেই অ্যাকাউন্ট আছে। ইমেইল যাচাই করুন।', 409);
    existing.firebaseUid = identity.uid;
    await existing.save();
    return;
  }

  const isSuperAdmin = identity.emailVerified && identity.email === superAdminEmail;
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
  if (!isSuperAdmin) await notifySuperAdmins('নতুন সাইন-আপ', `${name} (${identity.email}) রেজিস্ট্রেশন করেছেন।`);
}
