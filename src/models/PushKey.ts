import mongoose, { Schema } from 'mongoose';

/** The website's own key pair for sending notifications. Created once, on first use. */
const PushKeySchema = new Schema({
  _id: { type: String, default: 'push' },
  publicKey: { type: String, required: true },
  privateKey: { type: String, required: true },
});

export default mongoose.models.PushKey || mongoose.model('PushKey', PushKeySchema);
