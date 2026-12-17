import { Router } from "express";
import Product from "../models/Product.js";
import Store from "../models/Store.js";
import { requireAuth } from "../middlewares/auth.js";
import { AppError } from "../middlewares/error.js";

const router = Router();
const fields = ["name", "description", "image", "category", "unit", "price", "discountPrice", "stock"];

function pickFields(body: Record<string, unknown> = {}) {
  const data: Record<string, unknown> = {};
  for (const key of fields) {
    if (body[key] !== undefined) data[key] = body[key];
  }
  if (data.discountPrice === "") data.discountPrice = null;
  return data;
}

async function getMyStore(managerId: string) {
  const store = await Store.findOne({ managerId });
  if (!store) throw new AppError(400, "আগে আপনার store তৈরি করুন");
  if (!store.isActive) throw new AppError(403, "আপনার store বন্ধ আছে");
  return store;
}

router.get("/mine", requireAuth("manager"), async (req, res) => {
  const store = await getMyStore(res.locals.user.id);
  const products = await Product.find({ store: store._id })
    .populate("category", "name")
    .sort({ createdAt: -1 });
  res.json({ success: true, data: products });
});

router.post("/", requireAuth("manager"), async (req, res) => {
  const store = await getMyStore(res.locals.user.id);
  const product = await Product.create({ ...pickFields(req.body), store: store._id });
  res.status(201).json({ success: true, data: product });
});

router.patch("/:id", requireAuth("manager"), async (req, res) => {
  const store = await getMyStore(res.locals.user.id);
  const product = await Product.findOne({ _id: req.params.id, store: store._id });
  if (!product) throw new AppError(404, "পণ্য পাওয়া যায়নি");

  product.set(pickFields(req.body));
  await product.save();
  res.json({ success: true, data: product });
});

router.delete("/:id", requireAuth("manager"), async (req, res) => {
  const store = await getMyStore(res.locals.user.id);
  const product = await Product.findOneAndDelete({ _id: req.params.id, store: store._id });
  if (!product) throw new AppError(404, "পণ্য পাওয়া যায়নি");

  res.json({ success: true, message: "পণ্য মোছা হয়েছে" });
});

export default router;