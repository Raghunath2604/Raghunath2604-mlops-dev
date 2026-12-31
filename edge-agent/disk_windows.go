//go:build windows

package main

import (
	"syscall"
	"unsafe"
)

var (
	kernel32Disk          = syscall.NewLazyDLL("kernel32.dll")
	procGetDiskFreeSpaceW = kernel32Disk.NewProc("GetDiskFreeSpaceExW")
)

// queryDiskSpace returns free bytes available on Windows via GetDiskFreeSpaceExW.
// NTFS allocates MFT records dynamically so hasInodes is returned as false.
func queryDiskSpace(path string) (freeBytes uint64, freeInodes uint64, hasInodes bool, err error) {
	ptr, err := syscall.UTF16PtrFromString(path)
	if err != nil {
		return 0, 0, false, err
	}
	var freeAvail, totalBytes, totalFree uint64
	r1, _, callErr := procGetDiskFreeSpaceW.Call(
		uintptr(unsafe.Pointer(ptr)),
		uintptr(unsafe.Pointer(&freeAvail)),
		uintptr(unsafe.Pointer(&totalBytes)),
		uintptr(unsafe.Pointer(&totalFree)),
	)
	if r1 == 0 {
		return 0, 0, false, callErr
	}
	return freeAvail, 0, false, nil
}
