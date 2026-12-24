import 'server-only';
import mongoose from 'mongoose';

declare global {
  // Kept on the global object so that hot reloads reuse the connection.
  var mongooseConnection: Promise<typeof mongoose> | undefined;
}

export default function connectToDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set. Copy .env.example to .env.local and fill it in.');

  globalThis.mongooseConnection ??= mongoose
    .connect(uri, { maxPoolSize: 25, minPoolSize: 2, maxIdleTimeMS: 60_000, serverSelectionTimeoutMS: 5000, socketTimeoutMS: 45_000 })
    .catch((error) => {
      // Forget a failed attempt, so that the next request tries again.
      globalThis.mongooseConnection = undefined;
      throw error;
    });
  return globalThis.mongooseConnection;
}
