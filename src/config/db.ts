import mongoose from "mongoose";
import { env } from "./env.js";

export async function connectDB() {
  if (mongoose.connection.readyState === 1) return;
  if (!env.mongoUri) throw new Error("MONGODB_URI NOT FOUND");
  await mongoose.connect(env.mongoUri);
}
