// ════════════════════════════════════════════════════════════════════════════
//  MODELOS (POO real) — Agro Market ULEAM
//  Este archivo NO depende de Firebase: son solo clases. Se carga después de
//  firebase-config.js y antes de db.js y auth.js.
//
//  1) HERENCIA + POLIMORFISMO + ENCAPSULAMIENTO → Usuario → Cliente / Repartidor / Administrador
//  2) PATRÓN STATE                               → EstadoPedido → un estado por clase
//  3) PATRÓN STRATEGY                            → MetodoPago → PagoEfectivo / PagoTransferencia
// ════════════════════════════════════════════════════════════════════════════


// ═════════════════════ 1. USUARIOS: herencia y polimorfismo ═════════════════════

// Clase abstracta: define lo que TODO usuario tiene y lo que cada rol debe decidir por su cuenta.
class Usuario {
  // Atributos privados (#): solo se leen mediante getters → encapsulamiento
  #id; #nombre; #apellido; #correo; #activo;

  constructor({ id = null, nombre, apellido, correo, activo = true }) {
    if (new.target === Usuario) throw new TypeError("Usuario es abstracta: usa Cliente, Repartidor o Administrador");
    this.#id = id;
    this.#nombre = nombre;
    this.#apellido = apellido;
    this.#correo = correo;
    this.#activo = activo;
  }

