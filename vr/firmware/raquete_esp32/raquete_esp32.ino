// =====================================================================
//  Raquete com sensor — Treinador VR (Tênis Jorge e Germano)
//  Placa: M5StickC Plus2  (ou ESP32 comum + MPU6050)
//  Manda a orientação da raquete por Bluetooth (BLE) para a página do
//  treinador aberta no app Bluefy do iPhone.
//
//  Arduino IDE: placas "esp32 by Espressif" (versão 3.x).
//    M5StickC Plus2 -> placa "M5StickCPlus2" (ou "ESP32 PICO-D4")
//    ESP32 comum    -> placa "ESP32 Dev Module"
//  Não precisa de nenhuma biblioteca extra.
// =====================================================================

// ---- Escolha a placa: deixe UMA linha ativa ----
// #define PLACA_M5STICKC_PLUS2
#define PLACA_ESP32_MPU6050      // ESP32 + MPU6050 (SDA=21, SCL=22, VCC=3V3, GND)
// #define PLACA_ESP32C3_MPU6050    // ESP32-C3 Super Mini + MPU6050 (SDA=6, SCL=7, VCC=3V3, GND)

#include <Wire.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>

#if defined(PLACA_M5STICKC_PLUS2)
  const int PIN_SDA = 21, PIN_SCL = 22;   // IMU MPU6886 interno
  const int PIN_BTN = 37;                 // botão A (o grande, da frente)
  const int PIN_LED = 19;                 // LED vermelho
  const int PIN_HOLD = 4;                 // mantém a placa ligada na bateria
  const int PIN_BAT = 38;                 // tensão da bateria (divisor 1/2)
  const bool LED_ON = HIGH;
#elif defined(PLACA_ESP32C3_MPU6050)
  const int PIN_SDA = 6, PIN_SCL = 7;     // fios do MPU6050
  const int PIN_BTN = 9;                  // botão BOOT da placa
  const int PIN_LED = 8;                  // LED azul da placa (acende em LOW)
  const int PIN_HOLD = -1;
  const int PIN_BAT = -1;
  const bool LED_ON = LOW;
#else
  const int PIN_SDA = 21, PIN_SCL = 22;
  const int PIN_BTN = 0;                  // botão BOOT da placa
  const int PIN_LED = 2;                  // LED azul da maioria das placas
  const int PIN_HOLD = -1;
  const int PIN_BAT = -1;
  const bool LED_ON = HIGH;
#endif

// Mesmos códigos da página (js/app.js). Não mude sem mudar lá também.
#define SVC_UUID "6e7a0001-2c1d-4b3a-9f8e-7a6b5c4d3e2f"
#define CHR_UUID "6e7a0002-2c1d-4b3a-9f8e-7a6b5c4d3e2f"
#define NOME_BLE "Raquete-Tenis"

const uint8_t IMU_ADDR = 0x68;
const float ACC_LSB = 2048.0f;   // +-16 g
const float GYR_LSB = 16.4f;     // +-2000 graus/s
const uint32_t ENVIO_US = 15000; // ~66 pacotes por segundo

BLECharacteristic *chr = nullptr;
volatile bool conectado = false;
float q0 = 1, q1 = 0, q2 = 0, q3 = 0;        // orientação (Madgwick)
float bgx = 0, bgy = 0, bgz = 0;              // desvio do giroscópio
float beta = 2.0f;                            // começa alto para assentar, depois baixa
uint8_t botoes = 0, seq = 0;
float picoAcc = 0;

