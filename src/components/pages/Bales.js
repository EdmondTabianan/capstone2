import { useEffect, useMemo, useRef, useState } from "react";
import JsBarcode from "jsbarcode";
import QRCode from "qrcode";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import "../../assets/css/Bales.css";
import { getBales, saveBale, saveBales } from "../../services.js/baleService";
import { getProducts } from "../../services.js/productService";
import { getSuppliers } from "../../services.js/supplierService";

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
      (entry) => String(entry.id) === String(item.productId)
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

const createQrScanCandidates = (file) =>
  new Promise((resolve, reject) => {
    const imageUrl = URL.createObjectURL(file);
    const image = new Image();

    image.onload = async () => {
      URL.revokeObjectURL(imageUrl);

      try {
        const candidates = [];
        const shortestSide = Math.min(image.naturalWidth, image.naturalHeight);
        const cropSize = Math.floor(shortestSide * 0.75);
        const cropOutputSize = Math.min(cropSize, 1600);
        const cropCanvas = document.createElement("canvas");
        cropCanvas.width = cropOutputSize;
        cropCanvas.height = cropOutputSize;

        const cropContext = cropCanvas.getContext("2d");
        if (!cropContext) throw new Error("Unable to prepare the QR photo.");

        cropContext.drawImage(
          image,
          (image.naturalWidth - cropSize) / 2,
          (image.naturalHeight - cropSize) / 2,
          cropSize,
          cropSize,
          0,
          0,
          cropOutputSize,
          cropOutputSize
        );

        const cropBlob = await new Promise((resolveBlob, rejectBlob) => {
          cropCanvas.toBlob((result) => {
            if (result) resolveBlob(result);
            else rejectBlob(new Error("Unable to prepare the QR photo."));
          }, "image/png");
        });
        candidates.push(new File([cropBlob], "qr-center.png", { type: "image/png" }));

        const longestSide = Math.max(image.naturalWidth, image.naturalHeight);
        if (longestSide > 1600) {
          const resizeFactor = 1600 / longestSide;
          const resizedCanvas = document.createElement("canvas");
          resizedCanvas.width = Math.round(image.naturalWidth * resizeFactor);
          resizedCanvas.height = Math.round(image.naturalHeight * resizeFactor);

          const resizedContext = resizedCanvas.getContext("2d");
          if (!resizedContext) throw new Error("Unable to prepare the QR photo.");
          resizedContext.drawImage(
            image,
            0,
            0,
            resizedCanvas.width,
            resizedCanvas.height
          );

          const resizedBlob = await new Promise((resolveBlob, rejectBlob) => {
            resizedCanvas.toBlob((result) => {
              if (result) resolveBlob(result);
              else rejectBlob(new Error("Unable to prepare the QR photo."));
            }, "image/png");
          });
          candidates.push(
            new File([resizedBlob], "qr-resized.png", { type: "image/png" })
          );
        } else {
          candidates.push(file);
        }

        resolve(candidates);
      } catch (error) {
        reject(error);
      }
    };

    image.onerror = () => {
      URL.revokeObjectURL(imageUrl);
      reject(new Error("Unable to read the camera photo."));
    };
    image.src = imageUrl;
  });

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

