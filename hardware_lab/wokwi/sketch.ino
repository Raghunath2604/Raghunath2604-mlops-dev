// mlopsde.me Edge Watchdog & Companion Telemetry Node (Wokwi / BenchTwin / Cirkit / Tinkercad)
// Matches edge-agent/drift.go and edge-agent/cgroup.go thresholds verbatim:
//   - Graceful batch 4->1 throttle: Temp >= 78.0 C  OR  RAM >= 80.0%
//   - Atomic Slot B->A rollback:    Temp >= 85.0 C  OR  RAM >= 90.0%  OR  KL >= 0.70

#include <Arduino.h>
#include "DHT.h"

static const int PIN_DHT      = 15;
static const int PIN_POT_KL   = 34;  // ADC1_CH6: 0..4095 -> KL 0.00..1.00
static const int PIN_POT_RAM  = 35;  // ADC1_CH7: 0..4095 -> RAM 0..100%
static const int PIN_BTN_RB   = 32;  // Manual Rollback (INPUT_PULLUP -> GND)
static const int PIN_LED_A    = 25;  // Slot A (Green)  + 220 ohm series resistor
static const int PIN_LED_B    = 26;  // Slot B (Yellow) + 220 ohm series resistor
static const int PIN_LED_FLT  = 27;  // Fault / Throttle (Red) + 220 ohm series resistor

static const float KL_WARN       = 0.40f;
static const float KL_ALERT      = 0.70f;
static const float TEMP_WARN_C   = 78.0f;
static const float TEMP_CRIT_C   = 85.0f;
static const float MEM_WARN_PCT  = 80.0f;
static const float MEM_CRIT_PCT  = 90.0f;

DHT dht(PIN_DHT, DHT22);

char activeSlot = 'B';  // Start on Slot B canary so faults demonstrate Slot B -> Slot A rollback
bool prevManualBtn = false;
unsigned long lastTick = 0;

void updateLeds(bool faultOrWarn) {
  digitalWrite(PIN_LED_A, activeSlot == 'A' ? HIGH : LOW);
  digitalWrite(PIN_LED_B, activeSlot == 'B' ? HIGH : LOW);
  digitalWrite(PIN_LED_FLT, faultOrWarn ? HIGH : LOW);
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_BTN_RB, INPUT_PULLUP);
  pinMode(PIN_LED_A, OUTPUT);
  pinMode(PIN_LED_B, OUTPUT);
  pinMode(PIN_LED_FLT, OUTPUT);
  dht.begin();
  updateLeds(false);
  Serial.println("{\"event\":\"boot\",\"node\":\"mlops-wdt-esp32-01\",\"active_slot\":\"B\",\"gates\":\"KL>=0.70|Temp>=85C|RAM>=90%\"}");
}

void loop() {
  bool manualBtn = (digitalRead(PIN_BTN_RB) == LOW);
  bool btnRisingEdge = manualBtn && !prevManualBtn;
  prevManualBtn = manualBtn;
  unsigned long now = millis();
  if (!btnRisingEdge && (now - lastTick < 1500)) {
    delay(20);
    return;
  }
  lastTick = now;

  float tempC = dht.readTemperature();
  if (isnan(tempC)) tempC = 54.2f;  // Fallback if sensor frame still warming up
  float klScore = analogRead(PIN_POT_KL) / 4095.0f;
  float ramPct  = (analogRead(PIN_POT_RAM) / 4095.0f) * 100.0f;

  const char* status = "online";
  const char* action = "none";
  const char* reason = "";
  int batch = 4;
  bool rollbackNow = false;

  if (btnRisingEdge) {
    status = "drift";
    action = "atomic_rollback";
    reason = "manual_rollback_button";
    batch = 1;
    rollbackNow = true;
  } else if (tempC >= TEMP_CRIT_C) {
    status = "drift"; action = "atomic_rollback"; reason = "thermal_critical"; batch = 1; rollbackNow = true;
  } else if (ramPct >= MEM_CRIT_PCT) {
    status = "drift"; action = "atomic_rollback"; reason = "oom_risk"; batch = 1; rollbackNow = true;
  } else if (klScore >= KL_ALERT) {
    status = "drift"; action = "atomic_rollback"; reason = "kl_divergence_breach"; batch = 1; rollbackNow = true;
  } else if (tempC >= TEMP_WARN_C) {
    status = "warning"; action = "reduce_batch_size"; reason = "thermal_warning"; batch = 1;
  } else if (ramPct >= MEM_WARN_PCT) {
    status = "warning"; action = "reduce_batch_size"; reason = "memory_pressure"; batch = 1;
  } else if (klScore >= KL_WARN) {
    status = "warning"; action = "none"; reason = "kl_warning";
  }

  if (rollbackNow && activeSlot == 'B') {
    activeSlot = 'A';
  }
  updateLeds(strcmp(status, "online") != 0);

  // Emit exact /v1/agent/heartbeat-compatible JSON payload over Serial
  Serial.printf(
    "{\"device_id\":\"hw-wdt-esp32-01\",\"active_slot\":\"%c\",\"status\":\"%s\","
    "\"temp_c\":%.1f,\"ram_pct\":%.1f,\"drift_score\":%.3f,\"degraded_batch\":%d,"
    "\"degrade_action\":\"%s\",\"reason\":\"%s\"}\n",
    activeSlot, status, tempC, ramPct, klScore, batch, action, reason
  );
}
