//go:build windows

package main

import (
	"os/exec"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
	"unsafe"
)

type memoryStatusEx struct {
	Length               uint32
	MemoryLoad           uint32
	TotalPhys            uint64
	AvailPhys            uint64
	TotalPageFile        uint64
	AvailPageFile        uint64
	TotalVirtual         uint64
	AvailVirtual         uint64
	AvailExtendedVirtual uint64
}

type fileTime struct {
	LowDateTime  uint32
	HighDateTime uint32
}

func ftToUint64(ft fileTime) uint64 {
	return (uint64(ft.HighDateTime) << 32) | uint64(ft.LowDateTime)
}

var (
	k32                  = syscall.NewLazyDLL("kernel32.dll")
	procGlobalMemStatus  = k32.NewProc("GlobalMemoryStatusEx")
	procGetSystemTimes   = k32.NewProc("GetSystemTimes")
	winCpuMu             sync.Mutex
	winPrevIdle          uint64
	winPrevKernel        uint64
	winPrevUser          uint64
	winHasPrev           bool
)

// sampleOSTelemetry collects host RAM and CPU utilization natively via kernel32.dll on Windows.
func sampleOSTelemetry() (memTotalMB, memUsedMB, cpuPct float64, tempC float64) {
	tempC = -1.0
	var ms memoryStatusEx
	ms.Length = uint32(unsafe.Sizeof(ms))
	if r, _, _ := procGlobalMemStatus.Call(uintptr(unsafe.Pointer(&ms))); r != 0 && ms.TotalPhys > 0 {
		memTotalMB = float64(ms.TotalPhys) / (1024 * 1024)
		used := ms.TotalPhys - ms.AvailPhys
		memUsedMB = float64(used) / (1024 * 1024)
	}

	readTimes := func() (idle, kernel, user uint64, ok bool) {
		var iFT, kFT, uFT fileTime
		r, _, _ := procGetSystemTimes.Call(
			uintptr(unsafe.Pointer(&iFT)),
			uintptr(unsafe.Pointer(&kFT)),
			uintptr(unsafe.Pointer(&uFT)),
		)
		if r == 0 {
			return 0, 0, 0, false
		}
		return ftToUint64(iFT), ftToUint64(kFT), ftToUint64(uFT), true
	}

	winCpuMu.Lock()
	if !winHasPrev {
		if i0, k0, u0, ok := readTimes(); ok {
			winPrevIdle, winPrevKernel, winPrevUser = i0, k0, u0
			winHasPrev = true
		}
		winCpuMu.Unlock()
		time.Sleep(120 * time.Millisecond)
		winCpuMu.Lock()
	}
	if i1, k1, u1, ok := readTimes(); ok && winHasPrev {
		dIdle := i1 - winPrevIdle
		dKernel := k1 - winPrevKernel
		dUser := u1 - winPrevUser
		total := dKernel + dUser
		if total > 0 && dIdle <= total {
			cpuPct = float64(total-dIdle) / float64(total) * 100.0
		}
		winPrevIdle, winPrevKernel, winPrevUser = i1, k1, u1
	}
	winCpuMu.Unlock()

	// Optional NVIDIA GPU temperature via nvidia-smi if present on Windows workstations
	if out, err := exec.Command("nvidia-smi", "--query-gpu=temperature.gpu", "--format=csv,noheader,nounits").Output(); err == nil {
		if v, perr := strconv.ParseFloat(strings.TrimSpace(strings.Split(string(out), "\n")[0]), 64); perr == nil && v > 0 {
			tempC = v
		}
	}
	return memTotalMB, memUsedMB, cpuPct, tempC
}

