package csrf

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

var csrfSecret = []byte("0123456789abcdef0123456789abcdef")

// sessions maps an access cookie or bearer token to a session id, standing in for whatever
// authenticates requests in your application.
var sessions = map[string]string{"a": "s1", "b": "s2"}

// session reports the caller's session and whether it authenticated by cookie.
func session(r *http.Request) (string, bool) {
	if h := r.Header.Get("Authorization"); strings.HasPrefix(h, "Bearer ") {
		return sessions[strings.TrimPrefix(h, "Bearer ")], false
	}
	if c, err := r.Cookie("access"); err == nil {
		return sessions[c.Value], true
	}
	return "", false
}

func okHandler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { _, _ = w.Write([]byte("ok")) })
}

func do(h http.Handler, req *http.Request) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

// csrfChain is the guard in front of a handler that always succeeds.
func csrfChain(t *testing.T, cfg Config) (http.Handler, *Guard) {
	t.Helper()
	if cfg.Secret == nil {
		cfg.Secret = csrfSecret
	}
	cfg.Session = session
	g, err := New(cfg)
	if err != nil {
		t.Fatal(err)
	}
	return g.Protect(okHandler()), g
}

func issue(g *Guard, sessionID string) (token string, cookie *http.Cookie) {
	rec := httptest.NewRecorder()
	token = g.Issue(rec, sessionID)
	return token, rec.Result().Cookies()[0]
}

func post(method, token string, cookie *http.Cookie, tweak func(*http.Request)) *http.Request {
	r := httptest.NewRequest(method, "/x", nil)
	r.AddCookie(&http.Cookie{Name: "access", Value: "a"})
	if cookie != nil {
		r.AddCookie(cookie)
	}
	if token != "" {
		r.Header.Set("X-CSRF-Token", token)
	}
	if tweak != nil {
		tweak(r)
	}
	return r
}

func TestCSRFAcceptsMatchingSignedToken(t *testing.T) {
	h, c := csrfChain(t, Config{})
	tok, ck := issue(c, "s1")
	for _, m := range []string{"POST", "PUT", "PATCH", "DELETE"} {
		if rec := do(h, post(m, tok, ck, nil)); rec.Code != 200 {
			t.Errorf("%s: %d", m, rec.Code)
		}
	}
}

func TestCSRFCookieIsReadableByScriptsButOtherwiseLockedDown(t *testing.T) {
	_, c := csrfChain(t, Config{Secure: true})
	_, ck := issue(c, "s1")
	if ck.HttpOnly || !ck.Secure || ck.SameSite != http.SameSiteStrictMode || ck.Path != "/" {
		t.Errorf("cookie attributes: %+v", ck)
	}
}

func TestCSRFRefusesStateChangesWithoutAValidToken(t *testing.T) {
	h, c := csrfChain(t, Config{})
	tok, ck := issue(c, "s1")
	otherTok, otherCk := issue(c, "s2") // a genuine token, for someone else's session
	forgedMAC := tok[:strings.Index(tok, ".")] + ".AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"

	cases := map[string]*http.Request{
		"no header":                    post("POST", "", ck, nil),
		"no cookie":                    post("POST", tok, nil, nil),
		"neither":                      post("POST", "", nil, nil),
		"header differs":               post("POST", otherTok, ck, nil),
		"token of a different session": post("POST", otherTok, otherCk, nil),
		"forged signature":             post("POST", forgedMAC, &http.Cookie{Name: "csrf_token", Value: forgedMAC}, nil),
		"unsigned random":              post("POST", "abc", &http.Cookie{Name: "csrf_token", Value: "abc"}, nil),
		"attacker plants both":         post("POST", "x.y", &http.Cookie{Name: "csrf_token", Value: "x.y"}, nil),
		"cross-site fetch":             post("POST", tok, ck, func(r *http.Request) { r.Header.Set("Sec-Fetch-Site", "cross-site") }),
		"foreign origin":               post("POST", tok, ck, func(r *http.Request) { r.Header.Set("Origin", "https://evil.example") }),
		"null origin":                  post("POST", tok, ck, func(r *http.Request) { r.Header.Set("Origin", "null") }),
	}
	for name, req := range cases {
		if rec := do(h, req); rec.Code != 403 || !strings.Contains(rec.Body.String(), `"forbidden"`) {
			t.Errorf("%s: %d %q", name, rec.Code, rec.Body)
		}
	}
}

