"""Aplicación Flask para monitorear eventos IoT provenientes de un Arduino."""

import atexit
import json
import logging
import os
import sqlite3
import threading
import time
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

from flask import Flask, current_app, g, jsonify, render_template, request

try:
    import serial  # type: ignore
except ImportError:  # pragma: no cover - pyserial opcional
    serial = None


# Ruta base del proyecto para ubicar la base de datos local.
BASE_DIR = Path(__file__).resolve().parent
# Configuración por defecto de la base de datos SQLite.
DEFAULT_DB_PATH = BASE_DIR / "reportes.db"


def create_app() -> Flask:
    """Crear y configurar la aplicación Flask con componentes IoT."""
    app = Flask(__name__)

    # Configuración base con posibilidad de sobrescribir mediante variables de entorno.
    app.config.setdefault("DATABASE_PATH", str(DEFAULT_DB_PATH))
    app.config.setdefault("SERIAL_PORT", os.getenv("SERIAL_PORT", "COM4"))
    app.config.setdefault("SERIAL_BAUD", int(os.getenv("SERIAL_BAUD", "9600")))
    app.config.setdefault("SERIAL_TIMEOUT", float(os.getenv("SERIAL_TIMEOUT", "1.0")))
    app.config.setdefault("SERIAL_ENABLED", os.getenv("SERIAL_ENABLED", "true").lower() == "true")
    app.config.setdefault("MAX_REPORTES", 250)

    # Garantizar que la carpeta que contiene la base de datos exista.
    Path(app.config["DATABASE_PATH"]).parent.mkdir(parents=True, exist_ok=True)

    # Inicializar la base de datos.
    with app.app_context():
        init_db()

    # Registrar rutas HTTP.
    register_routes(app)

    # Configurar hilo de lectura Serial
    app.serial_reader: Optional["SerialReader"] = None  # type: ignore[attr-defined]

    if app.config["SERIAL_ENABLED"]:
        if serial is None:
            app.logger.error("pyserial no está instalado. Instale con 'pip install pyserial'.")
        else:
            app.serial_reader = SerialReader(app)  # type: ignore[attr-defined]
            app.serial_reader.start()  # type: ignore[attr-defined]
            app.logger.info("Hilo de lectura Serial iniciado.")
    else:
        app.logger.warning("Lectura Serial deshabilitada mediante configuración.")

    return app


def get_db() -> sqlite3.Connection:
    """Obtener una conexión reutilizable a la base de datos por request."""
    if "db" not in g:
        g.db = sqlite3.connect(
            current_app.config["DATABASE_PATH"],
            detect_types=sqlite3.PARSE_DECLTYPES,
            check_same_thread=False,
        )
        g.db.row_factory = sqlite3.Row
    return g.db


def close_db(_exception: Optional[BaseException] = None) -> None:
    """Cerrar la conexión almacenada en el contexto de Flask al terminar el request."""
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db() -> None:
    """Crear las tablas de reportes y usuarios si aún no existen."""
    conn = sqlite3.connect(current_app.config["DATABASE_PATH"])
    try:
        # Tabla de usuarios
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS usuarios (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                cedula TEXT UNIQUE NOT NULL,
                nombre TEXT NOT NULL,
                apellido TEXT NOT NULL,
                telefono TEXT UNIQUE NOT NULL,
                email TEXT,
                fecha_registro DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                activo INTEGER NOT NULL DEFAULT 1
            )
            """
        )
        
        # Tabla de reportes
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS reportes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                fecha DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                latitud REAL NOT NULL,
                longitud REAL NOT NULL,
                altitud REAL DEFAULT 0,
                alarma INTEGER NOT NULL DEFAULT 0,
                nota TEXT DEFAULT '',
                origen TEXT NOT NULL DEFAULT 'boton_panico',
                usuario_id INTEGER,
                tipo_emergencia TEXT,
                FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
            )
            """
        )
        conn.commit()
        _migrar_esquema_antiguo(conn)
        conn.commit()
    finally:
        conn.close()


