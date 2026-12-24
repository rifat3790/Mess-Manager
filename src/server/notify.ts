import 'server-only';
import Notification from '@/models/Notification';
import User from '@/models/User';

interface Target {
  /** Everyone in this mess, or just the context when userId is set. */
  messId?: string;
  /** One person only. */
  userId?: string;
}

/** A failed notification must never undo the work it reports on. */
export async function notify(title: string, message: string, target: Target) {
  try {
    await Notification.create({ title, message, ...target });
  } catch (error) {
    console.error('Notification failed', error);
  }
}

export async function notifySuperAdmins(title: string, message: string) {
  const admins = await User.find({ role: 'Super Admin' }).select('_id').lean();
  await Promise.all(admins.map((admin) => notify(title, message, { userId: String(admin._id) })));
}
