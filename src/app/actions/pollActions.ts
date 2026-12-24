'use server';

import { Types } from 'mongoose';
import Poll from '@/models/Poll';
import { notify } from '@/server/notify';
import { id, run, text } from '@/server/run';
import { AppError, type MessActor, requireMess } from '@/server/session';

const OPEN_POLLS = 5;

export async function createPoll(question: string, options: string[]) {
  return run(async (actor) => {
    requireMess(actor);
    const title = text(question, 'Question', 160);
    const choices = [...new Set((Array.isArray(options) ? options : []).map((option) => String(option).trim()).filter(Boolean))];
    if (choices.length < 2 || choices.length > 6) throw new AppError('Give between 2 and 6 different answers.');
    if ((await Poll.countDocuments({ messId: actor.mess.id, closed: false })) >= OPEN_POLLS) {
      throw new AppError('Too many polls are open. Close one first.');
    }
    await Poll.create({
      messId: actor.mess.id, createdBy: actor.id, question: title,
      options: choices.map((choice) => ({ text: text(choice, 'Answer', 80), votes: [] })),
    });
    await notify('New poll', title, { messId: actor.mess.id });
  });
}

/** One vote per person. Voting again moves the vote. */
export async function vote(pollId: string, optionId: string) {
  return run(async (actor) => {
    requireMess(actor);
    const filter = { _id: id(pollId), messId: actor.mess.id, closed: false, 'options._id': id(optionId) };
    const voter = new Types.ObjectId(actor.id);
    const others = { $filter: { input: '$$option.votes', cond: { $ne: ['$$this', voter] } } };
    const votes = { $cond: [{ $eq: ['$$option._id', new Types.ObjectId(optionId)] }, { $concatArrays: [others, [voter]] }, others] };
    const { matchedCount } = await Poll.updateOne(
      filter,
      [{ $set: { options: { $map: { input: '$options', as: 'option', in: { $mergeObjects: ['$$option', { votes }] } } } } }],
      { updatePipeline: true },
    );
    if (!matchedCount) throw new AppError('This poll is closed.');
  });
}

const ownPoll = (actor: MessActor, pollId: string) => ({
  _id: id(pollId),
  messId: actor.mess.id,
  ...(actor.isManager || actor.isSuperAdmin ? {} : { createdBy: actor.id }),
});

export async function closePoll(pollId: string) {
  return run(async (actor) => {
    requireMess(actor);
    const poll = await Poll.findOneAndUpdate({ ...ownPoll(actor, pollId), closed: false }, { closed: true });
    if (poll) await notify('Poll closed', poll.question, { messId: actor.mess.id });
  });
}

export async function deletePoll(pollId: string) {
  return run(async (actor) => {
    requireMess(actor);
    const poll = await Poll.findOneAndDelete(ownPoll(actor, pollId));
    if (poll) await notify('Poll deleted', poll.question, { messId: actor.mess.id });
  });
}