def _migrar_esquema_antiguo(conn: sqlite3.Connection) -> None:
    """Actualizar tablas antiguas que usaban columnas lat/lon/alt."""
    columnas = {
        fila[1]: fila for fila in conn.execute("PRAGMA table_info(reportes)").fetchall()
    }

    renombres = [
        ("lat", "latitud"),
        ("lon", "longitud"),
        ("alt", "altitud"),
    ]

    for origen, destino in renombres:
        if origen in columnas and destino not in columnas:
            conn.execute(f'ALTER TABLE reportes RENAME COLUMN "{origen}" TO "{destino}"')

    columnas = {
        fila[1]: fila for fila in conn.execute("PRAGMA table_info(reportes)").fetchall()
    }
    if "altitud" not in columnas:
        conn.execute('ALTER TABLE reportes ADD COLUMN altitud REAL DEFAULT 0')
    if "nota" not in columnas:
        conn.execute("ALTER TABLE reportes ADD COLUMN nota TEXT DEFAULT ''")
    if "fecha" not in columnas:
        conn.execute(
            "ALTER TABLE reportes ADD COLUMN fecha DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP"
        )
    if "origen" not in columnas:
        conn.execute("ALTER TABLE reportes ADD COLUMN origen TEXT NOT NULL DEFAULT 'boton_panico'")
    if "usuario_id" not in columnas:
        conn.execute("ALTER TABLE reportes ADD COLUMN usuario_id INTEGER")
    if "tipo_emergencia" not in columnas:
        conn.execute("ALTER TABLE reportes ADD COLUMN tipo_emergencia TEXT")


# Almacenamiento temporal de códigos de verificación (en producción usar Redis o similar)
_codigos_verificacion: Dict[str, Dict[str, Any]] = {}


def generar_codigo_verificacion(telefono: str) -> str:
    """Generar un código de verificación de 6 dígitos."""
    import random
    codigo = str(random.randint(100000, 999999))
    _codigos_verificacion[telefono] = {
        "codigo": codigo,
        "timestamp": time.time(),
        "intentos": 0,
    }
    return codigo


def verificar_codigo(telefono: str, codigo: str) -> bool:
    """Verificar un código de verificación."""
    if telefono not in _codigos_verificacion:
        return False
    
    datos = _codigos_verificacion[telefono]
    # El código expira después de 10 minutos
    if time.time() - datos["timestamp"] > 600:
        del _codigos_verificacion[telefono]
        return False
    
    # Máximo 5 intentos
    if datos["intentos"] >= 5:
        del _codigos_verificacion[telefono]
        return False
    
    datos["intentos"] += 1
    
    if datos["codigo"] == codigo:
        del _codigos_verificacion[telefono]
        return True
    return False


def crear_usuario(cedula: str, nombre: str, apellido: str, telefono: str, email: Optional[str] = None) -> int:
    """Crear un nuevo usuario en la base de datos."""
    conn = get_db()
    try:
        cursor = conn.execute(
            """
            INSERT INTO usuarios (cedula, nombre, apellido, telefono, email)
            VALUES (?, ?, ?, ?, ?)
            """,
            (cedula, nombre, apellido, telefono, email),
        )
        conn.commit()
        return int(cursor.lastrowid)
    except sqlite3.IntegrityError as exc:
        if "cedula" in str(exc):
            raise ValueError("Ya existe un usuario con esta cédula")
        elif "telefono" in str(exc):
            raise ValueError("Ya existe un usuario con este teléfono")
        raise


def obtener_usuario_por_telefono(telefono: str) -> Optional[Dict[str, Any]]:
    """Obtener un usuario por su número de teléfono."""
    conn = get_db()
    fila = conn.execute(
        """
        SELECT id, cedula, nombre, apellido, telefono, email, fecha_registro, activo
        FROM usuarios
        WHERE telefono = ? AND activo = 1
        """,
        (telefono,),
    ).fetchone()
    return dict(fila) if fila else None


