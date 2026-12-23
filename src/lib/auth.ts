import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { MongoClient } from "mongodb";
import { env } from "../config/env.js";
import { sendMail } from "./mailer.js";

const client = new MongoClient(env.mongoUri as string, {
  serverSelectionTimeoutMS: 15000, // ডাটাবেস না পেলে ১৫ সেকেন্ডেই ব্যর্থ হবে
  maxPoolSize: 5,
});

// শুরুতেই সংযোগ নিশ্চিত করা হয়। ব্যর্থ হলে এই ফাংশন বন্ধ হয়ে পরেরবার নতুন করে চেষ্টা করবে
await client.connect();
const allowedRoles = ["customer", "manager"];

export const auth = betterAuth({
  database: mongodbAdapter(client.db()),
  trustedOrigins: [env.clientUrl],
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 6,
    resetPasswordTokenExpiresIn: 3600, // লিংক ১ ঘণ্টা চলবে
    sendResetPassword: async ({ user, url }) => {
      await sendMail(
        user.email,
        "GreenBasket: Reset your password",
        `<div style="font-family:Arial,sans-serif;max-width:480px">
          <h2 style="color:#14532d">GreenBasket</h2>
          <p>Hi ${user.name}, we received a request to reset your password.</p>
          <p><a href="${url}" style="background:#c2410c;color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;display:inline-block">Reset password</a></p>
          <p style="color:#666;font-size:13px">This link works for 1 hour. If you did not ask for it, ignore this email.</p>
        </div>`
      );
    },
  },
  // Google ID/Secret থাকলেই শুধু Google লগইন চালু হয়
  socialProviders: env.googleClientId
    ? { google: { clientId: env.googleClientId, clientSecret: env.googleClientSecret } }
    : {},
  user: {
    additionalFields: {
      role: { type: "string", defaultValue: "customer", input: true },
      isActive: { type: "boolean", defaultValue: true, input: false },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      // রেজিস্ট্রেশনে পাসওয়ার্ডের নিয়ম ও role যাচাই
      if (ctx.path === "/sign-up/email") {
        const password: string = ctx.body?.password ?? "";
        if (!/[A-Z]/.test(password) || !/[a-z]/.test(password)) {
          throw new APIError("BAD_REQUEST", {
            message: "Password-এ অন্তত একটি বড় ও একটি ছোট হাতের অক্ষর লাগবে",
          });
        }
        const role = ctx.body?.role;
        if (role && !allowedRoles.includes(role)) {
          throw new APIError("BAD_REQUEST", { message: "এই role নেওয়া যাবে না" });
        }
      }

      // পাসওয়ার্ড রিসেটের সময়ও একই নিয়ম
      if (ctx.path === "/reset-password") {
        const newPassword: string = ctx.body?.newPassword ?? "";
        if (!/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword)) {
          throw new APIError("BAD_REQUEST", {
            message: "Password-এ অন্তত একটি বড় ও একটি ছোট হাতের অক্ষর লাগবে",
          });
        }
      }

      // প্রোফাইল আপডেট করে role বদলানো আটকানো হয়
      if (ctx.path === "/update-user" && ctx.body?.role !== undefined) {
        throw new APIError("FORBIDDEN", { message: "role বদলানো যাবে না" });
      }
    }),
  },
});