# Estado de migración a Cloudflare

Actualizado: 2027-01-02

## Hecho
- Base D1 `rosas-eternas-db` creada.
- Esquema SQL inicial aplicado.
- 34 productos del catálogo público importados a `store_products`.
- 12 adicionales importados a `store_addons`.
- Conteo comprobado en D1: 34 productos, 12 adicionales, 0 pedidos.
- Worker `rosas-eternas-api` desplegado y con binding D1 `DB`.
- Ruta pública de catálogo: `GET /api/catalog`; ruta de salud: `GET /health`.
- Portal administrativo independiente desplegado en `/admin` y `/admin/login`.
- Sesiones de administrador firmadas, cookie HttpOnly/Secure/SameSite=Strict y validación de origen.
- CRUD de productos y adicionales en D1; categorías y tarifas de domicilio también se pueden crear, editar y ocultar.
- Portal permite cambiar la contraseña de administrador; la acción de ocultar conserva los registros en vez de borrarlos.
- Cuenta inicial de administrador creada en D1; la contraseña no se guarda en texto plano.
- Portal independiente disponible en `https://rosas-eternas-api.jacobooabedoya.workers.dev/admin`.
- Tienda pública inicial disponible en la raíz del Worker: catálogo desde D1, filtros por categoría, carrito, adicionales y resumen copiable para enviar por Instagram.
- API pública de catálogo con CORS de solo lectura; la rama `cloudflare-migration` ya prepara el frontend para consultar el catálogo D1 en vez de depender de los arrays locales.
- Logs y trazas del Worker habilitados.
- `workers.dev` habilitado para el Worker.
- Migraciones SQL guardadas en `migrations/`.

## Pendiente antes de sustituir el sitio actual
- Verificar desde un navegador real el inicio de sesión y operaciones del portal; la herramienta de navegación no pudo abrir el dominio workers.dev.
- Desplegar el frontend Next.js actualizado (aún aislado en la rama `cloudflare-migration`) después de compilarlo y probarlo; la tienda pública inicial del Worker es una versión de transición sin fotografías.
- Probar desde un navegador real el inicio de sesión, cambio de contraseña y operaciones CRUD del portal.
- Definir almacenamiento persistente para fotos/videos de productos y archivos de pedidos. R2 no está habilitado; no usar D1 como sustituto improvisado para archivos grandes.
- Migrar flujo de pedidos, comprobantes, adjuntos y notificaciones.
- Migrar consulta de estado, papelera e historial.
- Ejecutar build y pruebas integrales del proyecto.
- Desplegar la aplicación completa en Cloudflare y verificarla antes de cambiar el dominio.

## Seguridad de la migración
- Los cambios están aislados en `cloudflare-migration`.
- La rama principal y el despliegue actual no se han reemplazado.
- No se ha borrado ni modificado Supabase.
- No se han importado fotos ni videos; los archivos originales deben recuperarse o volver a cargarse.
- No habilitar operaciones de escritura públicas sin autenticación y validación de precios en servidor.
