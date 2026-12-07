
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Package,
  Shirt,
  Layers,
  Boxes,
  ShoppingCart,
  Warehouse,
  Pencil,
  Trash2,
  Eye,
  ChevronDown,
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
  const [saveError, setSaveError] = useState("");
  const [categories, setCategories] = useState([]);
  const [categoryLoadError, setCategoryLoadError] = useState("");

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL PRODUCT");
  const [status, setStatus] = useState("ALL");
  const [expandedCategory, setExpandedCategory] = useState(null);
  const [activeModal, setActiveModal] = useState(null);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [editPrice, setEditPrice] = useState("");
  const [editSold, setEditSold] = useState("");
  const [editBaleId, setEditBaleId] = useState("");
  const [editSupplier, setEditSupplier] = useState("");
  const [editError, setEditError] = useState("");
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [categorySaveError, setCategorySaveError] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);
  const skipInitialSave = useRef(true);

  useEffect(() => {
    getProducts()
      .then((data) => {
        setProducts(
          data.map((product) => ({
            ...product,
            baleId: product.baleId || "",
            supplier: product.supplier || "",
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

  useEffect(() => {
    if (!loaded) return;
    if (skipInitialSave.current) {
      skipInitialSave.current = false;
      return;
    }

    setSaveError("");
    saveProducts(products)
      .catch((error) => {
        console.error("Unable to save products:", error);
        setSaveError("Unable to save products to the server. Please try again.");
      });
  }, [products, loaded]);

  const closeModal = useCallback(() => {
    setActiveModal(null);
    setSelectedProduct(null);
    setEditPrice("");
    setEditSold("");
    setEditBaleId("");
    setEditSupplier("");
    setEditError("");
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

  // FILTER PRODUCTS
  const filteredProducts = products.filter((product) => {
    const remaining = product.stocks - product.sold;
    const productStatus = remaining === 0 ? "OUT OF STOCK" : "IN-STOCK";

    const matchesSearch = [product.type, product.baleId, product.supplier]
      .some((value) =>
        String(value || "").toLowerCase().includes(searchTerm)
      );

    const matchesCategory =
      category === "ALL PRODUCT" ||
      String(product.category).toLocaleLowerCase() ===
        category.toLocaleLowerCase();

    const matchesStatus =
      status === "ALL" || productStatus === status;

    return matchesSearch && matchesCategory && matchesStatus;
  });

  // GROUP PRODUCTS BY CATEGORY
  const groupedProducts = filteredProducts.reduce((groups, product) => {
    if (!groups[product.category]) {
      groups[product.category] = [];
    }

    groups[product.category].push(product);

    return groups;
  }, {});

  const handleDelete = (product) => {
    setSelectedProduct(product);
    setActiveModal("delete");
  };

  const handleView = (product) => {
    setSelectedProduct(product);
    setActiveModal("view");
  };

  const handleEdit = (product) => {
    setSelectedProduct(product);
    setEditPrice(String(product.price));
    setEditSold(String(product.sold ?? 0));
    setEditBaleId(product.baleId || "");
    setEditSupplier(product.supplier || "");
    setEditError("");
    setActiveModal("edit");
  };

  const handleSaveEdit = (event) => {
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

    const trimmedSold = editSold.trim();
    const parsedSold = Number(trimmedSold);
    if (
      !trimmedSold ||
      !Number.isInteger(parsedSold) ||
      parsedSold < 0 ||
      parsedSold > Number(selectedProduct.stocks)
    ) {
      setEditError("Quantity sold must be a whole number between 0 and total stocks.");
      return;
    }

    setProducts((prev) =>
      prev.map((item) =>
        item.id === selectedProduct.id
          ? {
              ...item,
              price: parsedPrice,
              sold: parsedSold,
              baleId: editBaleId.trim(),
              supplier: editSupplier.trim(),
            }
          : item
      )
    );
    closeModal();
  };

  const handleConfirmDelete = () => {
    if (!selectedProduct) return;
    setProducts((prev) =>
      prev.filter((product) => product.id !== selectedProduct.id)
    );
    closeModal();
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

  const toggleCategory = (categoryName) => {
    setExpandedCategory((current) =>
      current === categoryName ? null : categoryName
    );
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
        {saveError && (
          <p className="products-api-message error" role="alert">
            {saveError}
          </p>
        )}
        {categoryLoadError && (
          <p className="products-api-message error" role="alert">
            {categoryLoadError}
          </p>
        )}

        {/* CATEGORY TITLE AND ACTIONS */}
        <div className="products-top">

          <div>
            <h2>
              Category Type Name:{" "}
              <span>{category}</span>
            </h2>

            <p>{filteredProducts.length} products displayed</p>
          </div>

          <div className="category-actions">

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="ALL PRODUCT">ALL PRODUCT</option>
              {categoryOptions.map((categoryName) => (
                <option key={categoryName} value={categoryName}>
                  {categoryName}
                </option>
              ))}
            </select>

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

        {/* SEARCH AND STATUS FILTER */}
        <div className="products-filters">

          <input
            type="text"
            placeholder="Search products..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="ALL">All Status</option>
            <option value="IN-STOCK">In-Stock</option>
            <option value="OUT OF STOCK">Out of Stock</option>
          </select>

        </div>

        {/* CATEGORY CARD GRID */}
        <div className="category-card-grid">

          {Object.keys(groupedProducts).length > 0 ? (

            Object.entries(groupedProducts).map(
              ([categoryName, categoryProducts]) => (

                <div
                  className={`category-product-card ${
                    expandedCategory === categoryName ? "expanded" : ""
                  }`}
                  key={categoryName}
                >
                  <button
                    type="button"
                    className="category-accordion-header"
                    aria-expanded={expandedCategory === categoryName}
                    aria-controls={
                      expandedCategory === categoryName
                        ? `category-${categoryName.toLowerCase()}`
                        : undefined
                    }
                    onClick={() => toggleCategory(categoryName)}
                  >
                    <div className="category-title">
                      <div
                        className={`category-icon ${categoryName.toLowerCase()}`}
                      >
                        {categoryName === "TOPS" ? (
                          <Shirt size={22} />
                        ) : (
                          <Layers size={22} />
                        )}
                      </div>
                      <div>
                        <h3>{categoryName}</h3>
                        <p>{categoryProducts.length} product records</p>
                      </div>
                    </div>
                    <ChevronDown
                      className={`category-accordion-chevron ${
                        expandedCategory === categoryName ? "expanded" : ""
                      }`}
                      size={20}
                    />
                  </button>

                  {expandedCategory === categoryName && (
                    <div
                      className="category-product-list"
                      id={`category-${categoryName.toLowerCase()}`}
                    >
                      {categoryProducts.map((product) => {

                      const remaining =
                        product.stocks - product.sold;

                      const isOutOfStock = remaining === 0;

                      return (

                        <div
                          className="individual-product-card"
                          key={product.id}
                        >

                          {/* PRODUCT NAME AND STATUS */}
                          <div className="individual-product-header">

                            <div className="product-name-icon">
                              <Package size={18} />
                              <h4>{product.type}</h4>
                            </div>

                            <span
                              className={`status-badge ${
                                isOutOfStock
                                  ? "out-stock"
                                  : "in-stock"
                              }`}
                            >
                              {isOutOfStock
                                ? "OUT OF STOCK"
                                : "IN-STOCK"}
                            </span>

                          </div>

                          {/* PRODUCT PRICE */}
                          <div className="product-price">
                            ₱{product.price.toLocaleString("en-PH")}
                          </div>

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

                          {/* STOCK INFORMATION */}
                          <div className="product-stock-grid">

                            <div>
                              <span>
                                <Boxes size={14} />
                                Stocks
                              </span>

                              <strong>{product.stocks}</strong>
                            </div>

                            <div>
                              <span>
                                <ShoppingCart size={14} />
                                Sold
                              </span>

                              <strong>{product.sold}</strong>
                            </div>

                            <div>
                              <span>
                                <Warehouse size={14} />
                                Remaining
                              </span>

                              <strong
                                className={
                                  isOutOfStock ? "zero-stock" : ""
                                }
                              >
                                {remaining}
                              </strong>
                            </div>

                          </div>

                          {/* PRODUCT ACTIONS */}
                          <div className="product-actions">

                            <button
                              className="edit-btn"
                              onClick={() => handleEdit(product)}
                            >
                              <Pencil size={14} />
                              Edit
                            </button>

                            {isAdmin && (
                              <button
                                className="delete-btn"
                                onClick={() => handleDelete(product)}
                              >
                                <Trash2 size={14} />
                                Delete
                              </button>
                            )}

                            <button
                              className="view-btn"
                              onClick={() => handleView(product)}
                            >
                              <Eye size={14} />
                              View
                            </button>

                          </div>

                        </div>

                      );
                        })}
                      </div>
                    )}
                </div>

              )
            )

          ) : (

            <div className="no-products">
              No products found.
            </div>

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
                  {activeModal === "edit" && "Edit Product"}
                  {activeModal === "delete" && "Delete Product"}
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
                  <span>Category</span>
                  <strong>{selectedProduct.category}</strong>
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
                    ₱{selectedProduct.price.toLocaleString("en-PH")}
                  </strong>
                </div>
                <div>
                  <span>Stocks</span>
                  <strong>{selectedProduct.stocks}</strong>
                </div>
                <div>
                  <span>Sold</span>
                  <strong>{selectedProduct.sold}</strong>
                </div>
                <div>
                  <span>Remaining Stocks</span>
                  <strong>
                    {selectedProduct.stocks - selectedProduct.sold}
                  </strong>
                </div>
                <div>
                  <span>Status</span>
                  <strong>
                    {selectedProduct.stocks - selectedProduct.sold === 0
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
                <label className="product-modal-field" htmlFor="product-sold">
                  Quantity Sold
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
                <label className="product-modal-field" htmlFor="product-bale-id">
                  Bale ID
                  <input
                    id="product-bale-id"
                    type="text"
                    value={editBaleId}
                    onChange={(event) => setEditBaleId(event.target.value)}
                  />
                </label>
                <label className="product-modal-field" htmlFor="product-supplier">
                  Supplier
                  <input
                    id="product-supplier"
                    type="text"
                    value={editSupplier}
                    onChange={(event) => setEditSupplier(event.target.value)}
                  />
                </label>
                {editError && <p className="product-modal-error">{editError}</p>}
                <div className="product-modal-actions">
                  <button
                    type="button"
                    className="product-modal-secondary"
                    onClick={closeModal}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="product-modal-primary">
                    Save Changes
                  </button>
                </div>
              </form>
            )}

            {activeModal === "delete" && (
              <div>
                <p className="product-delete-message">
                  Are you sure you want to delete{" "}
                  <strong>{selectedProduct.type}</strong>? This action cannot
                  be undone.
                </p>
                <div className="product-modal-actions">
                  <button
                    type="button"
                    className="product-modal-secondary"
                    onClick={closeModal}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="product-modal-danger"
                    onClick={handleConfirmDelete}
                  >
                    Delete Product
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export default Products;
