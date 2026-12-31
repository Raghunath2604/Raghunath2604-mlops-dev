package main

import (
	"crypto/rand"
	"testing"
)

// FuzzApplyBSDiff4Patch ensures malformed or adversarial patch headers/streams never panic or OOM.
func FuzzApplyBSDiff4Patch(f *testing.F) {
	f.Add([]byte("old-binary-seed"), []byte("BSDIFF40\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00"))
	f.Add([]byte(""), []byte("not-a-patch"))
	f.Fuzz(func(t *testing.T, oldData, patchData []byte) {
		if len(oldData) > 65536 || len(patchData) > 65536 {
			return
		}
		_, _ = ApplyBSDiff4Patch(oldData, patchData)
	})
}

// FuzzDecryptModelAtRest ensures arbitrary corrupted envelopes never panic the AES-256-GCM loader.
func FuzzDecryptModelAtRest(f *testing.F) {
	key := make([]byte, 32)
	_, _ = rand.Read(key)
	f.Add([]byte("MLOPSENC1" + "0123456789ab" + "0123456789abcdef"))
	f.Add([]byte(""))
	f.Fuzz(func(t *testing.T, env []byte) {
		if len(env) > 65536 {
			return
		}
		_, _ = DecryptModelAtRest(env, key, []byte("fuzz:v1"))
	})
}
