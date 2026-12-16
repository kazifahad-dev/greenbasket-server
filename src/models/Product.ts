import mongoose from "mongoose";

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    image: { type: String, required: true },
    store: { type: mongoose.Schema.Types.ObjectId, ref: "Store", required: true },
    category: { type: mongoose.Schema.Types.ObjectId, ref: "Category", required: true },
    unit: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    discountPrice: {
      type: Number,
      min: 0,
      validate: {
        validator(this: { price: number }, value: number | null) {
          return value == null || value < this.price;
        },
        message: "ছাড়ের দাম মূল দামের চেয়ে কম হতে হবে",
      },
    },
    stock: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

export default mongoose.model("Product", productSchema);
