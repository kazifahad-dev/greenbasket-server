import { Router } from "express";
import Product from "../models/Product.js";
import Store from "../models/Store.js";
import { requireAuth } from "../middlewares/auth.js";
import { AppError } from "../middlewares/error.js";
import { isValidObjectId, Types } from "mongoose";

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

const sortOptions: Record<string, Record<string, 1 | -1>> = {
  newest: { createdAt: -1 },
  price_low: { finalPrice: 1 },
  price_high: { finalPrice: -1 },
};

router.get("/", async (req, res) => {
  const { search, category, store, minPrice, maxPrice, inStock, offer, sort } =
    req.query as Record<string, string | undefined>;

  const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
  const limit = Math.min(48, Math.max(1, Math.floor(Number(req.query.limit)) || 12));

  const activeStores = await Store.find({ isActive: true }).distinct("_id");
  const match: Record<string, unknown> = { store: { $in: activeStores } };

  if (store && isValidObjectId(store)) {
    match.store = { $in: activeStores.filter((id) => String(id) === store) };
  }
  if (category && isValidObjectId(category)) match.category = new Types.ObjectId(category);
  if (search) {
    match.name = { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
  }
  if (inStock === "true") match.stock = { $gt: 0 };
  if (offer === "true") match.discountPrice = { $ne: null };

  const priceRange: Record<string, number> = {};
  if (Number(minPrice) > 0) priceRange.$gte = Number(minPrice);
  if (Number(maxPrice) > 0) priceRange.$lte = Number(maxPrice);

  const [result] = await Product.aggregate([
    { $match: match },
    { $addFields: { finalPrice: { $ifNull: ["$discountPrice", "$price"] } } },
    { $match: Object.keys(priceRange).length ? { finalPrice: priceRange } : {} },
    {
      $facet: {
        items: [
          { $sort: { ...(sortOptions[sort ?? ""] ?? sortOptions.newest), _id: 1 } },
          { $skip: (page - 1) * limit },
          { $limit: limit },
        ],
        count: [{ $count: "total" }],
      },
    },
  ]);

  const data = await Product.populate(result.items, [
    { path: "category", select: "name" },
    { path: "store", select: "name" },
  ]);
  const total: number = result.count[0]?.total ?? 0;

  res.json({
    success: true,
    data,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
});

router.get("/:id", async (req, res) => {
  const product = await Product.findById(req.params.id)
    .populate("category", "name")
    .populate("store", "name address isActive");
  const store = product?.store as unknown as { isActive: boolean } | null | undefined;
  if (!product || !store?.isActive) throw new AppError(404, "পণ্য পাওয়া যায়নি");

  res.json({ success: true, data: product });
});
export default router;