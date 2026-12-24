import mongoose, { Schema } from 'mongoose';

const PollSchema = new Schema({
  messId: { type: Schema.Types.ObjectId, ref: 'Mess', required: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  question: { type: String, required: true },
  options: [{ text: { type: String, required: true }, votes: [{ type: Schema.Types.ObjectId, ref: 'User' }] }],
  closed: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});
PollSchema.index({ messId: 1, createdAt: -1 });

export default mongoose.models.Poll || mongoose.model('Poll', PollSchema);
