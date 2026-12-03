package clientip

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestClientIPTrustsProxyHeadersOnlyFromTrustedProxies(t *testing.T) {
	trusted, err := ParseTrustedProxies([]string{"10.0.0.0/8", "203.0.113.7", "::1", ""})
	if err != nil {
		t.Fatal(err)
	}
	find := ClientIP(trusted)
	none := ClientIP(nil)
	cases := []struct {
		name, remote, xff string
		resolver          func(*http.Request) string
		want              string
	}{
		{"direct client, no proxy configured", "198.51.100.5:4000", "", none, "198.51.100.5"},
		{"header ignored when no proxy is trusted", "198.51.100.5:4000", "1.2.3.4", none, "198.51.100.5"},
		{"header ignored from an untrusted peer", "198.51.100.5:4000", "1.2.3.4", find, "198.51.100.5"},
		{"trusted proxy, one hop", "10.1.2.3:4000", "198.51.100.9", find, "198.51.100.9"},
		{"trusted proxy chain", "10.1.2.3:4000", "198.51.100.9, 10.9.9.9", find, "198.51.100.9"},
		{"client-forged entries on the left are not used", "10.1.2.3:4000", "6.6.6.6, 198.51.100.9", find, "198.51.100.9"},
		{"a single trusted address, not a range", "203.0.113.7:4000", "198.51.100.9", find, "198.51.100.9"},
		{"garbage entries are skipped", "10.1.2.3:4000", "198.51.100.9, not-an-ip, , 10.0.0.2", find, "198.51.100.9"},
		{"all hops trusted: fall back to the peer", "10.1.2.3:4000", "10.0.0.5", find, "10.1.2.3"},
		{"no header from a trusted proxy", "10.1.2.3:4000", "", find, "10.1.2.3"},
		{"ipv6 peer", "[2001:db8::1]:4000", "", find, "2001:db8::1"},
		{"ipv4-mapped ipv6 is unmapped", "[::ffff:10.1.2.3]:4000", "198.51.100.9", find, "198.51.100.9"},
		{"no port", "198.51.100.5", "", none, "198.51.100.5"},
	}
	for _, c := range cases {
		r := httptest.NewRequest("GET", "/", nil)
		r.RemoteAddr = c.remote
		if c.xff != "" {
			r.Header.Set("X-Forwarded-For", c.xff)
		}
		if got := c.resolver(r); got != c.want {
			t.Errorf("%s: got %q, want %q", c.name, got, c.want)
		}
	}
	r := httptest.NewRequest("GET", "/", nil)
	r.RemoteAddr = "10.1.2.3:1"
	r.Header.Add("X-Forwarded-For", "6.6.6.6")
	r.Header.Add("X-Forwarded-For", "198.51.100.9")
	if got := find(r); got != "198.51.100.9" {
		t.Errorf("repeated header lines: %q", got)
	}
	if _, err := ParseTrustedProxies([]string{"not-an-ip"}); err == nil {
		t.Error("bad proxy address accepted")
	}
}
