import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { notFound, errorHandler } from "./middlewares/error.js";

const app = express();

app.use(cors({ origin: env.clientUrl, credentials: true }));
app.use(express.json());

app.get("/", (req, res) => {
  res.json({ success: true, message: "GreenBasket server চলছে" });
});

app.get("/api/health", async (req, res, next) => {
  try {
    await connectDB();
    res.json({ success: true, database: "connected" });
  } catch (error) {
    next(error);
  }
});

app.use(notFound);
app.use(errorHandler);

export default app;
