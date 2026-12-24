import mongoose, { Schema } from 'mongoose';

/** One message between a person and support. Nobody else in the mess can read it. */
const SupportMessageSchema = new Schema({
  /** Whose conversation this is. */
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  fromSupport: { type: Boolean, required: true },
  text: { type: String, required: true },
  clientId: { type: String, required: true },
  isRead: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});

SupportMessageSchema.index({ userId: 1, createdAt: -1 });
SupportMessageSchema.index({ fromSupport: 1, isRead: 1 });
SupportMessageSchema.index({ userId: 1, clientId: 1 }, { unique: true });

export default mongoose.models.SupportMessage || mongoose.model('SupportMessage', SupportMessageSchema);
