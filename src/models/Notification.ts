import mongoose, { Schema, Document } from 'mongoose';

export interface INotification extends Document {
  title: string;
  message: string;
  url?: string;
  userId?: mongoose.Types.ObjectId;
  messId?: mongoose.Types.ObjectId;
  isRead: boolean;
  createdAt: Date;
}

const NotificationSchema: Schema = new Schema({
  title: { type: String, required: true },
  message: { type: String, required: true },
  url: { type: String },
  userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  messId: { type: Schema.Types.ObjectId, ref: 'Mess', index: true },
  /** For a notification sent to one person. */
  isRead: { type: Boolean, default: false },
  /** For a notification sent to the whole mess: who has read it. */
  readBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  createdAt: { type: Date, default: Date.now },
});

NotificationSchema.index({ userId: 1, createdAt: -1 });
NotificationSchema.index({ messId: 1, createdAt: -1 });

export default mongoose.models.Notification || mongoose.model<INotification>('Notification', NotificationSchema);
