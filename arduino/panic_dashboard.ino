/*
  Sistema de botón de pánico con módulo SIM808 (Development Board)
  ---------------------------------------------------------------
  • Usa SoftwareSerial en los pines 7 (RX) y 8 (TX) para hablar con el SIM808.
  • Enciende el GPS con AT+CGNSPWR=1 y consulta coordenadas cada 5 s con AT+CGNSINF.
  • Maneja botones con antirrebote por software (activos en LOW).
  • Controla LEDs y buzzer según el estado de la alarma.
  • Envía reportes JSON con latitud, longitud, altitud y estado de la alarma.
*/

#include <SoftwareSerial.h>
#include <string.h>
#include <stdlib.h>

// ------------------------- Configuración hardware -------------------------
const uint8_t PIN_SER_RX = 7;  // Arduino escucha al SIM808 (GPS_TX)
const uint8_t PIN_SER_TX = 8;  // Arduino transmite al SIM808 (GPS_RX)

const uint8_t PIN_BOTON_PANICO = 2;
const uint8_t PIN_LED_AZUL     = 3;
const uint8_t PIN_LED_VERDE    = 4;
const uint8_t PIN_BOTON_RESET  = 5;
const uint8_t PIN_BUZZER       = 6;
const uint8_t PIN_LED_ROJO     = 11;

// ------------------------- Tiempos y constantes ---------------------------
const unsigned long INTERVALO_GPS_MS      = 5000UL;
const unsigned long ANTIRREBOTE_MS        = 50UL;
const unsigned long RESET_CORTO_MAX_MS    = 600UL;
const unsigned long RESET_LARGO_MIN_MS    = 2000UL;
const unsigned long ACK_TIMEOUT_MS        = 5000UL;
const unsigned long BLINK_ENVIO_MS        = 200UL;
const unsigned long FEEDBACK_STEP_MS      = 200UL;
const unsigned long FAILURE_PAUSA_MS      = 1500UL;

// ------------------------- Enumerados de estado ---------------------------
enum AlarmMode {
  MODE_NORMAL,
  MODE_ALARM_ACTIVE,
  MODE_FAILURE
};

enum SendState {
  SEND_IDLE,
  SEND_WAITING_ACK,
  SEND_SUCCESS_FEEDBACK,
  SEND_FAILURE_FEEDBACK
};

// ------------------------- Variables globales -----------------------------
SoftwareSerial simSerial(PIN_SER_RX, PIN_SER_TX);

AlarmMode mode = MODE_NORMAL;
SendState sendState = SEND_IDLE;
bool envioRealizado = false;

bool botonPanicoPrevio = HIGH;
unsigned long ultimoCambioPanico = 0;

bool botonResetPrevio = HIGH;
unsigned long resetPressTimestamp = 0;

unsigned long ultimoGPS = 0;

// Blink y feedback
double latitudActual = 0.0;
double longitudActual = 0.0;
double altitudActual = 0.0;
bool coordenadasValidas = false;

unsigned long blinkEnvioTimer = 0;
bool blinkEnvioEstado = false;

unsigned long successTimer = 0;
uint8_t successStep = 0;

unsigned long failureTimer = 0;
uint8_t failureStep = 0;

unsigned long ackDeadline = 0;
char ackBuffer[8];
uint8_t ackIndex = 0;

// ------------------------- Prototipos -------------------------------------
void establecerModoNormal();
void iniciarAlarmaActiva();
void iniciarEnvio();
void iniciarExitoFeedback();
void iniciarFallo();
void procesarBotones();
bool leerBotonConAntirrebote(uint8_t pin, bool &estadoPrevio, unsigned long &ultimoCambio);
void gestionarResetCorto();
void actualizarIndicadores();
void gestionarExito(unsigned long now);
void gestionarFallo(unsigned long now);
void procesarAck();

void encenderGPS();
void actualizarGPS();
bool obtenerCoordenadasDesdeRespuesta(const String &respuesta);
void enviarReporteJson(bool alarma, const char *nota);
void limpiarSerialBuffer();

// ------------------------- SETUP ------------------------------------------
void setup() {
  Serial.begin(9600);
  simSerial.begin(9600);

  pinMode(PIN_BOTON_PANICO, INPUT_PULLUP);
  pinMode(PIN_BOTON_RESET, INPUT_PULLUP);
  pinMode(PIN_LED_AZUL, OUTPUT);
  pinMode(PIN_LED_VERDE, OUTPUT);
  pinMode(PIN_LED_ROJO, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);

  establecerModoNormal();
  encenderGPS();

  Serial.println(F("Sistema iniciado, GPS encendido y en espera de señal satelital..."));
}

