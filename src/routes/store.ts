import { Router } from "express";
import Store from "../models/Store.js";
import { requireAuth } from "../middlewares/auth.js";
import { AppError } from "../middlewares/error.js";

const router = Router();

router.get("/", async (req, res) => {
  const stores = await Store.find({ isActive: true }).select("-managerId").sort({ name: 1 });
  res.json({ success: true, data: stores });
});

router.get("/mine", requireAuth("manager"), async (req, res) => {
  const store = await Store.findOne({ managerId: res.locals.user.id });
  res.json({ success: true, data: store });
});

router.post("/", requireAuth("manager"), async (req, res) => {
  const { name, address, image } = req.body ?? {};
  if (typeof name !== "string" || !name.trim()) {
    throw new AppError(400, "Store-এর নাম দিন");
  }

  const managerId = res.locals.user.id;
  if (await Store.exists({ managerId })) {
    throw new AppError(409, "আপনার একটি store আগে থেকেই আছে");
  }

  const store = await Store.create({ name, address, image, managerId });
  res.status(201).json({ success: true, data: store });
});

router.patch("/mine", requireAuth("manager"), async (req, res) => {
  const { name, address, image } = req.body ?? {};
  const store = await Store.findOne({ managerId: res.locals.user.id });
  if (!store) throw new AppError(404, "Store পাওয়া যায়নি");

  if (name !== undefined) store.name = name;
  if (address !== undefined) store.address = address;
  if (image !== undefined) store.image = image;
  await store.save();

  res.json({ success: true, data: store });
});

export default router;