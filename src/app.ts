import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { notFound, errorHandler } from "./middlewares/error.js";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./lib/auth.js";
import { requireAuth } from "./middlewares/auth.js";
import categoryRoutes from "./routes/category.js";
import storeRoutes from "./routes/store.js";
import productRoutes from "./routes/product.js";
import orderRoutes from "./routes/order.js";
import paymentRoutes from "./routes/payment.js";
import statsRoutes from "./routes/stats.js";
import adminRoutes from "./routes/admin.js";
import aiRoutes from "./routes/ai.js";

const app = express();

app.use(cors({ origin: env.clientUrl, credentials: true }));
app.all("/api/auth/*splat", toNodeHandler(auth));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(async (req, res, next) => {
  await connectDB();
  next();
});

app.get("/", (req, res) => {
  res.json({ success: true, message: "GreenBasket server is running" });
});

app.get("/api/health", async (req, res, next) => {
  try {
    await connectDB();
    res.json({ success: true, database: "connected" });
  } catch (error) {
    next(error);
    app.get("/api/me", requireAuth(), (req, res) => {
      res.json({ success: true, user: res.locals.user });
    });

    app.get("/api/admin-test", requireAuth("admin"), (req, res) => {
      res.json({ success: true, message: "Welcome Admin" });
    });
  }
});

app.get("/api/me", requireAuth(), (req, res) => {
  res.json({ success: true, user: res.locals.user });
});

app.get("/api/admin-test", requireAuth("admin"), (req, res) => {
  res.json({ success: true, message: "Welcome Admin" });
});

app.use("/api/categories", categoryRoutes);
app.use("/api/stores", storeRoutes);
app.use("/api/products", productRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/stats", statsRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/ai", aiRoutes);
app.use(notFound);
app.use(errorHandler);

export default app;
