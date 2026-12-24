import mongoose, { Schema } from 'mongoose';

/** What super admins did, and when. */
const AdminLogSchema = new Schema({
  actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  actorName: { type: String, required: true },
  action: { type: String, required: true },
  detail: { type: String, default: '' },
  // Entries older than a year remove themselves.
  createdAt: { type: Date, default: Date.now, expires: 365 * 86_400 },
});

export default mongoose.models.AdminLog || mongoose.model('AdminLog', AdminLogSchema);
