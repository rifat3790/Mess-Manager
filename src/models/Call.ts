import mongoose, { Schema } from 'mongoose';

/** An audio call. The sound goes directly between the phones; this only keeps track of who is in it. */
const CallSchema = new Schema({
  messId: { type: Schema.Types.ObjectId, ref: 'Mess', required: true },
  callerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  isGroup: { type: Boolean, required: true },
  invited: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  /** Who is in the call now. `device` is one browser tab. */
  people: [{ _id: false, userId: { type: Schema.Types.ObjectId, ref: 'User' }, device: String, seenAt: Date }],
  answeredAt: { type: Date },
  endedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now, expires: 86_400 },
});

CallSchema.index({ messId: 1, endedAt: 1 });

export default mongoose.models.Call || mongoose.model('Call', CallSchema);
