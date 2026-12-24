'use server';

import ChatMessage from '@/models/ChatMessage';
import User from '@/models/User';
import { id, run, text } from '@/server/run';
import { AppError, requireMess } from '@/server/session';

/** Sends to the whole mess, or to one member when receiverId is given. */
export async function sendMessage(message: string, receiverId?: string) {
  return run(async (actor) => {
    requireMess(actor);
    const body = { senderId: actor.id, messId: actor.mess.id, message: text(message, 'মেসেজ', 1000) };
    if (!receiverId) {
      await ChatMessage.create({ ...body, isGroup: true });
      return;
    }
    const receiver = await User.exists({ _id: id(receiverId), messId: actor.mess.id, role: { $ne: 'Pending' } });
    if (!receiver) throw new AppError('সদস্যটি এই মেসে নেই।');
    await ChatMessage.create({ ...body, receiverId, isGroup: false, isRead: false });
  });
}

export async function markChatRead(senderId?: string) {
  return run(async (actor) => {
    requireMess(actor);
    if (!senderId) {
      await User.updateOne({ _id: actor.id }, { lastGroupChatRead: new Date() });
      return;
    }
    await ChatMessage.updateMany(
      { messId: actor.mess.id, isGroup: false, senderId: id(senderId), receiverId: actor.id, isRead: { $ne: true } },
      { isRead: true },
    );
  });
}
