//go:build linux || darwin

package main

import "syscall"

// queryDiskSpace returns free bytes available to non-root callers and free inodes (or 0, false if unsupported).
func queryDiskSpace(path string) (freeBytes uint64, freeInodes uint64, hasInodes bool, err error) {
	var st syscall.Statfs_t
	if err = syscall.Statfs(path, &st); err != nil {
		return 0, 0, false, err
	}
	freeBytes = st.Bavail * uint64(st.Bsize)
	return freeBytes, uint64(st.Ffree), true, nil
}