function Bales() {
  const [bales, setBales] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [catalogProducts, setCatalogProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [suppliersLoading, setSuppliersLoading] = useState(true);
  const [supplierLoadError, setSupplierLoadError] = useState("");

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [supplierFilter, setSupplierFilter] = useState("ALL");
  const [showAddModal, setShowAddModal] = useState(false);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [scanInput, setScanInput] = useState("");
  const [scanMessage, setScanMessage] = useState("");
  const [cameraRequested, setCameraRequested] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [receivingOrderId, setReceivingOrderId] = useState(null);
  const [receiveItems, setReceiveItems] = useState([]);
  const [newBale, setNewBale] = useState(emptyForm);
  const [orderForm, setOrderForm] = useState(createEmptyOrder);
  const [orderError, setOrderError] = useState("");
  const [labelBale, setLabelBale] = useState(null);
  const [labelBarcode, setLabelBarcode] = useState("");
  const [labelQr, setLabelQr] = useState("");
  const [labelError, setLabelError] = useState("");

  const scanInputRef = useRef(null);
  const qrCaptureInputRef = useRef(null);
  const qrScanHandlerRef = useRef(null);
  const qrDecodeHandledRef = useRef(false);
  const skipInitialBaleSaveRef = useRef(true);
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
    [
      receivingOrderId,
      receiveItems,
      catalogProducts,
      newBale.cost,
      newBale.stock,
      newBale.sellingPrice,
      newBale.date,
    ]
  );

  // Load records from the API once.
  useEffect(() => {
    getBales()
      .then((list) => {
        setBales(list.map(normalizeBale));
        setLoaded(true);
      })
      .catch((error) => {
        console.error("Unable to load bale records:", error);
      });
  }, []);

  // Save every addition, edit, and deletion through the API.
  // Skipped until the first load finishes so an empty list never overwrites the API data.
  useEffect(() => {
    if (!loaded) return;
    if (skipInitialBaleSaveRef.current) {
      skipInitialBaleSaveRef.current = false;
      return;
    }

    saveBales(bales).catch((error) =>
      console.error("Unable to save bale records:", error)
    );
  }, [bales, loaded]);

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

  useEffect(() => {
    if (showAddModal && !isMobileDevice) scanInputRef.current?.focus();
  }, [showAddModal, isMobileDevice]);

  useEffect(() => {
    if (!showAddModal || !cameraRequested) return undefined;

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Camera access requires a secure HTTPS connection. Open this page using HTTPS or localhost."
      );
      setCameraRequested(false);
      return undefined;
    }

    let cancelled = false;
    let startCompleted = false;
    qrDecodeHandledRef.current = false;

    const scanner = new Html5Qrcode("bale-qr-reader", {
      formatsToSupport: [
        Html5QrcodeSupportedFormats.QR_CODE,
        Html5QrcodeSupportedFormats.CODE_128,
      ],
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

  const handleOpenAdd = () => {
    setNewBale({ ...emptyForm, date: getToday() });
    setScanInput("");
    setScanMessage("");
    setEditingId(null);
    setReceivingOrderId(null);
    setReceiveItems([]);
    setShowAddModal(true);
  };

  const handleCloseAdd = () => {
    setCameraRequested(false);
    setCameraStarting(false);
    setCameraError("");
    setShowAddModal(false);
    setNewBale({ ...emptyForm, date: getToday() });
    setScanInput("");
    setScanMessage("");
    setEditingId(null);
    setReceivingOrderId(null);
    setReceiveItems([]);
  };

  const handleCloseOrder = () => {
    setShowOrderModal(false);
    setOrderForm(createEmptyOrder());
    setOrderError("");
  };

  const handleOpenOrder = () => {
    setOrderForm(createEmptyOrder());
    setOrderError("");
    setShowOrderModal(true);
  };

  const handleAddOrderItem = () => {
    const product = catalogProducts[0];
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
          productId: String(product.id),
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
          const product = catalogProducts.find(
            (entry) => String(entry.id) === value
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

  const prepareOrderForReceiving = (order) => {
    const items = (order.items || []).map((item) => {
      const orderedQuantity = Number(
        item.orderedQuantity ?? item.quantity ?? 0
      );
      const receivedBefore = Number(item.receivedQuantity ?? 0);
      return {
        ...item,
        receivedBefore,
        receivedQuantity: String(
          Math.max(0, orderedQuantity - receivedBefore)
        ),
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

  const handleOpenReceive = (order) => {
    setNewBale({ ...emptyForm, date: getToday() });
    setReceiveItems([]);
    setReceivingOrderId(null);
    setEditingId(null);
    setScanInput("");
    setScanMessage(`Scan the label for order ${order.id} to load it.`);
    setShowAddModal(true);
  };

  const handleOpenLabel = (bale) => {
    setLabelBale(bale);
  };

  const handleSaveOrder = (event) => {
    event.preventDefault();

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
      const product = catalogProducts.find(
        (entry) => String(entry.id) === String(line.productId)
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
        productId: product.id,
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

    setBales((previous) => [...previous, order]);
    handleCloseOrder();
    handleOpenLabel(order);
  };

  const handleReceiveQuantityChange = (index, value) => {
    setReceiveItems((previous) =>
      previous.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, receivedQuantity: value }
          : item
      )
    );
  };

  const handleScannedBaleId = (value) => {
    const scannedId = String(value ?? "").trim();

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
      setNewBale({
        ...emptyForm,
        id: scannedId,
        date: getToday(),
      });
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

  const handleQrImageCapture = async (event) => {
    const input = event.currentTarget;
    const image = input.files?.[0];
    if (!image) return;

    const scanner = new Html5Qrcode("bale-qr-reader", {
      formatsToSupport: [
        Html5QrcodeSupportedFormats.QR_CODE,
        Html5QrcodeSupportedFormats.CODE_128,
      ],
      useBarCodeDetectorIfSupported: false,
      verbose: false,
    });
    setCameraError("");
    setCameraStarting(true);

    try {
      const candidates = await createQrScanCandidates(image);
      let decodeError;

      for (const candidate of candidates) {
        try {
          const decodedText = await scanner.scanFile(candidate, false);
          handleScannedBaleId(decodedText);
          return;
        } catch (error) {
          decodeError = error;
        }
      }

      console.warn("Unable to decode bale code from camera photo:", decodeError);
      setCameraError(
        "No QR code or barcode found. Center the code in the camera and try again."
      );
    } catch (error) {
      console.error("Unable to scan bale code photo:", error);
      setCameraError(
        error.message || "Unable to read the photo. Please try again."
      );
    } finally {
      scanner.clear();
      input.value = "";
      setCameraStarting(false);
    }
  };

  const handleInputChange = (event) => {
    const { name, value } = event.target;
    setNewBale((previous) => ({ ...previous, [name]: value }));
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

  const handleSaveBale = async (event) => {
    event.preventDefault();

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
      alert("Please complete all bale information, including the date.");
      return;
    }

    if (!Number.isFinite(profit)) {
      alert(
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
      alert(
        "Please enter valid numbers. Selling price and cost cannot be negative, and stock must be a whole number."
      );
      return;
    }

    if (receivingOrderId) {
      const orderedBale = bales.find(
        (bale) => String(bale.id) === String(receivingOrderId)
      );
      if (!orderedBale || orderedBale.received !== false) {
        alert("This bale order is no longer pending receipt.");
        return;
      }

      const receivedItems = receiveItems.map((item) => ({
        ...item,
        receivedQuantity:
          Number(item.receivedBefore || 0) +
          Number(item.receivedQuantity || 0),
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

      try {
        await saveBale(receivedBale);
      } catch (error) {
        console.error("Unable to receive bale:", error);
        alert(
          `Unable to receive the bale: ${
            error.message || "Please try again."
          }`
        );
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

      alert(
        fullyReceived
          ? "Bale received and product inventory updated successfully!"
          : "Partial receipt saved. The remaining items are still on order."
      );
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
          String(bale.id) === String(editingId)
            ? { ...bale, ...baleData }
            : bale
        )
      );
      alert("Bale information updated successfully!");
    } else {
      const duplicate = bales.some((bale) => String(bale.id).trim() === id);

      if (duplicate) {
        alert("This Bale ID already exists.");
        return;
      }

      setBales((previous) => [...previous, baleData]);
      alert("New bale added successfully!");
    }

    handleCloseAdd();
  };

  const handleView = (bale) => {
    const itemDetails = (bale.items || [])
      .map(
        (item) =>
          `${item.type}: ${
            item.receivedQuantity ?? item.orderedQuantity ?? item.quantity
          }`
      )
      .join("\n");

    alert(
      `BALE DETAILS\n\n` +
        `Bale ID: ${bale.id}\n` +
        `Supplier: ${bale.supplier}\n` +
        `Cost: ₱${Number(bale.cost).toLocaleString()}\n` +
        `Stock: ${bale.stock}\n` +
        `Net Profit: ₱${Number(bale.profit).toLocaleString()}\n` +
        `Date: ${
          bale.received === false
            ? bale.orderDate || "Not available"
            : bale.date || "Not available"
        }\n` +
        `Status: ${getBaleStatus(bale)}\n` +
        (itemDetails ? `\nProducts:\n${itemDetails}` : "")
    );
  };

  const handleEditStock = (bale) => {
    const updatedStock = prompt(
      `Enter new stock quantity for ${bale.id}:`,
      bale.stock
    );

    if (updatedStock === null || updatedStock.trim() === "") return;

    const quantity = Number(updatedStock);

    if (!Number.isInteger(quantity) || quantity < 0) {
      alert("Please enter a valid whole number.");
      return;
    }

    setBales((previous) =>
      previous.map((item) =>
        String(item.id) === String(bale.id)
          ? { ...item, stock: quantity, status: getStatus(quantity) }
          : item
      )
    );
  };

  const handleDelete = (id) => {
    if (!window.confirm("Are you sure you want to delete this bale?")) return;

    setBales((previous) =>
      previous.filter((bale) => String(bale.id) !== String(id))
    );
  };

  const baleSuppliers = useMemo(
    () => [...new Set(bales.map((bale) => bale.supplier).filter(Boolean))],
    [bales]
  );

  const filteredBales = useMemo(() => {
    return bales.filter((bale) => {
      const search = searchTerm.toLowerCase();

      const matchesSearch =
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
    });
  }, [bales, searchTerm, statusFilter, supplierFilter]);

  const receivedBales = bales.filter((bale) => bale.received !== false);
  const pendingOrders = bales.filter((bale) => bale.received === false);
  const receivedTotal = receiveItems.reduce(
    (sum, item) =>
      sum + Number(item.receivedBefore || 0) +
        Number(item.receivedQuantity || 0),
    0
  );
  const totalBales = receivedBales.length;
  const totalSuppliers = baleSuppliers.length;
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

  return (
    <div className="bales-page">
      <div className="bales-header">
        <div>
          <h1>Bales Management</h1>
          <p>Order bales, print labels, and receive stock by scanning.</p>
        </div>
        <div className="bales-header-actions">
          <button
            className="order-bale-btn"
            onClick={handleOpenOrder}
            disabled={!loaded}
          >
            + Order Bale
          </button>
          <button
            className="add-bale-btn"
            onClick={handleOpenAdd}
            disabled={!loaded}
          >
            + Add Bale
          </button>
        </div>
      </div>

      <div className="bales-summary">
        <div className="summary-card">
          <span>Bales Received</span>
          <h2>{totalBales}</h2>
        </div>
        <div className="summary-card">
          <span>Orders Pending</span>
          <h2>{pendingOrders.length}</h2>
        </div>
        <div className="summary-card">
          <span>Total Suppliers</span>
          <h2>{totalSuppliers}</h2>
        </div>
        <div className="summary-card">
          <span>Total Cost</span>
          <h2>₱{totalCost.toLocaleString()}</h2>
        </div>
        <div className="summary-card">
          <span>Total Net Profit</span>
          <h2>₱{totalProfit.toLocaleString()}</h2>
        </div>
      </div>

      <div className="bales-toolbar">
        <input
          type="text"
          placeholder="Search Bale ID or Supplier..."
          value={searchTerm}
          onChange={(event) => setSearchTerm(event.target.value)}
        />

        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
        >
          <option value="ALL">All Status</option>
          <option value="ON ORDER">On Order</option>
          <option value="AVAILABLE">Available</option>
          <option value="NEARLY SOLD">Nearly Sold</option>
          <option value="SOLD OUT">Sold Out</option>
        </select>

        <select
          value={supplierFilter}
          onChange={(event) => setSupplierFilter(event.target.value)}
        >
          <option value="ALL">All Suppliers</option>
          {baleSuppliers.map((supplier) => (
            <option key={supplier} value={supplier}>
              {supplier}
            </option>
          ))}
        </select>
      </div>

      <div className="bales-table-container">
        <table className="bales-table">
          <thead>
            <tr>
              <th>Bale ID</th>
              <th>Supplier</th>
              <th>Cost</th>
              <th>Stock</th>
              <th>Net Profit</th>
              <th>Date</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {filteredBales.length > 0 ? (
              filteredBales.map((bale) => {
                const status = getBaleStatus(bale);

                return (
                  <tr key={bale.id}>
                    <td>{bale.id}</td>
                    <td>{bale.supplier}</td>
                    <td>₱{Number(bale.cost).toLocaleString()}</td>
                    <td>
                      {bale.received === false
                        ? (bale.items || []).reduce(
                            (sum, item) =>
                              sum + Number(item.orderedQuantity ?? item.quantity ?? 0),
                            0
                          )
                        : bale.stock}
                    </td>
                    <td>₱{Number(bale.profit).toLocaleString()}</td>
                    <td>
                      {bale.received === false
                        ? bale.orderDate || "—"
                        : bale.date || "—"}
                    </td>
                    <td>
                      <span
                        className={`status-badge ${status
                          .toLowerCase()
                          .replaceAll(" ", "-")}`}
                      >
                        {status}
                      </span>
                    </td>
                    <td>
                      <div className="bale-actions">
                        <button
                          className="view-btn"
                          onClick={() => handleView(bale)}
                        >
                          View
                        </button>
                        {bale.received === false ? (
                          <>
                            <button
                              className="receive-btn"
                              onClick={() => handleOpenReceive(bale)}
                            >
                              Receive
                            </button>
                            <button
                              className="label-btn"
                              onClick={() => handleOpenLabel(bale)}
                            >
                              Label
                            </button>
                          </>
                        ) : (
                          <button
                            className="edit-btn"
                            onClick={() => handleEditStock(bale)}
                          >
                            Edit Stock
                          </button>
                        )}
                        <button
                          className="delete-btn"
                          onClick={() => handleDelete(bale.id)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan="8" className="no-bales">
                  No bale records found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showAddModal && (
        <div className="bale-modal-overlay">
          <div className="bale-modal">
            <div className="modal-header">
              <div>
                <h2>
                  {receivingOrderId
                    ? "Receive Ordered Bale"
                    : editingId !== null
                      ? "Update Bale"
                      : "Add New Bale"}
                </h2>
                <p>
                  Scan the printed barcode or QR code to load a bale order.
                </p>
              </div>

              <button
                className="close-modal-btn"
                onClick={handleCloseAdd}
                type="button"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleBarcodeScan}>
              <label htmlFor="barcodeInput">Scan Bale Barcode / QR Code</label>

              <div className="scanner-input-group">
                <input
                  ref={scanInputRef}
                  id="barcodeInput"
                  type="text"
                  placeholder="Scan barcode here..."
                  value={scanInput}
                  onChange={(event) => setScanInput(event.target.value)}
                  autoComplete="off"
                />
                <button type="submit" className="scan-btn">
                  Scan
                </button>
              </div>
            </form>

            {isMobileDevice && (
              <div className="mobile-camera-scanner">
                <button
                  type="button"
                  className="camera-scan-btn"
                  disabled={cameraStarting && !cameraRequested}
                  onClick={() => {
                    if (!canUseLiveCamera) {
                      qrCaptureInputRef.current?.click();
                    } else if (cameraRequested) {
                      setCameraRequested(false);
                      setCameraStarting(false);
                    } else {
                      setCameraError("");
                      setCameraRequested(true);
                    }
                  }}
                >
                  {!canUseLiveCamera
                    ? cameraStarting
                      ? "Reading QR photo..."
                      : "Open camera to scan QR"
                    : cameraRequested
                      ? cameraStarting
                        ? "Cancel camera"
                        : "Stop camera"
                      : "Scan QR with camera"}
                </button>
                {!canUseLiveCamera && (
                  <input
                    ref={qrCaptureInputRef}
                    className="qr-capture-input"
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleQrImageCapture}
                    aria-label="Take a photo of the bale QR code"
                  />
                )}
                <div
                  id="bale-qr-reader"
                  className={`bale-qr-reader ${
                    cameraRequested ? "" : "bale-qr-reader-hidden"
                  }`}
                  aria-label="Camera QR code scanner"
                />
                {cameraError && (
                  <p className="camera-scan-error" role="alert">
                    {cameraError}
                  </p>
                )}
              </div>
            )}

            {scanMessage && (
              <p
                className={`scan-message ${
                  scanMessage.startsWith("Bale found") ||
                  scanMessage.startsWith("Order found")
                    ? "success-message"
                    : "error-message"
                }`}
              >
                {scanMessage}
              </p>
            )}

            <form onSubmit={handleSaveBale} className="bale-form">
              <div className="form-group">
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

              <div className="form-group">
                <label htmlFor="supplier">Supplier</label>
                <select
                  id="supplier"
                  name="supplier"
                  value={String(
                    newBale.supplierId ||
                      suppliers.find(
                        (entry) => entry.name === newBale.supplier
                      )?.id ||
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
                  <p className="supplier-load-error" role="alert">
                    {supplierLoadError}
                  </p>
                )}
                {!suppliersLoading &&
                  !supplierLoadError &&
                  suppliers.length === 0 && (
                    <p className="supplier-load-error">
                      Add a supplier before creating a bale.
                    </p>
                  )}
              </div>

              <div className="form-row">
                <div className="form-group">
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
                    readOnly={Boolean(receivingOrderId)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="stock">
                    {receivingOrderId ? "Received Stock" : "Stock"}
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
                    readOnly={Boolean(receivingOrderId)}
                    required
                  />
                </div>
              </div>

              {!receivingOrderId && (
                <div className="form-group">
                  <label htmlFor="selling-price">Selling Price per Unit (₱)</label>
                  <input
                    id="selling-price"
                    type="number"
                    name="sellingPrice"
                    value={newBale.sellingPrice}
                    onChange={handleInputChange}
                    placeholder="Enter selling price"
                    min="0"
                    step="0.01"
                    required
                  />
                </div>
              )}

              {receivingOrderId && (
                <div className="receive-items">
                  <h3>Products in this order</h3>
                  {receiveItems.map((item, index) => (
                    <div className="receive-item-row" key={item.lineId}>
                      <div>
                        <strong>{item.type}</strong>
                        <span>
                          Ordered: {item.orderedQuantity ?? item.quantity}
                        </span>
                      </div>
                      <label>
                        Received
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={item.receivedQuantity}
                          onChange={(event) =>
                            handleReceiveQuantityChange(index, event.target.value)
                          }
                        />
                      </label>
                    </div>
                  ))}
                </div>
              )}

              <div className="form-group">
                <label htmlFor="profit">Net Profit (₱)</label>
                <input
                  id="profit"
                  type="number"
                  value={
                    calculatedProfit === ""
                      ? ""
                      : calculatedProfit.toFixed(2)
                  }
                  placeholder={
                    receivingOrderId
                      ? "Unable to calculate"
                      : "Calculated automatically"
                  }
                  step="0.01"
                  readOnly
                />
                <p className="order-cost-hint">
                  A {INVENTORY_DISCOUNT_PERCENT}% discount applies to inventory
                  that is at least {INVENTORY_DISCOUNT_AGE_DAYS} days old.
                </p>
              </div>

              <div className="form-group">
                <label htmlFor="date">
                  {receivingOrderId ? "Received Date" : "Date"}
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

              <div className="modal-actions">
                <button
                  type="button"
                  className="cancel-btn"
                  onClick={handleCloseAdd}
                >
                  Cancel
                </button>
                <button type="submit" className="save-btn">
                  {receivingOrderId
                    ? "Confirm Receipt"
                    : editingId !== null
                      ? "Update Bale"
                      : "Save Bale"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showOrderModal && (
        <div className="bale-modal-overlay" onClick={handleCloseOrder}>
          <div
            className="bale-modal order-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-bale-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h2 id="order-bale-title">Order a Bale</h2>
                <p>Add product lines, then print its barcode and QR label.</p>
              </div>
              <button
                className="close-modal-btn"
                onClick={handleCloseOrder}
                type="button"
                aria-label="Close order form"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleSaveOrder}>
              <div className="form-group">
                <label htmlFor="order-supplier">Supplier</label>
                <select
                  id="order-supplier"
                  name="supplier"
                  value={String(orderForm.supplierId || "")}
                  onChange={handleOrderSupplierChange}
                  disabled={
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
                  <p className="supplier-load-error" role="alert">
                    {supplierLoadError}
                  </p>
                )}
                {!suppliersLoading &&
                  !supplierLoadError &&
                  suppliers.length === 0 && (
                    <p className="supplier-load-error">
                      Add a supplier before creating a bale order.
                    </p>
                  )}
              </div>

              <div className="form-group">
                <label htmlFor="order-cost">Order Cost (₱)</label>
                <input
                  id="order-cost"
                  type="number"
                  min="0"
                  step="0.01"
                  value={orderCost.toFixed(2)}
                  readOnly
                />
                <p className="order-cost-hint">
                  Calculated from each product's quantity × unit price.
                </p>
              </div>

              <div className="order-items-heading">
                <h3>Products in this bale</h3>
                <button
                  type="button"
                  className="add-order-item-btn"
                  onClick={handleAddOrderItem}
                >
                  + Add Product
                </button>
              </div>

              {orderForm.items.length === 0 && (
                <p className="no-order-items">
                  Add one or more products to this bale order.
                </p>
              )}

              <div className="order-items-list">
                {orderForm.items.map((item, index) => (
                  <div className="order-line" key={item.key}>
                    <label className="order-product-field">
                      Product
                      <select
                        value={item.productId}
                        onChange={(event) =>
                          handleOrderItemChange(
                            index,
                            "productId",
                            event.target.value
                          )
                        }
                      >
                        {catalogProducts.map((product) => (
                          <option key={product.id} value={String(product.id)}>
                            {product.type} — {product.category} — ₱
                            {Number(product.price).toLocaleString("en-PH")}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label>
                      Quantity
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={item.quantity}
                        onChange={(event) =>
                          handleOrderItemChange(
                            index,
                            "quantity",
                            event.target.value
                          )
                        }
                        required
                      />
                    </label>

                    <label>
                      Unit Cost (₱)
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.price}
                        onChange={(event) =>
                          handleOrderItemChange(
                            index,
                            "price",
                            event.target.value
                          )
                        }
                        required
                      />
                    </label>

                    <button
                      type="button"
                      className="remove-order-item-btn"
                      onClick={() => handleRemoveOrderItem(index)}
                      aria-label={`Remove product line ${index + 1}`}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>

              {orderError && (
                <p className="order-error" role="alert">
                  {orderError}
                </p>
              )}

              <div className="modal-actions">
                <button
                  type="button"
                  className="cancel-btn"
                  onClick={handleCloseOrder}
                >
                  Cancel
                </button>
                <button type="submit" className="save-btn">
                  Save Order &amp; Generate Codes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {labelBale && (
        <div
          className="bale-label-overlay"
          onClick={() => setLabelBale(null)}
        >
          <div
            className="bale-label-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bale-label-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="bale-label-title">Bale Order Label</h2>
            <div className="bale-label-print-area">
              <h3>{labelBale.id}</h3>
              <p>Supplier: {labelBale.supplier}</p>
              <p>Order date: {labelBale.orderDate}</p>
              <div className="bale-label-codes">
                <div className="bale-barcode-code">
                  {labelBarcode ? (
                    <img
                      src={labelBarcode}
                      alt={`Barcode for bale ${labelBale.id}`}
                    />
                  ) : (
                    <span>Generating barcode...</span>
                  )}
                </div>
                <div className="bale-qr-code">
                  {labelQr ? (
                    <img
                      src={labelQr}
                      alt={`QR code for bale ${labelBale.id}`}
                    />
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
            {labelError && <p className="label-error">{labelError}</p>}
            <div className="label-actions">
              <button
                type="button"
                className="cancel-btn"
                onClick={() => setLabelBale(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="save-btn"
                onClick={() => window.print()}
                disabled={!labelBarcode || !labelQr}
              >
                Print Label
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Bales;