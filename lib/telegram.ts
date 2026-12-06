
type TelegramOrderItem = {
  name: string;
  quantity: number;
  lineTotal: number;
  type: "product" | "addon";
  code: string;
  customText: string | null;
  customizationMode: "as_shown" | "custom" | null;
  requestedColors: string | null;
  parentProductName: string | null;
  files: File[];
};

type TelegramOrder = {
  orderNumber: number;
  customerName: string;
  customerPhone: string;
  deliveryMethod: string;
  deliveryNeighborhood: string | null;
  deliveryAddress: string | null;
  requestedDeliveryDate: string | null;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  depositAmount: number;
  balanceAmount: number;
  paymentProof: File;
  items: TelegramOrderItem[];
};

type TelegramApiResult = {
  ok: boolean;
  description?: string;
};

function formatCOP(value: number) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(value);
}

// ENVIAR MENSAJES
async function sendTelegramMessage(
  token: string,
  chatId: string,
  message: string
): Promise<boolean> {
  try {
    const response = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          chat_id: chatId,
          text: message.slice(0, 4000),
        }),
        cache: "no-store",
      }
    );

    const result = (await response
      .json()
      .catch(() => null)) as TelegramApiResult | null;

    if (!response.ok || !result?.ok) {
      console.error("Error enviando mensaje a Telegram:", result);
      return false;
    }

    return true;
  } catch (error) {
    console.error("Error de conexión con Telegram:", error);
    return false;
  }
}

// ENVIAR FOTOGRAFÍAS Y DOCUMENTOS
async function sendTelegramFile(
  token: string,
  chatId: string,
  file: File,
  caption: string
): Promise<boolean> {
  try {
    if (!file || file.size === 0 || file.size > 10 * 1024 * 1024) {
      console.error("Archivo vacío o superior a 10 MB:", file?.name);
      return false;
    }

    const sendAsPhoto = [
      "image/jpeg",
      "image/png",
    ].includes(file.type);

    const method = sendAsPhoto ? "sendPhoto" : "sendDocument";
    const fieldName = sendAsPhoto ? "photo" : "document";

    async function upload(
      telegramMethod: string,
      telegramField: string
    ): Promise<boolean> {
      const formData = new FormData();

      formData.append("chat_id", chatId);
      formData.append(telegramField, file, file.name || "archivo");
      formData.append("caption", caption.slice(0, 1000));

      const response = await fetch(
        `https://api.telegram.org/bot${token}/${telegramMethod}`,
        {
          method: "POST",
          body: formData,
          cache: "no-store",
        }
      );

      const result = (await response
        .json()
        .catch(() => null)) as TelegramApiResult | null;

      if (!response.ok || !result?.ok) {
        console.error(
          `Error enviando archivo (${telegramMethod}):`,
          result?.description ?? response.statusText
        );
        return false;
      }

      return true;
    }

    const sent = await upload(method, fieldName);

    // Si falla como fotografía, intentar como documento.
    if (!sent && sendAsPhoto) {
      return await upload("sendDocument", "document");
    }

    return sent;
  } catch (error) {
    console.error("Error enviando archivo a Telegram:", error);
    return false;
  }
}