def obtener_usuario_por_id(usuario_id: int) -> Optional[Dict[str, Any]]:
    """Obtener un usuario por su ID."""
    conn = get_db()
    fila = conn.execute(
        """
        SELECT id, cedula, nombre, apellido, telefono, email, fecha_registro, activo
        FROM usuarios
        WHERE id = ? AND activo = 1
        """,
        (usuario_id,),
    ).fetchone()
    return dict(fila) if fila else None


def add_cors_headers(response):
    """Agregar headers CORS a las respuestas."""
    # Usar asignación directa para evitar duplicados
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
    response.headers["Access-Control-Max-Age"] = "3600"
    return response


def register_routes(app: Flask) -> None:
    """Registrar endpoints REST y vistas para el dashboard."""

    app.teardown_appcontext(close_db)
    
    # IMPORTANTE: Manejar OPTIONS ANTES de after_request para evitar problemas
    @app.before_request
    def handle_preflight():
        if request.method == "OPTIONS":
            response = jsonify({})
            add_cors_headers(response)
            return response
    
    # Agregar CORS a todas las respuestas de la API
    @app.after_request
    def after_request(response):
        if request.path.startswith("/api/"):
            add_cors_headers(response)
        return response

    @app.route("/")
    def index() -> str:
        """Renderizar el tablero principal con mapa y listado de eventos."""
        reportes = fetch_reportes(limit=current_app.config["MAX_REPORTES"])
        ultimo = reportes[0] if reportes else None
        return render_template("index.html", reportes=reportes, ultimo=ultimo)

    @app.get("/api/reportes")
    def api_reportes():
        """Devolver todos los reportes ordenados por fecha descendente."""
        reportes = fetch_reportes(limit=current_app.config["MAX_REPORTES"])
        return jsonify({"reportes": reportes})

    @app.get("/api/ultimo")
    def api_ultimo():
        """Devolver únicamente el reporte más reciente."""
        reportes = fetch_reportes(limit=1)
        if not reportes:
            return jsonify({"reporte": None}), 200
        return jsonify({"reporte": reportes[0]})

    @app.post("/api/insertar")
    def api_insertar():
        """Insertar un reporte manualmente vía petición HTTP POST."""
        payload = request.get_json(silent=True) or {}
        try:
            reporte = normalizar_payload(payload)
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400

        nuevo_id = insertar_reporte(reporte)
        reporte_creado = obtener_reporte_por_id(nuevo_id)
        return jsonify({"mensaje": "Reporte almacenado", "reporte": reporte_creado}), 201

    @app.route("/api/reportes/app", methods=["POST", "OPTIONS"])
    def api_reportes_app():
        """Endpoint para recibir reportes desde la app móvil."""
        # OPTIONS ya se maneja en before_request, no debería llegar aquí
        if request.method == "OPTIONS":
            response = jsonify({})
            add_cors_headers(response)
            return response

        # Obtener y validar el payload JSON
        if not request.is_json:
            return jsonify({"error": "El Content-Type debe ser application/json"}), 400
        
        payload = request.get_json(silent=True)
        if not payload:
            return jsonify({"error": "El cuerpo de la petición debe contener JSON válido."}), 400

        try:
            reporte = normalizar_payload_app(payload)
        except ValueError as exc:
            current_app.logger.warning(f"Error validando reporte de app: {exc}")
            return jsonify({"error": str(exc)}), 400
        except Exception as exc:
            current_app.logger.exception(f"Error inesperado procesando reporte de app: {exc}")
            return jsonify({"error": "Error interno del servidor al procesar el reporte"}), 500

        try:
            nuevo_id = insertar_reporte(reporte)
            reporte_creado = obtener_reporte_por_id(nuevo_id)
            
            current_app.logger.info(f"Reporte recibido desde app móvil (ID: {nuevo_id})")
            
            return jsonify({
                "mensaje": "Reporte recibido exitosamente",
                "reporte": reporte_creado,
                "id": nuevo_id
            }), 201
        except Exception as exc:
            current_app.logger.exception(f"Error insertando reporte en BD: {exc}")
            return jsonify({"error": "Error al guardar el reporte en la base de datos"}), 500

    # Endpoints de autenticación y usuarios
    @app.post("/api/auth/solicitar-codigo")
    def api_solicitar_codigo():
        """Solicitar código de verificación por teléfono."""
        payload = request.get_json(silent=True) or {}
        telefono = payload.get("telefono", "").strip()
        
        if not telefono:
            return jsonify({"error": "El teléfono es obligatorio"}), 400
        
        # Validar formato básico de teléfono (10 dígitos)
        if not telefono.isdigit() or len(telefono) < 10:
            return jsonify({"error": "El teléfono debe tener al menos 10 dígitos"}), 400
        
        codigo = generar_codigo_verificacion(telefono)
        # En producción, aquí se enviaría el código por SMS
        # Por ahora, lo devolvemos en la respuesta para desarrollo (NO hacer esto en producción)
        current_app.logger.info(f"Código de verificación para {telefono}: {codigo}")
        
        return jsonify({
            "mensaje": "Código de verificación generado",
            "codigo": codigo,  # SOLO PARA DESARROLLO - Eliminar en producción
        }), 200

    @app.post("/api/auth/verificar-codigo")
    def api_verificar_codigo():
        """Verificar código de verificación y hacer login."""
        payload = request.get_json(silent=True) or {}
        telefono = payload.get("telefono", "").strip()
        codigo = payload.get("codigo", "").strip()
        
        if not telefono or not codigo:
            return jsonify({"error": "Teléfono y código son obligatorios"}), 400
        
        if not verificar_codigo(telefono, codigo):
            return jsonify({"error": "Código inválido o expirado"}), 400
        
        # Buscar o crear usuario
        usuario = obtener_usuario_por_telefono(telefono)
        if not usuario:
            return jsonify({
                "mensaje": "Código verificado. Requiere registro.",
                "requiere_registro": True,
                "telefono": telefono,
            }), 200
        
        # Usuario existe, devolver datos (en producción usar JWT)
        return jsonify({
            "mensaje": "Login exitoso",
            "usuario": {
                "id": usuario["id"],
                "nombre": usuario["nombre"],
                "apellido": usuario["apellido"],
                "telefono": usuario["telefono"],
            },
            "requiere_registro": False,
        }), 200

    @app.post("/api/auth/registro")
    def api_registro():
        """Registrar un nuevo usuario."""
        payload = request.get_json(silent=True) or {}
        
        cedula = payload.get("cedula", "").strip()
        nombre = payload.get("nombre", "").strip()
        apellido = payload.get("apellido", "").strip()
        telefono = payload.get("telefono", "").strip()
        email = payload.get("email", "").strip() or None
        
        # Validaciones
        if not all([cedula, nombre, apellido, telefono]):
            return jsonify({"error": "Cédula, nombre, apellido y teléfono son obligatorios"}), 400
        
        if not telefono.isdigit() or len(telefono) < 10:
            return jsonify({"error": "El teléfono debe tener al menos 10 dígitos"}), 400
        
        try:
            usuario_id = crear_usuario(cedula, nombre, apellido, telefono, email)
            usuario = obtener_usuario_por_id(usuario_id)
            
            return jsonify({
                "mensaje": "Usuario registrado exitosamente",
                "usuario": {
                    "id": usuario["id"],
                    "nombre": usuario["nombre"],
                    "apellido": usuario["apellido"],
                    "telefono": usuario["telefono"],
                },
            }), 201
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400
        except Exception as exc:
            current_app.logger.exception(f"Error registrando usuario: {exc}")
            return jsonify({"error": "Error al registrar el usuario"}), 500


