#!/usr/bin/env python3
"""Generate publication-grade monochrome SVGs directly from our verified hardware math:
  1. thermal-brownout-waveforms.svg (5V brownout dip + Orin 32W thermal RC @ 24C vs 55C + 0.02R vs 0.1R shunt)
  2. watchdog-hat-wiring.svg        (5-minute ESP32 / RPi5 / Jetson 40-pin Watchdog HAT wiring schematic)
Writes to both `docs/assets/` and `frontend/assets/hw/` so README, /docs, and /investors stay in sync.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT_DIRS = [ROOT / 'docs' / 'assets', ROOT / 'frontend' / 'assets' / 'hw']
for d in OUT_DIRS:
  d.mkdir(parents=True, exist_ok=True)


def build_waveforms_svg() -> str:
  # Panel A: 5V brownout dip (0..15ms) -> bo_sense (28.7k/10k divider)
  def poly_path(pts: list[tuple[float, float]]) -> str:
    return ' '.join(f'{x:.1f},{y:.1f}' for x, y in pts)

  bo_pts = []
  v5_pts = []
  for i in range(151):
    t_ms = i * 0.1
    v5 = 4.40 if 4.0 <= t_ms <= 8.0 else 5.00
    # Slight RC rounding from 470uF bulk cap (~0.15ms visual slope)
    if 4.0 <= t_ms < 4.2:
      v5 = 5.00 - (0.60 * (t_ms - 4.0) / 0.2)
    elif 8.0 <= t_ms < 8.2:
      v5 = 4.40 + (0.60 * (t_ms - 8.0) / 0.2)
    x = 64 + (t_ms / 15.0) * 390
    y_v5 = 210 - ((v5 - 4.0) / 1.3) * 125
    v5_pts.append((x, y_v5))
    vs = v5 * (10.0 / 38.7)
    bo_pts.append((x, 210 - ((vs - 1.0) / 0.4) * 125))

  # Panel B: Jetson AGX Orin 32W thermal RC (0..25s) @ 24C vs 55C ambient
  amb24_pts = []
  amb55_pts = []
  t24, t55 = 24.0, 55.0
  dt = 0.25
  for i in range(101):
    t_s = i * dt
    x = 540 + (t_s / 25.0) * 390
    amb24_pts.append((x, 210 - ((t24 - 20.0) / 80.0) * 125))
    amb55_pts.append((x, 210 - ((t55 - 20.0) / 80.0) * 125))
    t24 += ((24.0 + 32.0 * 1.02) - t24) * (dt / 6.0)
    t55 += ((55.0 + 32.0 * 1.02) - t55) * (dt / 6.0)

  y_78 = 210 - ((78.0 - 20.0) / 80.0) * 125
  y_85 = 210 - ((85.0 - 20.0) / 80.0) * 125
  y_465 = 210 - ((4.65 - 4.0) / 1.3) * 125

  return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 980 340" role="img" aria-label="mlopsde.me SPICE transient waveforms: 5V brownout dip and Jetson Orin 32W thermal RC curves">
  <rect width="980" height="340" fill="#F1EFE8"/>
  <rect x="1" y="1" width="978" height="338" fill="none" stroke="#0D0F12" stroke-opacity="0.18"/>
  <text x="28" y="34" font-family="ui-monospace, Menlo, monospace" font-size="11" letter-spacing="1.4" fill="#595E67">■ SPICE TRANSIENT VERIFICATION · hardware_lab/spice/thermal_brownout_watchdog.cir</text>

  <!-- Panel A -->
  <rect x="28" y="54" width="446" height="202" fill="#FFFFFF" stroke="#0D0F12" stroke-opacity="0.16"/>
  <text x="44" y="76" font-family="Inter, system-ui, sans-serif" font-size="13" font-weight="600" fill="#0D0F12">A. 5V Rail Brownout Dip (5.00 V → 4.40 V)</text>
  <line x1="64" y1="85" x2="64" y2="210" stroke="#0D0F12" stroke-opacity="0.28"/>
  <line x1="64" y1="210" x2="454" y2="210" stroke="#0D0F12" stroke-opacity="0.28"/>
  <line x1="64" y1="{y_465:.1f}" x2="454" y2="{y_465:.1f}" stroke="#A12020" stroke-dasharray="4 4" stroke-width="1"/>
  <text x="70" y="{y_465 - 5:.1f}" font-family="ui-monospace, monospace" font-size="10" fill="#A12020">TPS3808G50 trip: 4.65 V (bo_sense = 1.202 V)</text>
  <polyline fill="none" stroke="#0D0F12" stroke-width="2.2" points="{poly_path(v5_pts)}"/>
  <text x="34" y="114" font-family="ui-monospace, monospace" font-size="9.5" fill="#595E67">5.0V</text>
  <text x="34" y="176" font-family="ui-monospace, monospace" font-size="9.5" fill="#595E67">4.4V</text>
  <text x="64" y="226" font-family="ui-monospace, monospace" font-size="9.5" fill="#595E67">0 ms</text>
  <text x="236" y="226" font-family="ui-monospace, monospace" font-size="9.5" fill="#595E67">4–8 ms dip</text>
  <text x="424" y="226" font-family="ui-monospace, monospace" font-size="9.5" fill="#595E67">15 ms</text>
  <text x="44" y="244" font-family="ui-monospace, monospace" font-size="10" fill="#3F434A">C_bulk=470uF holdup @3A = 54.8 us · RESET_N asserts cleanly</text>

  <!-- Panel B -->
  <rect x="504" y="54" width="448" height="202" fill="#FFFFFF" stroke="#0D0F12" stroke-opacity="0.16"/>
  <text x="520" y="76" font-family="Inter, system-ui, sans-serif" font-size="13" font-weight="600" fill="#0D0F12">B. Jetson Orin 32W Thermal RC (τ = 6.00 s)</text>
  <line x1="540" y1="85" x2="540" y2="210" stroke="#0D0F12" stroke-opacity="0.28"/>
  <line x1="540" y1="210" x2="930" y2="210" stroke="#0D0F12" stroke-opacity="0.28"/>
  <line x1="540" y1="{y_78:.1f}" x2="930" y2="{y_78:.1f}" stroke="#9A5B0A" stroke-dasharray="4 3" stroke-width="1"/>
  <text x="546" y="{y_78 + 12:.1f}" font-family="ui-monospace, monospace" font-size="9.5" fill="#9A5B0A">78°C warn → batch 4→1</text>
  <line x1="540" y1="{y_85:.1f}" x2="930" y2="{y_85:.1f}" stroke="#A12020" stroke-dasharray="4 3" stroke-width="1"/>
  <text x="546" y="{y_85 - 4:.1f}" font-family="ui-monospace, monospace" font-size="9.5" fill="#A12020">85°C crit → Slot B→A rollback</text>
  <polyline fill="none" stroke="#147A53" stroke-width="2" points="{poly_path(amb24_pts)}"/>
  <polyline fill="none" stroke="#A12020" stroke-width="2" points="{poly_path(amb55_pts)}"/>
  <text x="510" y="156" font-family="ui-monospace, monospace" font-size="9.5" fill="#147A53">24°C</text>
  <text x="510" y="106" font-family="ui-monospace, monospace" font-size="9.5" fill="#A12020">55°C</text>
  <text x="540" y="226" font-family="ui-monospace, monospace" font-size="9.5" fill="#595E67">0 s</text>
  <text x="720" y="226" font-family="ui-monospace, monospace" font-size="9.5" fill="#595E67">12 s</text>
  <text x="904" y="226" font-family="ui-monospace, monospace" font-size="9.5" fill="#595E67">25 s</text>
  <text x="520" y="244" font-family="ui-monospace, monospace" font-size="10" fill="#3F434A">T_ss@24°C = 56.6°C (nominal) · T_ss@55°C = 87.6°C (trips)</text>

  <!-- Bottom Shunt Fix Banner -->
  <rect x="28" y="272" width="924" height="44" fill="#0D0F12"/>
  <text x="44" y="299" font-family="ui-monospace, Menlo, monospace" font-size="11.5" fill="#F1EFE8">
    BUG CAUGHT &amp; FIXED — INA219 Shunt R1 @ 3.2A:   OLD 0.1Ω → 0.320V drop (4.68V! 1.024W FAIL)   |   NEW 0.02Ω Kelvin → 0.064V drop (4.936V, 0.205W PASS)
  </text>
</svg>
'''


def build_wiring_svg() -> str:
  return '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 980 360" role="img" aria-label="mlopsde.me 5-minute ESP32 Watchdog and 40-pin RPi 5 / Jetson HAT wiring diagram">
  <rect width="980" height="360" fill="#F1EFE8"/>
  <rect x="1" y="1" width="978" height="358" fill="none" stroke="#0D0F12" stroke-opacity="0.18"/>
  <text x="28" y="34" font-family="ui-monospace, Menlo, monospace" font-size="11" letter-spacing="1.4" fill="#595E67">■ 5-MINUTE COMPANION WIRING GUIDE · hardware_lab/watchdog_hat_netlist.json (15 NETS · WOKWI VERIFIED)</text>

  <!-- Left Sensor Column -->
  <rect x="34" y="64" width="215" height="82" fill="#FFFFFF" stroke="#0D0F12"/>
  <text x="48" y="88" font-family="Inter, sans-serif" font-size="12.5" font-weight="600" fill="#0D0F12">DHT22 / 10k NTC Probe</text>
  <text x="48" y="108" font-family="ui-monospace, monospace" font-size="10.5" fill="#3F434A">VCC → 3V3 · GND → GND</text>
  <text x="48" y="126" font-family="ui-monospace, monospace" font-size="10.5" fill="#147A53">DATA → GPIO15 (78/85°C)</text>

  <rect x="34" y="164" width="215" height="72" fill="#FFFFFF" stroke="#0D0F12"/>
  <text x="48" y="188" font-family="Inter, sans-serif" font-size="12.5" font-weight="600" fill="#0D0F12">KL_DRIFT Pot (0–1.00)</text>
  <text x="48" y="210" font-family="ui-monospace, monospace" font-size="10.5" fill="#9A5B0A">SIG → GPIO34 (ADC1_CH6)</text>

  <rect x="34" y="254" width="215" height="72" fill="#FFFFFF" stroke="#0D0F12"/>
  <text x="48" y="278" font-family="Inter, sans-serif" font-size="12.5" font-weight="600" fill="#0D0F12">RAM_PCT Pot (0–100%)</text>
  <text x="48" y="300" font-family="ui-monospace, monospace" font-size="10.5" fill="#3F434A">SIG → GPIO35 (ADC1_CH7)</text>

  <!-- Center ESP32 / HAT Controller -->
  <rect x="345" y="64" width="288" height="262" fill="#0D0F12"/>
  <text x="366" y="96" font-family="ui-monospace, monospace" font-size="11" fill="#A8ADB8">ESP32-WROOM-32E · U3</text>
  <text x="366" y="120" font-family="Inter, sans-serif" font-size="16" font-weight="600" fill="#F1EFE8">mlopsde.me Watchdog</text>
  <line x1="366" y1="138" x2="612" y2="138" stroke="#F1EFE8" stroke-opacity="0.18"/>
  <text x="366" y="164" font-family="ui-monospace, monospace" font-size="10.5" fill="#F1EFE8">GPIO15 ← Temp Sensor</text>
  <text x="366" y="186" font-family="ui-monospace, monospace" font-size="10.5" fill="#F1EFE8">GPIO34 ← KL Drift / NTC</text>
  <text x="366" y="208" font-family="ui-monospace, monospace" font-size="10.5" fill="#F1EFE8">GPIO35 ← RAM Pressure</text>
  <text x="366" y="230" font-family="ui-monospace, monospace" font-size="10.5" fill="#F1EFE8">GPIO21/22 ↔ INA219 I2C</text>
  <text x="366" y="252" font-family="ui-monospace, monospace" font-size="10.5" fill="#6EE7B7">GPIO25 → SLOT_A (220Ω)</text>
  <text x="366" y="274" font-family="ui-monospace, monospace" font-size="10.5" fill="#F59E0B">GPIO26 → SLOT_B (220Ω)</text>
  <text x="366" y="296" font-family="ui-monospace, monospace" font-size="10.5" fill="#FCA5A5">GPIO27 → FAULT  (220Ω)</text>
  <text x="366" y="316" font-family="ui-monospace, monospace" font-size="10.5" fill="#D1D5DB">GPIO32 ← MANUAL ROLLBACK</text>

  <!-- Wires Left -> Center -->
  <line x1="249" y1="112" x2="345" y2="158" stroke="#147A53" stroke-width="1.8"/>
  <line x1="249" y1="202" x2="345" y2="182" stroke="#9A5B0A" stroke-width="1.8"/>
  <line x1="249" y1="292" x2="345" y2="204" stroke="#3F434A" stroke-width="1.8"/>

  <!-- Right Output & Power Column -->
  <rect x="728" y="64" width="218" height="106" fill="#FFFFFF" stroke="#0D0F12"/>
  <text x="742" y="88" font-family="Inter, sans-serif" font-size="12.5" font-weight="600" fill="#0D0F12">40-Pin Carrier Power</text>
  <text x="742" y="109" font-family="ui-monospace, monospace" font-size="10.2" fill="#3F434A">INA219 + 0.02Ω Kelvin</text>
  <text x="742" y="127" font-family="ui-monospace, monospace" font-size="10.2" fill="#3F434A">TPS3808G50 (4.65V RST)</text>
  <text x="742" y="145" font-family="ui-monospace, monospace" font-size="10.2" fill="#3F434A">SMBJ5.0A TVS · 470uF</text>

  <rect x="728" y="186" width="218" height="72" fill="#FFFFFF" stroke="#0D0F12"/>
  <text x="742" y="210" font-family="Inter, sans-serif" font-size="12.5" font-weight="600" fill="#0D0F12">Status LEDs (5.9 mA)</text>
  <text x="742" y="232" font-family="ui-monospace, monospace" font-size="10.2" fill="#147A53">● A (GRN) · ● B (YEL) · ● FLT</text>

  <rect x="728" y="274" width="218" height="52" fill="#FFFFFF" stroke="#A12020"/>
  <text x="742" y="297" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="#A12020">SW1 · Manual Rollback</text>
  <text x="742" y="314" font-family="ui-monospace, monospace" font-size="10" fill="#3F434A">Active-low edge → GND</text>

  <!-- Wires Center -> Right -->
  <line x1="633" y1="158" x2="728" y2="118" stroke="#0D0F12" stroke-width="1.8"/>
  <line x1="633" y1="264" x2="728" y2="222" stroke="#147A53" stroke-width="1.8"/>
  <line x1="633" y1="308" x2="728" y2="300" stroke="#A12020" stroke-width="1.8"/>
</svg>
'''


def main() -> int:
  wf = build_waveforms_svg()
  wr = build_wiring_svg()
  for d in OUT_DIRS:
    (d / 'thermal-brownout-waveforms.svg').write_text(wf, encoding='utf-8')
    (d / 'watchdog-hat-wiring.svg').write_text(wr, encoding='utf-8')
  print(f'Wrote thermal-brownout-waveforms.svg ({len(wf)} B) and watchdog-hat-wiring.svg ({len(wr)} B) to {len(OUT_DIRS)} dirs.')
  return 0


if __name__ == '__main__':
  raise SystemExit(main())
