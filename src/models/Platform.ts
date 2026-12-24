import mongoose, { Schema } from 'mongoose';

/** Settings of the whole website, edited in the admin panel. There is one document. */
const PlatformSchema = new Schema({
  _id: { type: String, default: 'platform' },
  paymentNumber: { type: String, required: true },
  plans: [{ _id: false, months: { type: Number, required: true }, price: { type: Number, required: true } }],
  signupsOpen: { type: Boolean, default: true },
  trialDays: { type: Number, default: 0 },
  announcement: { type: String, default: '' },
  updatedAt: { type: Date, default: Date.now },
});

export default mongoose.models.Platform || mongoose.model('Platform', PlatformSchema);