def fetch_reportes(limit: Optional[int] = None) -> List[Dict[str, Any]]:
    """Leer reportes de la base de datos, devolviendo los más recientes primero."""
    conn = get_db()
    limite_sql = f"LIMIT {int(limit)}" if limit else ""
    consulta = f"""
        SELECT r.id, r.fecha, r.latitud, r.longitud, r.altitud, r.alarma, r.nota, 
               r.origen, r.tipo_emergencia, r.usuario_id,
               u.nombre || ' ' || u.apellido as usuario_nombre
        FROM reportes r
        LEFT JOIN usuarios u ON r.usuario_id = u.id
        ORDER BY datetime(r.fecha) DESC
        {limite_sql}
    """
    filas = conn.execute(consulta).fetchall()
    return [dict(fila) for fila in filas]


def validar_coordenadas(latitud: float, longitud: float, altitud: float) -> None:
    """Validar que las coordenadas GPS estén en rangos válidos."""
    if not (-90.0 <= latitud <= 90.0):
        raise ValueError("La latitud debe estar entre -90 y 90 grados.")
    if not (-180.0 <= longitud <= 180.0):
        raise ValueError("La longitud debe estar entre -180 y 180 grados.")
    if not (-1000.0 <= altitud <= 20000.0):
        raise ValueError("La altitud debe estar entre -1000 y 20000 metros.")