// ------------------------- LOOP -------------------------------------------
void loop() {
  procesarBotones();

  if (millis() - ultimoGPS >= INTERVALO_GPS_MS) {
    ultimoGPS = millis();
    actualizarGPS();
  }

  if (sendState == SEND_WAITING_ACK) {
    procesarAck();
  }

  actualizarIndicadores();
}

// ------------------------- Gestión de estados -----------------------------
void establecerModoNormal() {
  mode = MODE_NORMAL;
  sendState = SEND_IDLE;
  envioRealizado = false;
  ackIndex = 0;

  digitalWrite(PIN_LED_AZUL, HIGH);
  digitalWrite(PIN_LED_VERDE, LOW);
  digitalWrite(PIN_LED_ROJO, LOW);
  digitalWrite(PIN_BUZZER, LOW);
}

void iniciarAlarmaActiva() {
  mode = MODE_ALARM_ACTIVE;
  sendState = SEND_IDLE;
  envioRealizado = false;

  digitalWrite(PIN_LED_AZUL, LOW);
  digitalWrite(PIN_LED_VERDE, LOW);
  digitalWrite(PIN_LED_ROJO, HIGH);
  digitalWrite(PIN_BUZZER, HIGH);  // alarma sonora continua
}

void iniciarEnvio() {
  envioRealizado = true;
  sendState = SEND_WAITING_ACK;
  ackIndex = 0;
  ackDeadline = millis() + ACK_TIMEOUT_MS;
  blinkEnvioTimer = millis();
  blinkEnvioEstado = true;

  Serial.println(F("[ENVIO] Iniciando envío de reporte..."));
  enviarReporteJson(true, "Boton de panico presionado");
}

void iniciarExitoFeedback() {
  sendState = SEND_SUCCESS_FEEDBACK;
  successStep = 0;
  successTimer = millis();
  Serial.println(F("[ENVIO] ACK recibido ✅"));
}

void iniciarFallo() {
  mode = MODE_FAILURE;
  sendState = SEND_FAILURE_FEEDBACK;
  failureStep = 0;
  failureTimer = millis();
  envioRealizado = true;
  Serial.println(F("[ENVIO] SIN ACK ❌"));
}

// ------------------------- Botones ----------------------------------------
void procesarBotones() {
  if (leerBotonConAntirrebote(PIN_BOTON_PANICO, botonPanicoPrevio, ultimoCambioPanico)) {
    if (mode == MODE_NORMAL) {
      iniciarAlarmaActiva();
      Serial.println(F("ALERTA ACTIVADA 🔴"));
    }
  }

  bool estadoReset = digitalRead(PIN_BOTON_RESET);
  unsigned long ahora = millis();

  if (estadoReset == LOW && botonResetPrevio == HIGH) {
    resetPressTimestamp = ahora;
  } else if (estadoReset == HIGH && botonResetPrevio == LOW) {
    unsigned long duracion = ahora - resetPressTimestamp;
    if (duracion >= RESET_LARGO_MIN_MS) {
      Serial.println(F("[RESET] Reinicio completo del sistema."));
      establecerModoNormal();
    } else if (duracion <= RESET_CORTO_MAX_MS) {
      gestionarResetCorto();
    }
  }

  botonResetPrevio = estadoReset;
}

bool leerBotonConAntirrebote(uint8_t pin, bool &estadoPrevio, unsigned long &ultimoCambio) {
  bool lectura = digitalRead(pin);
  if (lectura != estadoPrevio && (millis() - ultimoCambio) > ANTIRREBOTE_MS) {
    ultimoCambio = millis();
    estadoPrevio = lectura;
    return lectura == LOW;
  }
  return false;
}

void gestionarResetCorto() {
  if (mode == MODE_ALARM_ACTIVE && !envioRealizado) {
    iniciarEnvio();
  } else if (mode == MODE_FAILURE) {
    Serial.println(F("[RESET] Sistema en fallo. Mantén 2 s para reiniciar."));
  } else if (mode == MODE_ALARM_ACTIVE && envioRealizado) {
    Serial.println(F("[RESET] Ya se envió un reporte en este ciclo."));
  }
}

