import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAdminActivity } from "@/lib/admin-activity";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(
  _request: Request,
  { params }: RouteContext
) {
  try {
    // VERIFICAR SESIÓN
    const authClient = await createClient();

    const {
      data: { user },
    } = await authClient.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Debes iniciar sesión." },
        { status: 401 }
      );
    }

    // VERIFICAR ADMINISTRADOR
    const { data: admin, error: adminError } = await authClient
      .from("store_admins")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (adminError) throw adminError;

    if (!admin) {
      return NextResponse.json(
        { success: false, message: "No tienes permisos." },
        { status: 403 }
      );
    }

    const { id } = await params;

    const validUUID =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!validUUID.test(id)) {
      return NextResponse.json(
        { success: false, message: "Identificador no válido." },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    // VERIFICAR QUE EL PEDIDO ESTÉ EN LA PAPELERA
    const { data: order, error: orderError } = await supabase
      .from("store_orders")
      .select("id,order_number,deleted_at")
      .eq("id", id)
      .maybeSingle();

    if (orderError) throw orderError;

    if (!order) {
      return NextResponse.json(
        { success: false, message: "El pedido no existe." },
        { status: 404 }
      );
    }

    if (!order.deleted_at) {
      return NextResponse.json(
        {
          success: false,
          message: "Primero debes enviar el pedido a la papelera.",
        },
        { status: 409 }
      );
    }

    // CONSULTAR ARCHIVOS
    const { data: files, error: filesError } = await supabase
      .from("store_order_files")
      .select("storage_path")
      .eq("order_id", id);

    if (filesError) throw filesError;

    const paths = [
      ...new Set(
        (files ?? [])
          .map((file) => file.storage_path)
          .filter((path): path is string => Boolean(path))
      ),
    ];

    // ELIMINAR ARCHIVOS DEL ALMACENAMIENTO
    if (paths.length > 0) {
      const { error: storageError } = await supabase.storage
        .from("order-uploads")
        .remove(paths);

      if (storageError) throw storageError;
    }

    // ELIMINAR REGISTROS DE ARCHIVOS
    const { error: deleteFilesError } = await supabase
      .from("store_order_files")
      .delete()
      .eq("order_id", id);

    if (deleteFilesError) throw deleteFilesError;

    // ELIMINAR PRODUCTOS Y ADICIONALES
    const { error: deleteItemsError } = await supabase
      .from("store_order_items")
      .delete()
      .eq("order_id", id);

    if (deleteItemsError) throw deleteItemsError;

    // ELIMINAR PEDIDO DEFINITIVAMENTE
    const { data: deletedOrder, error: deleteOrderError } =
      await supabase
        .from("store_orders")
        .delete()
        .eq("id", id)
        .not("deleted_at", "is", null)
        .select("id")
        .maybeSingle();

    if (deleteOrderError) throw deleteOrderError;

    if (!deletedOrder) {
      throw new Error("No se pudo completar la eliminación.");
    }

    // REGISTRAR ELIMINACIÓN EN EL HISTORIAL
    await logAdminActivity({
      actorUserId: user.id,
      orderId: order.id,
      orderNumber: order.order_number,
      action: "permanently_deleted",
      details: {
        description: "Pedido eliminado definitivamente de la papelera.",
      },
    });

    revalidatePath("/admin/orders");
    revalidatePath("/admin/orders/trash");
    revalidatePath("/admin/activity");
    revalidatePath("/admin");

    return NextResponse.json({
      success: true,
      message: `El pedido #${order.order_number} fue eliminado definitivamente.`,
    });

  } catch (error) {
    console.error("Error eliminando definitivamente:", error);

    return NextResponse.json(
      {
        success: false,
        message: "No se pudo eliminar definitivamente el pedido.",
      },
      { status: 500 }
    );
  }
}