def normalizar_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Validar y transformar el JSON recibido a la estructura interna de la base."""
    campos_obligatorios = ["lat", "lon", "alt", "alarm", "note"]
    faltantes = [campo for campo in campos_obligatorios if campo not in payload]
    if faltantes:
        raise ValueError(f"Faltan campos obligatorios: {', '.join(faltantes)}")

    try:
        latitud = float(payload["lat"])
        longitud = float(payload["lon"])
        altitud = float(payload["alt"])
        alarma = int(payload["alarm"])
    except (TypeError, ValueError) as exc:
        raise ValueError("Latitud, longitud, altitud y alarm deben ser numéricos.") from exc

    validar_coordenadas(latitud, longitud, altitud)

    if alarma not in (0, 1):
        raise ValueError("El campo alarm debe ser 0 o 1.")

    nota = str(payload.get("note", ""))
    fecha = payload.get("fecha")
    if fecha:
        try:
            fecha_obj = datetime.fromisoformat(str(fecha))
        except ValueError as exc:
            raise ValueError("La fecha debe estar en formato ISO 8601.") from exc
        fecha_iso = fecha_obj.isoformat()
    else:
        fecha_iso = datetime.utcnow().isoformat()

    return {
        "latitud": latitud,
        "longitud": longitud,
        "altitud": altitud,
        "alarma": alarma,
        "nota": nota,
        "fecha": fecha_iso,
        "origen": "boton_panico",
        "usuario_id": None,
        "tipo_emergencia": None,
    }


def normalizar_payload_app(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Validar y transformar el JSON de la app móvil a la estructura interna."""
    # Formato esperado de la app:
    # {
    #   "emergencyType": "fire" | "medical" | "police" | "accident" | "other",
    #   "locationData": { "latitude": float, "longitude": float, "altitude": float },
    #   "details": "texto descriptivo",
    #   "timestamp": "2024-01-15T10:30:00" (opcional)
    # }
    
    # Validar campos obligatorios
    if "locationData" not in payload:
        raise ValueError("Falta el campo obligatorio: locationData")
    
    location_data = payload["locationData"]
    if not isinstance(location_data, dict):
        raise ValueError("locationData debe ser un objeto")
    
    campos_ubicacion = ["latitude", "longitude"]
    faltantes = [campo for campo in campos_ubicacion if campo not in location_data]
    if faltantes:
        raise ValueError(f"Faltan campos en locationData: {', '.join(faltantes)}")

    try:
        latitud = float(location_data["latitude"])
        longitud = float(location_data["longitude"])
        altitud = float(location_data.get("altitude", 0.0))
    except (TypeError, ValueError) as exc:
        raise ValueError("Latitude, longitude y altitude deben ser numéricos.") from exc

    validar_coordenadas(latitud, longitud, altitud)

    # Si hay emergencyType, se considera alarma activa (1), si no, 0
    emergency_type = payload.get("emergencyType")
    alarma = 1 if emergency_type else 0

    # Construir la nota con el tipo de emergencia y detalles
    detalles = str(payload.get("details", "")).strip()
    tipo_emergencia = str(emergency_type) if emergency_type else ""
    
    if tipo_emergencia and detalles:
        nota = f"[{tipo_emergencia.upper()}] {detalles}"
    elif tipo_emergencia:
        nota = f"[{tipo_emergencia.upper()}] Reporte desde app móvil"
    elif detalles:
        nota = detalles
    else:
        nota = "Reporte desde app móvil"

    # Limitar longitud de la nota
    if len(nota) > 500:
        nota = nota[:497] + "..."

    fecha = payload.get("fecha") or payload.get("timestamp")
    if fecha:
        try:
            fecha_obj = datetime.fromisoformat(str(fecha))
        except ValueError as exc:
            raise ValueError("La fecha debe estar en formato ISO 8601.") from exc
        fecha_iso = fecha_obj.isoformat()
    else:
        fecha_iso = datetime.utcnow().isoformat()

    # Obtener usuario_id del payload si está disponible
    usuario_id = payload.get("usuario_id")
    if usuario_id:
        try:
            usuario_id = int(usuario_id)
            # Verificar que el usuario existe
            usuario = obtener_usuario_por_id(usuario_id)
            if not usuario:
                usuario_id = None
        except (TypeError, ValueError):
            usuario_id = None

    return {
        "latitud": latitud,
        "longitud": longitud,
        "altitud": altitud,
        "alarma": alarma,
        "nota": nota,
        "fecha": fecha_iso,
        "origen": "app_movil",
        "usuario_id": usuario_id,
        "tipo_emergencia": tipo_emergencia,
    }


