import { createClient } from "@/lib/supabase/server";

export async function DELETE(request: Request) {
  const supabase = await createClient();

  try {
    // VERIFICAR SESIÓN
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return Response.json(
        { error: "Debes iniciar sesión." },
        { status: 401 }
      );
    }

    // VERIFICAR ADMINISTRADOR
    const { data: admin, error: adminError } = await supabase
      .from("store_admins")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (adminError) throw adminError;

    if (!admin) {
      return Response.json(
        { error: "No tienes permisos para eliminar productos." },
        { status: 403 }
      );
    }

    // VALIDAR CÓDIGO
    let body: { productCode?: unknown };

    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: "La solicitud no contiene datos válidos." },
        { status: 400 }
      );
    }

    const productCode =
      typeof body.productCode === "string"
        ? body.productCode.trim()
        : "";

    if (!productCode || productCode.length > 100) {
      return Response.json(
        { error: "Código de producto inválido." },
        { status: 400 }
      );
    }

    // CONSULTAR ARCHIVOS ASOCIADOS
    const { data: mediaRows, error: mediaError } = await supabase
      .from("product_media")
      .select("storage_path")
      .eq("product_code", productCode);

    if (mediaError) throw mediaError;

    const storagePaths = [
      ...new Set(
        (mediaRows ?? [])
          .map((item) => item.storage_path)
          .filter(
            (path): path is string =>
              typeof path === "string" && path.length > 0
          )
      ),
    ];

    // ELIMINAR EL PRODUCTO MEDIANTE LA FUNCIÓN SEGURA DE SUPABASE
    const { error: deleteError } = await supabase.rpc(
      "admin_delete_store_product",
      {
        p_product_code: productCode,
      }
    );

    if (deleteError) {
      return Response.json(
        { error: deleteError.message },
        { status: 500 }
      );
    }

    // ELIMINAR FOTOGRAFÍAS Y VIDEOS DEL ALMACENAMIENTO
    let warning: string | null = null;

    for (let index = 0; index < storagePaths.length; index += 100) {
      const paths = storagePaths.slice(index, index + 100);

      const { error: storageError } = await supabase.storage
        .from("product-media")
        .remove(paths);

      if (storageError) {
        warning =
          "El producto se eliminó, pero algunos archivos quedaron en el almacenamiento: " +
          storageError.message;
        break;
      }
    }

    return Response.json({
      success: true,
      productCode,
      warning,
    });
  } catch (error) {
    console.error("Error eliminando presentación:", error);

    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Ocurrió un error al eliminar la presentación.",
      },
      { status: 500 }
    );
  }
}
