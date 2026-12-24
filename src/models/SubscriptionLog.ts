import mongoose, { Schema } from 'mongoose';

/** Every change to the end date of a subscription: how it was before, how it is now, and why. */
const SubscriptionLogSchema = new Schema({
  messId: { type: Schema.Types.ObjectId, ref: 'Mess', required: true },
  kind: { type: String, enum: ['payment', 'trial', 'added', 'reduced', 'set', 'ended'], required: true },
  before: { type: Date, default: null },
  after: { type: Date, required: true },
  months: { type: Number },
  days: { type: Number },
  /** The payment that gave the time. */
  requestId: { type: Schema.Types.ObjectId, ref: 'SubscriptionRequest' },
  note: { type: String, default: '' },
  actorName: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now },
});
SubscriptionLogSchema.index({ messId: 1, createdAt: -1 });

export default mongoose.models.SubscriptionLog || mongoose.model('SubscriptionLog', SubscriptionLogSchema);
