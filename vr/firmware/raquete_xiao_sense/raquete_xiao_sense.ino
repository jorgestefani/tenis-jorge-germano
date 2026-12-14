// =====================================================================
//  Raquete com sensor — Treinador VR (Tênis Jorge e Germano)
//  Placa: Seeed Studio XIAO nRF52840 Sense (alternativa menor, precisa soldar a bateria)
//
//  Arduino IDE:
//    Placas: "Seeed nRF52 mbed-enabled Boards" -> "Seeed XIAO BLE Sense - nRF52840"
//      (URL em Preferências: https://files.seeedstudio.com/arduino/package_seeeduino_boards_index.json)
//    Bibliotecas: "ArduinoBLE" e "Seeed Arduino LSM6DS3"
//  Esta placa não tem botão livre: para recentrar dê duas batidinhas leves no aro
//  com a raquete parada, ou toque na tela do celular.
// =====================================================================
#include <ArduinoBLE.h>
#include <LSM6DS3.h>
#include <Wire.h>

#define SVC_UUID "6e7a0001-2c1d-4b3a-9f8e-7a6b5c4d3e2f"
#define CHR_UUID "6e7a0002-2c1d-4b3a-9f8e-7a6b5c4d3e2f"
#define NOME_BLE "Raquete-Tenis"

LSM6DS3 imu(I2C_MODE, 0x6A);
BLEService svc(SVC_UUID);
BLECharacteristic chr(CHR_UUID, BLERead | BLENotify, 18, true);

float q0 = 1, q1 = 0, q2 = 0, q3 = 0, beta = 2.0f;
float bgx = 0, bgy = 0, bgz = 0, picoAcc = 0;
uint8_t botoes = 0, seq = 0;

void madgwick(float gx, float gy, float gz, float ax, float ay, float az, float dt) {
  float qDot1 = 0.5f * (-q1 * gx - q2 * gy - q3 * gz);
  float qDot2 = 0.5f * (q0 * gx + q2 * gz - q3 * gy);
  float qDot3 = 0.5f * (q0 * gy - q1 * gz + q3 * gx);
  float qDot4 = 0.5f * (q0 * gz + q1 * gy - q2 * gx);
  float an = sqrtf(ax * ax + ay * ay + az * az);
  if (an > 0.85f && an < 1.15f) {   // só corrige com a gravidade quando a raquete não está acelerando
    ax /= an; ay /= an; az /= an;
    float _2q0 = 2 * q0, _2q1 = 2 * q1, _2q2 = 2 * q2, _2q3 = 2 * q3, _4q0 = 4 * q0, _4q1 = 4 * q1, _4q2 = 4 * q2;
    float _8q1 = 8 * q1, _8q2 = 8 * q2, q0q0 = q0 * q0, q1q1 = q1 * q1, q2q2 = q2 * q2, q3q3 = q3 * q3;
    float s0 = _4q0 * q2q2 + _2q2 * ax + _4q0 * q1q1 - _2q1 * ay;
    float s1 = _4q1 * q3q3 - _2q3 * ax + 4 * q0q0 * q1 - _2q0 * ay - _4q1 + _8q1 * q1q1 + _8q1 * q2q2 + _4q1 * az;
    float s2 = 4 * q0q0 * q2 + _2q0 * ax + _4q2 * q3q3 - _2q3 * ay - _4q2 + _8q2 * q1q1 + _8q2 * q2q2 + _4q2 * az;
    float s3 = 4 * q1q1 * q3 - _2q1 * ax + 4 * q2q2 * q3 - _2q2 * ay;
    float sn = sqrtf(s0 * s0 + s1 * s1 + s2 * s2 + s3 * s3);
    if (sn > 0) { s0 /= sn; s1 /= sn; s2 /= sn; s3 /= sn;
      qDot1 -= beta * s0; qDot2 -= beta * s1; qDot3 -= beta * s2; qDot4 -= beta * s3; }
  }
  q0 += qDot1 * dt; q1 += qDot2 * dt; q2 += qDot3 * dt; q3 += qDot4 * dt;
  float n = sqrtf(q0 * q0 + q1 * q1 + q2 * q2 + q3 * q3);
  q0 /= n; q1 /= n; q2 /= n; q3 /= n;
}

void leImu(float &ax, float &ay, float &az, float &gx, float &gy, float &gz) {
  ax = imu.readFloatAccelX(); ay = imu.readFloatAccelY(); az = imu.readFloatAccelZ();          // g
  gx = imu.readFloatGyroX() * DEG_TO_RAD; gy = imu.readFloatGyroY() * DEG_TO_RAD; gz = imu.readFloatGyroZ() * DEG_TO_RAD; // rad/s
}

void led(bool on) { digitalWrite(LED_BLUE, on ? LOW : HIGH); }   // LED do XIAO acende em LOW