  // ── Datos comunes (heredados tal cual por los 3 roles) ──
  get id() { return this.#id; }
  get nombre() { return this.#nombre; }
  get apellido() { return this.#apellido; }
  get correo() { return this.#correo; }
  get activo() { return this.#activo; }
  get nombreCompleto() { return `${this.#nombre} ${this.#apellido}`; }

  // ── Comportamiento que CADA hijo debe definir (métodos abstractos) ──
  get rol() { throw new Error("Cada rol define su propio 'rol'"); }
  get rutaInicio() { throw new Error("Cada rol define su propia 'rutaInicio'"); }
  enlacesNav(enPanelAdmin) { throw new Error("Cada rol define sus propios 'enlacesNav'"); }

  // ── Comportamiento con valor por defecto (los hijos lo sobrescriben si cambia) ──
  puedeAbrirPanelAdmin() { return false; }

  // Misma pregunta, resultado según el rol que llame → polimorfismo
  puedeAcceder(rolesPermitidos = []) {
    return rolesPermitidos.length === 0 || rolesPermitidos.includes(this.rol);
  }

  // Convierte el objeto en el documento plano que se guarda en Firestore
  toDocumento() {
    return { nombre: this.#nombre, apellido: this.#apellido, correo: this.#correo, rol: this.rol, activo: this.#activo };
  }

  // ── Fábrica: decide QUÉ clase hija crear según el campo "rol" ──
  // Crear un usuario nuevo (valida que el rol exista)
  static crear(rol, datos) {
    const Clase = CLASES_POR_ROL[rol];
    if (!Clase) throw new Error(`Rol desconocido: "${rol}"`);
    return new Clase(datos);
  }
  // Reconstruir desde un documento de Firestore; null si el rol no existe
  static desdeDocumento(doc) {
    if (!doc) return null;
    const Clase = CLASES_POR_ROL[doc.rol];
    if (!Clase) return null;
    return new Clase({
      id: doc.id ?? null, nombre: doc.nombre, apellido: doc.apellido,
      correo: doc.correo, activo: doc.activo !== false
    });
  }
}

class Cliente extends Usuario {
  get rol() { return "cliente"; }
  get rutaInicio() { return "/catalogo.html"; }
  enlacesNav() {
    return [["/catalogo.html", "Catálogo"], ["/carrito.html", "Carrito"], ["/mis-pedidos.html", "Mis pedidos"]];
  }
}

class Repartidor extends Usuario {
  get rol() { return "repartidor"; }
  get rutaInicio() { return "/repartidor/entregas.html"; }
  enlacesNav() { return [["/repartidor/entregas.html", "Mis entregas"]]; }
}

class Administrador extends Usuario {
  get rol() { return "administrador"; }
  get rutaInicio() { return "/catalogo.html"; }
  puedeAbrirPanelAdmin() { return true; }   // sobrescribe el valor por defecto (false)
  enlacesNav(enPanelAdmin) {
    if (!enPanelAdmin) return new Cliente({}).enlacesNav();   // en la tienda ve lo mismo que un cliente
    return [
      ["/admin/dashboard.html", "Dashboard"], ["/admin/pedidos.html", "Pedidos"],
      ["/admin/productos.html", "Productos"], ["/admin/usuarios.html", "Usuarios"],
      ["/admin/categorias.html", "Categorías"], ["/admin/zonas.html", "Zonas"],
      ["/catalogo.html", "← Tienda"]
    ];
  }
}

// Tabla de clases por rol (la usa la fábrica de arriba)
const CLASES_POR_ROL = { cliente: Cliente, repartidor: Repartidor, administrador: Administrador };


// ═════════════════════ 2. PATRÓN STATE: cada estado del pedido es una clase ═════════════════════

// Clase abstracta. Cada estado sabe sus datos y a qué estados puede pasar.
class EstadoPedido {
  #clave; #etiqueta; #color;

  constructor(clave, etiqueta, color) {
    if (new.target === EstadoPedido) throw new TypeError("EstadoPedido es abstracta");
    this.#clave = clave;
    this.#etiqueta = etiqueta;
    this.#color = color;
  }
  get clave() { return this.#clave; }        // valor guardado en Firestore: "pendiente", ...
  get etiqueta() { return this.#etiqueta; }  // texto para mostrar
  get color() { return this.#color; }        // color del badge de Bootstrap

  // Claves de los estados a los que se puede pasar desde este. Por defecto ninguno (estado final).
  siguientes() { return []; }
  // Igual, pero filtrado por tipo de pedido ("delivery" | "retiro"). Los hijos lo sobrescriben si importa.
  siguientesPara(tipo) { return this.siguientes(); }

  puedePasarA(nuevaClave) { return this.siguientes().includes(nuevaClave); }
  get esFinal() { return this.siguientes().length === 0; }

  // Busca el objeto estado a partir de la clave guardada en Firestore
  static de(clave) { return ESTADOS_PEDIDO[clave] ?? new EstadoDesconocido(clave); }
  static todos() { return Object.values(ESTADOS_PEDIDO); }
}

class Pendiente extends EstadoPedido {
  constructor() { super("pendiente", "Pendiente", "warning"); }
  siguientes() { return ["confirmado", "cancelado"]; }
}
class Confirmado extends EstadoPedido {
  constructor() { super("confirmado", "Confirmado", "info"); }
  siguientes() { return ["en_preparacion", "cancelado"]; }
}
class EnPreparacion extends EstadoPedido {
  constructor() { super("en_preparacion", "En preparación", "primary"); }
  siguientes() { return ["en_camino", "listo_para_retirar"]; }
  // Polimorfismo: aquí el tipo de pedido sí cambia el camino
  siguientesPara(tipo) {
    return this.siguientes().filter((e) =>
      !(tipo === "delivery" && e === "listo_para_retirar") && !(tipo === "retiro" && e === "en_camino"));
  }
}
class EnCamino extends EstadoPedido {
  constructor() { super("en_camino", "En camino", "primary"); }
  siguientes() { return ["entregado"]; }
}
class ListoParaRetirar extends EstadoPedido {
  constructor() { super("listo_para_retirar", "Listo para retirar", "success"); }
  siguientes() { return ["entregado"]; }
}
class Entregado extends EstadoPedido {            // estado final
  constructor() { super("entregado", "Entregado", "success"); }
}
class Cancelado extends EstadoPedido {            // estado final
  constructor() { super("cancelado", "Cancelado", "danger"); }
}
// Si Firestore trae un estado que no conocemos, se muestra tal cual y no permite transiciones
class EstadoDesconocido extends EstadoPedido {
  constructor(clave) { super(clave, String(clave), "secondary"); }
}

// Una sola instancia por estado (no tienen datos propios que cambien)
const ESTADOS_PEDIDO = Object.fromEntries(
  [new Pendiente(), new Confirmado(), new EnPreparacion(), new EnCamino(),
   new ListoParaRetirar(), new Entregado(), new Cancelado()].map((e) => [e.clave, e])
);


// ═════════════════════ 3. PATRÓN STRATEGY: cada forma de pago es una clase ═════════════════════

// Interfaz común: todas las formas de pago se usan igual → procesar() devuelve la URL del comprobante (o null)
class MetodoPago {
  constructor() {
    if (new.target === MetodoPago) throw new TypeError("MetodoPago es abstracta");
  }
  get clave() { throw new Error("Cada método define su 'clave'"); }
  async procesar() { throw new Error("Cada método define su 'procesar()'"); }
}

class PagoEfectivo extends MetodoPago {
  get clave() { return "efectivo"; }
  async procesar() { return null; }               // se paga al recibir: no hay comprobante
}

class PagoTransferencia extends MetodoPago {
  #obtenerArchivo; #subir;
  // Recibe QUÉ archivo usar y CÓMO subirlo (inyección de dependencias): la clase no conoce el HTML ni Firebase
  constructor(obtenerArchivo, subir) {
    super();
    this.#obtenerArchivo = obtenerArchivo;
    this.#subir = subir;
  }
  get clave() { return "transferencia"; }
  async procesar() {
    const archivo = this.#obtenerArchivo();
    if (!archivo) throw new Error("Sube el comprobante de transferencia");
    return this.#subir(archivo, "comprobantes");
  }
}
