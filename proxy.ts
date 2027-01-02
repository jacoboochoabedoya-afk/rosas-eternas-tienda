import { updateSession } from "./lib/supabase/proxy";
import { NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  // La tienda pública no debe depender de Supabase para cargar.
  // La sesión se actualiza únicamente dentro del panel administrativo.
  matcher: ["/admin/:path*"],
};
