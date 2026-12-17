import { Router } from "express";
import { randomUUID } from "node:crypto";
import mongoose, { isValidObjectId } from "mongoose";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import Store from "../models/Store.js";
import { requireAuth } from "../middlewares/auth.js";
import { AppError } from "../middlewares/error.js";

const router = Router();
const DELIVERY_CHARGE = 60;

router.post("/", requireAuth("customer"), async (req, res) => {
  const { items, delivery, paymentMethod } = req.body ?? {};
  const { name, phone, address } = delivery ?? {};

  if (!Array.isArray(items) || items.length === 0) throw new AppError(400, "Cart খালি");
  if (![name, phone, address].every((v) => typeof v === "string" && v.trim())) {
    throw new AppError(400, "নাম, ফোন ও ঠিকানা দিন");
  }
  if (paymentMethod !== "COD" && paymentMethod !== "SSLCOMMERZ") {
    throw new AppError(400, "Payment method বেছে নিন");
  }

  const quantities = new Map<string, number>();
  for (const item of items) {
    const id = item?.productId;
    const quantity = Number(item?.quantity);
    if (!isValidObjectId(id) || !Number.isInteger(quantity) || quantity < 1) {
      throw new AppError(400, "Cart-এর তথ্য সঠিক নয়");
    }
    quantities.set(String(id), (quantities.get(String(id)) ?? 0) + quantity);
  }

  let orders: unknown[] = [];

  await mongoose.connection.transaction(async (session) => {
    const groups = new Map<
      string,
      { items: { product: unknown; name: string; price: number; quantity: number }[]; subtotal: number; discount: number }
    >();

    for (const [productId, quantity] of quantities) {
      const product = await Product.findOneAndUpdate(
        { _id: productId, stock: { $gte: quantity } },
        { $inc: { stock: -quantity } },
        { session }
      );
      if (!product) throw new AppError(409, "কোনো পণ্যের পর্যাপ্ত stock নেই");

      const storeId = String(product.store);
      const price = product.discountPrice ?? product.price;
      const group = groups.get(storeId) ?? { items: [], subtotal: 0, discount: 0 };
      group.items.push({ product: product._id, name: product.name, price, quantity });
      group.subtotal += product.price * quantity;
      group.discount += (product.price - price) * quantity;
      groups.set(storeId, group);
    }

    const docs = [];
    for (const [storeId, group] of groups) {
      const open = await Store.exists({ _id: storeId, isActive: true }).session(session);
      if (!open) throw new AppError(409, "কোনো একটি store এখন বন্ধ");

      docs.push({
        ...group,
        orderNumber: "GB-" + randomUUID().slice(0, 8).toUpperCase(),
        customerId: res.locals.user.id,
        store: storeId,
        delivery: { name, phone, address },
        deliveryCharge: DELIVERY_CHARGE,
        total: group.subtotal - group.discount + DELIVERY_CHARGE,
        paymentMethod,
      });
    }

    orders = await Order.create(docs, { session, ordered: true });
  });

  res.status(201).json({ success: true, data: orders });
});

type Status = "Pending" | "Confirmed" | "Processing" | "Ready for Delivery" | "Out for Delivery" | "Delivered" | "Cancelled";
const FLOW: Status[] = ["Pending", "Confirmed", "Processing", "Ready for Delivery", "Out for Delivery", "Delivered"];

export async function cancelOrder(filter: { _id: string; customerId?: string }, allowed: Status[]) {
  await mongoose.connection.transaction(async (session) => {
    const order = await Order.findOneAndUpdate(
      { ...filter, status: { $in: allowed }, paymentStatus: "Unpaid" },
      { status: "Cancelled" },
      { session }
    );
    if (!order) throw new AppError(409, "এই অর্ডার এখন বাতিল করা যাবে না");

    for (const item of order.items) {
      await Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } }, { session });
    }
  });
}

router.get("/my", requireAuth("customer"), async (req, res) => {
  const orders = await Order.find({ customerId: res.locals.user.id })
    .populate("store", "name")
    .sort({ createdAt: -1 });
  res.json({ success: true, data: orders });
});

router.patch("/:id/cancel", requireAuth("customer"), async (req, res) => {
  await cancelOrder({ _id: String(req.params.id), customerId: res.locals.user.id }, ["Pending", "Confirmed"]);
  res.json({ success: true, message: "অর্ডার বাতিল হয়েছে" });
});

router.get("/store", requireAuth("manager"), async (req, res) => {
  const store = await Store.findOne({ managerId: res.locals.user.id });
  if (!store) throw new AppError(404, "Store পাওয়া যায়নি");

  const orders = await Order.find({ store: store._id }).sort({ createdAt: -1 });
  res.json({ success: true, data: orders });
});

router.patch("/:id/status", requireAuth("manager"), async (req, res) => {
  const status = req.body?.status;
  const store = await Store.findOne({ managerId: res.locals.user.id });
  if (!store) throw new AppError(404, "Store পাওয়া যায়নি");

  const order = await Order.findOne({ _id: req.params.id, store: store._id });
  if (!order) throw new AppError(404, "অর্ডার পাওয়া যায়নি");

  if (status === "Cancelled") {
    await cancelOrder({ _id: String(order._id) }, FLOW.slice(0, 4));
    res.json({ success: true, message: "অর্ডার বাতিল হয়েছে" });
    return;
  }

  if (order.status === "Cancelled" || FLOW.indexOf(status) <= FLOW.indexOf(order.status)) {
    throw new AppError(400, "এই status দেওয়া যাবে না");
  }
  if (order.paymentMethod === "SSLCOMMERZ" && order.paymentStatus !== "Paid") {
    throw new AppError(409, "পেমেন্ট এখনো হয়নি");
  }

  order.status = status;
  if (status === "Delivered" && order.paymentMethod === "COD") {
    order.paymentStatus = "Paid";
    order.paidAt = new Date();
  }
  await order.save();
  res.json({ success: true, data: order });
});
export default router;