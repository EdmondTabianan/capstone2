import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import JsBarcode from "jsbarcode";
import QRCode from "qrcode";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Inbox,
  Package,
  Pencil,
  Plus,
  Printer,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { useOutletContext } from "react-router-dom";
import "../../assets/css/Bales.css";
import Loading from "../layout/Loading";
import { getBales, saveBale, saveBales } from "../../services.js/baleService";
import { getProducts } from "../../services.js/productService";
import { getSuppliers } from "../../services.js/supplierService";

const PAGE_SIZE = 10;

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

const SORT_OPTIONS = [
  { value: "date:desc", label: "Newest first" },
  { value: "date:asc", label: "Oldest first" },
  { value: "id:asc", label: "Bale ID (A–Z)" },
  { value: "id:desc", label: "Bale ID (Z–A)" },
  { value: "supplier:asc", label: "Supplier (A–Z)" },
  { value: "stock:desc", label: "Stock (most first)" },
  { value: "stock:asc", label: "Stock (fewest first)" },
  { value: "cost:desc", label: "Cost (highest first)", adminOnly: true },
  { value: "cost:asc", label: "Cost (lowest first)", adminOnly: true },
  { value: "profit:desc", label: "Net profit (highest first)", adminOnly: true },
  { value: "profit:asc", label: "Net profit (lowest first)", adminOnly: true },
];

// Numeric and date columns start from the largest / newest value.
const DESC_FIRST_KEYS = new Set(["stock", "cost", "profit", "date"]);

// ---------- Small helpers ----------

const text = (value) =>
  value === null || value === undefined ? "" : String(value);

const getProductIdentity = (product) =>
  String(product?.productId ?? product?.id ?? "");

const toNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const formatPeso = (value) => {
  const amount = toNumber(value);
  return `₱${amount.toLocaleString("en-PH", {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
};

const getToday = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const getStatus = (stock) => {
  const quantity = Number(stock);
  if (quantity <= 0) return "SOLD OUT";
  if (quantity <= 5) return "NEARLY SOLD";
  return "AVAILABLE";
};

const getBaleStatus = (bale) =>
  bale.received === false ? "ON ORDER" : getStatus(bale.stock);

const statusClass = (status) => status.toLowerCase().replaceAll(" ", "-");

const statusLabel = (status) =>
  status.charAt(0) + status.slice(1).toLowerCase();

const calculateOrderCost = (items) =>
  Number(
    items
      .reduce(
        (total, item) =>
          total + Number(item.quantity || 0) * Number(item.price || 0),
        0
      )
      .toFixed(2)
  );

const INVENTORY_DISCOUNT_AGE_DAYS = 30;
const INVENTORY_DISCOUNT_PERCENT = 30;
const INVENTORY_DISCOUNT_FACTOR = 1 - INVENTORY_DISCOUNT_PERCENT / 100;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

const isOldInventory = (createdAt) => {
  if (!createdAt) return false;

  const [year, month, day] = String(createdAt)
    .slice(0, 10)
    .split("-")
    .map(Number);
  const inventoryDate = Date.UTC(year, month - 1, day);
  if (!Number.isFinite(inventoryDate)) return false;

  const today = new Date();
  const ageInDays = Math.floor(
    (Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) -
      inventoryDate) /
      MILLISECONDS_PER_DAY
  );
  return ageInDays >= INVENTORY_DISCOUNT_AGE_DAYS;
};

const calculateOrderProfit = (baleId, items, products) => {
  let totalProfit = 0;

  for (const item of items) {
    const inventoryProduct = products.find(
      (entry) => String(entry.id) === `${baleId}-${item.lineId}`
    );
    const catalogProduct = products.find(
      (entry) => getProductIdentity(entry) === String(item.productId)
    );
    const product = inventoryProduct || catalogProduct;
    if (!product || !Number.isFinite(Number(product.price))) return "";

    const receivedQuantity =
      Number(item.receivedBefore || 0) + Number(item.receivedQuantity || 0);
    const unitCost = Number(item.price);
    const sellingPrice = Number(product.price);
    if (
      !Number.isFinite(receivedQuantity) ||
      !Number.isFinite(unitCost) ||
      !Number.isFinite(sellingPrice)
    ) {
      return "";
    }

    const discountFactor = isOldInventory(inventoryProduct?.createdAt)
      ? INVENTORY_DISCOUNT_FACTOR
      : 1;
    totalProfit += (sellingPrice * discountFactor - unitCost) * receivedQuantity;
  }

  return Number(totalProfit.toFixed(2));
};

const calculateManualBaleProfit = ({ cost, stock, sellingPrice, date }) => {
  if (cost === "" || stock === "" || sellingPrice === "") return "";

  const totalCost = Number(cost);
  const quantity = Number(stock);
  const price = Number(sellingPrice);
  if (
    !Number.isFinite(totalCost) ||
    !Number.isFinite(quantity) ||
    !Number.isFinite(price)
  ) {
    return "";
  }

  const discountFactor = isOldInventory(date)
    ? INVENTORY_DISCOUNT_FACTOR
    : 1;
  return Number((price * discountFactor * quantity - totalCost).toFixed(2));
};

const getBaleSellingPrice = (bale, products) => {
  const linkedProduct = products.find(
    (product) => String(product.baleId) === String(bale.id)
  );
  if (linkedProduct) return String(linkedProduct.price);

  const quantity = Number(bale.stock);
  if (!Number.isFinite(quantity) || quantity <= 0) return "";
  const discountFactor = isOldInventory(bale.date)
    ? INVENTORY_DISCOUNT_FACTOR
    : 1;
  return String(
    ((Number(bale.profit || 0) + Number(bale.cost || 0)) /
      (quantity * discountFactor)).toFixed(2)
  );
};

// Normalize the values so the form and table use consistent field names.
const normalizeBale = (bale) => ({
  ...bale,
  id: String(bale.id ?? bale.baleId ?? "").trim(),
  supplier: bale.supplier ?? "",
  cost: bale.cost ?? "",
  stock: bale.stock ?? "",
  profit: bale.profit ?? "",
  date: bale.date ?? "",
  status: bale.received === false ? "ON ORDER" : getStatus(bale.stock),
  received: bale.received !== false,
  orderDate: bale.orderDate ?? "",
  items: Array.isArray(bale.items) ? bale.items : [],
});

const orderedQuantityOf = (item) =>
  toNumber(item.orderedQuantity ?? item.quantity ?? 0);

// Pending orders show what was ordered; received bales show what is in stock.
const getDisplayStock = (bale) =>
  bale.received === false
    ? (bale.items || []).reduce((sum, item) => sum + orderedQuantityOf(item), 0)
    : toNumber(bale.stock);

const getDisplayDate = (bale) =>
  bale.received === false ? text(bale.orderDate) : text(bale.date);

const summarizeItems = (bale) =>
  (bale.items || [])
    .map((item) => {
      const quantity =
        bale.received === false
          ? orderedQuantityOf(item)
          : toNumber(item.receivedQuantity ?? orderedQuantityOf(item));
      return `${text(item.type) || "Item"} ×${quantity}`;
    })
    .join(", ");

const compareText = (first, second) =>
  text(first).localeCompare(text(second), undefined, {
    numeric: true,
    sensitivity: "base",
  });

const sortValue = (bale, key) => {
  switch (key) {
    case "stock":
      return getDisplayStock(bale);
    case "cost":
      return toNumber(bale.cost);
    case "profit":
      return bale.received === false ? Number.NEGATIVE_INFINITY : toNumber(bale.profit);
    case "date":
      return getDisplayDate(bale);
    case "status":
      return getBaleStatus(bale);
    case "supplier":
      return text(bale.supplier);
    default:
      return text(bale.id);
  }
};

const makeComparator = (key, direction) => (first, second) => {
  const a = sortValue(first, key);
  const b = sortValue(second, key);
  let result =
    typeof a === "number" && typeof b === "number"
      ? a === b
        ? 0
        : a < b
          ? -1
          : 1
      : compareText(a, b);
  if (result === 0) result = compareText(first.id, second.id);
  return direction === "desc" ? -result : result;
};

const emptyForm = {
  id: "",
  supplier: "",
  supplierId: "",
  cost: "",
  stock: "",
  sellingPrice: "",
  date: getToday(),
};

const createEmptyOrder = () => ({
  supplier: "",
  supplierId: "",
  items: [],
});

// ---------- Dialog shell: focus trap, Escape, focus return ----------

function BalesDialog({
  role = "dialog",
  labelId,
  descId,
  canDismiss = true,
  onClose,
  returnFocusRef,
  fallbackFocusRef,
  overlayClassName = "",
  dialogClassName = "",
  children,
}) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    // The opener is recorded before the dialog mounts, so read it up front.
    const trigger = returnFocusRef?.current;
    const fallback = fallbackFocusRef?.current;
    document.body.classList.add("bales-scroll-lock");
    const initialTarget =
      dialog.querySelector("[data-autofocus]") ||
      dialog.querySelector(FOCUSABLE_SELECTOR);
    initialTarget?.focus();

    return () => {
      document.body.classList.remove("bales-scroll-lock");
      if (trigger && trigger.isConnected) {
        trigger.focus();
      } else {
        fallback?.focus();
      }
    };
  }, [returnFocusRef, fallbackFocusRef]);

  const handleKeyDown = (event) => {
    if (event.key === "Escape") {
      if (canDismiss) {
        event.stopPropagation();
        onClose();
      }
      return;
    }
    if (event.key !== "Tab") return;

    const dialog = dialogRef.current;
    const focusable = [...dialog.querySelectorAll(FOCUSABLE_SELECTOR)];
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    const inside = dialog.contains(active);

    if (event.shiftKey && (active === first || !inside)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !inside)) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className={`bl-modal-overlay ${overlayClassName}`.trim()}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && canDismiss) onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div
        ref={dialogRef}
        className={`bl-modal ${dialogClassName}`.trim()}
        role={role}
        aria-modal="true"
        aria-labelledby={labelId}
        aria-describedby={descId}
      >
        {children}
      </div>
    </div>
  );
}

function DialogHeader({ titleId, descId, title, description, onClose }) {
  return (
    <div className="bl-modal-header">
      <div>
        <h2 id={titleId}>{title}</h2>
        {description && <p id={descId}>{description}</p>}
      </div>
      <button
        type="button"
        className="bl-modal-close"
        aria-label="Close dialog"
        onClick={onClose}
      >
        <X size={20} aria-hidden="true" />
      </button>
    </div>
  );
}

function StatusPill({ status }) {
  return (
    <span className={`bl-status ${statusClass(status)}`}>
      {statusLabel(status)}
    </span>
  );
}

// ---------- Page ----------

function Bales() {
  const { user } = useOutletContext() || {};
  const isAdmin = user?.role === "Admin";

  const [bales, setBales] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [catalogProducts, setCatalogProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [suppliersLoading, setSuppliersLoading] = useState(true);
  const [supplierLoadError, setSupplierLoadError] = useState("");

  const [saveState, setSaveState] = useState("idle"); // idle | saving | saved | error
  const [saveError, setSaveError] = useState("");
  const saveTicketRef = useRef(0);
  const [notice, setNotice] = useState(null); // { type: "success" | "error", text }

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [supplierFilter, setSupplierFilter] = useState("ALL");
  const [sort, setSort] = useState("date:desc");
  const [page, setPage] = useState(1);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [viewBale, setViewBale] = useState(null);
  const [stockBale, setStockBale] = useState(null);
  const [stockValue, setStockValue] = useState("");
  const [stockError, setStockError] = useState("");
  const [deleteBale, setDeleteBale] = useState(null);

  const [scanInput, setScanInput] = useState("");
  const [scanMessage, setScanMessage] = useState("");
  const [cameraRequested, setCameraRequested] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [receivingOrderId, setReceivingOrderId] = useState(null);
  const [receiveItems, setReceiveItems] = useState([]);
  const [newBale, setNewBale] = useState(emptyForm);
  const [receiveError, setReceiveError] = useState("");
  const [receiveSaving, setReceiveSaving] = useState(false);
  const [orderForm, setOrderForm] = useState(createEmptyOrder);
  const [orderError, setOrderError] = useState("");
  const [savingOrder, setSavingOrder] = useState(false);
  const [labelBale, setLabelBale] = useState(null);
  const [labelBarcode, setLabelBarcode] = useState("");
  const [labelQr, setLabelQr] = useState("");
  const [labelError, setLabelError] = useState("");

  const titleRef = useRef(null);
  const triggerRef = useRef(null);
  const scanInputRef = useRef(null);
  const receiveErrorRef = useRef(null);
  const qrScanHandlerRef = useRef(null);
  const qrDecodeHandledRef = useRef(false);
  const skipInitialBaleSaveRef = useRef(true);
  const skipNextBaleSaveRef = useRef(false);

  const isMobileDevice =
    typeof navigator !== "undefined" &&
    (/Android|iPhone|iPad|iPod|IEMobile|Windows Phone/i.test(
      navigator.userAgent
    ) ||
      (typeof window !== "undefined" &&
        window.matchMedia?.("(pointer: coarse)").matches));
  const canUseLiveCamera =
    typeof window !== "undefined" &&
    window.isSecureContext &&
    Boolean(navigator.mediaDevices?.getUserMedia);

  const calculatedProfit = useMemo(
    () =>
      receivingOrderId
        ? calculateOrderProfit(receivingOrderId, receiveItems, catalogProducts)
        : calculateManualBaleProfit(newBale),
    [receivingOrderId, receiveItems, catalogProducts, newBale]
  );
  const orderProducts = useMemo(() => {
    const productsById = new Map();
    catalogProducts.forEach((product) => {
      const productId = getProductIdentity(product);
      if (productId && !productsById.has(productId)) {
        productsById.set(productId, { ...product, productId });
      }
    });
    return [...productsById.values()];
  }, [catalogProducts]);

  // ----- Loading -----

  const loadBales = useCallback(() => {
    setIsLoading(true);
    setLoadError("");
    getBales()
      .then((list) => {
        setBales(list.map(normalizeBale));
        setLoaded(true);
      })
      .catch((error) => {
        console.error("Unable to load bale records:", error);
        setLoadError(
          error?.message || "Something went wrong while loading bales."
        );
      })
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    loadBales();
  }, [loadBales]);

  // ----- Saving (whole-array save, skipped until the first load completes) -----

  const persistBales = useCallback((list) => {
    saveTicketRef.current += 1;
    const ticket = saveTicketRef.current;
    setSaveState("saving");
    setSaveError("");

    saveBales(list)
      .then(() => {
        if (ticket === saveTicketRef.current) setSaveState("saved");
      })
      .catch((error) => {
        console.error("Unable to save bale records:", error);
        if (ticket === saveTicketRef.current) {
          setSaveState("error");
          setSaveError(error?.message || "");
        }
      });
  }, []);

  useEffect(() => {
    if (!loaded) return;
    if (skipInitialBaleSaveRef.current) {
      skipInitialBaleSaveRef.current = false;
      return;
    }
    if (skipNextBaleSaveRef.current) {
      skipNextBaleSaveRef.current = false;
      return;
    }

    persistBales(bales);
  }, [bales, loaded, persistBales]);

  useEffect(() => {
    if (saveState !== "saved") return undefined;
    const timer = window.setTimeout(() => setSaveState("idle"), 3000);
    return () => window.clearTimeout(timer);
  }, [saveState]);

  useEffect(() => {
    if (!notice || notice.type !== "success") return undefined;
    const timer = window.setTimeout(() => setNotice(null), 7000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    getProducts()
      .then(setCatalogProducts)
      .catch((error) =>
        console.error("Unable to load products for bale orders:", error)
      );
  }, []);

  useEffect(() => {
    getSuppliers()
      .then(setSuppliers)
      .catch((error) => {
        console.error("Unable to load suppliers for bales:", error);
        setSupplierLoadError("Unable to load suppliers. Please try again later.");
      })
      .finally(() => setSuppliersLoading(false));
  }, []);

  // ----- Scanner -----

  useEffect(() => {
    if (showAddModal && !isMobileDevice) scanInputRef.current?.focus();
  }, [showAddModal, isMobileDevice]);

  useEffect(() => {
    if (!showAddModal || !cameraRequested) return undefined;

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Live camera scanning requires HTTPS or localhost. Open this page securely and allow camera access."
      );
      setCameraRequested(false);
      return undefined;
    }

    let cancelled = false;
    let startCompleted = false;
    qrDecodeHandledRef.current = false;

    const scanner = new Html5Qrcode("bale-qr-reader", {
      formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
      verbose: false,
    });
    setCameraStarting(true);
    setCameraError("");

    scanner
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (decodedText) => {
          if (cancelled || qrDecodeHandledRef.current) return;
          qrDecodeHandledRef.current = true;
          qrScanHandlerRef.current?.(decodedText);
          setCameraRequested(false);
        },
        () => {}
      )
      .then(() => {
        startCompleted = true;
        if (cancelled) {
          return scanner
            .stop()
            .then(() => scanner.clear())
            .catch((error) =>
              console.error("Unable to stop the bale QR scanner:", error)
            );
        }
        setCameraStarting(false);
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("Unable to start the bale QR scanner:", error);
        setCameraError(
          error.message || "Unable to access the camera. Check camera permissions."
        );
        setCameraRequested(false);
      })
      .finally(() => {
        if (!cancelled) setCameraStarting(false);
      });

    return () => {
      cancelled = true;
      if (startCompleted && scanner.isScanning) {
        scanner
          .stop()
          .then(() => scanner.clear())
          .catch((error) =>
            console.error("Unable to stop the bale QR scanner:", error)
          );
      }
    };
  }, [showAddModal, cameraRequested]);

  // ----- Label codes -----

  useEffect(() => {
    if (!labelBale) return undefined;

    let active = true;
    setLabelBarcode("");
    setLabelQr("");
    setLabelError("");

    try {
      const barcodeCanvas = document.createElement("canvas");
      JsBarcode(barcodeCanvas, labelBale.id, {
        format: "CODE128",
        displayValue: true,
        fontSize: 14,
        height: 64,
        margin: 8,
      });
      setLabelBarcode(barcodeCanvas.toDataURL("image/png"));

      QRCode.toDataURL(labelBale.id, {
        width: 300,
        margin: 4,
        errorCorrectionLevel: "M",
      })
        .then((dataUrl) => {
          if (active) setLabelQr(dataUrl);
        })
        .catch((error) => {
          console.error("Unable to generate bale QR code:", error);
          if (active) setLabelError("Unable to generate the QR code.");
        });
    } catch (error) {
      console.error("Unable to generate bale barcode:", error);
      setLabelError("Unable to generate the bale label.");
    }

    return () => {
      active = false;
    };
  }, [labelBale]);

  // Bring a validation message into view inside the scrolling dialog body.
  useEffect(() => {
    if (receiveError) receiveErrorRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [receiveError]);

  // ----- Derived data -----

  const baleSuppliers = useMemo(
    () => [...new Set(bales.map((bale) => bale.supplier).filter(Boolean))],
    [bales]
  );

  const visibleSortOptions = SORT_OPTIONS.filter(
    (option) => isAdmin || !option.adminOnly
  );

  const filteredBales = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();
    const [sortKey, direction] = sort.split(":");

    return bales
      .filter((bale) => {
        const matchesSearch =
          !search ||
          String(bale.id).toLowerCase().includes(search) ||
          String(bale.supplier).toLowerCase().includes(search) ||
          (bale.items || []).some((item) =>
            String(item.type).toLowerCase().includes(search)
          );
        const matchesStatus =
          statusFilter === "ALL" || getBaleStatus(bale) === statusFilter;
        const matchesSupplier =
          supplierFilter === "ALL" || bale.supplier === supplierFilter;
        return matchesSearch && matchesStatus && matchesSupplier;
      })
      .sort(makeComparator(sortKey, direction));
  }, [bales, searchTerm, statusFilter, supplierFilter, sort]);

  const total = filteredBales.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = total === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(safePage * PAGE_SIZE, total);
  const visibleBales = filteredBales.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const hasFilters =
    searchTerm.trim() !== "" ||
    statusFilter !== "ALL" ||
    supplierFilter !== "ALL";

  const receivedBales = bales.filter((bale) => bale.received !== false);
  const pendingOrders = bales.filter((bale) => bale.received === false);
  const receivedTotal = receiveItems.reduce(
    (sum, item) =>
      sum + Number(item.receivedBefore || 0) + Number(item.receivedQuantity || 0),
    0
  );
  const orderCost = calculateOrderCost(orderForm.items);
  const totalCost = bales.reduce(
    (sum, bale) => sum + Number(bale.cost || 0),
    0
  );
  const totalProfit = bales.reduce(
    (sum, bale) =>
      sum + (bale.received === false ? 0 : Number(bale.profit || 0)),
    0
  );

  const isReceiveDirty = Boolean(
    scanInput ||
      receivingOrderId ||
      editingId !== null ||
      newBale.id ||
      newBale.supplierId ||
      newBale.cost ||
      newBale.stock ||
      newBale.sellingPrice
  );
  const isOrderDirty = Boolean(
    orderForm.supplierId || orderForm.items.length > 0
  );

  // ----- Filters, sorting, paging -----

  const updateSort = (value) => {
    setSort(value);
    setPage(1);
  };

  const handleHeaderSort = (key) => {
    const [currentKey, currentDirection] = sort.split(":");
    if (currentKey === key) {
      updateSort(`${key}:${currentDirection === "asc" ? "desc" : "asc"}`);
    } else {
      updateSort(`${key}:${DESC_FIRST_KEYS.has(key) ? "desc" : "asc"}`);
    }
  };

  const clearFilters = () => {
    setSearchTerm("");
    setStatusFilter("ALL");
    setSupplierFilter("ALL");
    setPage(1);
  };

  const togglePendingFilter = () => {
    setStatusFilter((current) => (current === "ON ORDER" ? "ALL" : "ON ORDER"));
    setPage(1);
  };

  const renderSortHeader = (label, key, className = "") => {
    const [currentKey, direction] = sort.split(":");
    const active = currentKey === key;
    const Icon = active ? (direction === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
    return (
      <th
        scope="col"
        className={className}
        aria-sort={
          active ? (direction === "asc" ? "ascending" : "descending") : "none"
        }
      >
        <button
          type="button"
          className="bl-sort-btn"
          onClick={() => handleHeaderSort(key)}
        >
          {label}
          <Icon size={14} aria-hidden="true" />
        </button>
      </th>
    );
  };

  // ----- Receive / add dialog -----

  const rememberTrigger = (event) => {
    triggerRef.current = event?.currentTarget ?? null;
  };

  const resetReceiveForm = () => {
    setNewBale({ ...emptyForm, date: getToday() });
    setScanInput("");
    setScanMessage("");
    setReceiveError("");
    setEditingId(null);
    setReceivingOrderId(null);
    setReceiveItems([]);
  };

  const handleOpenAdd = (event) => {
    rememberTrigger(event);
    resetReceiveForm();
    setShowAddModal(true);
  };

  const handleCloseAdd = () => {
    setCameraRequested(false);
    setCameraStarting(false);
    setCameraError("");
    setShowAddModal(false);
    resetReceiveForm();
  };

  const handleOpenReceive = (order, event) => {
    rememberTrigger(event);
    resetReceiveForm();
    setScanMessage(`Scan the label for order ${order.id} to load it.`);
    setShowAddModal(true);
  };

  const prepareOrderForReceiving = (order) => {
    const items = (order.items || []).map((item) => {
      const orderedQuantity = Number(item.orderedQuantity ?? item.quantity ?? 0);
      const receivedBefore = Number(item.receivedQuantity ?? 0);
      return {
        ...item,
        receivedBefore,
        receivedQuantity: String(Math.max(0, orderedQuantity - receivedBefore)),
      };
    });
    const expectedStock = items.reduce(
      (sum, item) =>
        sum + item.receivedBefore + Number(item.receivedQuantity || 0),
      0
    );

    setNewBale({
      id: order.id,
      supplier: order.supplier,
      cost: String(order.cost),
      stock: String(expectedStock),
      date: getToday(),
    });
    setReceiveItems(items);
    setReceivingOrderId(order.id);
    setEditingId(null);
  };

  const handleReceiveQuantityChange = (index, value) => {
    setReceiveItems((previous) =>
      previous.map((item, itemIndex) =>
        itemIndex === index ? { ...item, receivedQuantity: value } : item
      )
    );
    setReceiveError("");
  };

  const handleScannedBaleId = (value) => {
    const scannedId = String(value ?? "").trim();
    setReceiveError("");

    if (!scannedId) {
      setScanMessage("Please scan a Bale ID.");
      return;
    }

    const foundBale = bales.find(
      (bale) => String(bale.id).trim() === scannedId
    );

    if (foundBale?.received === false) {
      prepareOrderForReceiving(foundBale);
      setScanMessage("Order found. Confirm the quantities received.");
    } else if (foundBale) {
      setNewBale({
        id: String(foundBale.id),
        supplier: foundBale.supplier ?? "",
        supplierId: foundBale.supplierId ?? "",
        cost: foundBale.cost ?? "",
        stock: foundBale.stock ?? "",
        sellingPrice: getBaleSellingPrice(foundBale, catalogProducts),
        date: foundBale.date || getToday(),
      });
      setEditingId(foundBale.id);
      setReceivingOrderId(null);
      setReceiveItems([]);
      setScanMessage("Bale found. Information loaded.");
    } else {
      setNewBale({ ...emptyForm, id: scannedId, date: getToday() });
      setEditingId(null);
      setReceivingOrderId(null);
      setReceiveItems([]);
      setScanMessage("Bale ID not found. Enter the bale information manually.");
    }

    setScanInput("");
    if (!isMobileDevice) {
      window.requestAnimationFrame(() => scanInputRef.current?.focus());
    }
  };

  qrScanHandlerRef.current = handleScannedBaleId;

  // Most USB barcode and QR scanners type the encoded Bale ID, then send Enter.
  const handleBarcodeScan = (event) => {
    event.preventDefault();
    handleScannedBaleId(scanInput);
  };

  const handleInputChange = (event) => {
    const { name, value } = event.target;
    setNewBale((previous) => ({ ...previous, [name]: value }));
    setReceiveError("");
  };

  const handleBaleSupplierChange = (event) => {
    const supplier = suppliers.find(
      (entry) => String(entry.id) === event.target.value
    );
    setNewBale((previous) => ({
      ...previous,
      supplier: supplier?.name ?? "",
      supplierId: supplier ? String(supplier.id) : "",
    }));
    setReceiveError("");
  };

  const handleSaveBale = async (event) => {
    event.preventDefault();
    setReceiveError("");

    const id = String(newBale.id).trim();
    const supplier = String(newBale.supplier).trim();
    const cost = Number(newBale.cost);
    const stock = receivingOrderId
      ? receiveItems.reduce(
          (sum, item) =>
            sum + Number(item.receivedBefore || 0) +
              Number(item.receivedQuantity || 0),
          0
        )
      : Number(newBale.stock);
    const profit =
      calculatedProfit === "" ? Number.NaN : Number(calculatedProfit);
    const sellingPrice = Number(newBale.sellingPrice);
    const date = newBale.date;
    const invalidReceivedQuantity = receiveItems.some((item) => {
      const quantity = Number(item.receivedQuantity);
      return (
        item.receivedQuantity === "" ||
        !Number.isInteger(quantity) ||
        quantity < 0
      );
    });

    if (
      !id ||
      !supplier ||
      newBale.cost === "" ||
      (!receivingOrderId && newBale.stock === "") ||
      (!receivingOrderId && newBale.sellingPrice === "") ||
      !date ||
      (receivingOrderId &&
        (receiveItems.length === 0 || invalidReceivedQuantity || stock < 1))
    ) {
      setReceiveError(
        receivingOrderId && (invalidReceivedQuantity || stock < 1)
          ? "Enter a whole number of received units for each product (at least one unit in total)."
          : "Please complete all bale information, including the date."
      );
      return;
    }

    if (!Number.isFinite(profit)) {
      setReceiveError(
        "Unable to calculate net profit. Check that the product catalog and prices are available."
      );
      return;
    }

    if (
      !Number.isFinite(cost) ||
      !Number.isFinite(stock) ||
      (!receivingOrderId && !Number.isFinite(sellingPrice)) ||
      cost < 0 ||
      stock < 0 ||
      (!receivingOrderId && sellingPrice < 0) ||
      !Number.isInteger(stock)
    ) {
      setReceiveError(
        "Please enter valid numbers. Selling price and cost cannot be negative, and stock must be a whole number."
      );
      return;
    }

    if (receivingOrderId) {
      const orderedBale = bales.find(
        (bale) => String(bale.id) === String(receivingOrderId)
      );
      if (!orderedBale || orderedBale.received !== false) {
        setReceiveError("This bale order is no longer pending receipt.");
        return;
      }

      const receivedItems = receiveItems.map((item) => ({
        ...item,
        receivedQuantity:
          Number(item.receivedBefore || 0) + Number(item.receivedQuantity || 0),
      }));
      const fullyReceived = receivedItems.every(
        (item) =>
          Number(item.receivedQuantity) >=
          Number(item.orderedQuantity ?? item.quantity ?? 0)
      );
      const receivedBale = {
        ...orderedBale,
        cost,
        stock,
        profit,
        date,
        receivedAt: date,
        received: fullyReceived,
        status: fullyReceived ? getStatus(stock) : "ON ORDER",
        items: receivedItems,
      };

      setReceiveSaving(true);
      try {
        await saveBale(receivedBale);
      } catch (error) {
        console.error("Unable to receive bale:", error);
        setReceiveError(
          `Unable to receive the bale: ${error.message || "Please try again."}`
        );
        setReceiveSaving(false);
        return;
      }

      setBales((previous) =>
        previous.map((bale) =>
          String(bale.id) === String(receivingOrderId) ? receivedBale : bale
        )
      );
      try {
        const currentProducts = await getProducts();
        setCatalogProducts(currentProducts);
      } catch (error) {
        console.error("Bale was received, but products could not be refreshed:", error);
      }
      setReceiveSaving(false);

      setNotice({
        type: "success",
        text: fullyReceived
          ? `Bale ${id} received and product inventory updated.`
          : `Partial receipt saved for ${id}. The remaining items are still on order.`,
      });
      handleCloseAdd();
      return;
    }

    const baleData = {
      id,
      supplier,
      supplierId: newBale.supplierId,
      cost,
      stock,
      profit,
      date,
      status: getStatus(stock),
      received: true,
    };

    if (editingId !== null) {
      setBales((previous) =>
        previous.map((bale) =>
          String(bale.id) === String(editingId) ? { ...bale, ...baleData } : bale
        )
      );
      setNotice({ type: "success", text: `Bale ${id} updated.` });
    } else {
      const duplicate = bales.some((bale) => String(bale.id).trim() === id);

      if (duplicate) {
        setReceiveError("This Bale ID already exists.");
        return;
      }

      setBales((previous) => [...previous, baleData]);
      setNotice({ type: "success", text: `Bale ${id} added.` });
    }

    handleCloseAdd();
  };

  // ----- Order dialog -----

  const handleOpenOrder = (event) => {
    rememberTrigger(event);
    setOrderForm(createEmptyOrder());
    setOrderError("");
    setSavingOrder(false);
    setShowOrderModal(true);
  };

  const handleCloseOrder = () => {
    if (savingOrder) return;
    setShowOrderModal(false);
    setOrderForm(createEmptyOrder());
    setOrderError("");
  };

  const handleOrderSupplierChange = (event) => {
    const supplier = suppliers.find(
      (entry) => String(entry.id) === event.target.value
    );
    setOrderForm((previous) => ({
      ...previous,
      supplier: supplier?.name ?? "",
      supplierId: supplier ? String(supplier.id) : "",
    }));
    setOrderError("");
  };

  const handleAddOrderItem = () => {
    const product = orderProducts[0];
    if (!product) {
      setOrderError("No products are available to add to this order.");
      return;
    }

    setOrderForm((previous) => ({
      ...previous,
      items: [
        ...previous.items,
        {
          key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          productId: product.productId,
          quantity: "1",
          price: String(product.price),
        },
      ],
    }));
    setOrderError("");
  };

  const handleOrderItemChange = (index, field, value) => {
    setOrderForm((previous) => ({
      ...previous,
      items: previous.items.map((item, itemIndex) => {
        if (itemIndex !== index) return item;

        if (field === "productId") {
          const product = orderProducts.find(
            (entry) => getProductIdentity(entry) === value
          );
          return {
            ...item,
            productId: value,
            price: product ? String(product.price) : "",
          };
        }

        return { ...item, [field]: value };
      }),
    }));
    setOrderError("");
  };

  const handleRemoveOrderItem = (index) => {
    setOrderForm((previous) => ({
      ...previous,
      items: previous.items.filter((_, itemIndex) => itemIndex !== index),
    }));
  };

  const handleSaveOrder = async (event) => {
    event.preventDefault();
    if (savingOrder) return;

    const supplier = orderForm.supplier.trim();
    if (!supplier) {
      setOrderError("Select a supplier for this bale order.");
      return;
    }

    if (orderForm.items.length === 0) {
      setOrderError("Add at least one product to the bale order.");
      return;
    }

    const items = [];
    for (let index = 0; index < orderForm.items.length; index += 1) {
      const line = orderForm.items[index];
      const product = orderProducts.find(
        (entry) => getProductIdentity(entry) === String(line.productId)
      );
      const quantity = Number(line.quantity);
      const price = Number(line.price);

      if (
        !product ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        line.price === "" ||
        !Number.isFinite(price) ||
        price < 0
      ) {
        setOrderError("Check each product, quantity, and unit cost.");
        return;
      }

      items.push({
        lineId: `ITEM-${index + 1}-${Date.now().toString(36)}`,
        productId: product.productId ?? product.id,
        type: product.type,
        category: product.category,
        orderedQuantity: quantity,
        quantity,
        price,
      });
    }

    const cost = calculateOrderCost(items);
    if (!Number.isFinite(cost) || cost < 0) {
      setOrderError("Unable to calculate the order cost.");
      return;
    }

    let id = `B-${Date.now().toString(36).toUpperCase()}`;
    while (bales.some((bale) => String(bale.id) === id)) {
      id = `B-${Date.now().toString(36).toUpperCase()}-${Math.random()
        .toString(36)
        .slice(2, 6)
        .toUpperCase()}`;
    }

    const order = {
      id,
      supplier,
      supplierId: orderForm.supplierId,
      cost,
      stock: items.reduce((sum, item) => sum + item.orderedQuantity, 0),
      profit: 0,
      date: "",
      orderDate: getToday(),
      status: "ON ORDER",
      received: false,
      items,
    };

    setSavingOrder(true);
    setOrderError("");
    setSaveError("");
    setSaveState("saving");
    try {
      await saveBale(order);
      skipNextBaleSaveRef.current = true;
      setBales((previous) => [...previous, order]);
      setSaveState("saved");
      setShowOrderModal(false);
      setOrderForm(createEmptyOrder());
      setLabelBale(order);
    } catch (error) {
      console.error("Unable to save bale order:", error);
      setSaveState("error");
      setSaveError(error?.message || "");
      setOrderError(
        `Unable to save this bale order: ${error?.message || "Please try again."}`
      );
    } finally {
      setSavingOrder(false);
    }
  };

  // ----- Row actions -----

  const handleOpenLabel = (bale, event) => {
    rememberTrigger(event);
    setLabelBale(bale);
  };

  const handleOpenView = (bale, event) => {
    rememberTrigger(event);
    setViewBale(bale);
  };

  const handleOpenStock = (bale, event) => {
    rememberTrigger(event);
    setStockBale(bale);
    setStockValue(String(bale.stock ?? ""));
    setStockError("");
  };

  const handleSaveStock = (event) => {
    event.preventDefault();
    const raw = stockValue.trim();
    const quantity = Number(raw);

    if (raw === "" || !Number.isInteger(quantity) || quantity < 0) {
      setStockError("Enter a whole number, 0 or higher.");
      return;
    }

    setBales((previous) =>
      previous.map((item) =>
        String(item.id) === String(stockBale.id)
          ? { ...item, stock: quantity, status: getStatus(quantity) }
          : item
      )
    );
    setNotice({
      type: "success",
      text: `Stock for ${stockBale.id} set to ${quantity}.`,
    });
    setStockBale(null);
  };

  const handleOpenDelete = (bale, event) => {
    rememberTrigger(event);
    setDeleteBale(bale);
  };

  const handleConfirmDelete = () => {
    const id = deleteBale.id;
    setBales((previous) =>
      previous.filter((bale) => String(bale.id) !== String(id))
    );
    setNotice({ type: "success", text: `Bale ${id} deleted.` });
    setDeleteBale(null);
  };

  // ----- Render -----

  const isStockDirty =
    stockBale !== null && stockValue.trim() !== String(stockBale.stock ?? "");

  return (
    <div className="bales-page">
      {isLoading && <Loading message="Loading bales..." />}
      {receiveSaving && <Loading message="Saving bale..." />}

      <div className="bl-content">
        <div className="bl-title-row">
          <div className="bl-title-text">
            <h1 ref={titleRef} tabIndex={-1}>
              Bales Management
            </h1>
            <p>Order bales, print labels, and receive stock by scanning.</p>
          </div>

          <div className="bl-title-actions">
            <div
              className={`bl-save-status ${saveState}`}
              role="status"
              aria-live="polite"
            >
              {saveState === "saving" && <span>Saving changes…</span>}
              {saveState === "saved" && (
                <span>
                  <Check size={15} aria-hidden="true" /> Changes saved
                </span>
              )}
              {saveState === "error" && (
                <span>
                  <AlertTriangle size={15} aria-hidden="true" /> Couldn’t save
                  {saveError ? ` (${saveError})` : ""}.{" "}
                  <button
                    type="button"
                    className="bl-link-btn"
                    onClick={() => persistBales(bales)}
                  >
                    Retry
                  </button>
                </span>
              )}
            </div>

            <button
              type="button"
              className="bl-btn bl-btn-secondary bl-title-btn"
              onClick={handleOpenOrder}
              disabled={!loaded}
            >
              <Plus size={18} aria-hidden="true" />
              Order Bale
            </button>
            <button
              type="button"
              className="bl-btn bl-btn-primary bl-title-btn"
              onClick={handleOpenAdd}
              disabled={!loaded}
            >
              <Inbox size={18} aria-hidden="true" />
              Receive Bale
            </button>
          </div>
        </div>

        {notice && (
          <div
            className={`bl-notice bl-notice-${notice.type}`}
            role={notice.type === "error" ? "alert" : "status"}
          >
            {notice.type === "error" ? (
              <AlertTriangle size={18} aria-hidden="true" />
            ) : (
              <Check size={18} aria-hidden="true" />
            )}
            <span>{notice.text}</span>
            <button
              type="button"
              className="bl-notice-close"
              aria-label="Dismiss message"
              onClick={() => setNotice(null)}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}

        {loadError && !loaded ? (
          <div className="bl-state bl-state-error" role="alert">
            <span className="bl-state-icon">
              <AlertTriangle size={28} aria-hidden="true" />
            </span>
            <h2>Couldn’t load bales</h2>
            <p>{loadError}</p>
            <button
              type="button"
              className="bl-btn bl-btn-primary"
              onClick={loadBales}
            >
              Try again
            </button>
          </div>
        ) : (
          <>
            {/* Summary */}
            <div className="bl-summary">
              <div className="bl-card">
                <span className="bl-card-label">Bales received</span>
                <span className="bl-card-value">{receivedBales.length}</span>
              </div>

              <button
                type="button"
                className={`bl-card bl-card-button ${
                  statusFilter === "ON ORDER" ? "selected" : ""
                }`}
                aria-pressed={statusFilter === "ON ORDER"}
                onClick={togglePendingFilter}
              >
                <span className="bl-card-label">Orders pending</span>
                <span className="bl-card-value">{pendingOrders.length}</span>
                <span className="bl-card-hint">
                  {statusFilter === "ON ORDER" ? "Showing pending only" : "Tap to filter"}
                </span>
              </button>

              <div className="bl-card">
                <span className="bl-card-label">Suppliers</span>
                <span className="bl-card-value">{baleSuppliers.length}</span>
              </div>

              {isAdmin && (
                <>
                  <div className="bl-card">
                    <span className="bl-card-label">Total cost</span>
                    <span className="bl-card-value">{formatPeso(totalCost)}</span>
                  </div>
                  <div className="bl-card">
                    <span className="bl-card-label">Total net profit</span>
                    <span className="bl-card-value">{formatPeso(totalProfit)}</span>
                  </div>
                </>
              )}
            </div>

            {/* Toolbar */}
            <div className="bl-toolbar">
              <div className="bl-search">
                <Search className="bl-search-icon" size={18} aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Search bale ID, supplier or product"
                  aria-label="Search bales"
                  value={searchTerm}
                  onChange={(event) => {
                    setSearchTerm(event.target.value);
                    setPage(1);
                  }}
                />
                {searchTerm && (
                  <button
                    type="button"
                    className="bl-search-clear"
                    aria-label="Clear search"
                    onClick={() => {
                      setSearchTerm("");
                      setPage(1);
                    }}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                )}
              </div>

              <select
                className="bl-select"
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">All statuses</option>
                <option value="ON ORDER">On order</option>
                <option value="AVAILABLE">Available</option>
                <option value="NEARLY SOLD">Nearly sold</option>
                <option value="SOLD OUT">Sold out</option>
              </select>

              <select
                className="bl-select"
                aria-label="Filter by supplier"
                value={supplierFilter}
                onChange={(event) => {
                  setSupplierFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">All suppliers</option>
                {baleSuppliers.map((supplier) => (
                  <option key={supplier} value={supplier}>
                    {supplier}
                  </option>
                ))}
              </select>

              <select
                className="bl-select bl-sort-select"
                aria-label="Sort bales"
                value={sort}
                onChange={(event) => updateSort(event.target.value)}
              >
                {visibleSortOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    Sort: {option.label}
                  </option>
                ))}
              </select>

              {hasFilters && (
                <button
                  type="button"
                  className="bl-btn bl-btn-secondary bl-clear-btn"
                  onClick={clearFilters}
                >
                  Clear filters
                </button>
              )}
            </div>

            {/* List */}
            {bales.length === 0 ? (
              <div className="bl-state">
                <span className="bl-state-icon">
                  <Package size={28} aria-hidden="true" />
                </span>
                <h2>No bales yet</h2>
                <p>Order your first bale, print its label, then scan it when it arrives.</p>
                <button
                  type="button"
                  className="bl-btn bl-btn-primary"
                  onClick={handleOpenOrder}
                  disabled={!loaded}
                >
                  <Plus size={18} aria-hidden="true" />
                  Order bale
                </button>
              </div>
            ) : total === 0 ? (
              <div className="bl-state">
                <span className="bl-state-icon">
                  <Search size={28} aria-hidden="true" />
                </span>
                <h2>No matching bales</h2>
                <p>Try a different search, status or supplier.</p>
                {hasFilters && (
                  <button
                    type="button"
                    className="bl-btn bl-btn-secondary"
                    onClick={clearFilters}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="bl-table-container">
                  <table className="bl-table">
                    <caption className="bl-sr-only">
                      Bales, page {safePage} of {totalPages}
                    </caption>
                    <thead>
                      <tr>
                        {renderSortHeader("Bale ID", "id")}
                        {renderSortHeader("Supplier", "supplier")}
                        {isAdmin && renderSortHeader("Cost", "cost", "bl-th-num")}
                        {renderSortHeader("Stock", "stock", "bl-th-num")}
                        {isAdmin &&
                          renderSortHeader("Net profit", "profit", "bl-th-num")}
                        {renderSortHeader("Date", "date")}
                        {renderSortHeader("Status", "status")}
                        <th scope="col" className="bl-th-actions">
                          Actions
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {visibleBales.map((bale) => {
                        const status = getBaleStatus(bale);
                        const pending = bale.received === false;
                        const itemSummary = summarizeItems(bale);

                        return (
                          <tr key={bale.id}>
                            <td data-label="Bale ID" className="bl-cell-id">
                              <div className="bl-id">{bale.id}</div>
                              {itemSummary && (
                                <div className="bl-id-sub">{itemSummary}</div>
                              )}
                            </td>

                            <td data-label="Supplier" className="bl-cell-supplier">
                              {text(bale.supplier) || "—"}
                            </td>

                            {isAdmin && (
                              <td data-label="Cost" className="bl-num">
                                {formatPeso(bale.cost)}
                              </td>
                            )}

                            <td data-label="Stock" className="bl-num">
                              {getDisplayStock(bale)}
                            </td>

                            {isAdmin && (
                              <td data-label="Net profit" className="bl-num">
                                {pending ? "—" : formatPeso(bale.profit)}
                              </td>
                            )}

                            <td data-label="Date">
                              {getDisplayDate(bale) || "—"}
                              {pending && (
                                <span className="bl-date-hint"> (ordered)</span>
                              )}
                            </td>

                            <td data-label="Status" className="bl-cell-status">
                              <StatusPill status={status} />
                            </td>

                            <td data-label="Actions" className="bl-cell-actions">
                              <div className="bl-actions">
                                <button
                                  type="button"
                                  className="bl-icon-btn bl-view"
                                  aria-label={`View ${bale.id}`}
                                  title="View"
                                  onClick={(event) => handleOpenView(bale, event)}
                                >
                                  <Eye size={18} aria-hidden="true" />
                                  <span className="bl-action-text">View</span>
                                </button>

                                {pending ? (
                                  <>
                                    <button
                                      type="button"
                                      className="bl-icon-btn bl-receive"
                                      aria-label={`Receive ${bale.id}`}
                                      title="Receive"
                                      onClick={(event) =>
                                        handleOpenReceive(bale, event)
                                      }
                                    >
                                      <Inbox size={18} aria-hidden="true" />
                                      <span className="bl-action-text">Receive</span>
                                    </button>
                                    <button
                                      type="button"
                                      className="bl-icon-btn bl-tag"
                                      aria-label={`Label for ${bale.id}`}
                                      title="Label"
                                      onClick={(event) =>
                                        handleOpenLabel(bale, event)
                                      }
                                    >
                                      <Tag size={18} aria-hidden="true" />
                                      <span className="bl-action-text">Label</span>
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    className="bl-icon-btn bl-edit"
                                    aria-label={`Edit stock of ${bale.id}`}
                                    title="Edit stock"
                                    onClick={(event) => handleOpenStock(bale, event)}
                                  >
                                    <Pencil size={18} aria-hidden="true" />
                                    <span className="bl-action-text">Edit stock</span>
                                  </button>
                                )}

                                {isAdmin && (
                                  <button
                                    type="button"
                                    className="bl-icon-btn bl-delete"
                                    aria-label={`Delete ${bale.id}`}
                                    title="Delete"
                                    onClick={(event) => handleOpenDelete(bale, event)}
                                  >
                                    <Trash2 size={18} aria-hidden="true" />
                                    <span className="bl-action-text">Delete</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="bl-footer-row">
                  <p className="bl-footer" aria-live="polite">
                    Showing {pageStart}–{pageEnd} of {total}
                    {hasFilters ? ` (filtered from ${bales.length})` : ""}
                  </p>

                  {totalPages > 1 && (
                    <nav className="bl-pagination" aria-label="Bale pages">
                      <button
                        type="button"
                        className="bl-page-btn"
                        aria-label="Previous page"
                        disabled={safePage <= 1}
                        onClick={() => setPage(safePage - 1)}
                      >
                        <ChevronLeft size={18} aria-hidden="true" />
                      </button>
                      <span className="bl-page-indicator">
                        Page {safePage} of {totalPages}
                      </span>
                      <button
                        type="button"
                        className="bl-page-btn"
                        aria-label="Next page"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage(safePage + 1)}
                      >
                        <ChevronRight size={18} aria-hidden="true" />
                      </button>
                    </nav>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>

      {/* Receive / add dialog */}
      {showAddModal && (
        <BalesDialog
          labelId="bales-receive-title"
          descId="bales-receive-desc"
          canDismiss={!isReceiveDirty && !receiveSaving}
          onClose={handleCloseAdd}
          returnFocusRef={triggerRef}
          fallbackFocusRef={titleRef}
          dialogClassName="bl-modal-wide"
        >
          <DialogHeader
            titleId="bales-receive-title"
            descId="bales-receive-desc"
            title={
              receivingOrderId
                ? "Receive Ordered Bale"
                : editingId !== null
                  ? "Update Bale"
                  : "Receive Bale"
            }
            description="Scan a QR code live or use a handheld barcode scanner to load a bale order."
            onClose={handleCloseAdd}
          />

          <div className="bl-modal-body">
            <form className="bl-scan-form" onSubmit={handleBarcodeScan}>
              <label htmlFor="barcodeInput">Scan bale barcode / QR code</label>
              <div className="bl-scan-group">
                <input
                  ref={scanInputRef}
                  id="barcodeInput"
                  type="text"
                  placeholder="Scan or type the Bale ID"
                  value={scanInput}
                  onChange={(event) => setScanInput(event.target.value)}
                  autoComplete="off"
                  inputMode={isMobileDevice ? "text" : undefined}
                />
                <button type="submit" className="bl-btn bl-btn-primary">
                  Scan
                </button>
              </div>
            </form>

            {isMobileDevice && (
              <div className="bl-camera">
                <button
                  type="button"
                  className="bl-btn bl-btn-camera"
                  disabled={!canUseLiveCamera || (cameraStarting && !cameraRequested)}
                  onClick={() => {
                    if (cameraRequested) {
                      setCameraRequested(false);
                      setCameraStarting(false);
                    } else {
                      setCameraError("");
                      setCameraRequested(true);
                    }
                  }}
                >
                  <Camera size={18} aria-hidden="true" />
                  {!canUseLiveCamera
                    ? "Live QR scanning requires HTTPS"
                    : cameraRequested
                      ? cameraStarting
                        ? "Cancel camera"
                        : "Stop camera"
                      : "Start live QR scanner"}
                </button>
                {!canUseLiveCamera && (
                  <p className="bl-field-error" role="status">
                    Camera access requires HTTPS. Plain HTTP, including a LAN IP
                    address, is blocked by mobile browsers. Localhost is allowed
                    only on the same device.
                  </p>
                )}
                <div
                  id="bale-qr-reader"
                  className={`bl-qr-reader ${
                    cameraRequested ? "" : "bl-qr-reader-hidden"
                  }`}
                  aria-label="Camera QR code scanner"
                />
                {cameraError && (
                  <p className="bl-field-error" role="alert">
                    {cameraError}
                  </p>
                )}
              </div>
            )}

            <div aria-live="polite">
              {scanMessage && (
                <p
                  className={`bl-scan-message ${
                    scanMessage.startsWith("Bale found") ||
                    scanMessage.startsWith("Order found")
                      ? "success"
                      : scanMessage.startsWith("Bale ID not found") ||
                          scanMessage.startsWith("Please scan")
                        ? "warn"
                        : "info"
                  }`}
                >
                  {scanMessage}
                </p>
              )}
            </div>

            <form
              id="bales-receive-form"
              className="bl-receive-form"
              onSubmit={handleSaveBale}
              noValidate
            >
              <div className="bl-field-row">
                <div className="bl-field">
                  <label htmlFor="baleId">Bale ID</label>
                  <input
                    id="baleId"
                    type="text"
                    name="id"
                    value={newBale.id}
                    onChange={handleInputChange}
                    placeholder="Bale ID"
                    readOnly={Boolean(receivingOrderId)}
                    required
                  />
                </div>

                <div className="bl-field">
                  <label htmlFor="supplier">Supplier</label>
                  <select
                    id="supplier"
                    name="supplier"
                    value={String(
                      newBale.supplierId ||
                        suppliers.find((entry) => entry.name === newBale.supplier)
                          ?.id ||
                        ""
                    )}
                    onChange={handleBaleSupplierChange}
                    disabled={
                      Boolean(receivingOrderId) ||
                      suppliersLoading ||
                      Boolean(supplierLoadError) ||
                      suppliers.length === 0
                    }
                    required
                  >
                    <option value="">
                      {receivingOrderId && newBale.supplier
                        ? newBale.supplier
                        : suppliersLoading
                          ? "Loading suppliers..."
                          : supplierLoadError
                            ? "Unable to load suppliers"
                            : suppliers.length === 0
                              ? "No suppliers available"
                              : "Select a supplier"}
                    </option>
                    {suppliers.map((supplier) => (
                      <option key={supplier.id} value={String(supplier.id)}>
                        {supplier.name}
                      </option>
                    ))}
                  </select>
                  {supplierLoadError && (
                    <p className="bl-field-error" role="alert">
                      {supplierLoadError}
                    </p>
                  )}
                  {!suppliersLoading &&
                    !supplierLoadError &&
                    suppliers.length === 0 && (
                      <p className="bl-field-error">
                        Add a supplier before creating a bale.
                      </p>
                    )}
                </div>
              </div>

              <div className="bl-field-row">
                <div className="bl-field">
                  <label htmlFor="cost">Cost (₱)</label>
                  <input
                    id="cost"
                    type="number"
                    name="cost"
                    value={newBale.cost}
                    onChange={handleInputChange}
                    placeholder="Enter cost"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    readOnly={Boolean(receivingOrderId)}
                    required
                  />
                </div>

                <div className="bl-field">
                  <label htmlFor="stock">
                    {receivingOrderId ? "Received stock" : "Stock"}
                  </label>
                  <input
                    id="stock"
                    type="number"
                    name="stock"
                    value={receivingOrderId ? receivedTotal : newBale.stock}
                    onChange={handleInputChange}
                    placeholder={
                      receivingOrderId ? "Calculated from received items" : "Enter stock"
                    }
                    min="0"
                    step="1"
                    inputMode="numeric"
                    readOnly={Boolean(receivingOrderId)}
                    required
                  />
                </div>
              </div>

              {!receivingOrderId && (
                <div className="bl-field">
                  <label htmlFor="selling-price">Selling price per unit (₱)</label>
                  <input
                    id="selling-price"
                    type="number"
                    name="sellingPrice"
                    value={newBale.sellingPrice}
                    onChange={handleInputChange}
                    placeholder="Enter selling price"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    required
                  />
                </div>
              )}

              {receivingOrderId && (
                <fieldset className="bl-items">
                  <legend>Products in this order</legend>
                  {receiveItems.map((item, index) => (
                    <div className="bl-item-row" key={item.lineId}>
                      <div className="bl-item-info">
                        <strong>{item.type}</strong>
                        <span>
                          Ordered: {item.orderedQuantity ?? item.quantity}
                          {item.receivedBefore > 0
                            ? ` · already received: ${item.receivedBefore}`
                            : ""}
                        </span>
                      </div>
                      <div className="bl-field bl-item-qty">
                        <label htmlFor={`received-${item.lineId}`}>Received now</label>
                        <input
                          id={`received-${item.lineId}`}
                          type="number"
                          min="0"
                          step="1"
                          inputMode="numeric"
                          value={item.receivedQuantity}
                          onChange={(event) =>
                            handleReceiveQuantityChange(index, event.target.value)
                          }
                        />
                      </div>
                    </div>
                  ))}
                </fieldset>
              )}

              <div className="bl-field-row">
                <div className="bl-field">
                  <label htmlFor="profit">Net profit (₱)</label>
                  <input
                    id="profit"
                    type="number"
                    value={
                      calculatedProfit === "" ? "" : calculatedProfit.toFixed(2)
                    }
                    placeholder={
                      receivingOrderId
                        ? "Unable to calculate"
                        : "Calculated automatically"
                    }
                    step="0.01"
                    readOnly
                    aria-describedby="bales-profit-hint"
                  />
                </div>

                <div className="bl-field">
                  <label htmlFor="date">
                    {receivingOrderId ? "Received date" : "Date"}
                  </label>
                  <input
                    id="date"
                    type="date"
                    name="date"
                    value={newBale.date}
                    onChange={handleInputChange}
                    required
                  />
                </div>
              </div>
              <p className="bl-hint" id="bales-profit-hint">
                A {INVENTORY_DISCOUNT_PERCENT}% discount applies to inventory that
                is at least {INVENTORY_DISCOUNT_AGE_DAYS} days old.
              </p>

              {receiveError && (
                <p
                  ref={receiveErrorRef}
                  className="bl-form-error"
                  role="alert"
                >
                  <AlertTriangle size={16} aria-hidden="true" />
                  <span>{receiveError}</span>
                </p>
              )}
            </form>
          </div>

          <div className="bl-modal-actions">
            <button
              type="button"
              className="bl-btn bl-btn-secondary"
              onClick={handleCloseAdd}
              disabled={receiveSaving}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="bales-receive-form"
              className="bl-btn bl-btn-primary"
              disabled={receiveSaving}
            >
              {receivingOrderId
                ? "Confirm receipt"
                : editingId !== null
                  ? "Update bale"
                  : "Save bale"}
            </button>
          </div>
        </BalesDialog>
      )}

      {/* Order dialog */}
      {showOrderModal && (
        <BalesDialog
          labelId="bales-order-title"
          descId="bales-order-desc"
          canDismiss={!isOrderDirty}
          onClose={handleCloseOrder}
          returnFocusRef={triggerRef}
          fallbackFocusRef={titleRef}
          dialogClassName="bl-modal-xwide"
        >
          <DialogHeader
            titleId="bales-order-title"
            descId="bales-order-desc"
            title="Order a Bale"
            description="Add product lines, then print its barcode and QR label."
            onClose={handleCloseOrder}
          />

          <div className="bl-modal-body">
            <form id="bales-order-form" onSubmit={handleSaveOrder} noValidate>
              <div className="bl-field-row">
                <div className="bl-field">
                  <label htmlFor="order-supplier">
                    Supplier <span aria-hidden="true">*</span>
                  </label>
                  <select
                    id="order-supplier"
                    name="supplier"
                    data-autofocus
                    value={String(orderForm.supplierId || "")}
                    onChange={handleOrderSupplierChange}
                    disabled={
                      savingOrder ||
                      suppliersLoading ||
                      Boolean(supplierLoadError) ||
                      suppliers.length === 0
                    }
                    required
                  >
                    <option value="">
                      {suppliersLoading
                        ? "Loading suppliers..."
                        : supplierLoadError
                          ? "Unable to load suppliers"
                          : suppliers.length === 0
                            ? "No suppliers available"
                            : "Select a supplier"}
                    </option>
                    {suppliers.map((supplier) => (
                      <option key={supplier.id} value={String(supplier.id)}>
                        {supplier.name}
                      </option>
                    ))}
                  </select>
                  {supplierLoadError && (
                    <p className="bl-field-error" role="alert">
                      {supplierLoadError}
                    </p>
                  )}
                  {!suppliersLoading &&
                    !supplierLoadError &&
                    suppliers.length === 0 && (
                      <p className="bl-field-error">
                        Add a supplier before creating a bale order.
                      </p>
                    )}
                </div>

                <div className="bl-field">
                  <label htmlFor="order-cost">Order cost (₱)</label>
                  <input
                    id="order-cost"
                    type="number"
                    min="0"
                    step="0.01"
                    value={orderCost.toFixed(2)}
                    readOnly
                    aria-describedby="bales-order-cost-hint"
                  />
                  <p className="bl-hint" id="bales-order-cost-hint">
                    Calculated from each product’s quantity × unit cost.
                  </p>
                </div>
              </div>

              <div className="bl-subhead">
                <h3>Products in this bale</h3>
                <button
                  type="button"
                  className="bl-btn bl-btn-secondary bl-btn-small"
                  onClick={handleAddOrderItem}
                  disabled={savingOrder}
                >
                  <Plus size={16} aria-hidden="true" />
                  Add product
                </button>
              </div>

              {orderForm.items.length === 0 && (
                <p className="bl-empty-lines">
                  Add one or more products to this bale order.
                </p>
              )}

              <div className="bl-order-lines">
                {orderForm.items.map((item, index) => (
                  <div className="bl-order-line" key={item.key}>
                    <div className="bl-field bl-line-product">
                      <label htmlFor={`order-product-${item.key}`}>Product</label>
                      <select
                        id={`order-product-${item.key}`}
                        value={item.productId}
                        onChange={(event) =>
                          handleOrderItemChange(index, "productId", event.target.value)
                        }
                        disabled={savingOrder}
                      >
                        {orderProducts.map((product) => (
                          <option
                            key={getProductIdentity(product)}
                            value={getProductIdentity(product)}
                          >
                            {product.type} — {product.category} — ₱
                            {Number(product.price).toLocaleString("en-PH")}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="bl-field">
                      <label htmlFor={`order-qty-${item.key}`}>Quantity</label>
                      <input
                        id={`order-qty-${item.key}`}
                        type="number"
                        min="1"
                        step="1"
                        inputMode="numeric"
                        value={item.quantity}
                        disabled={savingOrder}
                        onChange={(event) =>
                          handleOrderItemChange(index, "quantity", event.target.value)
                        }
                        required
                      />
                    </div>

                    <div className="bl-field">
                      <label htmlFor={`order-price-${item.key}`}>Unit cost (₱)</label>
                      <input
                        id={`order-price-${item.key}`}
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        value={item.price}
                        disabled={savingOrder}
                        onChange={(event) =>
                          handleOrderItemChange(index, "price", event.target.value)
                        }
                        required
                      />
                    </div>

                    <div className="bl-line-end">
                      <span className="bl-line-total">
                        {formatPeso(
                          toNumber(item.quantity) * toNumber(item.price)
                        )}
                      </span>
                      <button
                        type="button"
                        className="bl-btn bl-btn-danger-soft bl-btn-small"
                        onClick={() => handleRemoveOrderItem(index)}
                        aria-label={`Remove product line ${index + 1}`}
                        disabled={savingOrder}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {orderError && (
                <p className="bl-form-error" role="alert">
                  <AlertTriangle size={16} aria-hidden="true" />
                  <span>{orderError}</span>
                </p>
              )}
            </form>
          </div>

          <div className="bl-modal-actions">
            <button
              type="button"
              className="bl-btn bl-btn-secondary"
              onClick={handleCloseOrder}
              disabled={savingOrder}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="bales-order-form"
              className="bl-btn bl-btn-primary"
              disabled={savingOrder}
            >
              {savingOrder ? "Saving order..." : "Save order & generate codes"}
            </button>
          </div>
        </BalesDialog>
      )}

      {/* Label dialog. Class names starting with "bale-label" drive the print stylesheet. */}
      {labelBale && (
        <BalesDialog
          labelId="bale-label-title"
          onClose={() => setLabelBale(null)}
          returnFocusRef={triggerRef}
          fallbackFocusRef={titleRef}
          overlayClassName="bale-label-overlay"
          dialogClassName="bl-label-modal bale-label-modal"
        >
          <DialogHeader
            titleId="bale-label-title"
            title="Bale Order Label"
            description=""
            onClose={() => setLabelBale(null)}
          />
          <div className="bale-label-print-area">
            <h3>{labelBale.id}</h3>
            <p>Supplier: {labelBale.supplier}</p>
            <p>Order date: {labelBale.orderDate}</p>
            <div className="bale-label-codes">
              <div className="bale-barcode-code">
                {labelBarcode ? (
                  <img src={labelBarcode} alt={`Barcode for bale ${labelBale.id}`} />
                ) : (
                  <span>Generating barcode...</span>
                )}
              </div>
              <div className="bale-qr-code">
                {labelQr ? (
                  <img src={labelQr} alt={`QR code for bale ${labelBale.id}`} />
                ) : (
                  <span>Generating QR code...</span>
                )}
              </div>
            </div>
            <p className="bale-label-hint">
              Scan either code when receiving to retrieve this order.
            </p>
            <ul>
              {labelBale.items.map((item) => (
                <li key={item.lineId}>
                  {item.type} — {item.orderedQuantity} units
                </li>
              ))}
            </ul>
          </div>
          {labelError && (
            <p className="bl-form-error bl-label-error" role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>{labelError}</span>
            </p>
          )}
          <div className="bl-modal-actions label-actions">
            <button
              type="button"
              className="bl-btn bl-btn-secondary"
              onClick={() => setLabelBale(null)}
            >
              Close
            </button>
            <button
              type="button"
              className="bl-btn bl-btn-primary"
              data-autofocus
              onClick={() => window.print()}
              disabled={!labelBarcode || !labelQr}
            >
              <Printer size={18} aria-hidden="true" />
              Print label
            </button>
          </div>
        </BalesDialog>
      )}

      {/* View dialog */}
      {viewBale && (
        <BalesDialog
          labelId="bales-view-title"
          onClose={() => setViewBale(null)}
          returnFocusRef={triggerRef}
          fallbackFocusRef={titleRef}
          dialogClassName="bl-modal-wide"
        >
          <DialogHeader
            titleId="bales-view-title"
            title="Bale Details"
            description=""
            onClose={() => setViewBale(null)}
          />
          <div className="bl-modal-body">
            <dl className="bl-details">
              <div>
                <dt>Bale ID</dt>
                <dd>{viewBale.id}</dd>
              </div>
              <div>
                <dt>Supplier</dt>
                <dd>{text(viewBale.supplier) || "—"}</dd>
              </div>
              {isAdmin && (
                <div>
                  <dt>Cost</dt>
                  <dd>{formatPeso(viewBale.cost)}</dd>
                </div>
              )}
              <div>
                <dt>Stock</dt>
                <dd>{getDisplayStock(viewBale)}</dd>
              </div>
              {isAdmin && (
                <div>
                  <dt>Net profit</dt>
                  <dd>
                    {viewBale.received === false ? "—" : formatPeso(viewBale.profit)}
                  </dd>
                </div>
              )}
              <div>
                <dt>{viewBale.received === false ? "Order date" : "Date"}</dt>
                <dd>{getDisplayDate(viewBale) || "Not available"}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>
                  <StatusPill status={getBaleStatus(viewBale)} />
                </dd>
              </div>
            </dl>

            {(viewBale.items || []).length > 0 && (
              <>
                <h3 className="bl-view-heading">Products</h3>
                <ul className="bl-view-items">
                  {viewBale.items.map((item, index) => (
                    <li key={item.lineId || index}>
                      <span className="bl-view-item-name">
                        {text(item.type) || "Item"}
                        {item.category ? (
                          <small> · {text(item.category)}</small>
                        ) : null}
                      </span>
                      <span className="bl-view-item-qty">
                        {viewBale.received === false
                          ? `${orderedQuantityOf(item)} ordered`
                          : `${toNumber(item.receivedQuantity ?? orderedQuantityOf(item))} of ${orderedQuantityOf(item)} received`}
                        {isAdmin && item.price !== undefined && item.price !== ""
                          ? ` · ${formatPeso(item.price)} each`
                          : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          <div className="bl-modal-actions">
            <button
              type="button"
              className="bl-btn bl-btn-secondary"
              data-autofocus
              onClick={() => setViewBale(null)}
            >
              Close
            </button>
          </div>
        </BalesDialog>
      )}

      {/* Edit stock dialog */}
      {stockBale && (
        <BalesDialog
          labelId="bales-stock-title"
          descId="bales-stock-desc"
          canDismiss={!isStockDirty}
          onClose={() => setStockBale(null)}
          returnFocusRef={triggerRef}
          fallbackFocusRef={titleRef}
        >
          <form className="bl-modal-form" onSubmit={handleSaveStock} noValidate>
            <DialogHeader
              titleId="bales-stock-title"
              descId="bales-stock-desc"
              title="Edit Stock"
              description={`Set the stock quantity for ${stockBale.id}.`}
              onClose={() => setStockBale(null)}
            />
            <div className="bl-modal-body">
              <div className="bl-field">
                <label htmlFor="bales-stock-input">New stock quantity</label>
                <input
                  id="bales-stock-input"
                  data-autofocus
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  value={stockValue}
                  aria-invalid={stockError ? "true" : undefined}
                  aria-describedby={stockError ? "bales-stock-error" : undefined}
                  onChange={(event) => {
                    setStockValue(event.target.value);
                    setStockError("");
                  }}
                />
                {stockError && (
                  <p className="bl-field-error" id="bales-stock-error" role="alert">
                    {stockError}
                  </p>
                )}
              </div>
            </div>
            <div className="bl-modal-actions">
              <button
                type="button"
                className="bl-btn bl-btn-secondary"
                onClick={() => setStockBale(null)}
              >
                Cancel
              </button>
              <button type="submit" className="bl-btn bl-btn-primary">
                Save stock
              </button>
            </div>
          </form>
        </BalesDialog>
      )}

      {/* Delete confirmation */}
      {deleteBale && (
        <BalesDialog
          role="alertdialog"
          labelId="bales-delete-title"
          descId="bales-delete-desc"
          onClose={() => setDeleteBale(null)}
          returnFocusRef={triggerRef}
          fallbackFocusRef={titleRef}
        >
          <DialogHeader
            titleId="bales-delete-title"
            title="Delete this bale?"
            description=""
            onClose={() => setDeleteBale(null)}
          />
          <div className="bl-modal-body">
            <p className="bl-delete-text" id="bales-delete-desc">
              Bale <strong>{deleteBale.id}</strong>
              {deleteBale.supplier ? ` from ${deleteBale.supplier}` : ""} will be
              removed from the list. This can’t be undone.
            </p>
            {deleteBale.received !== false && (
              <p className="bl-warning">
                <AlertTriangle size={16} aria-hidden="true" />
                <span>
                  This bale has already been received. Check your product stock
                  after deleting it.
                </span>
              </p>
            )}
          </div>
          <div className="bl-modal-actions">
            <button
              type="button"
              className="bl-btn bl-btn-secondary"
              data-autofocus
              onClick={() => setDeleteBale(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="bl-btn bl-btn-danger"
              onClick={handleConfirmDelete}
            >
              <Trash2 size={18} aria-hidden="true" />
              Delete bale
            </button>
          </div>
        </BalesDialog>
      )}
    </div>
  );
}

export default Bales;