package cors

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func ok() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(200) })
}

func TestWildcardAndBadOriginsAreRefused(t *testing.T) {
	for _, o := range []string{"*", "https://a.example.com/path", "ftp://a.example.com", "https://*.example.com", "https://u@a.example.com"} {
		if _, err := NewCORS(CORSConfig{AllowedOrigins: []string{o}}); err == nil {
			t.Errorf("%q was accepted", o)
		}
	}
	if _, err := NewCORS(CORSConfig{}); err == nil {
		t.Error("an empty allowlist was accepted")
	}
}

func TestAllowedOriginIsEchoedAndOthersGetNothing(t *testing.T) {
	c, err := NewCORS(CORSConfig{AllowedOrigins: []string{"https://app.example.com"}, AllowCredentials: true})
	if err != nil {
		t.Fatal(err)
	}
	h := c.Middleware(ok())

	r := httptest.NewRequest("GET", "/x", nil)
	r.Header.Set("Origin", "https://app.example.com")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	if got := rec.Header().Get("Access-Control-Allow-Origin"); got != "https://app.example.com" {
		t.Errorf("allowed origin got %q", got)
	}
	if rec.Header().Get("Access-Control-Allow-Credentials") != "true" {
		t.Error("credentials header missing")
	}

	r = httptest.NewRequest("GET", "/x", nil)
	r.Header.Set("Origin", "https://evil.example.com")
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	if rec.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Error("a foreign origin got CORS headers")
	}
}

func TestPreflight(t *testing.T) {
	c, _ := NewCORS(CORSConfig{AllowedOrigins: []string{"https://app.example.com"}})
	h := c.Middleware(ok())

	r := httptest.NewRequest("OPTIONS", "/x", nil)
	r.Header.Set("Origin", "https://app.example.com")
	r.Header.Set("Access-Control-Request-Method", "POST")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	if rec.Code != http.StatusNoContent || rec.Header().Get("Access-Control-Allow-Methods") == "" {
		t.Errorf("preflight: %d %v", rec.Code, rec.Header())
	}

	r.Header.Set("Origin", "https://evil.example.com")
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	if rec.Code != http.StatusForbidden {
		t.Errorf("foreign preflight got %d", rec.Code)
	}
}