func TestCSRFLeavesSafeMethodsAndBearerRequestsAlone(t *testing.T) {
	h, _ := csrfChain(t, Config{})
	for _, m := range []string{"GET", "HEAD", "OPTIONS"} {
		if rec := do(h, post(m, "", nil, nil)); rec.Code != 200 {
			t.Errorf("%s: %d", m, rec.Code)
		}
	}
	bearer := httptest.NewRequest("POST", "/x", nil)
	bearer.Header.Set("Authorization", "Bearer a")
	if rec := do(h, bearer); rec.Code != 200 {
		t.Errorf("bearer POST needs no CSRF token, got %d", rec.Code)
	}
	// ...but a bearer header does not excuse a request that really authenticates by cookie.
	cookieOnly := post("POST", "", nil, nil)
	if rec := do(h, cookieOnly); rec.Code != 403 {
		t.Errorf("cookie-authenticated POST without token: %d", rec.Code)
	}
}

func TestCSRFOriginRules(t *testing.T) {
	// Default: the Origin must match the request host.
	h, c := csrfChain(t, Config{})
	tok, ck := issue(c, "s1")
	same := post("POST", tok, ck, func(r *http.Request) { r.Header.Set("Origin", "http://"+r.Host) })
	if rec := do(h, same); rec.Code != 200 {
		t.Errorf("same-host origin: %d", rec.Code)
	}
	// With a list: exactly the listed origins.
	h, c = csrfChain(t, Config{AllowedOrigins: []string{"https://app.example.com"}})
	tok, ck = issue(c, "s1")
	ok := post("POST", tok, ck, func(r *http.Request) { r.Header.Set("Origin", "https://app.example.com") })
	bad := post("POST", tok, ck, func(r *http.Request) { r.Header.Set("Origin", "https://app.example.com.evil.example") })
	if do(h, ok).Code != 200 || do(h, bad).Code != 403 {
		t.Error("allowlist not applied exactly")
	}
}

func TestNewRefusesWeakConfig(t *testing.T) {
	if _, err := New(Config{Secret: []byte("short"), Session: session}); err == nil {
		t.Error("short secret accepted")
	}
	if _, err := New(Config{Secret: csrfSecret, Session: session, AllowedOrigins: []string{"*"}}); err == nil {
		t.Error("wildcard origin accepted")
	}
}

func TestCSRFTokensDifferEachTime(t *testing.T) {
	_, c := csrfChain(t, Config{})
	a, _ := issue(c, "s1")
	b, _ := issue(c, "s1")
	if a == b {
		t.Fatal("token repeated")
	}
}

func TestNewRequiresASessionFunc(t *testing.T) {
	if _, err := New(Config{Secret: csrfSecret}); err == nil {
		t.Error("missing Session accepted")
	}
}

func TestCookieWithoutASessionIsRefused(t *testing.T) {
	g, err := New(Config{Secret: csrfSecret, Session: func(*http.Request) (string, bool) { return "", true }})
	if err != nil {
		t.Fatal(err)
	}
	tok, ck := issue(g, "s1")
	if rec := do(g.Protect(okHandler()), post("POST", tok, ck, nil)); rec.Code != 403 {
		t.Errorf("cookie request with no session: %d", rec.Code)
	}
}

func TestCheckRequestOriginForRoutesWithoutASession(t *testing.T) {
	_, g := csrfChain(t, Config{AllowedOrigins: []string{"https://app.example.com"}})
	r := httptest.NewRequest("POST", "/login", nil)
	if !g.CheckRequestOrigin(r) {
		t.Error("a request with no browser hints was refused")
	}
	r.Header.Set("Origin", "https://app.example.com")
	if !g.CheckRequestOrigin(r) {
		t.Error("the allowed origin was refused")
	}
	r.Header.Set("Origin", "https://evil.example")
	if g.CheckRequestOrigin(r) {
		t.Error("a foreign origin was allowed")
	}
	r.Header.Del("Origin")
	r.Header.Set("Sec-Fetch-Site", "cross-site")
	if g.CheckRequestOrigin(r) {
		t.Error("a cross-site request was allowed")
	}
}
