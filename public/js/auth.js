// (El patrón State y los usuarios son clases: ver modelos.js)

// ═════ Utilidades ═════
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => "$" + Number(n || 0).toFixed(2);
const badgeEstado = (clave) => { const e = EstadoPedido.de(clave); return `<span class="badge bg-${e.color} estado">${esc(e.etiqueta)}</span>`; };

function mostrarToast(mensaje, tipo = "success") {
  let cont = document.getElementById("toasts");
  if (!cont) { cont = document.createElement("div"); cont.id = "toasts"; document.body.appendChild(cont); }
  const el = document.createElement("div");
  el.className = `alert alert-${tipo} shadow-sm py-2`;
  el.textContent = mensaje;
  cont.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

// Carrito (localStorage del navegador)
const obtenerCarrito = () => JSON.parse(localStorage.getItem("carrito") || "[]");
const guardarCarrito = (c) => localStorage.setItem("carrito", JSON.stringify(c));

// ═════ Sesión y navegación ═════
function cerrarSesion() { auth.signOut().then(() => (window.location.href = "/login.html")); }

function renderNav(usuario) {
  const el = document.getElementById("nav");
  if (!el) return;
  const enAdmin = location.pathname.startsWith("/admin");
  // POLIMORFISMO: cada clase de usuario decide sus propios enlaces
  const links = usuario.enlacesNav(enAdmin).map(([href, texto]) => `<a class="nav-link" href="${href}">${texto}</a>`).join("");
  el.innerHTML = `<nav class="navbar navbar-expand navbar-dark"><div class="container">
    <span class="navbar-brand">🌱 Agro Market ULEAM</span><div class="navbar-nav me-auto">${links}</div>
    <span class="navbar-text me-3">${esc(usuario.nombre)} · ${esc(usuario.rol)}</span>
    <button class="btn btn-sm btn-outline-light" onclick="cerrarSesion()">Salir</button></div></nav>`;
}

// ═════ POLIMORFISMO: misma llamada, cada clase de usuario responde a su manera ═════
function protegerPagina(rolesPermitidos = []) {
  auth.onAuthStateChanged(async (user) => {
    if (!user) { window.location.href = "/login.html"; return; }
    const datos = await obtenerUsuario(user.uid);
    if (!datos || datos.activo === false) {
      alert("Tu cuenta no existe o está desactivada.");
      await auth.signOut(); window.location.href = "/login.html"; return;
    }
    if (!datos.puedeAcceder(rolesPermitidos)) {
      window.location.href = datos.rutaInicio; return;
    }
    window.usuarioActual = datos;
    renderNav(datos);
    if (typeof iniciarPagina === "function") iniciarPagina(); // cada página define la suya
  });
}

// ═════ Atajo secreto Ctrl+Shift+A → panel admin (sin enlaces visibles) ═════
document.addEventListener("keydown", async (e) => {
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "a") {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user) return;
    const datos = await obtenerUsuario(user.uid);
    if (datos && datos.puedeAbrirPanelAdmin()) window.location.href = "/admin/dashboard.html";
  }
});