// CONSTRUIR LA ORDEN DE PRODUCCIÓN
function buildOrderMessage(order: TelegramOrder): string {
  const lines: string[] = [
    "🌹 NUEVO PEDIDO - ROSAS ETERNAS",
    "",
    `PEDIDO: #${order.orderNumber}`,
    `CLIENTE: ${order.customerName}`,
    `TELÉFONO: ${order.customerPhone}`,
    "",
    "━━━━━━━━━━━━━━━━",
    "🛠️ ORDEN DE PRODUCCIÓN",
    "━━━━━━━━━━━━━━━━",
    "",
  ];

  order.items.forEach((item, index) => {
    lines.push(`${index + 1}. ${item.type === "product" ? "🌹 PRODUCTO" : "➕ ADICIONAL"}`);
    lines.push(`${item.quantity} x ${item.name}`);
    lines.push(`Código: ${item.code}`);
    lines.push(`Valor: ${formatCOP(item.lineTotal)}`);

    if (item.type === "product") {
      if (item.customizationMode === "custom" && item.requestedColors) {
        lines.push(`🎨 COLORES SOLICITADOS: ${item.requestedColors}`);
      } else {
        lines.push("🎨 COLORES: Como aparecen en la fotografía");
      }
    }

    if (item.type === "addon") {
      if (item.parentProductName) {
        lines.push(`Para el producto: ${item.parentProductName}`);
      }

      if (item.customText) {
        lines.push("📝 TEXTO PERSONALIZADO:");
        lines.push(item.customText);
      }

      if (item.files.length > 0) {
        lines.push(`📸 Fotografías adjuntas: ${item.files.length}`);
      }
    }

    lines.push("");
  });

  lines.push(
    "━━━━━━━━━━━━━━━━",
    "🚚 DATOS DE ENTREGA",
    "━━━━━━━━━━━━━━━━",
    "",
    order.deliveryMethod === "delivery"
      ? "Método: Domicilio"
      : "Método: Recoger el pedido"
  );

  if (order.deliveryMethod === "delivery") {
    lines.push(
      `Barrio: ${order.deliveryNeighborhood ?? "No registrado"}`,
      `Dirección: ${order.deliveryAddress ?? "No registrada"}`
    );
  }

  lines.push(
    `Fecha solicitada: ${order.requestedDeliveryDate || "Por coordinar"}`,
    "",
    "━━━━━━━━━━━━━━━━",
    "💰 RESUMEN DE PAGO",
    "━━━━━━━━━━━━━━━━",
    "",
    `Productos y adicionales: ${formatCOP(order.subtotal)}`,
    `Domicilio: ${formatCOP(order.deliveryFee)}`,
    `TOTAL: ${formatCOP(order.totalAmount)}`,
    `Anticipo: ${formatCOP(order.depositAmount)}`,
    `Restante: ${formatCOP(order.balanceAmount)}`,
    "",
    "📎 El comprobante se envía como archivo separado.",
    "⚠️ Verifica el ingreso del dinero antes de marcarlo como pagado."
  );

  return lines.join("\n");
}

// NOTIFICAR AL CHAT PERSONAL Y AL CANAL
export async function sendTelegramOrderNotification(
  order: TelegramOrder
): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const personalChatId = process.env.TELEGRAM_CHAT_ID;
  const channelId = process.env.TELEGRAM_CHANNEL_ID;

  if (!token || !personalChatId) {
    console.error("Faltan las credenciales de Telegram.");
    return false;
  }

  const destinations = [
    personalChatId,
    ...(channelId ? [channelId] : []),
  ].filter((id, index, array) => array.indexOf(id) === index);

  if (!channelId) {
    console.warn("No está configurado TELEGRAM_CHANNEL_ID.");
  }

  const message = buildOrderMessage(order);

  let everythingSent = true;

  // ENVIAR A CADA DESTINO
  for (const destination of destinations) {
    // 1. ENVIAR LA ORDEN COMPLETA
    const messageSent = await sendTelegramMessage(
      token,
      destination,
      message
    );

    if (!messageSent) {
      everythingSent = false;
      continue;
    }

    // 2. ENVIAR EL COMPROBANTE DE PAGO
    const proofSent = await sendTelegramFile(
      token,
      destination,
      order.paymentProof,
      `💳 Comprobante de pago del pedido #${order.orderNumber}`
    );

    if (!proofSent) {
      everythingSent = false;
    }

    // 3. ENVIAR LAS FOTOGRAFÍAS DE CADA ADICIONAL
    for (const item of order.items) {
      if (item.type !== "addon" || item.files.length === 0) {
        continue;
      }

      for (let index = 0; index < item.files.length; index++) {
        const file = item.files[index];

        const caption = [
          `📸 FOTO DE ADICIONAL`,
          `Pedido: #${order.orderNumber}`,
          `Adicional: ${item.name}`,
          `Producto asociado: ${item.parentProductName ?? "No especificado"}`,
          `Fotografía ${index + 1} de ${item.files.length}`,
        ].join("\n");

        const photoSent = await sendTelegramFile(
          token,
          destination,
          file,
          caption
        );

        if (!photoSent) {
          everythingSent = false;
        }
      }
    }
  }

  if (everythingSent) {
    console.log(
      `Pedido #${order.orderNumber}: enviado al chat y al canal de producción.`
    );
  } else {
    console.error(
      `Pedido #${order.orderNumber}: hubo archivos o mensajes que no pudieron enviarse a Telegram.`
    );
  }

  return everythingSent;
}
