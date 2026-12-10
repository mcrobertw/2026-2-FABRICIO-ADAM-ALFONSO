// ═════ ENCAPSULAMIENTO: todo Firestore vive aquí; las páginas solo llaman funciones ═════
const TS = () => firebase.firestore.FieldValue.serverTimestamp();
const ahoraISO = () => new Date().toISOString();

// ── Usuarios ──
// Devuelve un objeto Cliente / Repartidor / Administrador (ver modelos.js) o null
async function obtenerUsuario(uid) {
  const d = await db.collection("usuarios").doc(uid).get();
  return d.exists ? Usuario.desdeDocumento({ id: d.id, ...d.data() }) : null;
}
// HERENCIA: se crea el objeto de la clase del rol y se guarda su documento
function crearUsuarioDB(uid, { nombre, apellido, correo, rol = "cliente" }) {
  const usuario = Usuario.crear(rol, { id: uid, nombre, apellido, correo });   // lanza error si el rol no existe
  return db.collection("usuarios").doc(uid).set({ ...usuario.toDocumento(), created_at: TS() });
}
// Crea usuarios desde el panel admin SIN cerrar la sesión del admin (app secundaria)
async function crearUsuarioConRol(d) {
  const sec = firebase.apps.find((a) => a.name === "sec") || firebase.initializeApp(firebaseConfig, "sec");
  const cred = await sec.auth().createUserWithEmailAndPassword(d.correo, d.password);
  try { await crearUsuarioDB(cred.user.uid, d); }
  catch (e) { await cred.user.delete(); throw e; }
  await sec.auth().signOut();
}

// ── Lecturas genéricas ──
async function listar(col) {
  const s = await db.collection(col).get();
  return s.docs.map((d) => ({ id: d.id, ...d.data() }));
}
const listarProductos = () => listar("productos");
const listarCategorias = () => listar("categorias");
const listarZonas = () => listar("zonas_delivery");
const listarUsuarios = async () => (await listar("usuarios")).map(Usuario.desdeDocumento).filter(Boolean);
const listarPedidos = () => listar("pedidos");
const porFechaDesc = (a, b) => (b.created_at?.seconds || 0) - (a.created_at?.seconds || 0);

// ── Productos / catálogo ──
const crearProducto = (p) => db.collection("productos").add({ ...p, activo: true, created_at: TS() });
const crearEnColeccion = (col, datos) => db.collection(col).add({ ...datos, created_at: TS() });
const borrarDeColeccion = (col, id) => db.collection(col).doc(id).delete();

// ── Imágenes: devuelve la URL (Firestore guarda solo la URL, nunca el archivo) ──
async function subirImagen(archivo, carpeta) {
  if (CLOUDINARY.cloud && CLOUDINARY.preset) {
    const fd = new FormData();
    fd.append("file", archivo); fd.append("upload_preset", CLOUDINARY.preset); fd.append("folder", carpeta);
    const r = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY.cloud}/image/upload`, { method: "POST", body: fd });
    if (!r.ok) throw new Error("No se pudo subir la imagen a Cloudinary");
    return (await r.json()).secure_url;
  }
  if (!storage) throw new Error("Configura Cloudinary o Firebase Storage");
  const ref = storage.ref(carpeta + "/" + Date.now() + "_" + archivo.name);
  await ref.put(archivo);
  return ref.getDownloadURL();
}

// ── Stock (transacciones: nadie compra el mismo stock dos veces) ──
async function registrarMovimiento(productoId, tipo, cantidad, motivo, usuarioId) {
  return db.collection("movimientos_stock").add({ producto_id: productoId, tipo, cantidad, motivo, usuario_id: usuarioId, created_at: TS() });
}
async function descontarStock(productoId, cantidad, motivo, usuarioId) {
  await db.runTransaction(async (tx) => {
    const ref = db.collection("productos").doc(productoId);
    const doc = await tx.get(ref);
    const actual = doc.data().stock_actual || 0;
    if (actual < cantidad) throw new Error("Stock insuficiente");
    tx.update(ref, { stock_actual: actual - cantidad });
  });
  await registrarMovimiento(productoId, "salida", cantidad, motivo, usuarioId);
}
async function agregarStock(productoId, cantidad, motivo, usuarioId) {
  await db.collection("productos").doc(productoId).update({ stock_actual: firebase.firestore.FieldValue.increment(cantidad) });
  await registrarMovimiento(productoId, "entrada", cantidad, motivo, usuarioId);
}
async function descontarStockPedido(pedido, usuarioId) {
  const refs = pedido.detalles.map((d) => db.collection("productos").doc(d.producto_id));
  await db.runTransaction(async (tx) => {
    const docs = await Promise.all(refs.map((r) => tx.get(r)));
    docs.forEach((doc, i) => {
      if ((doc.data().stock_actual || 0) < pedido.detalles[i].cantidad)
        throw new Error("Stock insuficiente: " + pedido.detalles[i].nombre_producto);
    });
    docs.forEach((doc, i) => tx.update(refs[i], { stock_actual: doc.data().stock_actual - pedido.detalles[i].cantidad }));
  });
  for (const d of pedido.detalles) await registrarMovimiento(d.producto_id, "salida", d.cantidad, "Pedido confirmado", usuarioId);
}
async function devolverStockPedido(pedido, usuarioId) {
  for (const d of pedido.detalles) await agregarStock(d.producto_id, d.cantidad, "Pedido cancelado", usuarioId);
}

// ── Pedidos ──
async function crearPedido(datos) {
  const ref = await db.collection("pedidos").add({
    ...datos, estado: "pendiente", repartidor_id: null, tiempo_estimado: null, created_at: TS(),
    historial: [{ estado_nuevo: "pendiente", fecha: ahoraISO(), nota: "Pedido creado" }]
  });
  return ref.id;
}
async function obtenerPedido(id) {
  const d = await db.collection("pedidos").doc(id).get();
  return d.exists ? { id: d.id, ...d.data() } : null;
}
async function cambiarEstadoPedido(pedidoId, pedido, nuevoEstado, usuarioId, nota = "", extra = {}) {
  if (!EstadoPedido.de(pedido.estado).puedePasarA(nuevoEstado))
    throw new Error('No se puede cambiar de "' + pedido.estado + '" a "' + nuevoEstado + '"');
  if (nuevoEstado === "confirmado") await descontarStockPedido(pedido, usuarioId);
  if (nuevoEstado === "cancelado" && pedido.estado !== "pendiente") await devolverStockPedido(pedido, usuarioId);
  await db.collection("pedidos").doc(pedidoId).update({
    ...extra, estado: nuevoEstado, updated_at: TS(),
    historial: firebase.firestore.FieldValue.arrayUnion({ estado_nuevo: nuevoEstado, fecha: ahoraISO(), nota, usuario_id: usuarioId })
  });
}
const fijarTiempoEstimado = (id, minutos) => db.collection("pedidos").doc(id).update({ tiempo_estimado: minutos, updated_at: TS() });

// ── Datos iniciales (se ejecuta desde la consola del navegador como admin) ──
async function cargarDatosIniciales() {
  const cats = ["Verduras", "Frutas", "Lácteos", "Granos", "Otros"];
  const zonas = [["Bloque A", 0.5], ["Bloque B", 0.5], ["Bloque C", 0.75], ["Bloque D", 0.75], ["Biblioteca", 0.5]];
  for (const n of cats) await crearEnColeccion("categorias", { nombre: n });
  for (const [n, t] of zonas) await crearEnColeccion("zonas_delivery", { nombre: n, tarifa: t });
  console.log("✅ Categorías y zonas creadas");
}
