import { Router } from "express";
import { randomUUID } from "node:crypto";
import Order from "../models/Order.js";
import { env } from "../config/env.js";
import { requireAuth } from "../middlewares/auth.js";
import { AppError } from "../middlewares/error.js";
import { cancelOrder } from "./order.js";

const router = Router();
const SSL_URL = "https://sandbox.sslcommerz.com";

router.post("/init", requireAuth("customer"), async (req, res) => {
  const { orderIds } = req.body ?? {};
  if (!Array.isArray(orderIds) || orderIds.length === 0) throw new AppError(400, "অর্ডার দিন");

  const user = res.locals.user;
  const orders = await Order.find({
    _id: { $in: orderIds },
    customerId: user.id,
    paymentMethod: "SSLCOMMERZ",
    paymentStatus: "Unpaid",
    status: "Pending",
  });
  if (orders.length !== orderIds.length) throw new AppError(409, "Can't start payment in this order");

  const transactionId = "TXN-" + randomUUID();
  const total = orders.reduce((sum, order) => sum + order.total, 0);
  const { name, phone, address } = orders[0].delivery!;

  const response = await fetch(`${SSL_URL}/gwprocess/v4/api.php`, {
    method: "POST",
    body: new URLSearchParams({
      store_id: env.sslStoreId,
      store_passwd: env.sslStorePassword,
      total_amount: total.toFixed(2),
      currency: "BDT",
      tran_id: transactionId,
      success_url: `${env.serverUrl}/api/payments/success`,
      fail_url: `${env.serverUrl}/api/payments/fail`,
      cancel_url: `${env.serverUrl}/api/payments/cancel`,
      ipn_url: `${env.serverUrl}/api/payments/ipn`,
      shipping_method: "NO",
      product_name: "Grocery",
      product_category: "Grocery",
      product_profile: "general",
      cus_name: name,
      cus_email: user.email,
      cus_phone: phone,
      cus_add1: address,
      cus_city: "Dhaka",
      cus_postcode: "1200",
      cus_country: "Bangladesh",
    }),
  });

  const data = (await response.json()) as { status?: string; GatewayPageURL?: string; failedreason?: string };
  if (data.status !== "SUCCESS" || !data.GatewayPageURL) {
    console.error("SSLCommerz:", data.failedreason);
    throw new AppError(502, "পেমেন্ট শুরু করা যায়নি");
  }

  
  await Order.bulkWrite(
    orders.map((order) => ({
      updateOne: {
        filter: { _id: order._id },
        update: {
          $set: { transactionId },
          $addToSet: {
            transactionIds: { $each: [order.transactionId, transactionId].filter((id): id is string => !!id) },
          },
        },
      },
    }))
  );
  res.json({ success: true, url: data.GatewayPageURL });
});


async function confirmPayment(transactionId: unknown, valId: unknown) {
  if (typeof transactionId !== "string" || typeof valId !== "string") return false;

  const query = new URLSearchParams({
    val_id: valId,
    store_id: env.sslStoreId,
    store_passwd: env.sslStorePassword,
    format: "json",
  });
  const response = await fetch(`${SSL_URL}/validator/api/validationserverAPI.php?${query}`);
  const data = (await response.json()) as {
    status?: string;
    tran_id?: string;
    currency_amount?: string;
    currency_type?: string;
  };

  const match = { $or: [{ transactionIds: transactionId }, { transactionId }] };
  const orders = await Order.find({ ...match, status: { $ne: "Cancelled" } });
  const total = orders.reduce((sum, order) => sum + order.total, 0);
  const valid =
    (data.status === "VALID" || data.status === "VALIDATED") &&
    data.tran_id === transactionId &&
    data.currency_type === "BDT" &&
    orders.length > 0 &&
    Number(data.currency_amount) >= total;

  if (valid) {
    await Order.updateMany(
      { ...match, paymentStatus: "Unpaid", status: { $ne: "Cancelled" } },
      { transactionId, paymentStatus: "Paid", paidAt: new Date() }
    );
  }
  return valid;
}

router.post("/success", async (req, res) => {
  const paid = await confirmPayment(req.body?.tran_id, req.body?.val_id);
  res.redirect(303, `${env.clientUrl}/payment/${paid ? "success" : "fail"}`);
});

router.post("/ipn", async (req, res) => {
  await confirmPayment(req.body?.tran_id, req.body?.val_id);
  res.sendStatus(200);
});

async function cancelByTransaction(transactionId: unknown) {
  if (typeof transactionId !== "string" || !transactionId) return;
  const orders = await Order.find({ transactionId, paymentStatus: "Unpaid", status: "Pending" });
  for (const order of orders) {
    await cancelOrder({ _id: String(order._id) }, ["Pending"]);
  }
}

router.post("/fail", async (req, res) => {
  await cancelByTransaction(req.body?.tran_id);
  res.redirect(303, `${env.clientUrl}/payment/fail`);
});

router.post("/cancel", async (req, res) => {
  await cancelByTransaction(req.body?.tran_id);
  res.redirect(303, `${env.clientUrl}/payment/cancel`);
});

export default router;