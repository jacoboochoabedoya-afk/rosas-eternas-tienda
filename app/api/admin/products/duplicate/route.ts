
import { createClient } from "@/lib/supabase/server";

type ProductMediaRow = {
  storage_path: string;
  media_type: string;
  description: string | null;
  sort_order: number | null;
};

export async function POST(request: Request) {
  const supabase = await createClient();

  let newProductCode: string | null = null;
  let productCreated = false;
  const copiedPaths: string[] = [];

  async function rollback() {
    if (productCreated && newProductCode) {
      await supabase
        .from("product_media")
        .delete()
        .eq("product_code", newProductCode);

      await supabase
        .from("product_category_assignments")
        .delete()
        .eq("product_code", newProductCode);

      await supabase
        .from("store_products")
        .delete()
        .eq("product_code", newProductCode);
    }

    if (copiedPaths.length > 0) {
      await supabase.storage
        .from("product-media")
        .remove(copiedPaths);
    }
  }

  try {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return Response.json(
        { error: "Debes iniciar sesión para realizar esta acción." },
        { status: 401 }
      );
    }

    const { data: admin, error: adminError } = await supabase
      .from("store_admins")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (adminError) throw adminError;

    if (!admin) {
      return Response.json(
        { error: "No tienes permisos para duplicar productos." },
        { status: 403 }
      );
    }

    const body = await request.json();

    const productCode =
      typeof body.productCode === "string"
        ? body.productCode.trim()
        : "";

    if (!productCode) {
      return Response.json(
        { error: "No se recibió el código del producto." },
        { status: 400 }
      );
    }

    const { data: original, error: productError } = await supabase
      .from("store_products")
      .select(
        "product_code, name, price, category, description, image_url, is_available, sort_order"
      )
      .eq("product_code", productCode)
      .maybeSingle();

    if (productError) throw productError;

    if (!original) {
      return Response.json(
        { error: "No encontramos el producto que quieres duplicar." },
        { status: 404 }
      );
    }

    const [
      mediaResult,
      assignmentsResult,
      productsResult,
      lastProductResult,
    ] = await Promise.all([
      supabase
        .from("product_media")
        .select("storage_path, media_type, description, sort_order")
        .eq("product_code", productCode)
        .is("variant_id", null)
        .order("sort_order", { ascending: true }),

      supabase
        .from("product_category_assignments")
        .select("category_id, sort_order")
        .eq("product_code", productCode),

      supabase
        .from("store_products")
        .select("product_code"),

      supabase
        .from("store_products")
        .select("sort_order")
        .order("sort_order", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (mediaResult.error) throw mediaResult.error;
    if (assignmentsResult.error) throw assignmentsResult.error;
    if (productsResult.error) throw productsResult.error;
    if (lastProductResult.error) throw lastProductResult.error;

    const originalMedia =
      (mediaResult.data ?? []) as ProductMediaRow[];

    const originalAssignments = assignmentsResult.data ?? [];

    const existingCodes = new Set(
      (productsResult.data ?? []).map((item) => item.product_code)
    );

    const rosNumbers = Array.from(existingCodes)
      .map((code) => /^ROS(\d+)$/.exec(code))
      .filter((match): match is RegExpExecArray => match !== null)
      .map((match) => Number(match[1]));

    let nextNumber = Math.max(0, ...rosNumbers) + 1;

    newProductCode = `ROS${String(nextNumber).padStart(3, "0")}`;

    while (existingCodes.has(newProductCode)) {
      nextNumber++;
      newProductCode = `ROS${String(nextNumber).padStart(3, "0")}`;
    }

    const nextSortOrder =
      Number(lastProductResult.data?.sort_order ?? 0) + 1;

    const cleanOriginalName =
      original.name.replace(/\s*\(copia\)$/i, "").trim() || original.name;
    const copyName = `${cleanOriginalName} (copia)`;

    const { error: insertProductError } = await supabase
      .from("store_products")
      .insert({
        product_code: newProductCode,
        name: copyName,
        price: original.price,
        category: original.category,
        description: original.description,
        image_url: original.image_url,
        is_available: original.is_available,
        sort_order: nextSortOrder,
      });

    if (insertProductError) throw insertProductError;

    productCreated = true;

    const clonedMedia: {
      product_code: string;
      storage_path: string;
      media_type: string;
      description: string | null;
      sort_order: number | null;
      variant_id: null;
    }[] = [];

    for (const item of originalMedia) {
      const fileName =
        item.storage_path.split("/").pop() || "archivo";

      const uniqueName =
        `${Date.now().toString(36)}-${Math.random()
          .toString(36)
          .slice(2, 10)}`;

      const destinationPath =
        `${newProductCode}/${uniqueName}-${fileName}`;

      const { error: copyError } = await supabase.storage
        .from("product-media")
        .copy(item.storage_path, destinationPath);

      if (copyError) throw copyError;

      copiedPaths.push(destinationPath);

      clonedMedia.push({
        product_code: newProductCode,
        storage_path: destinationPath,
        media_type: item.media_type,
        description: item.description,
        sort_order: item.sort_order,
        variant_id: null,
      });
    }

    if (clonedMedia.length > 0) {
      const { error: insertMediaError } = await supabase
        .from("product_media")
        .insert(clonedMedia);

      if (insertMediaError) throw insertMediaError;
    }

    if (originalAssignments.length > 0) {
      const copiedAssignments = originalAssignments.map((item) => ({
        product_code: newProductCode!,
        category_id: item.category_id,
        sort_order: item.sort_order,
      }));

      const { error: assignmentError } = await supabase
        .from("product_category_assignments")
        .insert(copiedAssignments);

      if (assignmentError) throw assignmentError;
    }

    const cover = clonedMedia.find(
      (item) => item.media_type === "image"
    );

    if (cover) {
      const newImageUrl = supabase.storage
        .from("product-media")
        .getPublicUrl(cover.storage_path)
        .data.publicUrl;

      const { error: imageUpdateError } = await supabase
        .from("store_products")
        .update({ image_url: newImageUrl })
        .eq("product_code", newProductCode);

      if (imageUpdateError) throw imageUpdateError;
    }

    return Response.json({
      success: true,
      product_code: newProductCode,
      name: copyName,
      original_code: original.product_code,
      original_name: original.name,
    });
  } catch (error) {
    await rollback();

    console.error("Error duplicando producto:", error);

    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Ocurrió un error al duplicar el producto.",
      },
      { status: 500 }
    );
  }
}
