
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

function normalizePhone(value: string) {
  const digits = value.replace(/\D/g, "");

  // Permite escribir el celular con o sin indicativo de Colombia.
  if (digits.length === 12 && digits.startsWith("57")) {
    return digits.slice(2);
  }

  return digits;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);

    const orderNumberText =
      typeof body?.orderNumber === "string" ||
      typeof body?.orderNumber === "number"
        ? String(body.orderNumber).trim().replace(/^#/, "")
        : "";

    const customerPhone =
      typeof body?.customerPhone === "string"
        ? body.customerPhone.trim()
        : "";

    const phoneDigits = normalizePhone(customerPhone);

    if (
      !/^\d{1,12}$/.test(orderNumberText) ||
      !Number.isSafeInteger(Number(orderNumberText)) ||
      Number(orderNumberText) < 1
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Escribe un número de pedido válido.",
        },
        { status: 400 }
      );
    }

    if (phoneDigits.length < 7 || phoneDigits.length > 15) {
      return NextResponse.json(
        {
          success: false,
          message: "Revisa el número de celular.",
        },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    const { data: order, error } = await supabase
      .from("store_orders")
      .select("order_number, customer_phone, status, payment_status")
      .eq("order_number", Number(orderNumberText))
      .is("deleted_at", null)
      .maybeSingle();

    if (error) {
      throw error;
    }

    // No revelar información si el pedido o el celular no coinciden.
    if (
      !order ||
      normalizePhone(String(order.customer_phone ?? "")) !== phoneDigits
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            "No encontramos un pedido con esos datos. Revisa el número y el celular registrado.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        order: {
          orderNumber: Number(order.order_number),
          status: order.status,
          paymentStatus: order.payment_status,
        },
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Error al consultar el pedido:", error);

    return NextResponse.json(
      {
        success: false,
        message: "No se pudo consultar el pedido. Inténtalo nuevamente.",
      },
      { status: 500 }
    );
  }
}
