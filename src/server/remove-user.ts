import 'server-only';
import { createHash } from 'node:crypto';
import type { ClientSession } from 'mongoose';
import BazaarSchedule from '@/models/BazaarSchedule';
import Call from '@/models/Call';
import ChatMessage from '@/models/ChatMessage';
import Deposit from '@/models/Deposit';
import Expense from '@/models/Expense';
import Meal from '@/models/Meal';
import MealRequest from '@/models/MealRequest';
import MenuRating from '@/models/MenuRating';
import Notice from '@/models/Notice';
import Notification from '@/models/Notification';
import Poll from '@/models/Poll';
import PushDevice from '@/models/PushDevice';
import RemovedUser from '@/models/RemovedUser';
import SubscriptionRequest from '@/models/SubscriptionRequest';
import SupportMessage from '@/models/SupportMessage';
import User from '@/models/User';

const keyOf = (firebaseUid: string) => createHash('sha256').update(firebaseUid).digest('hex');

/**
 * Whether this login began before the account was deleted. A phone can stay signed in for months,
 * and must not bring the account back by itself. Signing in again makes a new, empty account.
 */
export async function wasRemoved(identity: { uid: string; signedInAt: number }) {
  const removed = await RemovedUser.findById(keyOf(identity.uid)).lean<{ at: Date }>();
  return !!removed && identity.signedInAt <= removed.at.getTime();
}

/**
 * Deletes a person and everything that is only theirs. Meals, deposits and costs are part of the
 * accounts of the whole mess: they stay without a name, unless `withEntries` says otherwise.
 * One after the other, because a transaction takes one command at a time.
 */
export async function removeUser(session: ClientSession, user: { _id: unknown; firebaseUid: string }, withEntries: boolean) {
  const userId = user._id;
  const options = { session };
  await RemovedUser.updateOne({ _id: keyOf(user.firebaseUid) }, { at: new Date() }, { session, upsert: true });
  await User.deleteOne({ _id: userId }, options);
  await PushDevice.deleteMany({ userId }, options);
  await Notification.deleteMany({ userId }, options);
  await Notification.updateMany({ readBy: userId }, { $pull: { readBy: userId } }, options);
  await SupportMessage.deleteMany({ userId }, options);
  // The payment itself belongs to the mess and to the income. The old messages under it do not.
  await SubscriptionRequest.updateMany({ userId }, { $set: { messages: [], senderPhone: '-' } }, options);

  const theirs = { $or: [{ senderId: userId }, { receiverId: userId }] };
  const messageIds = await ChatMessage.find(theirs).session(session).distinct('_id');
  await ChatMessage.updateMany({ 'replyTo._id': { $in: messageIds } }, { $unset: { replyTo: '' } }, options);
  await ChatMessage.deleteMany(theirs, options);
  await Call.deleteMany({ callerId: userId }, options);
  await Call.updateMany({ invited: userId }, { $pull: { invited: userId, people: { userId } } }, options);

  await MealRequest.deleteMany({ userId }, options);
  await MenuRating.deleteMany({ userId }, options);
  await BazaarSchedule.deleteMany({ userId }, options);
  await Notice.updateMany({ acknowledgedBy: userId }, { $pull: { acknowledgedBy: userId } }, options);
  await Poll.updateMany({ 'options.votes': userId }, { $pull: { 'options.$[].votes': userId } }, options);

  if (!withEntries) return;
  await Meal.deleteMany({ userId }, options);
  await Deposit.deleteMany({ userId }, options);
  await Expense.deleteMany({ $or: [{ type: 'Single', userId }, { type: 'Joint', sharedBetween: { $size: 1, $all: [userId] } }] }, options);
  await Expense.updateMany({ sharedBetween: userId }, { $pull: { sharedBetween: userId } }, options);
  await Expense.updateMany({ userId }, { $unset: { userId: '' } }, options);
}