// ------------------------- Indicadores visuales ---------------------------
void actualizarIndicadores() {
  unsigned long ahora = millis();

  if (mode == MODE_NORMAL) {
    digitalWrite(PIN_LED_AZUL, HIGH);
    digitalWrite(PIN_LED_VERDE, LOW);
    digitalWrite(PIN_LED_ROJO, LOW);
    digitalWrite(PIN_BUZZER, LOW);
    return;
  }

  if (mode == MODE_ALARM_ACTIVE) {
    digitalWrite(PIN_LED_ROJO, HIGH);

    if (sendState == SEND_WAITING_ACK) {
      if (ahora - blinkEnvioTimer >= BLINK_ENVIO_MS) {
        blinkEnvioTimer = ahora;
        blinkEnvioEstado = !blinkEnvioEstado;
      }
      digitalWrite(PIN_LED_AZUL, blinkEnvioEstado ? HIGH : LOW);
      digitalWrite(PIN_LED_VERDE, LOW);
      digitalWrite(PIN_BUZZER, HIGH);

    } else if (sendState == SEND_SUCCESS_FEEDBACK) {
      gestionarExito(ahora);

    } else {
      digitalWrite(PIN_LED_AZUL, LOW);
      digitalWrite(PIN_LED_VERDE, LOW);
      digitalWrite(PIN_BUZZER, HIGH);
    }
    return;
  }

  gestionarFallo(ahora);  // MODE_FAILURE
}

void gestionarExito(unsigned long ahora) {
  if (successStep >= 6) {
    digitalWrite(PIN_LED_AZUL, LOW);
    digitalWrite(PIN_LED_VERDE, LOW);
    digitalWrite(PIN_BUZZER, HIGH);
    sendState = SEND_IDLE;
    return;
  }

  if (ahora - successTimer >= FEEDBACK_STEP_MS) {
    successTimer = ahora;
    successStep++;
  }

  bool activo = (successStep % 2 == 0);
  digitalWrite(PIN_LED_AZUL, activo ? HIGH : LOW);
  digitalWrite(PIN_LED_VERDE, activo ? HIGH : LOW);
  digitalWrite(PIN_BUZZER, activo ? HIGH : LOW);
}

void gestionarFallo(unsigned long ahora) {
  digitalWrite(PIN_LED_ROJO, LOW);
  digitalWrite(PIN_LED_AZUL, LOW);

  if (failureStep < 6) {
    bool activo = (failureStep % 2 == 0);
    digitalWrite(PIN_LED_VERDE, activo ? HIGH : LOW);
    digitalWrite(PIN_BUZZER, activo ? HIGH : LOW);
    if (ahora - failureTimer >= FEEDBACK_STEP_MS) {
      failureTimer = ahora;
      failureStep++;
    }
  } else {
    digitalWrite(PIN_LED_VERDE, LOW);
    digitalWrite(PIN_BUZZER, LOW);
    if (ahora - failureTimer >= FAILURE_PAUSA_MS) {
      failureTimer = ahora;
      failureStep = 0;
    }
  }
}

// ------------------------- Comunicación con backend -----------------------
void procesarAck() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\r' || c == '\n') {
      if (ackIndex > 0) {
        ackBuffer[ackIndex] = '\0';
        if (strcmp(ackBuffer, "ACK") == 0) {
          iniciarExitoFeedback();
        } else if (strcmp(ackBuffer, "NACK") == 0) {
          iniciarFallo();
        }
        ackIndex = 0;
      }
    } else if (ackIndex < sizeof(ackBuffer) - 1) {
      ackBuffer[ackIndex++] = c;
    }
  }

  if (sendState == SEND_WAITING_ACK && millis() > ackDeadline) {
    iniciarFallo();
  }
}

// ------------------------- GPS y reportes ---------------------------------
void encenderGPS() {
  limpiarSerialBuffer();
  
  // Desactivar eco de comandos
  simSerial.println(F("ATE0"));
  delay(200);
  limpiarSerialBuffer();

  // Verificar comunicación
  simSerial.println(F("AT"));
  delay(200);
  limpiarSerialBuffer();

  // Encender GPS
  simSerial.println(F("AT+CGNSPWR=1"));
  delay(500);
  limpiarSerialBuffer();

  // Configurar formato de salida (RMC = Recommended Minimum)
  simSerial.println(F("AT+CGNSSEQ=RMC"));
  delay(200);
  limpiarSerialBuffer();

  // Configurar modo de navegación (1=standalone, 2=MS-based, 3=MS-assisted)
  simSerial.println(F("AT+CGNSMOD=1"));
  delay(200);
  limpiarSerialBuffer();

  Serial.println(F("[GPS] Módulo GPS inicializado. Esperando señal satelital..."));
  Serial.println(F("[GPS] ⏱️ El primer fix puede tardar 1-5 minutos"));
  Serial.println(F("[GPS] 📍 Coloca el módulo cerca de una ventana o al aire libre"));
}

