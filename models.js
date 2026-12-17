const { Schema, model } = require("mongoose");

exports.User = model("User", new Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true }
}, { timestamps: true }));

// Search results are cached for 6 hours (saves API quota; Amazon allows max 24h)
exports.SearchCache = model("SearchCache", new Schema({
  q: { type: String, unique: true },
  items: [Schema.Types.Mixed],
  createdAt: { type: Date, default: Date.now, expires: 6 * 3600 }
}));

const mongoose = require("mongoose");

const productSchema = new mongoose.Schema({
  id: { type: Number, unique: true },
  name: String,
  icon: String,
  keywords: [String],
  platforms: [{
    _id: false,
    name: String,
    price: Number,
    mrp: Number,
    rating: Number,
    reviews: Number,
    delivery: String,
    color: String,
    url: String,
    externalId: String,
    verifiedAt: Date,
    source: {
      type: String,
      enum: ["sample", "api", "manual"],
      default: "sample"
    }
  }]
});

const Product = mongoose.models.Product ||
  mongoose.model("Product", productSchema);

module.exports.Product = Product;