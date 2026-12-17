import { Router } from "express";
import mongoose, { isValidObjectId, Types } from "mongoose";
import Order from "../models/Order.js";
import Store from "../models/Store.js";
import { requireAuth } from "../middlewares/auth.js";
import { AppError } from "../middlewares/error.js";

const router = Router();
router.use(requireAuth("admin"));

const users = () => mongoose.connection.db!.collection("user");

router.get("/managers", async (req, res) => {
  const [managers, stores] = await Promise.all([
    users().find({ role: "manager" }).sort({ createdAt: -1 }).toArray(),
    Store.find(),
  ]);

  const data = managers.map((m) => ({
    id: String(m._id),
    name: m.name,
    email: m.email,
    image: m.image ?? "",
    isActive: m.isActive !== false,
    storeName: stores.find((s) => s.managerId === String(m._id))?.name ?? null,
  }));
  res.json({ success: true, data });
});

router.patch("/managers/:id/status", async (req, res) => {
  const id = String(req.params.id);
  const isActive = req.body?.isActive;
  if (!isValidObjectId(id) || typeof isActive !== "boolean") {
    throw new AppError(400, "তথ্য সঠিক নয়");
  }

  const result = await users().updateOne(
    { _id: new Types.ObjectId(id), role: "manager" },
    { $set: { isActive } }
  );
  if (result.matchedCount === 0) throw new AppError(404, "Manager পাওয়া যায়নি");

  await Store.updateOne({ managerId: id }, { isActive });
  res.json({ success: true, message: isActive ? "Account চালু হয়েছে" : "Account বন্ধ হয়েছে" });
});

router.get("/transactions", async (req, res) => {
  const { status } = req.query;
  const filter =
    status === "Paid" || status === "Unpaid" ? { paymentStatus: status as "Paid" | "Unpaid" } : {};

  const orders = await Order.find(filter).sort({ createdAt: -1 });
  const data = orders.map((o) => ({
    id: String(o._id),
    transactionId: o.transactionId ?? null,
    orderNumber: o.orderNumber,
    customer: o.delivery?.name,
    amount: o.total,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    paidAt: o.paidAt ?? null,
  }));
  res.json({ success: true, data });
});

export default router;