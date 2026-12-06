import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAdminActivity } from "@/lib/admin-activity";

type RouteContext = {
  params: Promise<{ id: string }>;
};

async function authorizeAdmin() {
  const authClient = await createClient();

  const {
    data: { user },
  } = await authClient.auth.getUser();

  if (!user) {
    return {
      authorized: false as const,
      response: NextResponse.json(
        { success: false, message: "Debes iniciar sesión." },
        { status: 401 }
      ),
    };
  }

  const { data: admin, error } = await authClient
    .from("store_admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) throw error;

  if (!admin) {
    return {
      authorized: false as const,
      response: NextResponse.json(
        {
          success: false,
          message: "No tienes permiso para administrar pedidos.",
        },
        { status: 403 }
      ),
    };
  }

  return {
    authorized: true as const,
    user,
  };
}

function validUUID(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

// ENVIAR PEDIDO A LA PAPELERA
export async function DELETE(
  _request: Request,
  { params }: RouteContext
) {
  try {
    const authorization = await authorizeAdmin();

    if (!authorization.authorized) {
      return authorization.response;
    }

    const { id } = await params;

    if (!validUUID(id)) {
      return NextResponse.json(
        { success: false, message: "Identificador no válido." },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    const { data: order, error: findError } = await supabase
      .from("store_orders")
      .select("id,order_number,deleted_at")
      .eq("id", id)
      .maybeSingle();

    if (findError) throw findError;

    if (!order) {
      return NextResponse.json(
        { success: false, message: "El pedido no existe." },
        { status: 404 }
      );
    }

    if (order.deleted_at) {
      return NextResponse.json(
        { success: false, message: "El pedido ya está en la papelera." },
        { status: 409 }
      );
    }

    const { data: updatedOrder, error: updateError } = await supabase
      .from("store_orders")
      .update({
        deleted_at: new Date().toISOString(),
        deleted_by: authorization.user.id,
      })
      .eq("id", id)
      .is("deleted_at", null)
      .select("id")
      .maybeSingle();

    if (updateError) throw updateError;

    if (!updatedOrder) {
      return NextResponse.json(
        {
          success: false,
          message: "No se pudo enviar el pedido a la papelera.",
        },
        { status: 409 }
      );
    }

    // REGISTRAR ACTIVIDAD
    await logAdminActivity({
      actorUserId: authorization.user.id,
      orderId: order.id,
      orderNumber: order.order_number,
      action: "moved_to_trash",
      details: {
        description: "Pedido enviado a la papelera.",
      },
    });

    revalidatePath("/admin/orders");
    revalidatePath("/admin/orders/trash");
    revalidatePath("/admin");

    return NextResponse.json({
      success: true,
      message: `El pedido #${order.order_number} se envió a la papelera.`,
    });
  } catch (error) {
    console.error("Error enviando pedido a papelera:", error);

    return NextResponse.json(
      {
        success: false,
        message: "No se pudo enviar el pedido a la papelera.",
      },
      { status: 500 }
    );
  }
}

// RESTAURAR PEDIDO
export async function PATCH(
  _request: Request,
  { params }: RouteContext
) {
  try {
    const authorization = await authorizeAdmin();

    if (!authorization.authorized) {
      return authorization.response;
    }

    const { id } = await params;

    if (!validUUID(id)) {
      return NextResponse.json(
        { success: false, message: "Identificador no válido." },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    const { data: order, error: findError } = await supabase
      .from("store_orders")
      .select("id,order_number,deleted_at")
      .eq("id", id)
      .maybeSingle();

    if (findError) throw findError;

    if (!order) {
      return NextResponse.json(
        { success: false, message: "El pedido no existe." },
        { status: 404 }
      );
    }

    if (!order.deleted_at) {
      return NextResponse.json(
        { success: false, message: "El pedido no está en la papelera." },
        { status: 409 }
      );
    }

    const { data: restoredOrder, error: updateError } = await supabase
      .from("store_orders")
      .update({
        deleted_at: null,
        deleted_by: null,
      })
      .eq("id", id)
      .not("deleted_at", "is", null)
      .select("id")
      .maybeSingle();

    if (updateError) throw updateError;

    if (!restoredOrder) {
      return NextResponse.json(
        { success: false, message: "No se pudo restaurar el pedido." },
        { status: 409 }
      );
    }

    // REGISTRAR ACTIVIDAD
    await logAdminActivity({
      actorUserId: authorization.user.id,
      orderId: order.id,
      orderNumber: order.order_number,
      action: "restored",
      details: {
        description: "Pedido restaurado desde la papelera.",
      },
    });

    revalidatePath("/admin/orders");
    revalidatePath("/admin/orders/trash");
    revalidatePath("/admin");

    return NextResponse.json({
      success: true,
      message: `El pedido #${order.order_number} fue restaurado.`,
    });
  } catch (error) {
    console.error("Error restaurando pedido:", error);

    return NextResponse.json(
      {
        success: false,
        message: "No se pudo restaurar el pedido.",
      },
      { status: 500 }
    );
  }
}