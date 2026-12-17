import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Package,
  Boxes,
  ShoppingCart,
  Warehouse,
  Pencil,
  Eye,
  X,
} from "lucide-react";
import { useOutletContext } from "react-router-dom";

import "../../assets/css/Products.css";

import {
  createCategory,
  getCategories,
  getProducts,
  saveProducts,
} from "../../services.js/productService";

function Products() {
  const { user } = useOutletContext() || {};
  const isAdmin = user?.role === "Admin";
  const [products, setProducts] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [categories, setCategories] = useState([]);
  const [categoryLoadError, setCategoryLoadError] = useState("");

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL PRODUCT");
  const [categoryType, setCategoryType] = useState("ALL");
  const [baleFilter, setBaleFilter] = useState("ALL");
  const [supplierFilter, setSupplierFilter] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [activeModal, setActiveModal] = useState(null);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [editPrice, setEditPrice] = useState("");
  const [editSold, setEditSold] = useState("");
  const [editError, setEditError] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [categorySaveError, setCategorySaveError] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);

  useEffect(() => {
    getProducts()
      .then((data) => {
        setProducts(
          data.map((product) => ({
            ...product,
            inventoryBatchId: Object.prototype.hasOwnProperty.call(
              product,
              "inventoryBatchId"
            )
              ? product.inventoryBatchId
              : product.id,
            baleId: product.baleId || "",
            supplier: product.supplier || "",
            remaining: Number(
              product.remaining ?? (product.stocks - product.sold)
            ),
          }))
        );
        setLoadError("");
        setLoaded(true);
      })
      .catch((error) => {
        console.error("Unable to load products:", error);
        setLoadError(
          "Unable to load products from the server. Check that the API is running, then refresh this page."
        );
      });
  }, []);

  useEffect(() => {
    getCategories()
      .then((data) => {
        const categoryRecords = data.map((record) => {
          const name = record?.name ?? record?.category_name;
          if (!record?.id || typeof name !== "string" || !name.trim()) {
            throw new Error("Category API returned an invalid category.");
          }
          return { id: String(record.id), name: name.trim() };
        });
        setCategories(categoryRecords);
        setCategoryLoadError("");
      })
      .catch((error) => {
        console.error("Unable to load categories:", error);
        setCategoryLoadError("Unable to load categories from the server.");
      });
  }, []);

  const closeModal = useCallback(() => {
    setActiveModal(null);
    setSelectedProduct(null);
    setEditPrice("");
    setEditSold("");
    setEditError("");
    setSavingEdit(false);
  }, []);

  useEffect(() => {
    if (!activeModal) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        closeModal();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeModal, closeModal]);

  useEffect(() => {
    if (!showAddCategoryModal) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !savingCategory) {
        setShowAddCategoryModal(false);
        setNewCategoryName("");
        setCategorySaveError("");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showAddCategoryModal, savingCategory]);

  const searchTerm = search.toLowerCase();

  const categoryOptions = useMemo(() => {
    const names = new Map();
    [
      ...categories.map((item) => item.name),
      ...products.map((product) => product.category),
    ].forEach((value) => {
      const name = String(value || "").trim();
      if (name && !names.has(name.toLocaleLowerCase())) {
        names.set(name.toLocaleLowerCase(), name);
      }
    });
    return [...names.values()].sort((first, second) =>
      first.localeCompare(second)
    );
  }, [categories, products]);

  const categoryTypeOptions = useMemo(
    () => [...new Set(products.map((product) => product.categoryType).filter(Boolean))]
      .sort((first, second) => first.localeCompare(second)),
    [products]
  );
  const baleOptions = useMemo(
    () => [...new Set(products.map((product) => product.baleId).filter(Boolean))]
      .sort((first, second) => first.localeCompare(second)),
    [products]
  );
  const supplierOptions = useMemo(
    () => [...new Set(products.map((product) => product.supplier).filter(Boolean))]
      .sort((first, second) => first.localeCompare(second)),
    [products]
  );

  const filteredProducts = products.filter((product) => {
    const remaining = Number(product.remaining ?? (product.stocks - product.sold));
    const productStatus = remaining === 0 ? "OUT OF STOCK" : "IN-STOCK";

    const matchesSearch = [product.type, product.productCode]
      .some((value) =>
        String(value || "").toLocaleLowerCase().includes(searchTerm)
      );

    const matchesCategory =
      category === "ALL PRODUCT" ||
      String(product.category).toLocaleLowerCase() ===
        category.toLocaleLowerCase();
    const matchesCategoryType =
      categoryType === "ALL" ||
      String(product.categoryType || "").toLocaleLowerCase() ===
        categoryType.toLocaleLowerCase();
    const matchesBale =
      baleFilter === "ALL" || String(product.baleId) === baleFilter;
    const matchesSupplier =
      supplierFilter === "ALL" || String(product.supplier) === supplierFilter;

    const matchesStatus =
      status === "ALL" || productStatus === status;

    return (
      matchesSearch &&
      matchesCategory &&
      matchesCategoryType &&
      matchesBale &&
      matchesSupplier &&
      matchesStatus
    );
  });

  const handleView = (product) => {
    setSelectedProduct(product);
    setActiveModal("view");
  };

  const handleEdit = (product) => {
    setSelectedProduct(product);
    setEditPrice(String(product.price));
    setEditSold(String(product.sold ?? 0));
    setEditError("");
    setActiveModal("edit");
  };

  const handleSaveEdit = async (event) => {
    event.preventDefault();
    if (!selectedProduct) return;

    const trimmedPrice = editPrice.trim();

    if (!trimmedPrice) {
      setEditError("Price cannot be empty.");
      return;
    }

    const parsedPrice = Number(trimmedPrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setEditError("Please enter a valid price.");
      return;
    }

    const parsedSold = Number(editSold);
    if (selectedProduct.inventoryBatchId !== null) {
      if (
        !editSold.trim() ||
        !Number.isInteger(parsedSold) ||
        parsedSold < 0 ||
        parsedSold > Number(selectedProduct.stocks)
      ) {
        setEditError("Quantity sold must be a whole number between 0 and received stock.");
        return;
      }
    }

    setSavingEdit(true);
    setEditError("");
    try {
      await saveProducts({
        productId: selectedProduct.productId ?? selectedProduct.id,
        inventoryBatchId: selectedProduct.inventoryBatchId,
        price: parsedPrice,
        ...(selectedProduct.inventoryBatchId !== null
          ? { sold: parsedSold }
          : {}),
      });
      setProducts((previous) =>
        previous.map((product) =>
          String(product.productId ?? product.id) ===
          String(selectedProduct.productId ?? selectedProduct.id)
            ? {
                ...product,
                price: parsedPrice,
                ...(product.inventoryBatchId === selectedProduct.inventoryBatchId
                  ? { sold: parsedSold, remaining: product.stocks - parsedSold }
                  : {}),
              }
            : product
        )
      );
      closeModal();
    } catch (error) {
      console.error("Unable to save product batch:", error);
      setEditError(error.message || "Unable to save changes. Please try again.");
      setSavingEdit(false);
    }
  };

  const handleOpenAddCategory = () => {
    setNewCategoryName("");
    setCategorySaveError("");
    setShowAddCategoryModal(true);
  };

  const handleCloseAddCategory = () => {
    if (savingCategory) return;
    setShowAddCategoryModal(false);
    setNewCategoryName("");
    setCategorySaveError("");
  };

  const handleSaveCategory = async (event) => {
    event.preventDefault();
    const name = newCategoryName.trim();
    if (!name) {
      setCategorySaveError("Enter a category name.");
      return;
    }

    setSavingCategory(true);
    setCategorySaveError("");
    try {
      const result = await createCategory(name);
      if (!result.id || typeof result.name !== "string") {
        throw new Error("The category API returned an invalid response.");
      }

      const savedCategory = { id: String(result.id), name: result.name };
      setCategories((previous) =>
        [...previous, savedCategory].sort((first, second) =>
          first.name.localeCompare(second.name)
        )
      );
      setCategory(savedCategory.name);
      setShowAddCategoryModal(false);
      setNewCategoryName("");
    } catch (error) {
      console.error("Unable to save category:", error);
      setCategorySaveError(
        error instanceof Error
          ? error.message
          : "Unable to save category. Please try again."
      );
    } finally {
      setSavingCategory(false);
    }
  };

  return (
    <section className="products-page">

      {/* PAGE HEADER */}
      <header className="products-header">
        <div className="header-bar">
          <h1>
            <Package size={23} />
            PRODUCT MANAGEMENT
          </h1>
        </div>
      </header>

      <div className="products-content">
        {!loaded && !loadError && (
          <p className="products-api-message" role="status">
            Loading products from the server...
          </p>
        )}
        {loadError && (
          <p className="products-api-message error" role="alert">
            {loadError}
          </p>
        )}
        {categoryLoadError && (
          <p className="products-api-message error" role="alert">
            {categoryLoadError}
          </p>
        )}

        <div className="products-top">
          <div>
            <h2>
              Inventory batches
            </h2>
            <p>{filteredProducts.length} inventory batches displayed</p>
          </div>
          <div className="category-actions">
            {isAdmin && (
              <button
                className="add-category"
                type="button"
                onClick={handleOpenAddCategory}
              >
                + Add Category Type
              </button>
            )}
          </div>
        </div>

        <div className="products-filters">
          <input
            type="text"
            aria-label="Search by product name or code"
            placeholder="Search product name or code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            aria-label="Filter by main category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="ALL PRODUCT">All categories</option>
            {categoryOptions.map((categoryName) => (
              <option key={categoryName} value={categoryName}>
                {categoryName}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by category type"
            value={categoryType}
            onChange={(event) => setCategoryType(event.target.value)}
          >
            <option value="ALL">All category types</option>
            {categoryTypeOptions.map((typeName) => (
              <option key={typeName} value={typeName}>
                {typeName}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by bale"
            value={baleFilter}
            onChange={(event) => setBaleFilter(event.target.value)}
          >
            <option value="ALL">All bales</option>
            {baleOptions.map((baleId) => (
              <option key={baleId} value={baleId}>
                {baleId}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by supplier"
            value={supplierFilter}
            onChange={(event) => setSupplierFilter(event.target.value)}
          >
            <option value="ALL">All suppliers</option>
            {supplierOptions.map((supplierName) => (
              <option key={supplierName} value={supplierName}>
                {supplierName}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by stock status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="ALL">All Status</option>
            <option value="IN-STOCK">In-Stock</option>
            <option value="OUT OF STOCK">Out of Stock</option>
          </select>
        </div>

        <div className="product-card-grid">
          {filteredProducts.length > 0 ? filteredProducts.map((product) => {
            const remaining = Number(
              product.remaining ?? product.stocks - product.sold
            );
            const isOutOfStock = remaining === 0;
            return (
              <article className="individual-product-card" key={product.id}>
                <div className="individual-product-header">
                  <div className="product-name-icon">
                    <Package size={18} />
                    <h3>{product.type}</h3>
                  </div>
                  <span
                    className={`status-badge ${isOutOfStock ? "out-stock" : "in-stock"}`}
                  >
                    {isOutOfStock ? "OUT OF STOCK" : "IN-STOCK"}
                  </span>
                </div>
                <p className="product-code">
                  Code: {product.productCode || "Not recorded"}
                </p>
                <p className="product-category">
                  {product.category || "UNCATEGORIZED"}
                  {product.categoryType ? ` · ${product.categoryType}` : ""}
                </p>
                <div className="product-price">
                  ₱{Number(product.price || 0).toLocaleString("en-PH")}
                </div>
                {isAdmin && product.acquisitionCost !== undefined && (
                  <p className="product-cost">
                    Acquisition cost: ₱
                    {Number(product.acquisitionCost).toLocaleString("en-PH")}
                  </p>
                )}
                <div className="individual-product-meta">
                  <div>
                    <span>Bale ID</span>
                    <strong>{product.baleId || "Not recorded"}</strong>
                  </div>
                  <div>
                    <span>Supplier</span>
                    <strong>{product.supplier || "Not recorded"}</strong>
                  </div>
                </div>
                <div className="product-stock-grid">
                  <div>
                    <span><Boxes size={14} /> Original stock</span>
                    <strong>{product.stocks}</strong>
                  </div>
                  <div>
                    <span><ShoppingCart size={14} /> Sold</span>
                    <strong>{product.sold}</strong>
                  </div>
                  <div>
                    <span><Warehouse size={14} /> Remaining</span>
                    <strong className={isOutOfStock ? "zero-stock" : ""}>
                      {remaining}
                    </strong>
                  </div>
                </div>
                <div className="product-actions">
                  <button
                    type="button"
                    className="edit-btn"
                    onClick={() => handleEdit(product)}
                  >
                    <Pencil size={14} />
                    Edit
                  </button>
                  <button
                    type="button"
                    className="view-btn"
                    onClick={() => handleView(product)}
                  >
                    <Eye size={14} />
                    View
                  </button>
                </div>
              </article>
            );
          }) : (
            <div className="no-products">No products found.</div>
          )}
        </div>

      </div>

      {showAddCategoryModal && (
        <div
          className="product-modal-overlay"
          onClick={handleCloseAddCategory}
        >
          <div
            className="product-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="category-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="product-modal-header">
              <div>
                <h2 id="category-modal-title">Add Category</h2>
                <p>Create a category for organizing products.</p>
              </div>
              <button
                className="product-modal-close"
                type="button"
                aria-label="Close category form"
                onClick={handleCloseAddCategory}
                disabled={savingCategory}
              >
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveCategory}>
              <label className="product-modal-field" htmlFor="category-name">
                Category Name
                <input
                  id="category-name"
                  type="text"
                  value={newCategoryName}
                  onChange={(event) => {
                    setNewCategoryName(event.target.value);
                    setCategorySaveError("");
                  }}
                  maxLength={100}
                  autoFocus
                  required
                />
              </label>
              {categorySaveError && (
                <p className="product-modal-error" role="alert">
                  {categorySaveError}
                </p>
              )}
              <div className="product-modal-actions">
                <button
                  type="button"
                  className="product-modal-secondary"
                  onClick={handleCloseAddCategory}
                  disabled={savingCategory}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="product-modal-primary"
                  disabled={savingCategory}
                >
                  {savingCategory ? "Saving..." : "Save Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {activeModal && selectedProduct && (
        <div className="product-modal-overlay" onClick={closeModal}>
          <div
            className="product-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="product-modal-header">
              <div>
                <h2 id="product-modal-title">
                  {activeModal === "view" && "Product Details"}
                  {activeModal === "edit" && "Edit Inventory Batch"}
                </h2>
                <p>{selectedProduct.type}</p>
              </div>
              <button
                className="product-modal-close"
                type="button"
                aria-label="Close modal"
                onClick={closeModal}
              >
                <X size={20} />
              </button>
            </div>

            {activeModal === "view" && (
              <div className="product-details">
                <div>
                  <span>Product Code</span>
                  <strong>{selectedProduct.productCode || "Not recorded"}</strong>
                </div>
                <div>
                  <span>Category</span>
                  <strong>{selectedProduct.category}</strong>
                </div>
                <div>
                  <span>Category Type</span>
                  <strong>{selectedProduct.categoryType || "Not recorded"}</strong>
                </div>
                <div>
                  <span>Bale ID</span>
                  <strong>{selectedProduct.baleId || "Not recorded"}</strong>
                </div>
                <div>
                  <span>Supplier</span>
                  <strong>{selectedProduct.supplier || "Not recorded"}</strong>
                </div>
                <div>
                  <span>Price</span>
                  <strong>
                    ₱{Number(selectedProduct.price || 0).toLocaleString("en-PH")}
                  </strong>
                </div>
                {isAdmin && selectedProduct.acquisitionCost !== undefined && (
                  <div>
                    <span>Acquisition Cost</span>
                    <strong>
                      ₱{Number(selectedProduct.acquisitionCost).toLocaleString("en-PH")}
                    </strong>
                  </div>
                )}
                <div>
                  <span>Original Stock</span>
                  <strong>{selectedProduct.stocks}</strong>
                </div>
                <div>
                  <span>Sold</span>
                  <strong>{selectedProduct.sold}</strong>
                </div>
                <div>
                  <span>Remaining Stocks</span>
                  <strong>
                    {selectedProduct.remaining ??
                      selectedProduct.stocks - selectedProduct.sold}
                  </strong>
                </div>
                <div>
                  <span>Status</span>
                  <strong>
                    {(selectedProduct.remaining ??
                      selectedProduct.stocks - selectedProduct.sold) === 0
                      ? "OUT OF STOCK"
                      : "IN-STOCK"}
                  </strong>
                </div>
                <div className="product-modal-actions">
                  <button type="button" className="product-modal-secondary" onClick={closeModal}>
                    Close
                  </button>
                </div>
              </div>
            )}

            {activeModal === "edit" && (
              <form onSubmit={handleSaveEdit}>
                <label className="product-modal-field" htmlFor="product-price">
                  Price (₱)
                  <input
                    id="product-price"
                    type="number"
                    min="0"
                    step="any"
                    value={editPrice}
                    onChange={(event) => {
                      setEditPrice(event.target.value);
                      setEditError("");
                    }}
                    autoFocus
                  />
                </label>
                {selectedProduct.inventoryBatchId !== null ? (
                  <label className="product-modal-field" htmlFor="product-sold">
                    Quantity Sold from This Batch
                    <input
                      id="product-sold"
                      type="number"
                      min="0"
                      max={selectedProduct.stocks}
                      step="1"
                      value={editSold}
                      onChange={(event) => {
                        setEditSold(event.target.value);
                        setEditError("");
                      }}
                      required
                    />
                  </label>
                ) : (
                  <p className="product-modal-note">
                    This legacy stock has no bale link. Its sold quantity cannot be
                    changed until it is assigned to a bale.
                  </p>
                )}
                {editError && <p className="product-modal-error">{editError}</p>}
                <div className="product-modal-actions">
                  <button
                    type="button"
                    className="product-modal-secondary"
                    onClick={closeModal}
                    disabled={savingEdit}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="product-modal-primary"
                    disabled={savingEdit}
                  >
                    {savingEdit ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export default Products;