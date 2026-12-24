import mongoose, { Schema } from 'mongoose';

/** News for certain people, on its way to servers that hold their connections. Gone after a minute. */
const SignalSchema = new Schema({
  to: { type: [String], required: true },
  event: { type: Schema.Types.Mixed, required: true },
  createdAt: { type: Date, default: Date.now, expires: 60 },
});

export default mongoose.models.Signal || mongoose.model('Signal', SignalSchema);
