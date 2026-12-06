
import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAdminActivity } from "@/lib/admin-activity";
import { sendTelegramOrderNotification } from "@/lib/telegram";

type RequestedItem = {
  lineId: string;
  type: "product" | "addon";
  code: string;
  quantity: number;
  customText: string;
  customizationMode: "as_shown" | "custom";
  requestedColors: string;
  parentLineId: string | null;
};

type ProductRow = {
  product_code: string;
  name: string;
  price: number;
  is_available: boolean;
};

type AddonRow = {
  addon_code: string;
  name: string;
  price: number;
  is_available: boolean;
  min_quantity: number | null;
  max_quantity: number | null;
  requires_file: boolean;
  allows_file: boolean;
  allows_custom_text: boolean;
};

type PreparedOrderItem = {
  lineId: string;
  item_type: "product" | "addon";
  item_code: string;
  item_name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
  custom_text: string | null;
  metadata: Record<string, unknown>;
};

function validFile(value: FormDataEntryValue): value is File {
  return typeof value !== "string" && value.size > 0;
}

function safeFileName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100) || "archivo";
}

export async function GET() {
  try {
    const supabase = createAdminClient();

    const [products, addons] = await Promise.all([
      supabase
        .from("store_products")
        .select("product_code", { count: "exact", head: true }),

      supabase
        .from("store_addons")
        .select("addon_code", { count: "exact", head: true }),
    ]);

    if (products.error) throw products.error;
    if (addons.error) throw addons.error;

    return NextResponse.json({
      success: true,
      message: "Conexión con Supabase correcta.",
      products: products.count,
      addons: addons.count,
    });
  } catch (error) {
    console.error("Error de conexión:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Error de conexión con Supabase.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  let supabase: ReturnType<typeof createAdminClient> | null = null;
  let createdOrderId: string | null = null;

  const uploadedPaths: string[] = [];

  try {
    supabase = createAdminClient();

    const form = await request.formData();

    const customerName = String(
      form.get("customerName") ?? ""
    ).trim();

    const customerPhone = String(
      form.get("customerPhone") ?? ""
    ).trim();

    const deliveryMethod = String(
      form.get("deliveryMethod") ?? ""
    );

    const deliveryAddress = String(
      form.get("deliveryAddress") ?? ""
    ).trim();

    const deliveryNeighborhood = String(
      form.get("deliveryNeighborhood") ?? ""
    ).trim();

    const requestedDeliveryDate = String(
      form.get("requestedDeliveryDate") ?? ""
    ).trim();

    const customerNotes = String(
      form.get("customerNotes") ?? ""
    ).trim();

    // VALIDAR DATOS DEL CLIENTE
    if (
      customerName.length < 2 ||
      customerName.length > 120
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Revisa el nombre del cliente.",
        },
        { status: 400 }
      );
    }

    const phoneDigits = customerPhone.replace(/\D/g, "");

    if (
      phoneDigits.length < 7 ||
      phoneDigits.length > 15
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Revisa el número de teléfono.",
        },
        { status: 400 }
      );
    }

    if (
      deliveryMethod !== "delivery" &&
      deliveryMethod !== "pickup"
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Método de entrega no válido.",
        },
        { status: 400 }
      );
    }

    if (
      deliveryMethod === "delivery" &&
      (!deliveryAddress || !deliveryNeighborhood)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Falta la dirección o el barrio de entrega.",
        },
        { status: 400 }
      );
    }

    if (customerNotes.length > 1000) {
      return NextResponse.json(
        {
          success: false,
          message: "Las observaciones son demasiado largas.",
        },
        { status: 400 }
      );
    }

    if (
      requestedDeliveryDate &&
      !/^\d{4}-\d{2}-\d{2}$/.test(requestedDeliveryDate)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "La fecha de entrega no es válida.",
        },
        { status: 400 }
      );
    }

    // LEER ARTÍCULOS DEL PEDIDO
    const itemsRaw = form.get("items");

    if (typeof itemsRaw !== "string") {
      return NextResponse.json(
        {
          success: false,
          message: "Faltan los artículos del pedido.",
        },
        { status: 400 }
      );
    }

    let parsedItems: unknown;

    try {
      parsedItems = JSON.parse(itemsRaw);
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Los artículos no tienen un formato válido.",
        },
        { status: 400 }
      );
    }

    if (
      !Array.isArray(parsedItems) ||
      parsedItems.length < 1 ||
      parsedItems.length > 60
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "La cantidad de artículos no es válida.",
        },
        { status: 400 }
      );
    }

    // VALIDAR ESTRUCTURA DE LOS ARTÍCULOS
    const items: RequestedItem[] = [];
    const lineIds = new Set<string>();

    for (const raw of parsedItems) {
      if (!raw || typeof raw !== "object") {
        return NextResponse.json(
          {
            success: false,
            message: "Hay un artículo inválido.",
          },
          { status: 400 }
        );
      }

      const value = raw as Record<string, unknown>;

      const type = value.type;

      const code =
        typeof value.code === "string"
          ? value.code.trim()
          : "";

      const lineId =
        typeof value.lineId === "string"
          ? value.lineId.trim()
          : "";

      const quantity = Number(value.quantity);

      const customText =
        typeof value.customText === "string"
          ? value.customText.trim()
          : "";

      const customizationMode =
        value.customizationMode === "custom"
          ? "custom"
          : "as_shown";

      const requestedColors =
        typeof value.requestedColors === "string"
          ? value.requestedColors.trim()
          : "";

      const parentLineId =
        typeof value.parentLineId === "string"
          ? value.parentLineId.trim()
          : null;

      if (
        (type !== "product" && type !== "addon") ||
        !code ||
        code.length > 40 ||
        !lineId ||
        lineId.length > 100 ||
        !/^[a-zA-Z0-9_-]+$/.test(lineId) ||
        lineIds.has(lineId) ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 50 ||
        customText.length > 1000 ||
        requestedColors.length > 500 ||
        (type === "product" &&
          customizationMode === "custom" &&
          !requestedColors) ||
        (type === "addon" &&
          (customizationMode !== "as_shown" ||
            requestedColors.length > 0))
      ) {
        return NextResponse.json(
          {
            success: false,
            message: "Revisa uno de los artículos del pedido.",
          },
          { status: 400 }
        );
      }

      lineIds.add(lineId);

      items.push({
        lineId,
        type,
        code,
        quantity,
        customText,
        customizationMode,
        requestedColors,
        parentLineId,
      });
    }

    // VALIDAR RELACIÓN ENTRE PRODUCTOS Y ADICIONALES
    const productLineIds = new Set(
      items
        .filter((item) => item.type === "product")
        .map((item) => item.lineId)
    );

    for (const item of items) {
      if (
        item.type === "addon" &&
        item.parentLineId &&
        !productLineIds.has(item.parentLineId)
      ) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Un adicional está asociado a un ramo que no existe en el pedido.",
          },
          { status: 400 }
        );
      }

      if (item.type === "product" && item.parentLineId) {
        return NextResponse.json(
          {
            success: false,
            message: "El ramo contiene una asociación no válida.",
          },
          { status: 400 }
        );
      }
    }

    // CONSULTAR PRODUCTOS Y ADICIONALES EN SUPABASE
    const productCodes = [
      ...new Set(
        items
          .filter((item) => item.type === "product")
          .map((item) => item.code)
      ),
    ];

    const addonCodes = [
      ...new Set(
        items
          .filter((item) => item.type === "addon")
          .map((item) => item.code)
      ),
    ];

    let products: ProductRow[] = [];
    let addons: AddonRow[] = [];

    if (productCodes.length > 0) {
      const result = await supabase
        .from("store_products")
        .select("product_code,name,price,is_available")
        .in("product_code", productCodes);

      if (result.error) throw result.error;

      products = (result.data ?? []) as ProductRow[];
    }

    if (addonCodes.length > 0) {
      const result = await supabase
        .from("store_addons")
        .select(
          "addon_code,name,price,is_available,min_quantity,max_quantity,requires_file,allows_file,allows_custom_text"
        )
        .in("addon_code", addonCodes);

      if (result.error) throw result.error;

      addons = (result.data ?? []) as AddonRow[];
    }

    const productMap = new Map(
      products.map((product) => [
        product.product_code,
        product,
      ])
    );

    const addonMap = new Map(
      addons.map((addon) => [
        addon.addon_code,
        addon,
      ])
    );

    const preparedItems: PreparedOrderItem[] = [];

    let subtotal = 0;

    // VALIDAR PRECIOS Y PREPARAR ARTÍCULOS
    for (const item of items) {
      if (item.type === "product") {
        const product = productMap.get(item.code);

        if (!product || !product.is_available) {
          return NextResponse.json(
            {
              success: false,
              message: `El producto ${item.code} no está disponible.`,
            },
            { status: 400 }
          );
        }

        const unitPrice = Number(product.price);

        if (
          !Number.isFinite(unitPrice) ||
          unitPrice < 0
        ) {
          throw new Error(
            "Precio de producto inválido en Supabase."
          );
        }

        const lineTotal = unitPrice * item.quantity;

        subtotal += lineTotal;

        preparedItems.push({
          lineId: item.lineId,
          item_type: "product",
          item_code: product.product_code,
          item_name: product.name,
          unit_price: unitPrice,
          quantity: item.quantity,
          line_total: lineTotal,
          custom_text: null,
          metadata: {
            client_line_id: item.lineId,
            customization_mode: item.customizationMode,
            requested_colors:
              item.customizationMode === "custom"
                ? item.requestedColors
                : null,
          },
        });
      } else {
        const addon = addonMap.get(item.code);

        if (!addon || !addon.is_available) {
          return NextResponse.json(
            {
              success: false,
              message: `El adicional ${item.code} no está disponible.`,
            },
            { status: 400 }
          );
        }

        const minimum = addon.min_quantity ?? 1;
        const maximum = addon.max_quantity ?? 50;

        if (
          item.quantity < minimum ||
          item.quantity > maximum
        ) {
          return NextResponse.json(
            {
              success: false,
              message: `La cantidad de ${addon.name} no es válida.`,
            },
            { status: 400 }
          );
        }

        if (
          addon.allows_custom_text &&
          !item.customText
        ) {
          return NextResponse.json(
            {
              success: false,
              message: `Debes escribir el mensaje para ${addon.name}.`,
            },
            { status: 400 }
          );
        }

        if (
          !addon.allows_custom_text &&
          item.customText
        ) {
          return NextResponse.json(
            {
              success: false,
              message: `${addon.name} no permite texto personalizado.`,
            },
            { status: 400 }
          );
        }

        const unitPrice = Number(addon.price);

        if (
          !Number.isFinite(unitPrice) ||
          unitPrice < 0
        ) {
          throw new Error(
            "Precio de adicional inválido en Supabase."
          );
        }

        const lineTotal = unitPrice * item.quantity;

        subtotal += lineTotal;

        preparedItems.push({
          lineId: item.lineId,
          item_type: "addon",
          item_code: addon.addon_code,
          item_name: addon.name,
          unit_price: unitPrice,
          quantity: item.quantity,
          line_total: lineTotal,
          custom_text: item.customText || null,
          metadata: {
            client_line_id: item.lineId,
            parent_product_line_id: item.parentLineId,
          },
        });
      }
    }

    // VALIDAR FOTOGRAFÍAS DE LOS ADICIONALES
    const filesByItemIndex = new Map<number, File[]>();

    let totalPhotoFiles = 0;

    for (let index = 0; index < items.length; index++) {
      const item = items[index];

      const entries = form.getAll(`itemFiles_${index}`);

      const files = entries.filter(validFile);

      if (files.length > 10) {
        return NextResponse.json(
          {
            success: false,
            message: "Hay demasiadas fotografías para un artículo.",
          },
          { status: 400 }
        );
      }

      if (files.length > 0) {
        filesByItemIndex.set(index, files);
      }

      totalPhotoFiles += files.length;

      for (const file of files) {
        if (
          ![
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif",
          ].includes(file.type) ||
          file.size > 10 * 1024 * 1024
        ) {
          return NextResponse.json(
            {
              success: false,
              message:
                "Las fotografías deben ser imágenes de máximo 10 MB.",
            },
            { status: 400 }
          );
        }
      }

      if (files.length > 0 && item.type !== "addon") {
        return NextResponse.json(
          {
            success: false,
            message:
              "Las fotografías deben estar asociadas a un adicional.",
          },
          { status: 400 }
        );
      }

      if (item.type === "addon") {
        const addon = addonMap.get(item.code)!;

        if (files.length > 0 && !addon.allows_file) {
          return NextResponse.json(
            {
              success: false,
              message: `${addon.name} no permite adjuntar archivos.`,
            },
            { status: 400 }
          );
        }

        if (
          addon.requires_file &&
          files.length !== item.quantity
        ) {
          return NextResponse.json(
            {
              success: false,
              message: `Debes adjuntar ${item.quantity} fotografía(s) para ${addon.name}.`,
            },
            { status: 400 }
          );
        }

        if (files.length > item.quantity) {
          return NextResponse.json(
            {
              success: false,
              message: `Adjuntaste demasiados archivos para ${addon.name}.`,
            },
            { status: 400 }
          );
        }
      }
    }

    if (totalPhotoFiles > 15) {
      return NextResponse.json(
        {
          success: false,
          message: "El pedido supera el límite de 15 fotografías.",
        },
        { status: 400 }
      );
    }

    // COMPROBANTE DE PAGO OBLIGATORIO
    const proofFiles = form
      .getAll("paymentProof")
      .filter(validFile);

    if (proofFiles.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Debes adjuntar el comprobante de pago para registrar tu pedido.",
        },
        { status: 400 }
      );
    }

    if (proofFiles.length > 1) {
      return NextResponse.json(
        {
          success: false,
          message: "Solo puedes adjuntar un comprobante.",
        },
        { status: 400 }
      );
    }

    const paymentProof = proofFiles[0];

    if (!paymentProof) {
      return NextResponse.json(
        {
          success: false,
          message: "No se recibió un comprobante de pago válido.",
        },
        { status: 400 }
      );
    }

    // VALIDAR FORMATO Y TAMAÑO DEL COMPROBANTE
    if (
      ![
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/gif",
        "application/pdf",
      ].includes(paymentProof.type) ||
      paymentProof.size > 10 * 1024 * 1024
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "El comprobante debe ser una imagen o PDF de máximo 10 MB.",
        },
        { status: 400 }
      );
    }

    // CONSULTAR TARIFA DEL DOMICILIO
    let deliveryFee = 0;

    if (deliveryMethod === "delivery") {
      const {
        data: deliveryRate,
        error: deliveryRateError,
      } = await supabase
        .from("store_delivery_rates")
        .select("delivery_fee, requires_quote")
        .eq("neighborhood", deliveryNeighborhood)
        .eq("is_active", true)
        .maybeSingle();

      if (deliveryRateError) {
        throw deliveryRateError;
      }

      if (
        !deliveryRate ||
        deliveryRate.requires_quote
      ) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Todavía no tenemos una tarifa disponible para ese barrio. Contáctanos para cotizar el domicilio.",
          },
          { status: 400 }
        );
      }

      deliveryFee = Number(deliveryRate.delivery_fee);

      if (
        !Number.isFinite(deliveryFee) ||
        deliveryFee < 0 ||
        deliveryFee > 100000
      ) {
        throw new Error(
          "La tarifa del domicilio no es válida."
        );
      }
    }

    // CALCULAR TOTALES
    const totalAmount = subtotal + deliveryFee;

    // ANTICIPO: 50 % DE PRODUCTOS Y ADICIONALES
    const depositAmount = Math.round(subtotal * 0.5);

    // EL DOMICILIO QUEDA INCLUIDO EN EL RESTANTE
    const balanceAmount = totalAmount - depositAmount;

    // CREAR PEDIDO
    const { data: order, error: orderError } = await supabase
      .from("store_orders")
      .insert({
        customer_name: customerName,
        customer_phone: customerPhone,
        delivery_method: deliveryMethod,
        delivery_address:
          deliveryMethod === "delivery"
            ? deliveryAddress
            : null,
        delivery_neighborhood:
          deliveryMethod === "delivery"
            ? deliveryNeighborhood
            : null,
        requested_delivery_date:
          requestedDeliveryDate || null,
        customer_notes: customerNotes || null,
        subtotal,
        delivery_fee: deliveryFee,
        total_amount: totalAmount,
        deposit_amount: depositAmount,
        balance_amount: balanceAmount,
        status: "received",
        payment_status: "proof_received",
      })
      .select("id,order_number")
      .single();

    if (orderError || !order) {
      throw (
        orderError ??
        new Error("No se pudo crear el pedido.")
      );
    }

    createdOrderId = order.id;

    // GUARDAR ARTÍCULOS DEL PEDIDO
    const rowsToInsert = preparedItems.map((item) => ({
      order_id: order.id,
      item_type: item.item_type,
      item_code: item.item_code,
      item_name: item.item_name,
      unit_price: item.unit_price,
      quantity: item.quantity,
      line_total: item.line_total,
      custom_text: item.custom_text,
      metadata: item.metadata,
    }));

    const {
      data: savedItems,
      error: itemsError,
    } = await supabase
      .from("store_order_items")
      .insert(rowsToInsert)
      .select("id,item_type,item_code,metadata");

    if (itemsError || !savedItems) {
      throw (
        itemsError ??
        new Error("No se pudieron guardar los artículos.")
      );
    }

    // RELACIONAR ARCHIVOS CON SUS ARTÍCULOS
    const itemIdMap = new Map<string, string>();

    for (const saved of savedItems) {
      const metadata = saved.metadata as
        | Record<string, unknown>
        | null;

      const lineId =
        typeof metadata?.client_line_id === "string"
          ? metadata.client_line_id
          : "";

      if (lineId) {
        itemIdMap.set(lineId, saved.id);
      }
    }

    const fileRows = [];

    // SUBIR FOTOGRAFÍAS DE LOS ADICIONALES
    for (const [index, files] of filesByItemIndex.entries()) {
      const item = items[index];

      const itemId = itemIdMap.get(item.lineId);

      if (!itemId) {
        throw new Error(
          "No se encontró el artículo asociado a una fotografía."
        );
      }

      for (const file of files) {
        const path =
          `orders/${order.id}/items/${item.code}/` +
          `${randomUUID()}-${safeFileName(file.name)}`;

        const { error: uploadError } = await supabase.storage
          .from("order-uploads")
          .upload(path, file, {
            contentType: file.type,
            upsert: false,
          });

        if (uploadError) {
          throw uploadError;
        }

        uploadedPaths.push(path);

        fileRows.push({
          order_id: order.id,
          order_item_id: itemId,
          file_type: "addon_photo",
          storage_path: path,
          original_name: file.name,
          content_type: file.type,
          size_bytes: file.size,
        });
      }
    }

    // SUBIR COMPROBANTE DE PAGO
    const proofPath =
      `orders/${order.id}/payment/` +
      `${randomUUID()}-${safeFileName(paymentProof.name)}`;

    const { error: proofUploadError } = await supabase.storage
      .from("order-uploads")
      .upload(proofPath, paymentProof, {
        contentType: paymentProof.type,
        upsert: false,
      });

    if (proofUploadError) {
      throw proofUploadError;
    }

    uploadedPaths.push(proofPath);

    fileRows.push({
      order_id: order.id,
      order_item_id: null,
      file_type: "payment_proof",
      storage_path: proofPath,
      original_name: paymentProof.name,
      content_type: paymentProof.type,
      size_bytes: paymentProof.size,
    });

    // GUARDAR REGISTROS DE ARCHIVOS
    if (fileRows.length > 0) {
      const { error: filesError } = await supabase
        .from("store_order_files")
        .insert(fileRows);

      if (filesError) {
        throw filesError;
      }
    }

    // REGISTRAR CREACIÓN EN EL HISTORIAL
    await logAdminActivity({
      actorUserId: null,
      orderId: order.id,
      orderNumber: order.order_number,
      action: "created",
      details: {
        description: "Pedido creado desde la tienda en línea.",
      },
    });

    // PREPARAR TODOS LOS DETALLES PARA TELEGRAM
    const telegramItems = preparedItems.map((item) => {
      const originalIndex = items.findIndex(
        (requestedItem) => requestedItem.lineId === item.lineId
      );

      const originalItem =
        originalIndex >= 0
          ? items[originalIndex]
          : undefined;

      const parentProduct = originalItem?.parentLineId
        ? preparedItems.find(
            (candidate) =>
              candidate.lineId === originalItem.parentLineId &&
              candidate.item_type === "product"
          )
        : undefined;

      const requestedColors =
        typeof item.metadata.requested_colors === "string"
          ? item.metadata.requested_colors
          : null;

      const customizationMode:
        | "as_shown"
        | "custom"
        | null =
        item.item_type === "product"
          ? item.metadata.customization_mode === "custom"
            ? "custom"
            : "as_shown"
          : null;

      return {
        name: item.item_name,
        quantity: item.quantity,
        lineTotal: item.line_total,
        type: item.item_type,
        code: item.item_code,
        customText: item.custom_text,
        customizationMode,
        requestedColors,
        parentProductName: parentProduct?.item_name ?? null,
        files:
          originalIndex >= 0
            ? filesByItemIndex.get(originalIndex) ?? []
            : [],
      };
    });

    // ENVIAR NOTIFICACIÓN, DETALLES Y ARCHIVOS A TELEGRAM
    const telegramSent = await sendTelegramOrderNotification({
      orderNumber: order.order_number,
      customerName,
      customerPhone,
      deliveryMethod,
      deliveryNeighborhood:
        deliveryMethod === "delivery"
          ? deliveryNeighborhood
          : null,
      deliveryAddress:
        deliveryMethod === "delivery"
          ? deliveryAddress
          : null,
      requestedDeliveryDate: requestedDeliveryDate || null,
      subtotal,
      deliveryFee,
      totalAmount,
      depositAmount,
      balanceAmount,
      items: telegramItems,
      paymentProof,
    });

    if (!telegramSent) {
      console.warn(
        `El pedido #${order.order_number} se guardó, pero hubo problemas enviando toda la información a Telegram.`
      );
    }

    // CONFIRMAR PEDIDO
    return NextResponse.json(
      {
        success: true,
        message: "Pedido recibido correctamente.",
        orderNumber: order.order_number,
        subtotal,
        deliveryFee,
        totalAmount,
        depositAmount,
        balanceAmount,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error al registrar el pedido:", error);

    // SI FALLA, ELIMINAR ARCHIVOS SUBIDOS
    if (supabase && uploadedPaths.length > 0) {
      await supabase.storage
        .from("order-uploads")
        .remove(uploadedPaths);
    }

    // ELIMINAR PEDIDO INCOMPLETO
    if (supabase && createdOrderId) {
      await supabase
        .from("store_orders")
        .delete()
        .eq("id", createdOrderId);
    }

    return NextResponse.json(
      {
        success: false,
        message:
          "No se pudo registrar el pedido. Revisa los datos e inténtalo nuevamente.",
      },
      { status: 500 }
    );
  }
}
