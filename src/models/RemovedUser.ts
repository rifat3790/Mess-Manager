import mongoose, { Schema } from 'mongoose';

/**
 * Remembers that an account was deleted, so that a phone that is still signed in does not create
 * it again. The id is a one-way hash of the login id, and nothing else about the person is kept.
 */
const RemovedUserSchema = new Schema({
  _id: { type: String, required: true },
  at: { type: Date, required: true },
});

export default mongoose.models.RemovedUser || mongoose.model('RemovedUser', RemovedUserSchema);