def insertar_reporte(reporte: Dict[str, Any]) -> int:
    """Insertar un registro en la base de datos y devolver su ID."""
    conn = get_db()
    cursor = conn.execute(
        """
        INSERT INTO reportes (fecha, latitud, longitud, altitud, alarma, nota, origen, usuario_id, tipo_emergencia)
        VALUES (:fecha, :latitud, :longitud, :altitud, :alarma, :nota, :origen, :usuario_id, :tipo_emergencia)
        """,
        reporte,
    )
    conn.commit()
    return int(cursor.lastrowid)


def obtener_reporte_por_id(reporte_id: int) -> Dict[str, Any]:
    """Recuperar un registro por ID desde la base de datos."""
    conn = get_db()
    fila = conn.execute(
        """
        SELECT r.id, r.fecha, r.latitud, r.longitud, r.altitud, r.alarma, r.nota, 
               r.origen, r.tipo_emergencia, r.usuario_id,
               u.nombre || ' ' || u.apellido as usuario_nombre
        FROM reportes r
        LEFT JOIN usuarios u ON r.usuario_id = u.id
        WHERE r.id = ?
        """,
        (reporte_id,),
    ).fetchone()
    return dict(fila) if fila else {}


class SerialReader(threading.Thread):
    """Hilo dedicado a recibir datos JSON desde el puerto Serial."""

    def __init__(self, app: Flask) -> None:
        super().__init__(daemon=True)
        self.app = app
        self._stop_event = threading.Event()
        self._serial: Optional["serial.Serial"] = None  # type: ignore[name-defined]
        self._buffer = ""

    def run(self) -> None:
        """Abrir el puerto y procesar cada línea recibida del Arduino."""
        if serial is None:
            return

        while not self._stop_event.is_set():
            try:
                if self._serial is None or not self._serial.is_open:
                    self._abrir_serial()

                fragmento = self._serial.readline().decode("utf-8", errors="ignore")
                if not fragmento:
                    continue

                self._buffer += fragmento
                if "{" not in self._buffer:
                    self._buffer = ""
                    continue

                if self._buffer.count("{") > self._buffer.count("}"):
                    continue

                linea = self._buffer.strip()
                self._buffer = ""

                if not linea.endswith("}"):
                    cierre = linea.rfind("}")
                    if cierre == -1:
                        continue
                    linea = linea[: cierre + 1]

                self.app.logger.debug("Línea recibida: %s", linea)
                datos = json.loads(linea)
                reporte = normalizar_payload(datos)

                with self.app.app_context():
                    insertar_reporte(reporte)
                    self.app.logger.info("Reporte almacenado desde Serial.")
                    try:
                        if self._serial and self._serial.is_open:
                            self._serial.write(b"ACK\n")
                    except serial.SerialException as exc:  # type: ignore[attr-defined]
                        self.app.logger.warning("No se pudo enviar ACK al dispositivo: %s", exc)

            except json.JSONDecodeError:
                self.app.logger.warning("No se pudo decodificar JSON: %s", linea)
            except ValueError as exc:
                self.app.logger.warning("Datos inválidos: %s", exc)
            except serial.SerialException as exc:  # type: ignore[attr-defined]
                self.app.logger.error("Error de puerto Serial: %s", exc)
                self._cerrar_serial()
                time.sleep(2)
            except Exception as exc:  # pragma: no cover - protección adicional
                self.app.logger.exception("Fallo inesperado en hilo Serial: %s", exc)
                time.sleep(2)

        self._cerrar_serial()

    def stop(self) -> None:
        """Solicitar la detención del hilo de lectura."""
        self._stop_event.set()

    def _abrir_serial(self) -> None:
        """Intentar abrir el puerto Serial configurado."""
        if serial is None:
            return

        if self._serial and self._serial.is_open:
            return

        self.app.logger.info(
            "Intentando abrir puerto Serial %s @ %s baudios",
            self.app.config["SERIAL_PORT"],
            self.app.config["SERIAL_BAUD"],
        )
        self._serial = serial.Serial(  # type: ignore[attr-defined]
            port=self.app.config["SERIAL_PORT"],
            baudrate=self.app.config["SERIAL_BAUD"],
            timeout=self.app.config["SERIAL_TIMEOUT"],
        )
        time.sleep(2)
        self.app.logger.info("Puerto Serial abierto correctamente.")

    def _cerrar_serial(self) -> None:
        """Cerrar el puerto Serial si se encuentra abierto."""
        if self._serial and self._serial.is_open:
            self._serial.close()
            self.app.logger.info("Puerto Serial cerrado.")


def detener_componentes(app: Flask) -> None:
    """Detener recursos auxiliares al finalizar la aplicación."""
    lector = getattr(app, "serial_reader", None)
    if lector and lector.is_alive():
        lector.stop()
        lector.join(timeout=3)
        app.logger.info("Hilo Serial detenido.")


app = create_app()
atexit.register(detener_componentes, app)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
    # En producción, usar host="127.0.0.1" y dejar que Nginx haga el proxy
    # En desarrollo, usar host="0.0.0.0" para acceso desde red local
    debug_mode = os.getenv("FLASK_DEBUG", "false").lower() == "true"
    host = "127.0.0.1" if not debug_mode else "0.0.0.0"
    try:
        app.run(debug=debug_mode, use_reloader=False, host=host, port=int(os.getenv("PORT", "5000")))
    finally:
        detener_componentes(app)