void actualizarGPS() {
  limpiarSerialBuffer();
  simSerial.println(F("AT+CGNSINF"));
  delay(300);  // Dar más tiempo para respuesta

  String respuesta = "";
  unsigned long timeout = millis() + 500;
  while (millis() < timeout && simSerial.available()) {
    respuesta += simSerial.readStringUntil('\n');
    respuesta += '\n';
  }

  // Solo mostrar respuesta completa si hay error o para debug
  static unsigned long ultimoDebug = 0;
  if (millis() - ultimoDebug > 10000) {  // Cada 10 segundos
    ultimoDebug = millis();
    Serial.print(F("[GPS] Respuesta: "));
    Serial.println(respuesta);
  }

  coordenadasValidas = obtenerCoordenadasDesdeRespuesta(respuesta);

  if (coordenadasValidas) {
    Serial.print(F("[GPS] ✅ FIX OBTENIDO -> Lat: "));
    Serial.print(latitudActual, 6);
    Serial.print(F(", Lon: "));
    Serial.print(longitudActual, 6);
    Serial.print(F(", Alt: "));
    Serial.print(altitudActual, 2);
    Serial.println(F(" m"));
  }
}

bool obtenerCoordenadasDesdeRespuesta(const String &respuesta) {
  int indice = respuesta.indexOf(F("+CGNSINF:"));
  if (indice == -1) {
    return false;
  }

  int finLinea = respuesta.indexOf('\n', indice);
  if (finLinea == -1) {
    finLinea = respuesta.length();
  }

  String datos = respuesta.substring(indice + 9, finLinea);
  datos.trim();
  datos.replace("\r", "");

  char buffer[200];
  datos.toCharArray(buffer, sizeof(buffer));

  char *tokens[20] = {nullptr};
  uint8_t count = 0;
  char *token = strtok(buffer, ",");
  while (token && count < 20) {
    tokens[count++] = token;
    token = strtok(nullptr, ",");
  }

  if (count < 6) {
    return false;
  }

  // tokens[0] = GNSS run status (1=on, 0=off)
  // tokens[1] = Fix status (1=fix, 0=no fix)
  // tokens[2] = UTC date & time
  // tokens[3] = Latitude
  // tokens[4] = Longitude
  // tokens[5] = MSL Altitude
  // tokens[14] = Satellites in view
  // tokens[15] = Satellites used

  // Mostrar información de diagnóstico
  if (count >= 16) {
    Serial.print(F("[GPS] Estado: GNSS="));
    Serial.print(tokens[0]);
    Serial.print(F(", Fix="));
    Serial.print(tokens[1]);
    Serial.print(F(", Satélites vista="));
    Serial.print(tokens[14] ? tokens[14] : "0");
    Serial.print(F(", Satélites usados="));
    Serial.println(tokens[15] ? tokens[15] : "0");
  }

  // Verificar que GNSS esté corriendo y tenga fix
  if (strcmp(tokens[0], "1") != 0) {
    Serial.println(F("[GPS] GNSS no está activo"));
    return false;
  }

  if (strcmp(tokens[1], "1") != 0) {
    // Sin fix aún - mostrar ayuda
    static unsigned long ultimoMensajeAyuda = 0;
    if (millis() - ultimoMensajeAyuda > 30000) {  // Cada 30 segundos
      ultimoMensajeAyuda = millis();
      Serial.println(F("[GPS] ⚠️ Esperando señal satelital..."));
      Serial.println(F("[GPS] 💡 Consejo: Coloca el módulo cerca de una ventana o al aire libre"));
      Serial.println(F("[GPS] 💡 El primer fix puede tardar varios minutos"));
    }
    return false;
  }

  // Verificar que las coordenadas no estén vacías
  if (strlen(tokens[3]) == 0 || strlen(tokens[4]) == 0) {
    return false;
  }

  latitudActual  = atof(tokens[3]);
  longitudActual = atof(tokens[4]);
  altitudActual  = atof(tokens[5]);

  // Validar que las coordenadas sean razonables (no 0,0)
  if (latitudActual == 0.0 && longitudActual == 0.0) {
    return false;
  }

  return true;
}

void enviarReporteJson(bool alarma, const char *nota) {
  const double lat = coordenadasValidas ? latitudActual : 0.0;
  const double lon = coordenadasValidas ? longitudActual : 0.0;
  const double alt = coordenadasValidas ? altitudActual : 0.0;

  char latBuf[16];
  char lonBuf[16];
  char altBuf[16];
  dtostrf(lat, 0, 6, latBuf);
  dtostrf(lon, 0, 6, lonBuf);
  dtostrf(alt, 0, 2, altBuf);

  char json[200];
  snprintf(
      json,
      sizeof(json),
      "{\"lat\":%s,\"lon\":%s,\"alt\":%s,\"alarm\":%d,\"note\":\"%s\"}",
      latBuf,
      lonBuf,
      altBuf,
      alarma ? 1 : 0,
      nota);
  Serial.println(json);
}

void limpiarSerialBuffer() {
  while (simSerial.available()) {
    simSerial.read();
  }
}

