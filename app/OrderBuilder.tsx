
"use client";

import { useMemo, useState } from "react";
import ProductGallery from "./ProductGallery";
import AddonGallery from "./AddonGallery";

type ProductMedia = {
  url: string;
  mediaType: "image" | "video";
  description: string | null;
  sortOrder: number;
};

type AddonMedia = {
  url: string;
  description: string | null;
};

type ProductOption = {
  code: string;
  name: string;
  price: number;
  description: string;
  image: string;
  category: string;
  categorySlug: string;
  allowCustomization: boolean;
  media: ProductMedia[];
};

type AddonOption = {
  code: string;
  name: string;
  price: number;
  type: string;
  description: string;
  image: string;
  min: number;
  max: number;
  requiresFile: boolean;
  customText: boolean;
  allowsFile: boolean;
  media: AddonMedia[];
};

type DeliveryRate = {
  neighborhood: string;
  commune: string | null;
  delivery_fee: number;
  requires_quote: boolean;
};

type CartAddon = {
  lineId: string;
  code: string;
  name: string;
  unitPrice: number;
  quantity: number;
  customText: string;
  files: File[];
};

type CartProduct = {
  lineId: string;
  code: string;
  name: string;
  unitPrice: number;
  customizationMode: "as_shown" | "custom";
  requestedColors: string;
  addons: CartAddon[];
};

type OrderResult = {
  orderNumber: number;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  depositAmount: number;
  balanceAmount: number;
};

type RequestOrderItem = {
  lineId: string;
  type: "product" | "addon";
  code: string;
  quantity: number;
  customizationMode?: "as_shown" | "custom";
  requestedColors?: string;
  customText?: string;
  parentLineId?: string;
  files: File[];
};

type WizardStep = 1 | 2 | 3;

type Props = {
  products: ProductOption[];
  addons: AddonOption[];
  deliveryRates: DeliveryRate[];
};

const MAX_PAYMENT_PROOF_SIZE = 10 * 1024 * 1024;

const ALLOWED_PAYMENT_PROOF_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
];

function formatCOP(value: number) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(value);
}

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function createLineId() {
  return globalThis.crypto.randomUUID();
}

