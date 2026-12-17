import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BALES_FILE = path.join(__dirname, "bales.json");
const SUPPLIERS_FILE = path.join(__dirname, "suppliers.json");
const PRODUCTS_FILE = path.join(__dirname, "products.json");

const app = express();
app.use(cors());
app.use(express.json());

// Create the file if it does not exist yet.
if (!fs.existsSync(BALES_FILE)) fs.writeFileSync(BALES_FILE, "[]");
if (!fs.existsSync(SUPPLIERS_FILE)) fs.writeFileSync(SUPPLIERS_FILE, "[]");
if (!fs.existsSync(PRODUCTS_FILE)) fs.writeFileSync(PRODUCTS_FILE, "[]");

app.get("/api/bales", (req, res) => {
  try {
    res.json(JSON.parse(fs.readFileSync(BALES_FILE, "utf8")));
  } catch (error) {
    console.error(error);
    res.status(500).json({ ok: false, error: "Unable to read bales.json" });
  }
});

app.put("/api/bales", (req, res) => {
  try {
    if (!Array.isArray(req.body)) {
      return res.status(400).json({ ok: false, error: "Expected an array" });
    }
    fs.writeFileSync(BALES_FILE, JSON.stringify(req.body, null, 2));
    res.json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ ok: false, error: "Unable to write bales.json" });
  }
});

app.get("/api/suppliers", (req, res) => {
  try {
    res.json(JSON.parse(fs.readFileSync(SUPPLIERS_FILE, "utf8")));
  } catch (error) {
    console.error(error);
    res.status(500).json({ ok: false, error: "Unable to read suppliers.json" });
  }
});

app.put("/api/suppliers", (req, res) => {
  try {
    if (!Array.isArray(req.body)) {
      return res.status(400).json({ ok: false, error: "Expected an array" });
    }
    fs.writeFileSync(SUPPLIERS_FILE, JSON.stringify(req.body, null, 2));
    res.json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ ok: false, error: "Unable to write suppliers.json" });
  }
});

app.get("/api/products", (req, res) => {
  try {
    res.json(JSON.parse(fs.readFileSync(PRODUCTS_FILE, "utf8")));
  } catch (error) {
    console.error(error);
    res.status(500).json({ ok: false, error: "Unable to read products.json" });
  }
});

app.put("/api/products", (req, res) => {
  try {
    if (Array.isArray(req.body)) {
      fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(req.body, null, 2));
      return res.json({ ok: true });
    }

    const { productId, price, sold } = req.body || {};
    if (
      !Number.isInteger(Number(productId)) ||
      Number(productId) < 1 ||
      !Number.isFinite(Number(price)) ||
      Number(price) < 0 ||
      (sold !== undefined &&
        (!Number.isInteger(Number(sold)) || Number(sold) < 0))
    ) {
      return res.status(400).json({ ok: false, error: "Invalid product update" });
    }

    const products = JSON.parse(fs.readFileSync(PRODUCTS_FILE, "utf8"));
    const productIndex = products.findIndex(
      (product) => String(product.id) === String(productId)
    );
    if (productIndex === -1) {
      return res.status(404).json({ ok: false, error: "Product not found" });
    }
    if (sold !== undefined && Number(sold) > Number(products[productIndex].stocks)) {
      return res.status(409).json({
        ok: false,
        error: "Quantity sold cannot exceed original stock",
      });
    }
    products[productIndex] = {
      ...products[productIndex],
      price: Number(price),
      ...(sold !== undefined ? { sold: Number(sold) } : {}),
    };
    fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(products, null, 2));
    res.json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ ok: false, error: "Unable to write products.json" });
  }
});

app.listen(5001, () => console.log("API running on http://localhost:5001"));