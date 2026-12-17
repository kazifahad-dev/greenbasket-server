import { Router } from "express";
import Category from "../models/Category.js";
import Product from "../models/Product.js";
import { requireAuth } from "../middlewares/auth.js";
import { AppError } from "../middlewares/error.js";

const router = Router();

router.get("/", async (req, res) => {
  const categories = await Category.find().sort({ name: 1 });
  res.json({ success: true, data: categories });
});

router.post("/", requireAuth("admin"), async (req, res) => {
  const { name, image } = req.body ?? {};
  if (typeof name !== "string" || !name.trim()) {
    throw new AppError(400, "Category-র নাম দিন");
  }

  const exists = await Category.findOne({ name: name.trim() });
  if (exists) throw new AppError(409, "এই category আগে থেকেই আছে");

  const category = await Category.create({ name, image });
  res.status(201).json({ success: true, data: category });
});

router.delete("/:id", requireAuth("admin"), async (req, res) => {
  const used = await Product.exists({ category: req.params.id });
  if (used) throw new AppError(409, "এই category-তে পণ্য আছে, মোছা যাবে না");

  const category = await Category.findByIdAndDelete(req.params.id);
  if (!category) throw new AppError(404, "Category পাওয়া যায়নি");

  res.json({ success: true, message: "Category মোছা হয়েছে" });
});

export default router;