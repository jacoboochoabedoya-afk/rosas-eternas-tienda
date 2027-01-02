const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra } });
const html = (body) => new Response(body, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "same-origin", "content-security-policy": "default-src 'self' 'unsafe-inline'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'" } });
const encoder = new TextEncoder();
function hex(bytes) { return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join(""); }
async function sign(value, secret) { const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)))); }
async function validSession(request, env) {
  const cookie = request.headers.get("cookie") || "";
  const item = cookie.split(";").map(x => x.trim()).find(x => x.startsWith("re_admin="));
  if (!item) return false;
  const parts = item.slice(9).split(".");
  if (parts.length !== 2 || !/^\d+$/.test(parts[0]) || Number(parts[0]) < Date.now()) return false;
  try {
    const admin = await env.DB.prepare("SELECT password_hash FROM store_admins ORDER BY created_at LIMIT 1").first();
    if (!admin?.password_hash) return false;
    const expected = await sign(parts[0], admin.password_hash);
    const a = encoder.encode(expected), b = encoder.encode(parts[1]);
    if (a.length !== b.length) return false;
    return a.every((v, i) => v === b[i]);
  } catch { return false; }
}
function sameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return request.method === "GET" || request.method === "HEAD";
  try { return new URL(origin).host === new URL(request.url).host; } catch { return false; }
}
function cleanText(v, max = 180) { return typeof v === "string" ? v.trim().slice(0, max) : ""; }
function validPrice(v) { return Number.isSafeInteger(v) && v >= 0 && v <= 100000000; }
const storePage = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#873852"><title>Rosas Eternas | Manizales</title><style>*{box-sizing:border-box}body{margin:0;background:#fffdfc;color:#49383d;font:15px Arial,sans-serif}header{position:sticky;top:0;background:#fffdf7ed;backdrop-filter:blur(10px);border-bottom:1px solid #f1e5e5;z-index:5;padding:15px 5%;display:flex;justify-content:space-between;align-items:center;gap:12px}.brand{font-weight:bold;letter-spacing:2px;color:#873852}.brand small{display:block;font-size:9px;letter-spacing:4px;color:#b99b83;margin-top:4px}.btn{border:0;border-radius:30px;padding:12px 18px;background:#a96f80;color:#fff;font-weight:bold;cursor:pointer}.btn.alt{background:#f5e7eb;color:#873852}.hero{background:#f8edef;padding:54px 6%;text-align:center}.hero h1{font:300 clamp(32px,5vw,54px) Georgia,serif;color:#674852;margin:0}.hero h1 em{color:#b87589}.hero p{color:#846e73;line-height:1.7}.wrap{max-width:1180px;margin:auto;padding:26px 18px}.note{background:#fff8f8;border:1px solid #ead5d9;border-radius:15px;padding:15px;color:#846e73;margin-bottom:24px}.filters{display:flex;gap:8px;overflow:auto;padding:4px 0 16px}.filters button{white-space:nowrap;border:1px solid #bd8997;background:white;color:#9d6475;border-radius:24px;padding:9px 14px;cursor:pointer}.filters button.active{background:#873852;color:white}.layout{display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:22px}.products{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px}.product{background:white;border:1px solid #f0e3e4;border-radius:15px;padding:16px;display:flex;flex-direction:column}.rose{height:105px;border-radius:12px;background:linear-gradient(135deg,#f8edef,#f4dce2);display:grid;place-items:center;font-size:52px;margin-bottom:12px}.product h3{margin:0;color:#76525d;font-size:16px}.product p{color:#947e83;font-size:13px;line-height:1.5;flex:1}.price{font-weight:bold;color:#9d6475;margin:8px 0 12px}.product button{width:100%}.cart{background:#fff;border:1px solid #ead5d9;border-radius:15px;padding:17px;align-self:start;position:sticky;top:85px}.cart h2{margin:0 0 14px;color:#873852}.cartitem{border-bottom:1px solid #f1e5e5;padding:10px 0;font-size:13px}.cartitem button{border:0;background:none;color:#a12b39;cursor:pointer}.field{width:100%;border:1px solid #ddd;border-radius:8px;padding:11px;margin:5px 0 10px;font:inherit}.total{display:flex;justify-content:space-between;font-size:18px;font-weight:bold;color:#873852;padding:14px 0}.addons{display:grid;gap:8px}.addon{display:flex;justify-content:space-between;gap:8px;align-items:center;border:1px solid #f0e3e4;border-radius:10px;padding:10px;font-size:13px}.addon button{width:auto;padding:8px 12px}.muted{font-size:12px;color:#947e83;line-height:1.5}@media(max-width:850px){.layout{grid-template-columns:1fr}.cart{position:static;order:-1}}@media(max-width:480px){header{padding:12px}.hero{padding:38px 18px}.products{grid-template-columns:repeat(2,minmax(0,1fr))}.product{padding:10px}.rose{height:78px;font-size:40px}.product h3{font-size:14px}.product p{font-size:12px}.btn{padding:10px 12px;font-size:13px}}</style></head><body><header><div class="brand">ROSAS ETERNAS<small>DETALLES QUE PERDURAN</small></div><a href="https://www.instagram.com/la_rosa_eterna_mzl/" target="_blank" rel="noopener" class="btn alt">Instagram</a></header><section class="hero"><h1>Regala momentos que duran <em>para siempre.</em></h1><p>Arreglos artesanales hechos a mano en Manizales, Caldas.<br>Elige tus productos y prepara tu pedido para Instagram.</p><a href="#catalogo" class="btn">Ver catálogo</a></section><main class="wrap"><div class="note"><b>Información:</b> Precios en pesos colombianos. El domicilio se confirma según el barrio. Si necesitas ver fotografías reales o enviar referencias, podrás hacerlo directamente por Instagram al enviar el pedido.</div><h2 id="catalogo" style="color:#805967">Nuestros productos</h2><div id="filters" class="filters"></div><div class="layout"><section><div id="products" class="products">Cargando catálogo...</div><h2 style="color:#805967;margin-top:30px">Adicionales</h2><div id="addons" class="addons"></div></section><aside class="cart"><h2>Tu pedido</h2><div id="cartitems" class="muted">Aún no agregas productos.</div><div class="total"><span>Total</span><span id="total">$0</span></div><form id="order"><label>Tu nombre<input class="field" name="name" required placeholder="Nombre"></label><label>Teléfono<input class="field" name="phone" required placeholder="WhatsApp"></label><label>Barrio<input class="field" name="neighborhood" required placeholder="Barrio en Manizales"></label><label>Dirección (si aplica)<input class="field" name="address" placeholder="Dirección y referencia"></label><label>Fecha deseada<input class="field" name="date" type="date"></label><label>Notas<textarea class="field" name="notes" rows="2" placeholder="Detalles adicionales"></textarea></label><button class="btn" style="width:100%">Preparar pedido por Instagram</button></form><p class="muted">Al continuar, se abrirá Instagram y se copiará el resumen para que lo pegues en el chat. Las fotos y comprobantes se envían allí directamente.</p></aside></div></main><footer style="background:#674852;color:white;text-align:center;padding:30px"><b>ROSAS ETERNAS · MANIZALES</b><p class="muted" style="color:#ead8dc">Hecho a mano con amor.</p></footer><script>
const money=n=>new Intl.NumberFormat("es-CO",{style:"currency",currency:"COP",maximumFractionDigits:0}).format(n);const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));let products=[],addons=[],cart=[],category="Todos";
function drawFilters(){let cats=["Todos",...new Set(products.map(p=>p.category).filter(Boolean))];document.getElementById("filters").innerHTML=cats.map(x=>'<button class="'+(category===x?"active":"")+'" onclick="category='+JSON.stringify(x)+';drawFilters();drawProducts()">'+esc(x)+'</button>').join("")}
function drawProducts(){let list=category==="Todos"?products:products.filter(p=>p.category===category);document.getElementById("products").innerHTML=list.map(p=>'<article class="product"><div class="rose">🌹</div><h3>'+esc(p.name)+'</h3><p>'+esc(p.description||p.category||"Diseño artesanal")+'</p><div class="price">'+money(p.price)+'</div><button class="btn" onclick="addProduct('+JSON.stringify(p.code)+')">Agregar</button></article>').join("")||"No hay productos en esta categoría."}
function drawAddons(){document.getElementById("addons").innerHTML=addons.map(a=>'<div class="addon"><span><b>'+esc(a.name)+'</b><br>'+money(a.price)+'</span><button class="btn alt" onclick="addAddon('+JSON.stringify(a.code)+')">Agregar</button></div>').join("")}
function drawCart(){document.getElementById("cartitems").innerHTML=cart.length?cart.map((x,i)=>'<div class="cartitem"><b>'+esc(x.name)+'</b><br>'+money(x.price)+' × '+x.qty+(x.note?'<br>Personalización: '+esc(x.note):'')+'<br><button onclick="removeItem('+i+')">Quitar</button></div>').join(""):'Aún no agregas productos.';document.getElementById("total").textContent=money(cart.reduce((s,x)=>s+x.price*x.qty,0))}
function addProduct(code){let p=products.find(x=>x.code===code);if(!p)return;let note="";if(p.allowCustomization){note=prompt("¿Quieres algún color o detalle personalizado? Déjalo vacío si lo quieres como en la foto.")||""}cart.push({code:p.code,name:p.name,price:Number(p.price),qty:1,note});drawCart()}
function addAddon(code){let a=addons.find(x=>x.code===code);if(!a)return;let old=cart.find(x=>x.code===a.code&&x.isAddon);if(old)old.qty++;else cart.push({code:a.code,name:a.name,price:Number(a.price),qty:1,note:"",isAddon:true});drawCart()}
function removeItem(i){cart.splice(i,1);drawCart()}
document.getElementById("order").onsubmit=async e=>{e.preventDefault();if(!cart.length){alert("Agrega al menos un producto.");return}let f=new FormData(e.target),total=cart.reduce((s,x)=>s+x.price*x.qty,0);let lines=["Hola, quiero realizar este pedido de Rosas Eternas:","",...cart.map(x=>"- "+x.qty+" x "+x.name+" ("+x.code+") — "+money(x.price*x.qty)+(x.note?" | Personalización: "+x.note:"")),"","Total de productos: "+money(total),"Domicilio: por confirmar según barrio.","","Nombre: "+f.get("name"),"Teléfono: "+f.get("phone"),"Barrio: "+f.get("neighborhood"),"Dirección: "+(f.get("address")||"Por coordinar"),"Fecha deseada: "+(f.get("date")||"Por coordinar"),"Notas: "+(f.get("notes")||"Ninguna"),"","Por favor confirmen disponibilidad, domicilio y forma de pago."];let message=lines.join("\\n");try{await navigator.clipboard.writeText(message);window.open("https://www.instagram.com/la_rosa_eterna_mzl/","_blank","noopener,noreferrer");alert("Resumen copiado. Pégalo en el chat de Instagram y envía allí las fotos o referencias.")}catch{alert("No se pudo copiar automáticamente. Intenta de nuevo o escríbenos por Instagram.");window.open("https://www.instagram.com/la_rosa_eterna_mzl/","_blank","noopener,noreferrer")}};
fetch("/api/catalog").then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>{products=d.products||[];addons=d.addons||[];drawFilters();drawProducts();drawAddons()}).catch(()=>document.getElementById("products").textContent="No se pudo cargar el catálogo. Intenta de nuevo.");
</script></body></html>`;
const loginPage = '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Acceso | Rosas Eternas</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#fff5f8;font:16px Arial;color:#333;padding:20px}.card{background:white;padding:30px;border-radius:18px;max-width:390px;width:100%;box-shadow:0 8px 35px #87385220}h1{color:#873852;margin:0 0 8px}p{color:#666}input,button{width:100%;padding:14px;border-radius:9px;font-size:16px}input{border:1px solid #ddd;margin:10px 0 16px}button{border:0;background:#873852;color:white;font-weight:bold;cursor:pointer}#msg{color:#b42318;font-size:14px}</style><div class="card"><h1>Rosas Eternas</h1><p>Administración de la tienda</p><form id="f"><label>Contraseña de administrador</label><input id="pw" type="password" required autocomplete="current-password"><button>Ingresar</button></form><p id="msg"></p></div><script>document.getElementById("f").onsubmit=async e=>{e.preventDefault();let b=document.querySelector("button"),m=document.getElementById("msg");b.disabled=true;m.textContent="Verificando...";try{let r=await fetch("/api/admin/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password:document.getElementById("pw").value})});let d=await r.json();if(!r.ok)throw Error(d.error||"No fue posible ingresar");location.href="/admin"}catch(x){m.textContent=x.message;b.disabled=false}}</script></html>';
const adminPage = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Admin | Rosas Eternas</title><style>*{box-sizing:border-box}body{margin:0;background:#fff8fa;color:#333;font:15px Arial}header{background:#873852;color:white;padding:18px 22px;display:flex;justify-content:space-between;align-items:center;gap:12px}main{max-width:1100px;margin:24px auto;padding:0 16px}.panel{background:white;border:1px solid #f0dce3;border-radius:14px;padding:18px;margin-bottom:18px}h1{font-size:22px;margin:0}h2{font-size:18px;color:#873852;margin:0 0 14px}form.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px}input,textarea,select,button{font:inherit;padding:11px;border:1px solid #ddd;border-radius:8px;width:100%}textarea{min-height:70px}button{background:#873852;color:white;border:0;font-weight:bold;cursor:pointer}button.secondary{background:#f6e8ed;color:#873852}button.danger{background:#a12b39}.actions{display:flex;gap:8px;flex-wrap:wrap}.actions button{width:auto}.row{border-top:1px solid #eee;padding:12px 0;display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center}.muted{color:#777;font-size:13px}#msg{padding:10px;color:#873852}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:9px;border-bottom:1px solid #eee} @media(max-width:600px){header{align-items:flex-start;flex-direction:column}.row{grid-template-columns:1fr}.actions button{flex:1}}</style><header><div><h1>Rosas Eternas · Administración</h1><div>Catálogo conectado a Cloudflare</div></div><button id="logout" style="width:auto;background:#fff;color:#873852">Cerrar sesión</button></header><main><div id="msg"></div><section class="panel"><h2>Crear producto</h2><form id="productForm" class="grid"><input name="code" placeholder="Código (ej. ROS035)" required><input name="name" placeholder="Nombre del producto" required><input name="price" type="number" min="0" placeholder="Precio en COP" required><input name="category" placeholder="Categoría"><input name="sortOrder" type="number" placeholder="Orden" value="0"><textarea name="description" placeholder="Descripción"></textarea><label><input name="available" type="checkbox" checked style="width:auto"> Disponible</label><label><input name="custom" type="checkbox" checked style="width:auto"> Permite personalización</label><button>Guardar producto</button></form></section><section class="panel"><h2>Productos registrados</h2><div id="products">Cargando...</div></section><section class="panel"><h2>Crear adicional</h2><form id="addonForm" class="grid"><input name="code" placeholder="Código (ej. AD013)" required><input name="name" placeholder="Nombre del adicional" required><input name="price" type="number" min="0" placeholder="Precio en COP" required><input name="min" type="number" min="0" value="1" placeholder="Mínimo"><input name="max" type="number" min="1" value="50" placeholder="Máximo"><input name="sortOrder" type="number" value="0" placeholder="Orden"><textarea name="description" placeholder="Descripción"></textarea><label><input name="available" type="checkbox" checked style="width:auto"> Disponible</label><label><input name="allowsFile" type="checkbox" style="width:auto"> Permite archivo</label><label><input name="customText" type="checkbox" style="width:auto"> Permite texto personalizado</label><button>Guardar adicional</button></form></section><section class="panel"><h2>Adicionales registrados</h2><div id="addons">Cargando...</div></section><section class="panel"><h2>Cambiar contraseña</h2><form id="passwordForm" class="grid"><input name="currentPassword" type="password" placeholder="Contraseña actual" required><input name="newPassword" type="password" minlength="16" placeholder="Nueva contraseña (mínimo 16 caracteres)" required><button>Actualizar contraseña</button></form></section><section class="panel"><h2>Categorías</h2><form id="categoryForm" class="grid"><input name="name" placeholder="Nombre de categoría" required><input name="sortOrder" type="number" value="0" placeholder="Orden"><button>Crear categoría</button></form><div id="categories">Cargando...</div></section><section class="panel"><h2>Tarifas de domicilio</h2><form id="rateForm" class="grid"><input name="neighborhood" placeholder="Barrio de Manizales" required><input name="deliveryFee" type="number" min="0" placeholder="Tarifa COP" required><label><input name="requiresQuote" type="checkbox" style="width:auto"> Requiere cotización</label><button>Guardar tarifa</button></form><div id="rates">Cargando...</div></section><p class="muted">Esta consola administra datos. La carga de fotos y videos todavía no está habilitada porque falta definir almacenamiento de archivos.</p></main><script>
const $=s=>document.querySelector(s);const msg=t=>$("#msg").textContent=t;
async function api(path,opts={}){let r=await fetch(path,{...opts,headers:{"content-type":"application/json",...(opts.headers||{})}});let d=await r.json();if(r.status===401){location.href="/admin/login";throw Error("Sesión vencida")}if(!r.ok)throw Error(d.error||"Error");return d}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
async function load(){try{let d=await api("/api/admin/products");$("#products").innerHTML=d.products.map(p=>'<div class="row"><div><b>'+esc(p.code)+' · '+esc(p.name)+'</b><div class="muted">$'+Number(p.price).toLocaleString("es-CO")+' · '+esc(p.category)+' · '+(p.available?"Disponible":"Oculto")+'</div></div><div class="actions"><button class="secondary" onclick="editProduct('+JSON.stringify(p.code)+')">Editar</button><button class="danger" onclick="removeProduct('+JSON.stringify(p.code)+')">Ocultar</button></div></div>').join("")||"No hay productos";let a=await api("/api/admin/addons");$("#addons").innerHTML=a.addons.map(p=>'<div class="row"><div><b>'+esc(p.code)+' · '+esc(p.name)+'</b><div class="muted">$'+Number(p.price).toLocaleString("es-CO")+' · '+(p.available?"Disponible":"Oculto")+'</div></div><div class="actions"><button class="secondary" onclick="editAddon('+JSON.stringify(p.code)+')">Editar</button><button class="danger" onclick="removeAddon('+JSON.stringify(p.code)+')">Ocultar</button></div></div>').join("")||"No hay adicionales";let cats=await api("/api/admin/categories");$("#categories").innerHTML=cats.categories.map(x=>'<div class="row"><div><b>'+esc(x.name)+'</b><div class="muted">'+(x.active?"Activa":"Oculta")+'</div></div><div class="actions"><button class="secondary" onclick="editCategory('+JSON.stringify(x.id)+')">Editar</button><button class="danger" onclick="hideCategory('+JSON.stringify(x.id)+')">Ocultar</button></div></div>').join("")||"No hay categorías";let rates=await api("/api/admin/delivery-rates");$("#rates").innerHTML=rates.rates.map(x=>'<div class="row"><div><b>'+esc(x.neighborhood)+'</b><div class="muted">'+(x.requiresQuote?"Cotizar":"$"+Number(x.deliveryFee).toLocaleString("es-CO"))+' · '+(x.active?"Activa":"Oculta")+'</div></div><div class="actions"><button class="secondary" onclick="editRate('+JSON.stringify(x.id)+')">Editar</button><button class="danger" onclick="hideRate('+JSON.stringify(x.id)+')">Ocultar</button></div></div>').join("")||"No hay tarifas"}catch(e){msg(e.message)}}
window.editProduct=async code=>{let p=(await api("/api/admin/products")).products.find(x=>x.code===code);if(!p)return;let name=prompt("Nombre",p.name);if(name===null)return;let price=prompt("Precio COP",p.price);if(price===null)return;let category=prompt("Categoría",p.category);if(category===null)return;try{await api("/api/admin/products/"+encodeURIComponent(code),{method:"PUT",body:JSON.stringify({...p,name,price:Number(price),category})});msg("Producto actualizado");load()}catch(e){msg(e.message)}};
window.removeProduct=async code=>{if(!confirm("¿Ocultar el producto "+code+"?"))return;try{await api("/api/admin/products/"+encodeURIComponent(code),{method:"DELETE"});msg("Producto ocultado");load()}catch(e){msg(e.message)}};
window.editAddon=async code=>{let p=(await api("/api/admin/addons")).addons.find(x=>x.code===code);if(!p)return;let name=prompt("Nombre",p.name);if(name===null)return;let price=prompt("Precio COP",p.price);if(price===null)return;try{await api("/api/admin/addons/"+encodeURIComponent(code),{method:"PUT",body:JSON.stringify({...p,name,price:Number(price)})});msg("Adicional actualizado");load()}catch(e){msg(e.message)}};
window.removeAddon=async code=>{if(!confirm("¿Ocultar el adicional "+code+"?"))return;try{await api("/api/admin/addons/"+encodeURIComponent(code),{method:"DELETE"});msg("Adicional ocultado");load()}catch(e){msg(e.message)}};
$("#productForm").onsubmit=async e=>{e.preventDefault();let f=new FormData(e.target),v=Object.fromEntries(f);v.price=Number(v.price);v.sortOrder=Number(v.sortOrder);v.available=f.has("available");v.custom=f.has("custom");try{await api("/api/admin/products",{method:"POST",body:JSON.stringify(v)});e.target.reset();msg("Producto creado");load()}catch(x){msg(x.message)}};
$("#addonForm").onsubmit=async e=>{e.preventDefault();let f=new FormData(e.target),v=Object.fromEntries(f);for(let k of ["price","min","max","sortOrder"])v[k]=Number(v[k]);for(let k of ["available","allowsFile","customText"])v[k]=f.has(k);try{await api("/api/admin/addons",{method:"POST",body:JSON.stringify(v)});e.target.reset();msg("Adicional creado");load()}catch(x){msg(x.message)}};
window.editCategory=async id=>{let d=await api("/api/admin/categories"),x=d.categories.find(v=>v.id===id);if(!x)return;let name=prompt("Nombre",x.name);if(name===null)return;try{await api("/api/admin/categories/"+encodeURIComponent(id),{method:"PUT",body:JSON.stringify({...x,name})});msg("Categoría actualizada");load()}catch(e){msg(e.message)}};
window.hideCategory=async id=>{if(!confirm("¿Ocultar esta categoría?"))return;try{await api("/api/admin/categories/"+encodeURIComponent(id),{method:"DELETE"});load()}catch(e){msg(e.message)}};
window.editRate=async id=>{let d=await api("/api/admin/delivery-rates"),x=d.rates.find(v=>v.id===id);if(!x)return;let neighborhood=prompt("Barrio",x.neighborhood);if(neighborhood===null)return;let fee=prompt("Tarifa COP",x.deliveryFee);if(fee===null)return;try{await api("/api/admin/delivery-rates/"+encodeURIComponent(id),{method:"PUT",body:JSON.stringify({...x,neighborhood,deliveryFee:Number(fee)})});msg("Tarifa actualizada");load()}catch(e){msg(e.message)}};
window.hideRate=async id=>{if(!confirm("¿Ocultar esta tarifa?"))return;try{await api("/api/admin/delivery-rates/"+encodeURIComponent(id),{method:"DELETE"});load()}catch(e){msg(e.message)}};
$("#passwordForm").onsubmit=async e=>{e.preventDefault();let f=new FormData(e.target),v=Object.fromEntries(f);try{await api("/api/admin/password",{method:"POST",body:JSON.stringify(v)});e.target.reset();msg("Contraseña actualizada correctamente")}catch(x){msg(x.message)}};
$("#categoryForm").onsubmit=async e=>{e.preventDefault();let f=new FormData(e.target),v=Object.fromEntries(f);v.sortOrder=Number(v.sortOrder)||0;try{await api("/api/admin/categories",{method:"POST",body:JSON.stringify(v)});e.target.reset();msg("Categoría creada");load()}catch(x){msg(x.message)}};
$("#rateForm").onsubmit=async e=>{e.preventDefault();let f=new FormData(e.target),v=Object.fromEntries(f);v.deliveryFee=Number(v.deliveryFee);v.requiresQuote=f.has("requiresQuote");try{await api("/api/admin/delivery-rates",{method:"POST",body:JSON.stringify(v)});e.target.reset();msg("Tarifa creada");load()}catch(x){msg(x.message)}};
$("#logout").onclick=async()=>{await fetch("/api/admin/logout",{method:"POST"});location.href="/admin/login"};load();
</script></html>`;
export default {
  async fetch(request, env) {
    const url = new URL(request.url), path = url.pathname, method = request.method;
    if (path === "/health" && method === "GET") {
      try { const row = await env.DB.prepare("SELECT 1 AS ok").first(); return json({ ok: row?.ok === 1, service: "rosas-eternas-api" }); }
      catch { return json({ error: "Database unavailable" }, 503); }
    }
    if (path === "/api/catalog" && method === "GET") {
      try {
        const [p, a, rates] = await Promise.all([
          env.DB.prepare("SELECT product_code AS code,name,price,description,category,category_slug AS categorySlug,is_available AS available,sort_order AS sortOrder,allow_customization AS allowCustomization FROM store_products WHERE is_available=1 ORDER BY sort_order,product_code").all(),
          env.DB.prepare("SELECT addon_code AS code,name,price,description,is_available AS available,min_quantity AS min,max_quantity AS max,requires_file AS requiresFile,allows_file AS allowsFile,allows_custom_text AS customText,sort_order AS sortOrder FROM store_addons WHERE is_available=1 ORDER BY sort_order,addon_code").all(),
          env.DB.prepare("SELECT neighborhood, NULL AS commune, delivery_fee, requires_quote FROM store_delivery_rates WHERE is_active=1 ORDER BY neighborhood").all()
        ]);
        return json({ products: p.results, addons: a.results, deliveryRates: rates.results, counts: { products: p.results.length, addons: a.results.length } }, 200, { "cache-control": "public, max-age=60", "access-control-allow-origin": "*" });
      } catch { return json({ error: "Database unavailable" }, 503); }
    }
    if ((path === "/" || path === "/tienda") && method === "GET") return html(storePage);
    if (path === "/admin/login" && method === "GET") return html(loginPage);
    if (path === "/admin" && method === "GET") return await validSession(request, env) ? html(adminPage) : Response.redirect(new URL("/admin/login", url), 302);
    if (path === "/api/admin/login" && method === "POST") {
      if (!sameOrigin(request)) return json({ error: "Origen no permitido" }, 403);
      try {
        const body = await request.json();
        const password = typeof body.password === "string" ? body.password : "";
        if (password.length < 16 || password.length > 200) return json({ error: "Contraseña incorrecta" }, 401);
        const admin = await env.DB.prepare("SELECT password_hash FROM store_admins ORDER BY created_at LIMIT 1").first();
        if (!admin?.password_hash) return json({ error: "Administrador no configurado" }, 503);
        const [salt, savedHash] = admin.password_hash.split(":");
        const computed = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(salt + ":" + password))));
        const a = encoder.encode(computed), b = encoder.encode(savedHash || "");
        if (a.length !== b.length || !a.every((v, i) => v === b[i])) return json({ error: "Contraseña incorrecta" }, 401);
        const payload = String(Date.now() + 8 * 60 * 60 * 1000);
        const sig = await sign(payload, admin.password_hash);
        return json({ ok: true }, 200, { "set-cookie": "re_admin=" + payload + "." + sig + "; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800" });
      } catch { return json({ error: "Solicitud inválida" }, 400); }
    }
    if (path === "/api/admin/logout" && method === "POST") return json({ ok: true }, 200, { "set-cookie": "re_admin=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0" });
    if (path.startsWith("/api/admin/")) {
      if (!sameOrigin(request)) return json({ error: "Origen no permitido" }, 403);
      if (!(await validSession(request, env))) return json({ error: "No autorizado" }, 401);
      if (path === "/api/admin/password" && method === "POST") {
        try {
          const body = await request.json(), currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "", newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
          if (newPassword.length < 16 || newPassword.length > 200) return json({ error: "La nueva contraseña debe tener entre 16 y 200 caracteres" }, 400);
          const admin = await env.DB.prepare("SELECT id,password_hash FROM store_admins ORDER BY created_at LIMIT 1").first();
          if (!admin?.password_hash) return json({ error: "Administrador no configurado" }, 503);
          const [salt, savedHash] = admin.password_hash.split(":");
          const currentHash = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(salt + ":" + currentPassword))));
          if (currentHash !== savedHash) return json({ error: "La contraseña actual no coincide" }, 401);
          const saltBytes = crypto.getRandomValues(new Uint8Array(24)), newSalt = hex(saltBytes);
          const newHash = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(newSalt + ":" + newPassword))));
          const stored = newSalt + ":" + newHash;
          await env.DB.prepare("UPDATE store_admins SET password_hash=? WHERE id=?").bind(stored, admin.id).run();
          const payload = String(Date.now() + 8 * 60 * 60 * 1000), signature = await sign(payload, stored);
          return json({ ok: true }, 200, { "set-cookie": "re_admin=" + payload + "." + signature + "; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800" });
        } catch { return json({ error: "No se pudo actualizar la contraseña" }, 400); }
      }
      const parts = path.split("/").filter(Boolean), resource = parts[2], code = parts[3] ? decodeURIComponent(parts[3]) : "";
      if (resource === "categories") {
        if (method === "GET" && !code) {
          const rows = await env.DB.prepare("SELECT id,name,slug,sort_order AS sortOrder,is_active AS active FROM store_categories ORDER BY sort_order,name").all();
          return json({ categories: rows.results });
        }
        if (method === "POST" && !code) {
          const body = await request.json(), name = cleanText(body.name, 80);
          const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
          if (!name || !slug) return json({ error: "Nombre de categoría inválido" }, 400);
          await env.DB.prepare("INSERT INTO store_categories (id,name,slug,sort_order,is_active) VALUES (?,?,?,?,1)").bind(crypto.randomUUID(), name, slug, Number(body.sortOrder) || 0).run();
          return json({ ok: true }, 201);
        }
        if (code && method === "PUT") {
          const body = await request.json(), name = cleanText(body.name, 80), slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
          if (!name || !slug) return json({ error: "Nombre de categoría inválido" }, 400);
          await env.DB.prepare("UPDATE store_categories SET name=?,slug=?,sort_order=?,is_active=? WHERE id=?").bind(name, slug, Number(body.sortOrder) || 0, body.active ? 1 : 0, code).run();
          return json({ ok: true });
        }
        if (code && method === "DELETE") {
          await env.DB.prepare("UPDATE store_categories SET is_active=0 WHERE id=?").bind(code).run();
          return json({ ok: true });
        }
        return json({ error: "Método no permitido" }, 405);
      }
      if (resource === "delivery-rates") {
        if (method === "GET" && !code) {
          const rows = await env.DB.prepare("SELECT id,neighborhood,delivery_fee AS deliveryFee,requires_quote AS requiresQuote,is_active AS active FROM store_delivery_rates ORDER BY neighborhood").all();
          return json({ rates: rows.results });
        }
        if (method === "POST" && !code) {
          const body = await request.json(), neighborhood = cleanText(body.neighborhood, 120), fee = Number(body.deliveryFee);
          if (!neighborhood || !validPrice(fee)) return json({ error: "Barrio o tarifa inválida" }, 400);
          await env.DB.prepare("INSERT INTO store_delivery_rates (id,neighborhood,delivery_fee,requires_quote,is_active) VALUES (?,?,?,?,1)").bind(crypto.randomUUID(), neighborhood, fee, body.requiresQuote ? 1 : 0).run();
          return json({ ok: true }, 201);
        }
        if (code && method === "PUT") {
          const body = await request.json(), neighborhood = cleanText(body.neighborhood, 120), fee = Number(body.deliveryFee);
          if (!neighborhood || !validPrice(fee)) return json({ error: "Barrio o tarifa inválida" }, 400);
          await env.DB.prepare("UPDATE store_delivery_rates SET neighborhood=?,delivery_fee=?,requires_quote=?,is_active=? WHERE id=?").bind(neighborhood, fee, body.requiresQuote ? 1 : 0, body.active ? 1 : 0, code).run();
          return json({ ok: true });
        }
        if (code && method === "DELETE") {
          await env.DB.prepare("UPDATE store_delivery_rates SET is_active=0 WHERE id=?").bind(code).run();
          return json({ ok: true });
        }
        return json({ error: "Método no permitido" }, 405);
      }
      const isProduct = resource === "products", isAddon = resource === "addons";
      if (!isProduct && !isAddon) return json({ error: "Ruta no encontrada" }, 404);
      const table = isProduct ? "store_products" : "store_addons", codeCol = isProduct ? "product_code" : "addon_code";
      if (method === "GET" && !code) {
        const result = await env.DB.prepare("SELECT " + (isProduct ? "product_code AS code,name,price,description,category,category_slug AS categorySlug,is_available AS available,sort_order AS sortOrder,allow_customization AS custom" : "addon_code AS code,name,price,description,is_available AS available,sort_order AS sortOrder,min_quantity AS min,max_quantity AS max,requires_file AS requiresFile,allows_file AS allowsFile,allows_custom_text AS customText") + " FROM " + table + " ORDER BY sort_order," + codeCol).all();
        return json({ [resource]: result.results });
      }
      if (method === "POST" && !code) {
        const body = await request.json();
        const productCode = cleanText(body.code, 24).toUpperCase(), name = cleanText(body.name, 120), price = Number(body.price);
        if (!/^[A-Z0-9_-]{3,24}$/.test(productCode) || !name || !validPrice(price)) return json({ error: "Código, nombre o precio inválido" }, 400);
        const id = crypto.randomUUID();
        if (isProduct) {
          const category = cleanText(body.category, 80), slug = category.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
          await env.DB.prepare("INSERT INTO store_products (id,product_code,name,price,description,category,category_slug,is_available,sort_order,allow_customization) VALUES (?,?,?,?,?,?,?,?,?,?)").bind(id, productCode, name, price, cleanText(body.description, 1000), category, slug, body.available ? 1 : 0, Number(body.sortOrder) || 0, body.custom ? 1 : 0).run();
        } else {
          const min = Math.max(0, Math.min(999, Number(body.min) || 1)), max = Math.max(min, Math.min(999, Number(body.max) || 50));
          await env.DB.prepare("INSERT INTO store_addons (id,addon_code,name,price,description,is_available,sort_order,min_quantity,max_quantity,requires_file,allows_file,allows_custom_text) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)").bind(id, productCode, name, price, cleanText(body.description, 1000), body.available ? 1 : 0, Number(body.sortOrder) || 0, min, max, 0, body.allowsFile ? 1 : 0, body.customText ? 1 : 0).run();
        }
        return json({ ok: true, code: productCode }, 201);
      }
      if (code && method === "PUT") {
        const body = await request.json(), name = cleanText(body.name, 120), price = Number(body.price);
        if (!name || !validPrice(price)) return json({ error: "Nombre o precio inválido" }, 400);
        if (isProduct) {
          const category = cleanText(body.category, 80), slug = category.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
          await env.DB.prepare("UPDATE store_products SET name=?,price=?,description=?,category=?,category_slug=?,is_available=?,sort_order=?,allow_customization=?,updated_at=CURRENT_TIMESTAMP WHERE product_code=?").bind(name, price, cleanText(body.description, 1000), category, slug, body.available ? 1 : 0, Number(body.sortOrder) || 0, body.custom ? 1 : 0, code).run();
        } else {
          await env.DB.prepare("UPDATE store_addons SET name=?,price=?,description=?,is_available=?,sort_order=?,min_quantity=?,max_quantity=?,allows_file=?,allows_custom_text=? WHERE addon_code=?").bind(name, price, cleanText(body.description, 1000), body.available ? 1 : 0, Number(body.sortOrder) || 0, Math.max(0, Number(body.min) || 1), Math.max(1, Number(body.max) || 50), body.allowsFile ? 1 : 0, body.customText ? 1 : 0, code).run();
        }
        return json({ ok: true });
      }
      if (code && method === "DELETE") {
        await env.DB.prepare("UPDATE " + table + " SET is_available=0 WHERE " + codeCol + "=?").bind(code).run();
        return json({ ok: true });
      }
      return json({ error: "Método no permitido" }, 405);
    }
    return json({ error: "Not found" }, 404);
  }
};