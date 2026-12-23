import "dotenv/config";

export const env = {
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI,
  clientUrl: process.env.CLIENT_URL || "http://localhost:3000",
  serverUrl: process.env.BETTER_AUTH_URL || "http://localhost:5000",
  sslStoreId: process.env.SSL_STORE_ID || "",
  sslStorePassword: process.env.SSL_STORE_PASSWORD || "",
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
  smtpUser: process.env.SMTP_USER || "",
  smtpPass: process.env.SMTP_PASS || "",
  geminiModel: process.env.GEMINI_MODEL || "gemini-3.8-flash",
};