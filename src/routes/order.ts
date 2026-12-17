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

export default router;