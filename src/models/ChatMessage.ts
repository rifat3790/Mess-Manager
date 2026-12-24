import mongoose, { Schema, Document } from 'mongoose';

export interface IChatMessage extends Document {
  senderId: mongoose.Types.ObjectId;
  receiverId?: mongoose.Types.ObjectId; // null for group chat
  message: string;
  isGroup: boolean;
  isRead: boolean;
  messId: mongoose.Types.ObjectId;
  createdAt: Date;
  clientId?: string;
  replyTo?: { _id: mongoose.Types.ObjectId; name: string; text: string };
  call?: { answered: boolean; seconds: number };
  deletedAt?: Date;
}

const ChatMessageSchema: Schema = new Schema({
  senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  receiverId: { type: Schema.Types.ObjectId, ref: 'User' },
  message: { type: String, required: true },
  isGroup: { type: Boolean, default: false },
  isRead: { type: Boolean, default: false },
  messId: { type: Schema.Types.ObjectId, ref: 'Mess', required: true, index: true },
  createdAt: { type: Date, default: Date.now },
  /** Made by the sender's browser, so that a message sent twice is saved once. */
  clientId: { type: String },
  replyTo: { type: new Schema({ _id: Schema.Types.ObjectId, name: String, text: String }), default: undefined },
  call: { type: new Schema({ answered: Boolean, seconds: Number }, { _id: false }), default: undefined },
  deletedAt: { type: Date },
});

ChatMessageSchema.index({ messId: 1, isGroup: 1, createdAt: -1 });
ChatMessageSchema.index({ senderId: 1, clientId: 1 }, { unique: true, partialFilterExpression: { clientId: { $exists: true } } });

export default mongoose.models.ChatMessage || mongoose.model<IChatMessage>('ChatMessage', ChatMessageSchema);
