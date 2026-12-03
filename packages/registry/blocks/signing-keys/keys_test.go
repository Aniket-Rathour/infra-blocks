package keys

import (
	"crypto/ed25519"
	"os"
	"path/filepath"
	"testing"
)

func TestPEMRoundTrip(t *testing.T) {
	k, err := GenerateKey("k1")
	if err != nil {
		t.Fatal(err)
	}
	privPEM, err := MarshalPrivateKeyPEM(k.Private)
	if err != nil {
		t.Fatal(err)
	}
	pubPEM, err := MarshalPublicKeyPEM(k.Private.Public().(ed25519.PublicKey))
	if err != nil {
		t.Fatal(err)
	}
	priv, err := ParsePrivateKeyPEM(privPEM)
	if err != nil || !priv.Equal(k.Private) {
		t.Fatalf("private key did not survive: %v", err)
	}
	pub, err := ParsePublicKeyPEM(pubPEM)
	if err != nil || !pub.Equal(k.Private.Public()) {
		t.Fatalf("public key did not survive: %v", err)
	}
}

func TestLoadRefusesGarbage(t *testing.T) {
	if _, err := ParsePrivateKeyPEM([]byte("not a key")); err == nil {
		t.Error("garbage parsed as a private key")
	}
	p := filepath.Join(t.TempDir(), "bad.pem")
	if err := os.WriteFile(p, []byte("nope"), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := LoadPrivateKeyFile(p); err == nil {
		t.Error("garbage file loaded")
	}
}
