# mlopsde.me Companion Hardware Lab (`hardware_lab/`)

None of the MCU/SPICE/PCB tools below emulate Linux Edge AI SBCs (**Jetson AGX Orin**, **RPi 5 + Hailo-8**, **RK3588 NPU** — that layer is already covered by `robotics_lab/` + `https://live.mujoco.org/?model=https://mlopsde.me/dl/bench_twin.xml`).

This folder covers the **real companion hardware** around those SBCs: external **ESP32 watchdog/telemetry MCU**, **INA219 real-Watt power sensing**, **NTC thermal probe**, **5V brownout supervisor (`4.65 V`)**, **Slot A / Slot B / Fault LEDs**, and a **physical Manual Rollback switch**.

## Files
- `wokwi/diagram.json` + `wokwi/wokwi.toml` + `wokwi/sketch.ino` — ESP32 watchdog node matching `edge-agent/drift.go` gates (`KL >= 0.70`, `Temp >= 85°C`, `RAM >= 90%`, `batch 4→1` at `78°C / 80%`).
- `spice/thermal_brownout_watchdog.cir` — SPICE netlist for **CircuitLab**, **EasyEDA**, **LTspice**, or **ngspice** (5V brownout dip to `4.40V`, Jetson Orin thermal RC `R=1.02 K/W, tau=6.0s`, 10k NTC divider, LED current checks).
- `easyeda/watchdog_hat_bom.csv` — JLCPCB/LCSC-ready BOM for the 40-pin RPi 5 / Jetson Watchdog & Power Telemetry HAT.
- `watchdog_hat_netlist.json` — Master netlist shared across **EasyEDA**, **BenchTwin**, **Cirkit Designer**, and **Tinkercad Circuits**.

## How to Open in Each Tool
1. **Wokwi (`wokwi.com/projects/new/esp32`):** Paste `wokwi/sketch.ino` into `sketch.ino` and `wokwi/diagram.json` into `diagram.json`, then click ▶ Run. Twist `KL_DRIFT` past `0.70` or press `MANUAL ROLLBACK` to watch `SLOT_B` flip atomically to `SLOT_A` and emit the `/v1/agent/heartbeat` JSON over Serial.
2. **BenchTwin (`benchtwin.com`):** Re-create the breadboard from `watchdog_hat_netlist.json` with ESP32/Arduino, DHT22, two pots, red pushbutton, and 3 LEDs + `220 Ω` series resistors. Use BenchTwin's smart circuit checker, multimeter, and 3D STL enclosure tool.
3. **CircuitLab (`circuitlab.com/editor`):** Load/build the 4 blocks in `spice/thermal_brownout_watchdog.cir` and run a `15 ms` transient sweep (`v5_bus`, `bo_sense`, `ntc_node`).
4. **Cirkit Designer (`cirkitdesigner.com`):** Wire the ESP32/Arduino companion board using `watchdog_hat_netlist.json` and reuse `wokwi/sketch.ino` for firmware & AI wiring checks.
5. **Tinkercad Circuits (`tinkercad.com/circuits`):** Swap ESP32 for Arduino Uno (`A0=KL`, `A1=RAM`, `TMP36=Temp`, `D2=btn`, `D8/D9/D10=LEDs+220Ω`) since Tinkercad focuses on AVR/Arduino breadboards.
6. **EasyEDA (`easyeda.com`):** Create a schematic matching `watchdog_hat_netlist.json`, assign LCSC parts from `easyeda/watchdog_hat_bom.csv` (`INA219`, `TPS3808G50`, `SMBJ5.0A`, `2x20 HDR`, `ESP32-WROOM-32E`), run DRC, and export Gerbers for fabrication.