// ---------------- IMU (MPU6886 e MPU6050 têm os mesmos registros principais)
void imuWrite(uint8_t reg, uint8_t val) { Wire.beginTransmission(IMU_ADDR); Wire.write(reg); Wire.write(val); Wire.endTransmission(); }
uint8_t imuRead8(uint8_t reg) { Wire.beginTransmission(IMU_ADDR); Wire.write(reg); Wire.endTransmission(false); Wire.requestFrom(IMU_ADDR, (uint8_t)1); return Wire.available() ? Wire.read() : 0xFF; }
bool imuInit() {
  imuWrite(0x6B, 0x80); delay(100);     // reset
  imuWrite(0x6B, 0x01); delay(20);      // acorda, relógio do giroscópio
  imuWrite(0x1A, 0x01);                 // filtro ~184 Hz (golpe rápido)
  imuWrite(0x1B, 0x18);                 // giroscópio +-2000 graus/s
  imuWrite(0x1C, 0x18);                 // acelerômetro +-16 g
  imuWrite(0x19, 0x00);                 // taxa máxima
  uint8_t who = imuRead8(0x75);
  Serial.printf("IMU WHO_AM_I = 0x%02X (0x19 = MPU6886, 0x68 = MPU6050)\n", who);
  return who != 0xFF && who != 0x00;
}
bool imuReadAll(float &ax, float &ay, float &az, float &gx, float &gy, float &gz) {
  Wire.beginTransmission(IMU_ADDR); Wire.write(0x3B);
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom(IMU_ADDR, (uint8_t)14) != 14) return false;
  int16_t r[7]; for (int i = 0; i < 7; i++) r[i] = (Wire.read() << 8) | Wire.read();
  ax = r[0] / ACC_LSB; ay = r[1] / ACC_LSB; az = r[2] / ACC_LSB;           // g
  gx = r[4] / GYR_LSB * DEG_TO_RAD; gy = r[5] / GYR_LSB * DEG_TO_RAD; gz = r[6] / GYR_LSB * DEG_TO_RAD; // rad/s
  return true;
}

