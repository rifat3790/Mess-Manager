import mongoose, { Schema } from 'mongoose';

/** A phone or browser that agreed to receive notifications. */
const PushDeviceSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  endpoint: { type: String, required: true, unique: true },
  keys: { p256dh: { type: String, required: true }, auth: { type: String, required: true } },
  language: { type: String, enum: ['en', 'bn'], default: 'en' },
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.models.PushDevice || mongoose.model('PushDevice', PushDeviceSchema);
