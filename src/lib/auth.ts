import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { MongoClient } from "mongodb";
import { env } from "../config/env.js";

const client = new MongoClient(env.mongoUri as string, {
  serverSelectionTimeoutMS: 15000, 
  maxPoolSize: 5,
});


await client.connect();
const allowedRoles = ["customer", "manager"];

export const auth = betterAuth({
  database: mongodbAdapter(client.db()),
  trustedOrigins: [env.clientUrl],
  emailAndPassword: { enabled: true, minPasswordLength: 6 },
  socialProviders: {
    google: {
      clientId: env.googleClientId,
      clientSecret: env.googleClientSecret,
    },
  },
  user: {
    additionalFields: {
      role: { type: "string", defaultValue: "customer", input: true },
      isActive: { type: "boolean", defaultValue: true, input: false },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-up/email") {
        const password: string = ctx.body?.password ?? "";
        if (!/[A-Z]/.test(password) || !/[a-z]/.test(password)) {
          throw new APIError("BAD_REQUEST", {
            message: "At least one small letter and capital letter ",
          });
        }
        const role = ctx.body?.role;
        if (role && !allowedRoles.includes(role)) {
          throw new APIError("BAD_REQUEST", {
            message: "This role can't be taken",
          });
        }
      }
      if (ctx.path === "/update-user" && ctx.body?.role !== undefined) {
        throw new APIError("FORBIDDEN", { message: "This role can't be taken" });
      }
    }),
  },
});