export default function OrderBuilder({
  products,
  addons,
  deliveryRates,
}: Props) {
  // ETAPA ACTUAL
  const [step, setStep] = useState<WizardStep>(1);

  // CARRITO
  const [cart, setCart] = useState<CartProduct[]>([]);
  const [activeProduct, setActiveProduct] =
    useState<ProductOption | null>(null);

  // PERSONALIZACIÓN DEL PRODUCTO
  const [customizationMode, setCustomizationMode] =
    useState<"as_shown" | "custom">("as_shown");

  const [requestedColors, setRequestedColors] = useState("");
  const [pendingAddons, setPendingAddons] = useState<CartAddon[]>([]);

  // CONFIGURACIÓN DE ADICIONALES
  const [selectedAddonCode, setSelectedAddonCode] = useState("");
  const [addonQuantity, setAddonQuantity] = useState(1);
  const [addonText, setAddonText] = useState("");
  const [addonFiles, setAddonFiles] = useState<File[]>([]);

  // DATOS DEL CLIENTE
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");

  // DOMICILIO
  const [deliveryMethod, setDeliveryMethod] =
    useState<"delivery" | "pickup">("delivery");

  const [deliveryNeighborhood, setDeliveryNeighborhood] =
    useState("");

  const [neighborhoodSearch, setNeighborhoodSearch] = useState("");
  const [showNeighborhoodResults, setShowNeighborhoodResults] =
    useState(false);

  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [requestedDeliveryDate, setRequestedDeliveryDate] = useState("");
  const [customerNotes, setCustomerNotes] = useState("");

  // PAGO
  const [paymentProof, setPaymentProof] = useState<File | null>(null);

  // ESTADOS GENERALES
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState<OrderResult | null>(null);

  // CATEGORÍAS
  const [selectedCategory, setSelectedCategory] = useState("Todos");

  // ADICIONAL SELECCIONADO
  const selectedAddon = addons.find(
    (addon) => addon.code === selectedAddonCode
  );

  // TARIFA DEL BARRIO
  const selectedRate = deliveryRates.find(
    (rate) => rate.neighborhood === deliveryNeighborhood
  );

  // CATEGORÍAS DISPONIBLES
  const categories = useMemo(
    () => [
      "Todos",
      ...Array.from(
        new Set(
          products.map(
            (product) => product.category || "Otros diseños"
          )
        )
      ),
    ],
    [products]
  );

  // PRODUCTOS FILTRADOS
  const visibleProducts = useMemo(
    () =>
      selectedCategory === "Todos"
        ? products
        : products.filter(
            (product) =>
              (product.category || "Otros diseños") === selectedCategory
          ),
    [products, selectedCategory]
  );

  // BUSCADOR DE BARRIOS
  const filteredDeliveryRates = useMemo(() => {
    const search = normalizeText(neighborhoodSearch);

    return deliveryRates.filter(
      (rate) =>
        normalizeText(rate.neighborhood).includes(search) ||
        normalizeText(rate.commune ?? "").includes(search)
    );
  }, [deliveryRates, neighborhoodSearch]);

  // SUBTOTAL
  const subtotal = useMemo(() => {
    return cart.reduce((total, product) => {
      const addonsTotal = product.addons.reduce(
        (sum, addon) => sum + addon.unitPrice * addon.quantity,
        0
      );

      return total + product.unitPrice + addonsTotal;
    }, 0);
  }, [cart]);

  // DOMICILIO
  const deliveryFee =
    deliveryMethod === "pickup"
      ? 0
      : selectedRate && !selectedRate.requires_quote
        ? Number(selectedRate.delivery_fee)
        : null;

  // TOTALES
  const totalAmount = subtotal + (deliveryFee ?? 0);
  const depositAmount = Math.round(subtotal * 0.5);
  const balanceAmount = totalAmount - depositAmount;

  // CANTIDAD DE PRODUCTOS EN EL CARRITO
  const cartCount = cart.length;

  // IR DIRECTAMENTE AL CARRITO
  function scrollToCart() {
    document.getElementById("mi-carrito")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  // SELECCIONAR COMPROBANTE
  function selectPaymentProof(file: File | null) {
    setError("");

    if (!file) {
      setPaymentProof(null);
      return;
    }

    if (!ALLOWED_PAYMENT_PROOF_TYPES.includes(file.type)) {
      setPaymentProof(null);
      setError("El comprobante debe ser una imagen o un archivo PDF.");
      return;
    }

    if (file.size > MAX_PAYMENT_PROOF_SIZE) {
      setPaymentProof(null);
      setError("El comprobante no puede superar los 10 MB.");
      return;
    }

    setPaymentProof(file);
  }

  // ABRIR CONFIGURADOR DE PRODUCTO
  function openProductConfigurator(product: ProductOption) {
    setActiveProduct(product);
    setCustomizationMode("as_shown");
    setRequestedColors("");
    setPendingAddons([]);
    setSelectedAddonCode("");
    setAddonQuantity(1);
    setAddonText("");
    setAddonFiles([]);
    setError("");
  }

  // ABRIR CONFIGURADOR DE ADICIONAL
  function chooseAddon(addon: AddonOption) {
    setSelectedAddonCode(addon.code);
    setAddonQuantity(addon.min);
    setAddonText("");
    setAddonFiles([]);
    setError("");
  }

  // CERRAR CONFIGURADOR DE ADICIONAL
  function closeAddonConfigurator() {
    setSelectedAddonCode("");
    setAddonQuantity(1);
    setAddonText("");
    setAddonFiles([]);
    setError("");
  }

  // AGREGAR ADICIONAL AL PRODUCTO ACTUAL
  function addAddonToPendingProduct() {
    if (!selectedAddon) return;

    if (
      addonQuantity < selectedAddon.min ||
      addonQuantity > selectedAddon.max
    ) {
      setError(
        `La cantidad de ${selectedAddon.name} debe estar entre ${selectedAddon.min} y ${selectedAddon.max}.`
      );
      return;
    }

    if (selectedAddon.customText && !addonText.trim()) {
      setError(`Escribe el texto para ${selectedAddon.name}.`);
      return;
    }

    if (
      selectedAddon.requiresFile &&
      addonFiles.length !== addonQuantity
    ) {
      setError(
        `Adjunta ${addonQuantity} fotografía(s) para ${selectedAddon.name}.`
      );
      return;
    }

    if (!selectedAddon.allowsFile && addonFiles.length > 0) {
      setError(`${selectedAddon.name} no permite adjuntar archivos.`);
      return;
    }

    if (addonFiles.length > addonQuantity) {
      setError(
        `Adjuntaste demasiados archivos para ${selectedAddon.name}.`
      );
      return;
    }

    setPendingAddons((current) => [
      ...current,
      {
        lineId: createLineId(),
        code: selectedAddon.code,
        name: selectedAddon.name,
        unitPrice: selectedAddon.price,
        quantity: addonQuantity,
        customText: addonText.trim(),
        files: [...addonFiles],
      },
    ]);

    closeAddonConfigurator();
  }

  // AGREGAR PRODUCTO AL CARRITO
  function addProductToCart() {
    if (!activeProduct) return;

    if (customizationMode === "custom" && !requestedColors.trim()) {
      setError("Cuéntanos qué colores deseas para este producto.");
      return;
    }

    const newProduct: CartProduct = {
      lineId: createLineId(),
      code: activeProduct.code,
      name: activeProduct.name,
      unitPrice: activeProduct.price,
      customizationMode,
      requestedColors:
        customizationMode === "custom" ? requestedColors.trim() : "",
      addons: pendingAddons,
    };

    setCart((current) => [...current, newProduct]);

    setActiveProduct(null);
    setPendingAddons([]);
    setSelectedAddonCode("");
    setError("");
  }

  // ELIMINAR PRODUCTO
  function removeProductFromCart(lineId: string) {
    setCart((current) =>
      current.filter((product) => product.lineId !== lineId)
    );
  }

  // ELIMINAR ADICIONAL PENDIENTE
  function removeAddonFromPending(lineId: string) {
    setPendingAddons((current) =>
      current.filter((addon) => addon.lineId !== lineId)
    );
  }

  // ELIMINAR ADICIONAL DEL CARRITO
  function removeAddonFromCart(
    productLineId: string,
    addonLineId: string
  ) {
    setCart((current) =>
      current.map((product) =>
        product.lineId === productLineId
          ? {
              ...product,
              addons: product.addons.filter(
                (addon) => addon.lineId !== addonLineId
              ),
            }
          : product
      )
    );
  }

  // PASAR DE PRODUCTOS A ENTREGA
  function continueToDelivery() {
    setError("");

    if (cart.length === 0) {
      setError("Agrega al menos un producto a tu carrito.");
      return;
    }

    setStep(2);

    window.setTimeout(() => {
      document.getElementById("paso-entrega")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 50);
  }

  // VALIDAR DATOS Y PASAR AL RESUMEN
  function continueToReview() {
    setError("");

    if (customerName.trim().length < 2) {
      setError("Escribe tu nombre completo.");
      return;
    }

    if (!customerPhone.trim()) {
      setError("Escribe tu número de contacto.");
      return;
    }

    const phoneDigits = customerPhone.replace(/\D/g, "");

    if (phoneDigits.length < 7 || phoneDigits.length > 15) {
      setError("Revisa tu número de teléfono.");
      return;
    }

    if (deliveryMethod === "delivery") {
      if (!deliveryNeighborhood || !deliveryAddress.trim()) {
        setError(
          "Selecciona tu barrio y escribe tu dirección completa."
        );
        return;
      }

      if (!selectedRate) {
        setError("Selecciona un barrio válido de la lista.");
        return;
      }

      if (selectedRate.requires_quote) {
        setError(
          "El domicilio de este barrio todavía requiere cotización."
        );
        return;
      }
    }

    setError("");
    setStep(3);

    window.setTimeout(() => {
      document.getElementById("paso-confirmacion")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 50);
  }

  // ENVIAR PEDIDO
  async function handleSubmit() {
    setError("");

    if (cart.length === 0) {
      setError("Tu carrito está vacío.");
      setStep(1);
      return;
    }

    // EL COMPROBANTE ES OBLIGATORIO
    if (!paymentProof) {
      setError(
        "Debes adjuntar el comprobante de pago para confirmar tu pedido."
      );

      document.getElementById("comprobante-pago")?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });

      return;
    }

    if (
      !ALLOWED_PAYMENT_PROOF_TYPES.includes(paymentProof.type) ||
      paymentProof.size > MAX_PAYMENT_PROOF_SIZE
    ) {
      setError(
        "El comprobante debe ser una imagen o PDF de máximo 10 MB."
      );
      return;
    }

    if (
      deliveryMethod === "delivery" &&
      (!selectedRate || selectedRate.requires_quote)
    ) {
      setError(
        "La tarifa del domicilio debe estar configurada antes de confirmar."
      );
      setStep(2);
      return;
    }

    const orderItems: RequestOrderItem[] = [];

    for (const product of cart) {
      orderItems.push({
        lineId: product.lineId,
        type: "product",
        code: product.code,
        quantity: 1,
        customizationMode: product.customizationMode,
        requestedColors: product.requestedColors,
        files: [],
      });

      for (const addon of product.addons) {
        orderItems.push({
          lineId: addon.lineId,
          type: "addon",
          code: addon.code,
          quantity: addon.quantity,
          customText: addon.customText,
          parentLineId: product.lineId,
          files: addon.files,
        });
      }
    }

    const photoCount = orderItems.reduce(
      (sum, item) => sum + item.files.length,
      0
    );

    if (photoCount > 15) {
      setError("El pedido supera el límite de 15 fotografías adjuntas.");
      return;
    }

    setLoading(true);

    try {
      const formData = new FormData();

      formData.append("customerName", customerName.trim());
      formData.append("customerPhone", customerPhone.trim());
      formData.append("deliveryMethod", deliveryMethod);
      formData.append("deliveryNeighborhood", deliveryNeighborhood);
      formData.append("deliveryAddress", deliveryAddress.trim());
      formData.append("requestedDeliveryDate", requestedDeliveryDate);
      formData.append("customerNotes", customerNotes.trim());

      formData.append(
        "items",
        JSON.stringify(
          orderItems.map(({ files, ...item }) => item)
        )
      );

      orderItems.forEach((item, index) => {
        item.files.forEach((file) => {
          formData.append(`itemFiles_${index}`, file);
        });
      });

      // ENVIAR COMPROBANTE OBLIGATORIAMENTE
      formData.append("paymentProof", paymentProof);

      const response = await fetch("/api/orders", {
        method: "POST",
        body: formData,
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "No se pudo enviar el pedido."
        );
      }

      setSuccess(result as OrderResult);
      setCart([]);
      setPaymentProof(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Ocurrió un error al enviar el pedido."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      id="realizar-pedido"
      className="bg-[#fffdfc] px-5 py-14 sm:px-6"
    >
      <div className="mx-auto max-w-7xl">

        {/* INDICADOR DE ETAPAS */}
        <div className="mb-12">
          <div className="mx-auto grid max-w-2xl grid-cols-3 gap-2">
            {[
              { number: 1, label: "Productos" },
              { number: 2, label: "Entrega" },
              { number: 3, label: "Confirmación" },
            ].map((item) => (
              <div
                key={item.number}
                className="flex flex-col items-center gap-2"
              >
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold ${
                    step === item.number
                      ? "bg-[#a96f80] text-white"
                      : step > item.number
                        ? "bg-green-600 text-white"
                        : "bg-[#f0e3e4] text-[#947e83]"
                  }`}
                >
                  {step > item.number ? "✓" : item.number}
                </div>

                <span
                  className={`text-xs font-semibold ${
                    step === item.number
                      ? "text-[#9d6475]"
                      : "text-[#a18d91]"
                  }`}
                >
                  {item.label}
                </span>
              </div>
            ))}
          </div>

          <div className="mx-auto mt-3 h-1 max-w-2xl overflow-hidden rounded-full bg-[#f0e3e4]">
            <div
              className="h-full rounded-full bg-[#a96f80] transition-all duration-300"
              style={{
                width: step === 1 ? "0%" : step === 2 ? "50%" : "100%",
              }}
            />
          </div>
        </div>

        {/* PASO 1: PRODUCTOS */}
        {step === 1 && (
          <div>
            <div className="mb-10 text-center">
              <p className="text-xs uppercase tracking-[0.3em] text-[#ad7887]">
                Paso 1 de 3
              </p>

              <h2 className="mt-3 text-3xl font-light text-[#674852] sm:text-4xl">
                Elige tus productos favoritos
              </h2>

              <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-[#846e73]">
                Selecciona tus diseños, personaliza los colores y agrega
                los complementos que desees.
              </p>
            </div>

            {/* FILTRO DE CATEGORÍAS */}
            <div className="mb-7 flex flex-wrap items-center justify-center gap-2">
              {categories.map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`rounded-full border px-4 py-2 text-sm transition ${
                    selectedCategory === category
                      ? "border-[#a96f80] bg-[#a96f80] text-white"
                      : "border-[#e7cfd5] bg-white text-[#805967] hover:bg-[#fff4f6]"
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>

            {/* PRODUCTOS */}
            {visibleProducts.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-[#dfc5cc] p-8 text-center text-sm text-[#947e83]">
                No hay productos disponibles en esta categoría.
              </p>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {visibleProducts.map((product) => (
                  <article
                    key={product.code}
                    className="overflow-hidden rounded-2xl border border-[#f0e3e4] bg-white shadow-sm"
                  >
                    <ProductGallery
                      items={product.media}
                      fallbackImage={product.image}
                      productName={product.name}
                    />

                    <div className="p-5">
                      <p className="text-xs font-medium uppercase tracking-wide text-[#b17c8b]">
                        {product.category}
                      </p>

                      <h3 className="mt-2 text-lg font-medium text-[#76525d]">
                        {product.name}
                      </h3>

                      {product.description && (
                        <p className="mt-2 text-sm leading-6 text-[#a18d91]">
                          {product.description}
                        </p>
                      )}

                      <div className="mt-4 flex items-center justify-between gap-3">
                        <p className="text-xl font-semibold text-[#9d6475]">
                          {formatCOP(product.price)}
                        </p>

                        <span className="text-xs text-[#a18d91]">
                          {product.code}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => openProductConfigurator(product)}
                        className="mt-5 w-full rounded-full bg-[#a96f80] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#8d5969]"
                      >
                        Elegir este producto
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {/* CARRITO */}
            <section
              id="mi-carrito"
              className="mt-14 rounded-2xl border border-[#ead5d9] bg-[#fff8f8] p-5 sm:p-7"
            >
              <div>
                <p className="text-xs uppercase tracking-[0.25em] text-[#ad7887]">
                  Tu selección
                </p>

                <h3 className="mt-1 text-2xl font-light text-[#674852]">
                  Mi carrito ({cartCount}{" "}
                  {cartCount === 1 ? "producto" : "productos"})
                </h3>
              </div>

              {cart.length === 0 ? (
                <p className="mt-5 rounded-xl bg-white p-5 text-sm text-[#947e83]">
                  Todavía no has agregado ningún producto. Selecciona uno
                  del catálogo para comenzar.
                </p>
              ) : (
                <div className="mt-5 space-y-4">
                  {cart.map((product, index) => (
                    <article
                      key={product.lineId}
                      className="rounded-xl border border-[#f0e3e4] bg-white p-4 sm:p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-xs uppercase tracking-wide text-[#b17c8b]">
                            Producto {index + 1}
                          </p>

                          <h4 className="mt-1 font-semibold text-[#76525d]">
                            {product.name}
                          </h4>

                          <p className="mt-1 text-sm text-[#846e73]">
                            {product.customizationMode === "as_shown"
                              ? "Diseño y colores como en la fotografía"
                              : `Personalizado: ${product.requestedColors}`}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="font-semibold text-[#9d6475]">
                            {formatCOP(
                              product.unitPrice +
                                product.addons.reduce(
                                  (sum, addon) =>
                                    sum + addon.unitPrice * addon.quantity,
                                  0
                                )
                            )}
                          </p>

                          <button
                            type="button"
                            onClick={() =>
                              removeProductFromCart(product.lineId)
                            }
                            className="mt-2 text-xs font-semibold text-red-600 hover:underline"
                          >
                            Eliminar producto
                          </button>
                        </div>
                      </div>

                      {product.addons.length > 0 && (
                        <div className="mt-4 border-t border-gray-100 pt-3">
                          <p className="text-xs font-semibold uppercase tracking-wide text-[#a17b84]">
                            Adicionales de este producto
                          </p>

                          <div className="mt-2 space-y-2">
                            {product.addons.map((addon) => (
                              <div
                                key={addon.lineId}
                                className="flex flex-wrap items-start justify-between gap-2 text-sm"
                              >
                                <div>
                                  <span className="text-gray-700">
                                    {addon.quantity} × {addon.name}
                                  </span>

                                  {addon.customText && (
                                    <p className="mt-1 text-xs text-gray-500">
                                      Texto: {addon.customText}
                                    </p>
                                  )}

                                  {addon.files.length > 0 && (
                                    <p className="mt-1 text-xs text-gray-500">
                                      {addon.files.length} archivo(s) adjunto(s)
                                    </p>
                                  )}
                                </div>

                                <div className="flex items-center gap-3">
                                  <strong className="text-[#9d6475]">
                                    {formatCOP(
                                      addon.unitPrice * addon.quantity
                                    )}
                                  </strong>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      removeAddonFromCart(
                                        product.lineId,
                                        addon.lineId
                                      )
                                    }
                                    className="text-xs text-red-600"
                                  >
                                    Quitar
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}

              <div className="mt-5 flex justify-between border-t border-[#ead5d9] pt-4 text-lg">
                <span className="font-medium text-[#76525d]">
                  Subtotal
                </span>

                <strong className="text-[#9d6475]">
                  {formatCOP(subtotal)}
                </strong>
              </div>

              {error && (
                <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </p>
              )}

              <button
                type="button"
                onClick={continueToDelivery}
                disabled={cart.length === 0}
                className="mt-6 w-full rounded-full bg-[#a96f80] px-8 py-4 font-semibold text-white transition hover:bg-[#8d5969] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Continuar con datos de entrega →
              </button>

              <p className="mt-3 text-center text-xs text-[#947e83]">
                Puedes agregar tantos productos como necesites antes de continuar.
              </p>
            </section>
          </div>
        )}

        {/* PASO 2: DATOS DE ENTREGA */}
        {step === 2 && (
          <section
            id="paso-entrega"
            className="scroll-mt-8 mx-auto max-w-3xl"
          >
            <div className="mb-8 text-center">
              <p className="text-xs uppercase tracking-[0.3em] text-[#ad7887]">
                Paso 2 de 3
              </p>

              <h2 className="mt-3 text-3xl font-light text-[#674852]">
                ¿Dónde entregamos tu pedido?
              </h2>

              <p className="mt-3 text-sm text-[#846e73]">
                Completa tus datos para preparar la entrega.
              </p>
            </div>

            {/* RESUMEN PEQUEÑO DEL CARRITO */}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#ead5d9] bg-[#fff8f8] p-4">
              <div>
                <p className="text-sm font-semibold text-[#76525d]">
                  Tu pedido
                </p>

                <p className="mt-1 text-xs text-[#947e83]">
                  {cartCount} {cartCount === 1 ? "producto" : "productos"} seleccionados
                </p>
              </div>

              <div className="text-right">
                <p className="text-xs text-gray-500">Subtotal</p>
                <strong className="text-lg text-[#9d6475]">
                  {formatCOP(subtotal)}
                </strong>
              </div>
            </div>

            <section className="rounded-2xl bg-white p-5 shadow-sm sm:p-7">
              <h3 className="text-lg font-semibold text-[#76525d]">
                Datos del cliente
              </h3>

              <div className="mt-4 space-y-4">
                <label className="block text-sm font-medium text-gray-700">
                  Nombre completo

                  <input
                    value={customerName}
                    onChange={(event) => setCustomerName(event.target.value)}
                    maxLength={120}
                    placeholder="Tu nombre"
                    className="mt-1 block w-full rounded-lg border border-gray-300 p-3"
                  />
                </label>

                <label className="block text-sm font-medium text-gray-700">
                  Número de contacto

                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(event) => setCustomerPhone(event.target.value)}
                    placeholder="300 000 0000"
                    className="mt-1 block w-full rounded-lg border border-gray-300 p-3"
                  />
                </label>
              </div>

              <div className="mt-8 border-t border-gray-100 pt-6">
                <h3 className="text-lg font-semibold text-[#76525d]">
                  Método de entrega
                </h3>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryMethod("delivery")}
                    className={`rounded-xl border p-4 text-left transition ${
                      deliveryMethod === "delivery"
                        ? "border-[#a96f80] bg-[#fff1f4] ring-1 ring-[#a96f80]"
                        : "border-gray-200 bg-white"
                    }`}
                  >
                    <span className="block text-2xl">🛵</span>
                    <span className="mt-2 block font-semibold text-[#76525d]">
                      Domicilio
                    </span>
                    <span className="mt-1 block text-xs text-[#947e83]">
                      Recibe tu pedido en tu dirección.
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDeliveryMethod("pickup");
                      setDeliveryNeighborhood("");
                      setNeighborhoodSearch("");
                      setShowNeighborhoodResults(false);
                    }}
                    className={`rounded-xl border p-4 text-left transition ${
                      deliveryMethod === "pickup"
                        ? "border-[#a96f80] bg-[#fff1f4] ring-1 ring-[#a96f80]"
                        : "border-gray-200 bg-white"
                    }`}
                  >
                    <span className="block text-2xl">📍</span>
                    <span className="mt-2 block font-semibold text-[#76525d]">
                      Recoger el pedido
                    </span>
                    <span className="mt-1 block text-xs text-[#947e83]">
                      Coordina la recogida del producto.
                    </span>
                  </button>
                </div>
              </div>

              {/* DATOS DEL DOMICILIO */}
              {deliveryMethod === "delivery" && (
                <div className="mt-8 space-y-4 border-t border-gray-100 pt-6">
                  <h3 className="text-lg font-semibold text-[#76525d]">
                    Dirección de entrega
                  </h3>

                  <div className="relative">
                    <label className="block text-sm font-medium text-gray-700">
                      Busca y selecciona tu barrio

                      <input
                        type="search"
                        value={neighborhoodSearch}
                        onFocus={() => setShowNeighborhoodResults(true)}
                        onChange={(event) => {
                          setNeighborhoodSearch(event.target.value);
                          setDeliveryNeighborhood("");
                          setShowNeighborhoodResults(true);
                        }}
                        placeholder="Escribe el nombre de tu barrio..."
                        autoComplete="off"
                        className="mt-1 block w-full rounded-lg border border-gray-300 p-3"
                      />
                    </label>

                    {showNeighborhoodResults && (
                      <>
                        <button
                          type="button"
                          aria-label="Cerrar resultados"
                          onClick={() => setShowNeighborhoodResults(false)}
                          className="fixed inset-0 z-10 cursor-default"
                        />

                        <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-lg">
                          {filteredDeliveryRates.length > 0 ? (
                            filteredDeliveryRates.map((rate) => (
                              <button
                                key={rate.neighborhood}
                                type="button"
                                onClick={() => {
                                  setDeliveryNeighborhood(rate.neighborhood);
                                  setNeighborhoodSearch(rate.neighborhood);
                                  setShowNeighborhoodResults(false);
                                }}
                                className="flex w-full items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 text-left hover:bg-pink-50"
                              >
                                <span>
                                  <span className="block font-medium text-gray-800">
                                    {rate.neighborhood}
                                  </span>

                                  <span className="text-xs text-gray-500">
                                    {rate.commune ?? "Manizales"}
                                  </span>
                                </span>

                                <span className="text-xs font-semibold text-[#9d6475]">
                                  {rate.requires_quote
                                    ? "Requiere cotización"
                                    : "Seleccionar barrio"}
                                </span>
                              </button>
                            ))
                          ) : (
                            <p className="p-4 text-sm text-gray-500">
                              No encontramos ese barrio.
                            </p>
                          )}
                        </div>
                      </>
                    )}

                    {deliveryNeighborhood && (
                      <p className="mt-2 text-xs font-medium text-green-700">
                        Barrio seleccionado: {deliveryNeighborhood}
                      </p>
                    )}
                  </div>

                  <label className="block text-sm font-medium text-gray-700">
                    Dirección exacta

                    <input
                      value={deliveryAddress}
                      onChange={(event) => setDeliveryAddress(event.target.value)}
                      placeholder="Ej. Calle 50 # 20-30, apartamento 301"
                      className="mt-1 block w-full rounded-lg border border-gray-300 p-3"
                    />
                  </label>

                  {selectedRate && (
                    <div className="rounded-xl bg-[#fff8f8] p-4">
                      {selectedRate.requires_quote ? (
                        <p className="text-sm font-semibold text-orange-700">
                          El domicilio para este barrio requiere cotización.
                        </p>
                      ) : (
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">
                            Precio del domicilio
                          </span>

                          <strong className="text-lg text-[#9d6475]">
                            {formatCOP(Number(selectedRate.delivery_fee))}
                          </strong>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* FECHA Y OBSERVACIONES */}
              <div className="mt-8 space-y-4 border-t border-gray-100 pt-6">
                <h3 className="text-lg font-semibold text-[#76525d]">
                  Información adicional
                </h3>

                <label className="block text-sm font-medium text-gray-700">
                  Fecha deseada de entrega

                  <input
                    type="date"
                    value={requestedDeliveryDate}
                    onChange={(event) => setRequestedDeliveryDate(event.target.value)}
                    className="mt-1 block w-full rounded-lg border border-gray-300 p-3"
                  />
                </label>

                <label className="block text-sm font-medium text-gray-700">
                  Indicaciones adicionales

                  <textarea
                    value={customerNotes}
                    onChange={(event) => setCustomerNotes(event.target.value)}
                    maxLength={1000}
                    rows={3}
                    placeholder="Conjunto, torre, portería u otras indicaciones..."
                    className="mt-1 block w-full rounded-lg border border-gray-300 p-3"
                  />
                </label>
              </div>
            </section>

            {error && (
              <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {error}
              </div>
            )}

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setStep(1);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="rounded-full border border-[#bd8997] px-7 py-4 font-semibold text-[#9d6475]"
              >
                ← Volver a productos
              </button>

              <button
                type="button"
                onClick={continueToReview}
                className="rounded-full bg-[#a96f80] px-7 py-4 font-semibold text-white transition hover:bg-[#8d5969]"
              >
                Continuar al resumen →
              </button>
            </div>
          </section>
        )}

        {/* PASO 3: CONFIRMACIÓN */}
        {step === 3 && !success && (
          <section
            id="paso-confirmacion"
            className="scroll-mt-8 mx-auto max-w-3xl"
          >
            <div className="mb-8 text-center">
              <p className="text-xs uppercase tracking-[0.3em] text-[#ad7887]">
                Paso 3 de 3
              </p>

              <h2 className="mt-3 text-3xl font-light text-[#674852]">
                Revisa tu pedido
              </h2>

              <p className="mt-3 text-sm text-[#846e73]">
                Confirma que todos los productos, colores y datos sean correctos.
              </p>
            </div>

            {/* RESUMEN DE PRODUCTOS */}
            <section className="rounded-2xl bg-white p-5 shadow-sm sm:p-7">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold text-[#76525d]">
                  Tus productos
                </h3>

                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setStep(1);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="text-sm font-semibold text-pink-700 hover:underline"
                >
                  Modificar
                </button>
              </div>

              <div className="mt-4 space-y-4">
                {cart.map((product, index) => (
                  <article
                    key={product.lineId}
                    className="rounded-xl border border-[#f0e3e4] p-4"
                  >
                    <div className="flex flex-wrap justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-[#ad7887]">
                          Producto {index + 1}
                        </p>

                        <h4 className="mt-1 font-semibold text-[#76525d]">
                          {product.name}
                        </h4>

                        <p className="mt-1 text-sm text-gray-600">
                          {product.customizationMode === "as_shown"
                            ? "Como aparece en la fotografía"
                            : `Personalizado: ${product.requestedColors}`}
                        </p>
                      </div>

                      <strong className="text-[#9d6475]">
                        {formatCOP(product.unitPrice)}
                      </strong>
                    </div>

                    {product.addons.length > 0 && (
                      <div className="mt-3 border-t border-gray-100 pt-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-[#a17b84]">
                          Adicionales
                        </p>

                        <div className="mt-2 space-y-3">
                          {product.addons.map((addon) => (
                            <div
                              key={addon.lineId}
                              className="flex justify-between gap-3 text-sm"
                            >
                              <div>
                                <p className="text-gray-800">
                                  {addon.quantity} × {addon.name}
                                </p>

                                {addon.customText && (
                                  <p className="mt-1 whitespace-pre-wrap text-xs text-gray-500">
                                    Texto: {addon.customText}
                                  </p>
                                )}

                                {addon.files.length > 0 && (
                                  <p className="mt-1 text-xs text-gray-500">
                                    Fotografías: {addon.files.map((file) => file.name).join(", ")}
                                  </p>
                                )}
                              </div>

                              <strong className="shrink-0 text-[#9d6475]">
                                {formatCOP(addon.unitPrice * addon.quantity)}
                              </strong>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="mt-3 flex justify-between border-t border-gray-100 pt-3 text-sm">
                      <span className="font-medium text-gray-600">
                        Total de este producto
                      </span>

                      <strong className="text-[#9d6475]">
                        {formatCOP(
                          product.unitPrice +
                            product.addons.reduce(
                              (sum, addon) =>
                                sum + addon.unitPrice * addon.quantity,
                              0
                            )
                        )}
                      </strong>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {/* DATOS DE ENTREGA */}
            <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm sm:p-7">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold text-[#76525d]">
                  Datos de entrega
                </h3>

                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setStep(2);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="text-sm font-semibold text-pink-700 hover:underline"
                >
                  Modificar
                </button>
              </div>

              <div className="mt-4 space-y-2 text-sm text-gray-700">
                <p>
                  <span className="text-gray-500">Nombre: </span>
                  <strong>{customerName}</strong>
                </p>

                <p>
                  <span className="text-gray-500">Teléfono: </span>
                  <strong>{customerPhone}</strong>
                </p>

                <p>
                  <span className="text-gray-500">Entrega: </span>
                  <strong>
                    {deliveryMethod === "delivery"
                      ? "Domicilio"
                      : "Recoger el pedido"}
                  </strong>
                </p>

                {deliveryMethod === "delivery" && (
                  <>
                    <p>
                      <span className="text-gray-500">Barrio: </span>
                      <strong>{deliveryNeighborhood}</strong>
                    </p>

                    <p>
                      <span className="text-gray-500">Dirección: </span>
                      <strong>{deliveryAddress}</strong>
                    </p>
                  </>
                )}

                <p>
                  <span className="text-gray-500">Fecha solicitada: </span>
                  <strong>{requestedDeliveryDate || "Por coordinar"}</strong>
                </p>

                {customerNotes && (
                  <div className="mt-3 rounded-lg bg-gray-50 p-3">
                    <p className="text-xs font-semibold text-gray-500">
                      Indicaciones
                    </p>

                    <p className="mt-1 whitespace-pre-wrap">
                      {customerNotes}
                    </p>
                  </div>
                )}
              </div>
            </section>

            {/* RESUMEN DE PAGO */}
            <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm sm:p-7">
              <h3 className="text-lg font-semibold text-[#76525d]">
                Resumen de pago
              </h3>

              <div className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-gray-600">
                    Productos y adicionales
                  </span>
                  <strong>{formatCOP(subtotal)}</strong>
                </div>

                <div className="flex justify-between gap-3">
                  <span className="text-gray-600">Domicilio</span>
                  <strong>
                    {deliveryMethod === "pickup"
                      ? formatCOP(0)
                      : deliveryFee !== null
                        ? formatCOP(deliveryFee)
                        : "Pendiente"}
                  </strong>
                </div>

                <div className="flex justify-between border-t border-gray-100 pt-3 text-base">
                  <strong className="text-gray-800">Total</strong>
                  <strong className="text-xl text-[#9d6475]">
                    {formatCOP(totalAmount)}
                  </strong>
                </div>

                <div className="flex justify-between gap-3">
                  <span className="text-gray-600">Anticipo (50 %)</span>
                  <strong>{formatCOP(depositAmount)}</strong>
                </div>

                <div className="flex justify-between gap-3">
                  <span className="text-gray-600">Restante</span>
                  <strong className="text-[#9d6475]">
                    {formatCOP(balanceAmount)}
                  </strong>
                  </div>
              </div>

              {/* INFORMACIÓN DE PAGO NEQUI */}
              <div className="mt-6 rounded-xl border border-[#e7cfd5] bg-[#fff8f8] p-4 sm:p-5">
                <h3 className="text-lg font-semibold text-[#76525d]">
                  ¿Dónde realizar el pago?
                </h3>

                <p className="mt-2 text-sm leading-6 text-[#846e73]">
                  Realiza la transferencia del anticipo utilizando
                  los siguientes datos:
                </p>

                <div className="mt-4 rounded-xl bg-white p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#ad7887]">
                    Medio de pago
                  </p>

                  <p className="mt-1 text-xl font-bold text-[#76525d]">
                    Nequi
                  </p>

                  <div className="mt-4 border-t border-[#f0e3e4] pt-3">
                    <p className="text-xs text-gray-500">
                      Número de Nequi
                    </p>

                    <p className="mt-1 text-2xl font-bold tracking-wide text-[#9d6475]">
                      322 816 3287
                    </p>
                  </div>

                  <div className="mt-4 border-t border-[#f0e3e4] pt-3">
                    <p className="text-xs text-gray-500">
                      Titular de la cuenta
                    </p>

                    <p className="mt-1 font-semibold text-[#76525d]">
                      Jacobo Ochoa
                    </p>
                  </div>
                </div>

                <div className="mt-4 rounded-xl bg-white p-4">
                  <p className="text-sm font-medium text-[#76525d]">
                    Valor exacto del anticipo (50 %)
                  </p>

                  <p className="mt-2 text-2xl font-bold text-[#9d6475]">
                    {formatCOP(depositAmount)}
                  </p>

                  <p className="mt-2 text-xs leading-5 text-[#846e73]">
                    El anticipo corresponde al 50 % de los productos
                    y adicionales. El domicilio se incluye en el saldo
                    restante.
                  </p>
                </div>

                <p className="mt-4 text-xs leading-5 text-[#846e73]">
                  Antes de transferir, verifica que el número y el
                  titular coincidan. Adjunta el comprobante después
                  de realizar el pago.
                </p>
              </div>

              {/* COMPROBANTE DE PAGO OBLIGATORIO */}
              <div
                id="comprobante-pago"
                className="mt-6 rounded-xl border border-[#e7cfd5] bg-[#fff8f8] p-4 sm:p-5"
              >
                <label className="block text-sm font-semibold text-[#76525d]">
                  Adjunta tu comprobante de pago

                  <span className="ml-2 text-red-600">
                    (Obligatorio)
                  </span>

                  <p className="mt-2 text-xs font-normal leading-5 text-[#846e73]">
                    Después de realizar la transferencia, adjunta
                    una imagen o un archivo PDF de máximo 10 MB.
                  </p>

                  <input
                    type="file"
                    required
                    accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                    onChange={(event) =>
                      selectPaymentProof(event.target.files?.[0] ?? null)
                    }
                    className="mt-3 block w-full rounded-lg border border-[#e7cfd5] bg-white p-3 text-sm"
                  />

                  {paymentProof && (
                    <span className="mt-3 flex items-center gap-2 rounded-lg bg-green-50 p-3 text-xs font-medium text-green-800">
                      ✓ Comprobante seleccionado: {paymentProof.name}
                    </span>
                  )}
                </label>

                {!paymentProof && (
                  <p className="mt-3 text-xs font-medium text-red-600">
                    Debes adjuntar el comprobante antes de confirmar tu pedido.
                  </p>
                )}
              </div>
            </section>

            {error && (
              <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {error}
              </div>
            )}

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setStep(2);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                disabled={loading}
                className="rounded-full border border-[#bd8997] px-7 py-4 font-semibold text-[#9d6475]"
              >
                ← Volver a entrega
              </button>

              <button
                type="button"
                onClick={handleSubmit}
                disabled={loading || !paymentProof}
                className="rounded-full bg-[#a96f80] px-7 py-4 font-semibold text-white transition hover:bg-[#8d5969] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "Enviando pedido..." : "Confirmar pedido"}
              </button>
            </div>

            <p className="mt-4 text-center text-xs text-[#947e83]">
              Verificaremos nuevamente los precios y la tarifa del domicilio
              antes de confirmar.
            </p>
          </section>
        )}

        {/* CONFIRMACIÓN DE COMPRA */}
        {success && (
          <section className="mx-auto mt-8 max-w-xl rounded-2xl border border-green-200 bg-white p-7 text-center shadow-sm">
            <div className="text-5xl">🌹</div>

            <h2 className="mt-4 text-2xl font-semibold text-green-800">
              ¡Tu pedido fue recibido!
            </h2>

            <p className="mt-3 text-sm text-gray-600">
              Número de pedido: <strong>#{success.orderNumber}</strong>
            </p>

            <div className="mt-5 space-y-3 rounded-xl bg-green-50 p-4 text-sm">
              <div className="flex justify-between gap-3">
                <span>Total</span>
                <strong>{formatCOP(success.totalAmount)}</strong>
              </div>

              <div className="flex justify-between gap-3">
                <span>Anticipo</span>
                <strong>{formatCOP(success.depositAmount)}</strong>
              </div>

              <div className="flex justify-between gap-3 border-t border-green-200 pt-3">
                <span>Restante</span>
                <strong>{formatCOP(success.balanceAmount)}</strong>
              </div>
            </div>

            <p className="mt-5 text-sm text-gray-600">
              Gracias por comprar en Rosas Eternas.
            </p>

            <p className="mt-3 text-sm leading-6 text-gray-600">
              Guarda tu número de pedido. También necesitarás el celular
              que registraste al realizar la compra para consultar el
              estado de tu pedido.
            </p>

            <a
              href={`/consultar-pedido?pedido=${success.orderNumber}`}
              className="mt-6 block w-full rounded-full bg-[#a96f80] px-6 py-4 text-center font-semibold text-white transition hover:bg-[#8d5969]"
            >
              Consultar estado de mi pedido
            </a>
          </section>
        )}
      </div>

      {/* CONFIGURADOR DE PRODUCTO */}
      {activeProduct && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Personalizar ${activeProduct.name}`}
        >
          <div className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-[#fffdfc] shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#f0e3e4] bg-[#fffdfc] px-5 py-4">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-[#ad7887]">
                  Personaliza tu producto
                </p>

                <h3 className="mt-1 text-lg font-semibold text-[#674852]">
                  {activeProduct.name}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setActiveProduct(null)}
                className="rounded-full px-3 py-2 text-2xl leading-none text-[#8d6872]"
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>

            <div className="space-y-7 p-5 sm:p-7">
              {/* COLORES */}
              <section>
                <p className="font-semibold text-[#76525d]">
                  1. ¿Cómo deseas este producto?
                </p>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCustomizationMode("as_shown");
                      setRequestedColors("");
                    }}
                    className={`rounded-xl border p-4 text-left transition ${
                      customizationMode === "as_shown"
                        ? "border-[#a96f80] bg-[#fff1f4] ring-1 ring-[#a96f80]"
                        : "border-[#eadde0] bg-white hover:bg-[#fff8f8]"
                    }`}
                  >
                    <span className="block font-semibold text-[#76525d]">
                      Como aparece en la fotografía
                    </span>

                    <span className="mt-1 block text-sm text-[#947e83]">
                      Mismos colores y diseño de la publicación.
                    </span>

                    <span className="mt-3 block text-sm font-semibold text-[#a96f80]">
                      {customizationMode === "as_shown"
                        ? "✓ Seleccionado"
                        : "Seleccionar"}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!activeProduct.allowCustomization}
                    onClick={() => setCustomizationMode("custom")}
                    className={`rounded-xl border p-4 text-left transition ${
                      customizationMode === "custom"
                        ? "border-[#a96f80] bg-[#fff1f4] ring-1 ring-[#a96f80]"
                        : "border-[#eadde0] bg-white hover:bg-[#fff8f8]"
                    } disabled:cursor-not-allowed disabled:opacity-50`}
                  >
                    <span className="block font-semibold text-[#76525d]">
                      Personalizado
                    </span>

                    <span className="mt-1 block text-sm text-[#947e83]">
                      Elige otros colores para tu producto.
                    </span>

                    <span className="mt-3 block text-sm font-semibold text-[#a96f80]">
                      {!activeProduct.allowCustomization
                        ? "No disponible para este diseño"
                        : customizationMode === "custom"
                          ? "✓ Seleccionado"
                          : "Seleccionar"}
                    </span>
                  </button>
                </div>

                {customizationMode === "custom" && (
                  <label className="mt-4 block text-sm font-medium text-gray-700">
                    ¿Qué colores deseas?

                    <textarea
                      value={requestedColors}
                      onChange={(event) =>
                        setRequestedColors(event.target.value)
                      }
                      maxLength={500}
                      rows={3}
                      placeholder="Ej. Rosas blancas y rosadas, con detalles dorados..."
                      className="mt-1 block w-full rounded-lg border border-gray-300 p-3"
                    />
                  </label>
                )}
              </section>

              {/* ADICIONALES */}
              <section className="border-t border-[#f0e3e4] pt-6">
                <p className="font-semibold text-[#76525d]">
                  2. ¿Deseas agregar adicionales a este producto?
                </p>

                <p className="mt-1 text-sm text-[#947e83]">
                  Elige los complementos que quieras incluir. Cada adicional
                  tiene sus propias opciones.
                </p>

                {addons.length === 0 ? (
                  <p className="mt-4 text-sm text-gray-500">
                    No hay adicionales disponibles por el momento.
                  </p>
                ) : (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {addons.map((addon) => {
                      const isSelected = selectedAddonCode === addon.code;

                      return (
                        <article
                          key={addon.code}
                          className={`rounded-xl border bg-white p-3 transition ${
                            isSelected
                              ? "border-[#bd8997] ring-1 ring-[#bd8997]"
                              : "border-[#f0e3e4]"
                          }`}
                        >
                          <div className="flex gap-3">
                            <div className="w-24 shrink-0">
                              <AddonGallery
                                items={addon.media}
                                fallbackImage={addon.image}
                                addonName={addon.name}
                              />
                            </div>

                            <div className="min-w-0 flex-1">
                              <h4 className="font-medium text-[#76525d]">
                                {addon.name}
                              </h4>

                              <p className="mt-1 text-sm font-semibold text-[#9d6475]">
                                {formatCOP(addon.price)}
                              </p>

                              {addon.description && (
                                <p className="mt-1 line-clamp-2 text-xs text-[#947e83]">
                                  {addon.description}
                                </p>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  if (isSelected) {
                                    closeAddonConfigurator();
                                  } else {
                                    chooseAddon(addon);
                                  }
                                }}
                                className="mt-2 rounded-full border border-[#bd8997] px-3 py-1.5 text-xs font-semibold text-[#9d6475] transition hover:bg-[#fff4f6]"
                              >
                                {isSelected ? "Cancelar" : "Agregar"}
                              </button>
                            </div>
                          </div>

                          {/* OPCIONES DEL ADICIONAL */}
                          {isSelected && selectedAddon && (
                            <div className="mt-4 border-t border-[#f0e3e4] pt-4">
                              <h4 className="font-semibold text-[#76525d]">
                                Opciones de {addon.name}
                              </h4>

                              <p className="mt-1 text-sm text-[#9d6475]">
                                {formatCOP(addon.price)} por unidad
                              </p>

                              <label className="mt-3 block text-sm font-medium text-gray-700">
                                Cantidad

                                <input
                                  type="number"
                                  min={addon.min}
                                  max={addon.max}
                                  value={addonQuantity}
                                  onChange={(event) =>
                                    setAddonQuantity(
                                      Math.max(
                                        addon.min,
                                        Math.min(
                                          addon.max,
                                          Number(event.target.value) || addon.min
                                        )
                                      )
                                    )
                                  }
                                  className="mt-1 block w-full rounded-lg border border-gray-300 bg-white p-3"
                                />
                              </label>

                              {addon.customText && (
                                <label className="mt-3 block text-sm font-medium text-gray-700">
                                  Escribe el texto o dedicatoria

                                  <textarea
                                    value={addonText}
                                    onChange={(event) =>
                                      setAddonText(event.target.value)
                                    }
                                    maxLength={1000}
                                    rows={3}
                                    placeholder="Escribe aquí el mensaje..."
                                    className="mt-1 block w-full rounded-lg border border-gray-300 bg-white p-3"
                                  />
                                </label>
                              )}

                              {addon.allowsFile && (
                                <label className="mt-3 block text-sm font-medium text-gray-700">
                                  Adjunta las fotografías

                                  <input
                                    key={selectedAddonCode}
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp,image/gif"
                                    multiple
                                    onChange={(event) =>
                                      setAddonFiles(
                                        Array.from(event.target.files ?? [])
                                      )
                                    }
                                    className="mt-1 block w-full text-sm"
                                  />

                                  <span className="mt-1 block text-xs text-gray-500">
                                    {addonFiles.length} archivo(s) seleccionado(s).
                                    {addon.requiresFile
                                      ? ` Se requieren ${addonQuantity}.`
                                      : ""}
                                  </span>
                                </label>
                              )}

                              {error && (
                                <p className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                                  {error}
                                </p>
                              )}

                              <button
                                type="button"
                                onClick={addAddonToPendingProduct}
                                className="mt-4 w-full rounded-full bg-[#a96f80] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#8d5969]"
                              >
                                Agregar adicional a este producto
                              </button>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}

                {/* ADICIONALES YA AGREGADOS */}
                {pendingAddons.length > 0 && (
                  <div className="mt-4 rounded-xl bg-white p-4">
                    <p className="text-sm font-semibold text-[#76525d]">
                      Adicionales seleccionados
                    </p>

                    <div className="mt-2 space-y-2">
                      {pendingAddons.map((addon) => (
                        <div
                          key={addon.lineId}
                          className="flex items-start justify-between gap-3 text-sm"
                        >
                          <div>
                            <span className="text-gray-700">
                              {addon.quantity} × {addon.name}
                            </span>

                            {addon.customText && (
                              <p className="text-xs text-gray-500">
                                Texto: {addon.customText}
                              </p>
                            )}

                            {addon.files.length > 0 && (
                              <p className="text-xs text-gray-500">
                                {addon.files.length} fotografía(s)
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-3">
                            <strong className="text-[#9d6475]">
                              {formatCOP(addon.unitPrice * addon.quantity)}
                            </strong>

                            <button
                              type="button"
                              onClick={() =>
                                removeAddonFromPending(addon.lineId)
                              }
                              className="text-xs text-red-600"
                            >
                              Quitar
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {error && !selectedAddonCode && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              {/* BOTONES DEL CONFIGURADOR */}
              <div className="flex flex-col-reverse gap-3 border-t border-[#f0e3e4] pt-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setActiveProduct(null)}
                  className="rounded-full border border-[#bd8997] px-6 py-3 text-sm font-semibold text-[#9d6475]"
                >
                  Cancelar
                </button>

                <button
                  type="button"
                  onClick={addProductToCart}
                  className="rounded-full bg-[#a96f80] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#8d5969]"
                >
                  Agregar producto al carrito ·{" "}
                  {formatCOP(
                    activeProduct.price +
                      pendingAddons.reduce(
                        (sum, addon) =>
                          sum + addon.unitPrice * addon.quantity,
                        0
                      )
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BOTÓN FLOTANTE PARA IR AL CARRITO */}
      {step === 1 && !success && (
        <button
          type="button"
          onClick={scrollToCart}
          aria-label={`Ir a mi carrito. ${cartCount} productos`}
          className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full bg-[#a96f80] px-4 py-3 text-sm font-semibold text-white shadow-xl transition hover:bg-[#8d5969] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a96f80] sm:bottom-6 sm:right-6 sm:px-5"
        >
          <span aria-hidden="true">🛒</span>
          <span>Mi carrito</span>
          <span className="min-w-6 rounded-full bg-white/20 px-2 py-0.5 text-center text-xs">
            {cartCount}
          </span>
        </button>
      )}
    </section>
  );
}
