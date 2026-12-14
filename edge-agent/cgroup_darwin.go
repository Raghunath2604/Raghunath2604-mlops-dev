//go:build darwin

package main

import (
	"os/exec"
	"runtime"
	"strconv"
	"strings"
)

// sampleOSTelemetry collects host RAM and CPU utilization natively via sysctl and vm_stat on macOS.
func sampleOSTelemetry() (memTotalMB, memUsedMB, cpuPct float64, tempC float64) {
	tempC = -1.0
	if out, err := exec.Command("sysctl", "-n", "hw.memsize").Output(); err == nil {
		if totalBytes, perr := strconv.ParseUint(strings.TrimSpace(string(out)), 10, 64); perr == nil && totalBytes > 0 {
			memTotalMB = float64(totalBytes) / (1024 * 1024)
		}
	}

	if out, err := exec.Command("vm_stat").Output(); err == nil {
		pageSize := uint64(16384)
		var pagesActive, pagesWired, pagesCompressed uint64
		for _, line := range strings.Split(string(out), "\n") {
			if strings.Contains(line, "page size of") {
				for _, tok := range strings.Fields(line) {
					if v, perr := strconv.ParseUint(tok, 10, 64); perr == nil && v >= 4096 {
						pageSize = v
						break
					}
				}
			}
			parsePages := func(prefix string) (uint64, bool) {
				if !strings.HasPrefix(line, prefix) {
					return 0, false
				}
				fields := strings.Fields(line)
				if len(fields) == 0 {
					return 0, false
				}
				raw := strings.TrimSuffix(fields[len(fields)-1], ".")
				v, perr := strconv.ParseUint(raw, 10, 64)
				return v, perr == nil
			}
			if v, ok := parsePages("Pages active:"); ok {
				pagesActive = v
			} else if v, ok := parsePages("Pages wired down:"); ok {
				pagesWired = v
			} else if v, ok := parsePages("Pages occupied by compressor:"); ok {
				pagesCompressed = v
			}
		}
		usedBytes := (pagesActive + pagesWired + pagesCompressed) * pageSize
		memUsedMB = float64(usedBytes) / (1024 * 1024)
	}

	if out, err := exec.Command("ps", "-A", "-o", "%cpu").Output(); err == nil {
		var sum float64
		for i, line := range strings.Split(string(out), "\n") {
			if i == 0 {
				continue
			}
			if v, perr := strconv.ParseFloat(strings.TrimSpace(line), 64); perr == nil {
				sum += v
			}
		}
		cpus := float64(runtime.NumCPU())
		if cpus < 1 {
			cpus = 1
		}
		cpuPct = sum / cpus
		if cpuPct > 100 {
			cpuPct = 100
		}
	}
	return memTotalMB, memUsedMB, cpuPct, tempC
}

