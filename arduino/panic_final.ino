// panic_final.ino

#include <SoftwareSerial.h>

SoftwareSerial sim(7, 8); // RX, TX SIM808

// Pines (ajusta si necesario)
const int PIN_PANIC = 2;    // D2
const int PIN_RESET = 5;    // D5
const int PIN_LED_BLUE = 3;
const int PIN_LED_GREEN = 4;
const int PIN_LED_RED = 11;
const int PIN_BUZZER = 6;

bool alarmState = false;
unsigned long lastButtonMillis = 0;
const unsigned long debounceMs = 200;
unsigned long lastGpsSend = 0;
const unsigned long GPS_PERIOD = 15000UL; // 15s entre reportes GPS
float lastLat = 0.0, lastLon = 0.0;
const float POS_THRES = 0.00001; // umbral de movimiento para reportar

// Variables para diagnóstico GPS
unsigned long lastGpsDiagnostic = 0;
const unsigned long GPS_DIAGNOSTIC_INTERVAL = 30000UL; // Cada 30 segundos

void setup() {
  Serial.begin(9600);
  sim.begin(9600);
  pinMode(PIN_PANIC, INPUT_PULLUP);
  pinMode(PIN_RESET, INPUT_PULLUP);

  pinMode(PIN_LED_BLUE, OUTPUT);
  pinMode(PIN_LED_GREEN, OUTPUT);
  pinMode(PIN_LED_RED, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);

  digitalWrite(PIN_LED_BLUE, LOW);
  digitalWrite(PIN_LED_GREEN, LOW);
  digitalWrite(PIN_LED_RED, LOW);
  digitalWrite(PIN_BUZZER, LOW);

  // iniciar SIM y GPS
  Serial.println("[INIT] Inicializando SIM808...");
  sim.println("AT");
  delay(150);
  while (sim.available()) sim.read();

  sim.println("ATE0"); // Desactivar eco
  delay(150);
  while (sim.available()) sim.read();

  sim.println("AT+CGNSPWR=1");
  delay(400);
  while (sim.available()) sim.read();

  sim.println("AT+CGNSSEQ=RMC");
  delay(200);
  while (sim.available()) sim.read();

  sim.println("AT+CGNSMOD=1"); // Modo standalone
  delay(200);
  while (sim.available()) sim.read();

  Serial.println("[INIT] SIM808 listo (GPS encendido)");
  Serial.println("[GPS] Esperando señal satelital...");
  Serial.println("[GPS] El primer fix puede tardar 1-5 minutos");
  Serial.println("[GPS] Coloca el módulo cerca de una ventana o al aire libre");
}

String readFromSIM(unsigned long timeoutMs) {
  unsigned long start = millis();
  String s = "";
  while (millis() - start < timeoutMs) {
    while (sim.available()) {
      s += (char)sim.read();
    }
    delay(10);
  }
  return s;
}

String findCGNSINFLine(unsigned long timeoutTotal) {
  unsigned long start = millis();
  String buf = "";
  while (millis() - start < timeoutTotal) {
    buf += readFromSIM(200);
    int i = buf.indexOf("+CGNSINF:");
    if (i >= 0) {
      int e = buf.indexOf('\n', i);
      if (e >= 0) {
        String line = buf.substring(i, e);
        line.replace("\r", "");
        // verificar que tiene al menos 6 campos (comas)
        int commas = 0;
        for (unsigned int k=0;k<line.length();k++) if (line[k]==',') commas++;
        if (commas >= 5) return line;
      }
    }
    delay(50);
  }
  return String("");
}

bool parseCGNSINF(const String &line, float &lat, float &lon, float &alt, bool &hasFix, int &satsInView, int &satsUsed) {
  if (line.length() == 0) return false;
  int p = line.indexOf(':');
  if (p < 0) return false;
  String payload = line.substring(p+1);
  payload.trim();
  // tokenizar por comas
  const int MAXTOK = 30;
  String tok[MAXTOK];
  int t = 0;
  String cur = "";
  for (unsigned int i=0;i<payload.length();i++){
    char c = payload[i];
    if (c==',') {
      if (t < MAXTOK) tok[t++] = cur;
      cur = "";
    } else cur += c;
  }
  if (cur.length()>0 && t < MAXTOK) tok[t++] = cur;
  if (t < 6) return false;

  // tokens[0] = GNSS run status (1=on, 0=off)
  // tokens[1] = Fix status (1=fix, 0=no fix)
  // tokens[2] = UTC date & time
  // tokens[3] = Latitude
  // tokens[4] = Longitude
  // tokens[5] = MSL Altitude
  // tokens[14] = Satellites in view
  // tokens[15] = Satellites used

  int gnssStatus = tok[0].toInt();
  int fix = tok[1].toInt();
  hasFix = (fix == 1 && gnssStatus == 1);

  lat = tok[3].toFloat();
  lon = tok[4].toFloat();
  alt = tok[5].toFloat();

  // Obtener información de satélites si está disponible
  if (t > 14) {
    satsInView = tok[14].length() > 0 ? tok[14].toInt() : 0;
  } else {
    satsInView = 0;
  }
  if (t > 15) {
    satsUsed = tok[15].length() > 0 ? tok[15].toInt() : 0;
  } else {
    satsUsed = 0;
  }

  return true;
}

