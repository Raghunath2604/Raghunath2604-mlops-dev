//go:build !windows && !darwin

package main

func sampleOSTelemetry() (memTotalMB, memUsedMB, cpuPct float64, tempC float64) {
	return 0, 0, 0, -1.0
}

