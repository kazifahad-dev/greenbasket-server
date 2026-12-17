import { Router } from "express";
import mongoose, { type PipelineStage } from "mongoose";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import Store from "../models/Store.js";
import { requireAuth } from "../middlewares/auth.js";
import { AppError } from "../middlewares/error.js";

const router = Router();

async function orderStats(match: Record<string, unknown>) {
  const pipeline: PipelineStage[] = [
    { $match: match },
    {
      $facet: {
        byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
        sales: [
          { $match: { paymentStatus: "Paid" } },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m", date: "$paidAt", timezone: "Asia/Dhaka" } },
              total: { $sum: "$total" },
            },
          },
          { $sort: { _id: 1 } },
        ],
      },
    },
  ];
  const [result] = await Order.aggregate(pipeline);

  const byStatus: { status: string; count: number }[] = result.byStatus.map(
    (s: { _id: string; count: number }) => ({ status: s._id, count: s.count })
  );
  const monthlySales: { month: string; total: number }[] = result.sales.map(
    (s: { _id: string; total: number }) => ({ month: s._id, total: s.total })
  );
  const count = (status: string) => byStatus.find((s) => s.status === status)?.count ?? 0;

  return {
    totalOrders: byStatus.reduce((sum, s) => sum + s.count, 0),
    pendingOrders: count("Pending"),
    completedOrders: count("Delivered"),
    cancelledOrders: count("Cancelled"),
    totalSales: monthlySales.reduce((sum, m) => sum + m.total, 0),
    byStatus,
    monthlySales,
  };
}

router.get("/admin", requireAuth("admin"), async (req, res) => {
  const users = mongoose.connection.db!.collection("user");
  const [totalCustomers, totalManagers, totalStores, totalProducts, orders] = await Promise.all([
    users.countDocuments({ role: "customer" }),
    users.countDocuments({ role: "manager" }),
    Store.countDocuments(),
    Product.countDocuments(),
    orderStats({}),
  ]);
  res.json({
    success: true,
    data: { totalCustomers, totalManagers, totalStores, totalProducts, ...orders },
  });
});

router.get("/manager", requireAuth("manager"), async (req, res) => {
  const store = await Store.findOne({ managerId: res.locals.user.id });
  if (!store) throw new AppError(404, "Store পাওয়া যায়নি");

  const filter = { store: store._id };
  const [totalProducts, availableProducts, lowStockProducts, outOfStockProducts, orders] =
    await Promise.all([
      Product.countDocuments(filter),
      Product.countDocuments({ ...filter, stock: { $gt: 0 } }),
      Product.countDocuments({ ...filter, stock: { $gt: 0, $lte: 5 } }),
      Product.countDocuments({ ...filter, stock: 0 }),
      orderStats(filter),
    ]);
  res.json({
    success: true,
    data: { totalProducts, availableProducts, lowStockProducts, outOfStockProducts, ...orders },
  });
});

router.get("/customer", requireAuth("customer"), async (req, res) => {
  const filter = { customerId: res.locals.user.id };
  const [orders, recentOrders] = await Promise.all([
    orderStats(filter),
    Order.find(filter).populate("store", "name").sort({ createdAt: -1 }).limit(5),
  ]);
  res.json({ success: true, data: { ...orders, recentOrders } });
});

export default router;