void sendJSON(float lat, float lon, float alt, int alarm, const String &note) {
  // No enviamos ts; el server la asigna
  Serial.print("{\"alarm\":"); Serial.print(alarm);
  Serial.print(",\"lat\":"); Serial.print(lat,6);
  Serial.print(",\"lon\":"); Serial.print(lon,6);
  Serial.print(",\"alt\":"); Serial.print(alt,2);
  Serial.print(",\"note\":\""); Serial.print(note);
  Serial.println("\"}");
}

void activatePhysicalAlarm() {
  digitalWrite(PIN_LED_RED, HIGH);
  digitalWrite(PIN_BUZZER, HIGH);
  digitalWrite(PIN_LED_BLUE, LOW);
  digitalWrite(PIN_LED_GREEN, LOW);
}

void deactivatePhysicalAlarm() {
  digitalWrite(PIN_LED_RED, LOW);
  digitalWrite(PIN_BUZZER, LOW);
  // indica online con azul encendido
  digitalWrite(PIN_LED_BLUE, HIGH);
  digitalWrite(PIN_LED_GREEN, LOW);
}

void loop() {
  unsigned long now = millis();

  // botones (INPUT_PULLUP: LOW = presionado)
  bool panicPressed = (digitalRead(PIN_PANIC) == LOW);
  bool resetPressed = (digitalRead(PIN_RESET) == LOW);
  if ((panicPressed || resetPressed) && (now - lastButtonMillis > debounceMs)) {
    lastButtonMillis = now;
    if (panicPressed) {
      if (!alarmState) {
        alarmState = true;
        Serial.println("BOTON_PANICO");
        sendJSON(0.0,0.0,0.0,1,"BOTON_PANICO");
        activatePhysicalAlarm();
      }
    }
    if (resetPressed) {
      if (alarmState) {
        alarmState = false;
        Serial.println("BOTON_RESET");
        sendJSON(0.0,0.0,0.0,0,"BOTON_RESET");
        deactivatePhysicalAlarm();
      } else {
        Serial.println("BOTON_RESET_NO_ALARMA");
        sendJSON(0.0,0.0,0.0,0,"BOTON_RESET_NO_ALARMA");
      }
    }
  }

  // leer comandos desde PC (ARM/RESET)
  if (Serial.available()) {
    String cmd = Serial.readStringUntil('\n');
    cmd.trim();
    if (cmd.equalsIgnoreCase("ARM")) {
      alarmState = true;
      sendJSON(0.0,0.0,0.0,1,"ARM_from_PC");
      activatePhysicalAlarm();
    } else if (cmd.equalsIgnoreCase("RESET")) {
      alarmState = false;
      sendJSON(0.0,0.0,0.0,0,"RESET_from_PC");
      deactivatePhysicalAlarm();
    }
  }

  // pedir GPS periódicamente (solo si pasaron GPS_PERIOD)
  if (now - lastGpsSend >= GPS_PERIOD) {
    lastGpsSend = now;
    sim.println("AT+CGNSINF");
    String line = findCGNSINFLine(1500);
    float lat=0, lon=0, alt=0; 
    bool hasFix=false;
    int satsInView=0, satsUsed=0;
    
    if (parseCGNSINF(line, lat, lon, alt, hasFix, satsInView, satsUsed)) {
      // Mostrar diagnóstico periódicamente
      if (now - lastGpsDiagnostic >= GPS_DIAGNOSTIC_INTERVAL) {
        lastGpsDiagnostic = now;
        Serial.print("[GPS] Estado: ");
        Serial.print(hasFix ? "FIX ✅" : "SIN FIX ⚠️");
        Serial.print(" | Satélites vista: ");
        Serial.print(satsInView);
        Serial.print(" | Satélites usados: ");
        Serial.println(satsUsed);
        
        if (!hasFix) {
          Serial.println("[GPS] 💡 Consejo: Coloca el módulo cerca de una ventana o al aire libre");
          Serial.println("[GPS] 💡 El primer fix puede tardar varios minutos (cold start)");
        }
      }

      // enviar solo si hay fix y cambio suficiente o si alarma activa
      bool moved = (fabs(lat - lastLat) > POS_THRES) || (fabs(lon - lastLon) > POS_THRES);
      if (hasFix && (moved || alarmState)) {
        lastLat = lat; lastLon = lon;
        Serial.print("[GPS] ✅ Coordenadas: Lat=");
        Serial.print(lat, 6);
        Serial.print(", Lon=");
        Serial.print(lon, 6);
        Serial.print(", Alt=");
        Serial.print(alt, 2);
        Serial.println("m");
        sendJSON(lat, lon, alt, alarmState?1:0, "gps_fix");
      } else if (alarmState && !hasFix) {
        // si hay alarma y no hay fix, igual informar (opcional)
        sendJSON(0.0,0.0,0.0,1,"alarm_no_fix");
      }
    } else {
      // Sin línea completa: mostrar diagnóstico ocasionalmente
      if (now - lastGpsDiagnostic >= GPS_DIAGNOSTIC_INTERVAL) {
        lastGpsDiagnostic = now;
        Serial.println("[GPS] ⚠️ No se recibió respuesta completa del GPS");
        Serial.println("[GPS] Verifica conexiones y que el módulo esté encendido");
      }
    }
  }

  // estado leds si no hay alarma
  if (!alarmState) {
    digitalWrite(PIN_LED_BLUE, HIGH); // online
    digitalWrite(PIN_LED_RED, LOW);
    digitalWrite(PIN_BUZZER, LOW);
  }

  delay(50);
}