int bateriaPct() {
#if defined(PIN_VBAT) && defined(VBAT_ENABLE)
  digitalWrite(VBAT_ENABLE, LOW);
  float v = analogRead(PIN_VBAT) * 3.3f / 1023.0f * (1510.0f / 510.0f);
  int p = (int)((v - 3.3f) / (4.15f - 3.3f) * 100);
  return constrain(p, 0, 100);
#else
  return 255;
#endif
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_BLUE, OUTPUT); led(false);
#if defined(VBAT_ENABLE)
  pinMode(VBAT_ENABLE, OUTPUT);
#endif
#if defined(PIN_LSM6DS3TR_C_POWER)
  pinMode(PIN_LSM6DS3TR_C_POWER, OUTPUT); digitalWrite(PIN_LSM6DS3TR_C_POWER, HIGH); delay(20);
#endif
  imu.settings.accelRange = 16;          // +-16 g
  imu.settings.gyroRange = 2000;         // +-2000 graus/s
  imu.settings.accelSampleRate = 833;
  imu.settings.gyroSampleRate = 833;
  imu.settings.accelBandWidth = 400;
  if (imu.begin() != 0) { while (true) { led(true); delay(100); led(false); delay(100); } }

  // giroscópio: deixe a raquete parada 2 s depois de ligar
  for (int tent = 0; tent < 10; tent++) {
    double sx = 0, sy = 0, sz = 0, sxx = 0; int n = 400;
    for (int i = 0; i < n; i++) { float ax, ay, az, gx, gy, gz; leImu(ax, ay, az, gx, gy, gz);
      sx += gx; sy += gy; sz += gz; sxx += gx * gx + gy * gy + gz * gz; led((i / 25) % 2); delay(2); }
    double var = sxx / n - (sx * sx + sy * sy + sz * sz) / ((double)n * n);
    if (var < 0.0005) { bgx = sx / n; bgy = sy / n; bgz = sz / n; break; }
  }

  if (!BLE.begin()) { while (true) { led(true); delay(400); led(false); delay(400); } }
  BLE.setLocalName(NOME_BLE);
  BLE.setDeviceName(NOME_BLE);
  BLE.setConnectionInterval(6, 12);      // 7,5 a 15 ms
  BLE.setAdvertisedService(svc);
  svc.addCharacteristic(chr);
  BLE.addService(svc);
  BLE.advertise();
}

void loop() {
  static uint32_t tAnt = micros(), tEnvio = 0, tInicio = millis(), tBatida = 0, tLed = 0, tBat = 0;
  static float giroRecente = 0; static int bat = 255;
  BLE.poll();
  float ax, ay, az, gx, gy, gz; leImu(ax, ay, az, gx, gy, gz);
  uint32_t t = micros(); float dt = (t - tAnt) * 1e-6f; tAnt = t; if (dt > 0.05f) dt = 0.05f;
  gx -= bgx; gy -= bgy; gz -= bgz;
  if (millis() - tInicio > 2500) beta = 0.04f;
  madgwick(gx, gy, gz, ax, ay, az, dt);
  float an = sqrtf(ax * ax + ay * ay + az * az), gn = sqrtf(gx * gx + gy * gy + gz * gz);
  if (an > picoAcc) picoAcc = an;
  giroRecente = giroRecente * 0.98f + gn * 0.02f;
  if (an > 2.5f && giroRecente < 1.0f) {           // duas batidinhas no aro = recentrar
    uint32_t ms = millis();
    if (ms - tBatida > 120 && ms - tBatida < 500) { botoes++; tBatida = 0; }
    else if (ms - tBatida >= 120) tBatida = ms;
  }
  bool conectado = BLE.connected();
  if (conectado && t - tEnvio >= 15000) {
    tEnvio = t;
    if (millis() - tBat > 5000) { bat = bateriaPct(); tBat = millis(); }
    uint8_t p[18];
    int16_t v[7] = { (int16_t)(q0 * 16384), (int16_t)(q1 * 16384), (int16_t)(q2 * 16384), (int16_t)(q3 * 16384),
                     (int16_t)constrain(gx * RAD_TO_DEG * 10, -32767, 32767),
                     (int16_t)constrain(gy * RAD_TO_DEG * 10, -32767, 32767),
                     (int16_t)constrain(gz * RAD_TO_DEG * 10, -32767, 32767) };
    memcpy(p, v, 14);                                 // nRF52 é little-endian, igual à página
    p[14] = (uint8_t)constrain(picoAcc * 10, 0, 255);
    p[15] = botoes; p[16] = seq++; p[17] = (uint8_t)bat;
    chr.writeValue(p, 18);
    picoAcc = 0;
  }
  uint32_t ms = millis();
  if (ms - tLed > (conectado ? 2000u : 500u)) tLed = ms;
  led(ms - tLed < (conectado ? 8u : 40u));
}