// ---------------- filtro de Madgwick (6 eixos)
void madgwick(float gx, float gy, float gz, float ax, float ay, float az, float dt) {
  float qDot1 = 0.5f * (-q1 * gx - q2 * gy - q3 * gz);
  float qDot2 = 0.5f * (q0 * gx + q2 * gz - q3 * gy);
  float qDot3 = 0.5f * (q0 * gy - q1 * gz + q3 * gx);
  float qDot4 = 0.5f * (q0 * gz + q1 * gy - q2 * gx);
  float an = sqrtf(ax * ax + ay * ay + az * az);
  // durante o golpe a aceleração não é só a gravidade: aí confia só no giroscópio
  if (an > 0.85f && an < 1.15f) {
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

// ---------------- BLE
class Callbacks : public BLEServerCallbacks {
  void onConnect(BLEServer *s) override { conectado = true; }
  void onDisconnect(BLEServer *s) override { conectado = false; BLEDevice::startAdvertising(); }
};

void led(bool on) { digitalWrite(PIN_LED, on ? LED_ON : !LED_ON); }

void calibraGiroscopio() {
  // deixe a raquete parada (ex.: deitada no chão) por 2 segundos depois de ligar
  for (int tent = 0; tent < 10; tent++) {
    double sx = 0, sy = 0, sz = 0, sxx = 0; int n = 0;
    for (int i = 0; i < 400; i++) {
      float ax, ay, az, gx, gy, gz;
      if (imuReadAll(ax, ay, az, gx, gy, gz)) { sx += gx; sy += gy; sz += gz; sxx += gx * gx + gy * gy + gz * gz; n++; }
      led((i / 25) % 2); delay(2);
    }
    if (n < 300) continue;
    double var = sxx / n - (sx * sx + sy * sy + sz * sz) / ((double)n * n);
    if (var < 0.0005) { bgx = sx / n; bgy = sy / n; bgz = sz / n; Serial.println("Giroscopio calibrado"); return; }
    Serial.println("Mexeu durante a calibracao, tentando de novo...");
  }
  Serial.println("Nao ficou parada; seguindo sem calibrar o giroscopio");
}

int bateriaPct() {
  if (PIN_BAT < 0) return 255;
  float v = analogReadMilliVolts(PIN_BAT) * 2.0f / 1000.0f;
  int p = (int)((v - 3.3f) / (4.15f - 3.3f) * 100);
  return constrain(p, 0, 100);
}

void setup() {
  if (PIN_HOLD >= 0) { pinMode(PIN_HOLD, OUTPUT); digitalWrite(PIN_HOLD, HIGH); }
  Serial.begin(115200);
  pinMode(PIN_LED, OUTPUT); led(false);
  pinMode(PIN_BTN, INPUT_PULLUP);
  Wire.begin(PIN_SDA, PIN_SCL, 400000);
  if (!imuInit()) { Serial.println("IMU nao encontrado: confira os fios SDA/SCL"); while (true) { led(true); delay(100); led(false); delay(100); } }
  calibraGiroscopio();

  BLEDevice::init(NOME_BLE);
  BLEDevice::setMTU(185);
  BLEServer *srv = BLEDevice::createServer();
  srv->setCallbacks(new Callbacks());
  BLEService *svc = srv->createService(SVC_UUID);
  chr = svc->createCharacteristic(CHR_UUID, BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  chr->addDescriptor(new BLE2902());
  svc->start();
  BLEAdvertising *adv = BLEDevice::getAdvertising();
  adv->addServiceUUID(SVC_UUID);
  adv->setScanResponse(true);
  BLEDevice::startAdvertising();
  Serial.println("Pronto. Procure \"" NOME_BLE "\" na pagina do treinador.");
}

void loop() {
  static uint32_t tAnt = micros(), tEnvio = 0, tBtn = 0, tLed = 0, tInicio = millis();
  static bool btnAnt = false;
  // duas batidinhas no aro = recentrar (útil sem botão)
  static uint32_t tBatida = 0; static float giroRecente = 0;

  float ax, ay, az, gx, gy, gz;
  if (imuReadAll(ax, ay, az, gx, gy, gz)) {
    uint32_t t = micros(); float dt = (t - tAnt) * 1e-6f; tAnt = t;
    if (dt > 0.05f) dt = 0.05f;
    gx -= bgx; gy -= bgy; gz -= bgz;
    if (millis() - tInicio > 2500) beta = 0.04f;
    madgwick(gx, gy, gz, ax, ay, az, dt);
    float an = sqrtf(ax * ax + ay * ay + az * az);
    if (an > picoAcc) picoAcc = an;
    float gn = sqrtf(gx * gx + gy * gy + gz * gz);
    giroRecente = giroRecente * 0.98f + gn * 0.02f;
    if (an > 2.5f && giroRecente < 1.0f) {          // batidinha com a raquete quase parada
      uint32_t ms = millis();
      if (ms - tBatida > 120 && ms - tBatida < 500) { botoes++; tBatida = 0; }
      else if (ms - tBatida >= 120) tBatida = ms;
    }

    if (t - tEnvio >= ENVIO_US) {
      tEnvio = t;
      // botão: conta os toques (a página recentra quando o número muda)
      bool b = digitalRead(PIN_BTN) == LOW;
      if (b && !btnAnt && millis() - tBtn > 250) { botoes++; tBtn = millis(); }
      btnAnt = b;
      if (conectado && chr) {
        uint8_t p[18];
        int16_t v[7] = { (int16_t)(q0 * 16384), (int16_t)(q1 * 16384), (int16_t)(q2 * 16384), (int16_t)(q3 * 16384),
                         (int16_t)constrain(gx * RAD_TO_DEG * 10, -32767, 32767),
                         (int16_t)constrain(gy * RAD_TO_DEG * 10, -32767, 32767),
                         (int16_t)constrain(gz * RAD_TO_DEG * 10, -32767, 32767) };
        memcpy(p, v, 14);                              // ESP32 é little-endian, igual à página
        p[14] = (uint8_t)constrain(picoAcc * 10, 0, 255);
        p[15] = botoes; p[16] = seq++;
        static int bat = 255; static uint32_t tBat = 0;
        if (millis() - tBat > 5000) { bat = bateriaPct(); tBat = millis(); }
        p[17] = (uint8_t)bat;
        chr->setValue(p, 18);
        chr->notify();
        picoAcc = 0;
      }
    }
  }
  // LED: piscando devagar = esperando conexão; aceso fraco = conectado
  uint32_t ms = millis();
  if (ms - tLed > (conectado ? 2000u : 500u)) tLed = ms;
  led(ms - tLed < (conectado ? 8u : 40u));
}
