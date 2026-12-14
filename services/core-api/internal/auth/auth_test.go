package auth

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestInitProductionRejectsWeakSecrets(t *testing.T) {
	t.Cleanup(func() { _ = Init(false) })
	for name, secret := range map[string]string{
		"unset":   "",
		"default": DevJWTSecret,
		"short":   "too-short",
	} {
		t.Run(name, func(t *testing.T) {
			t.Setenv("BETADRAFT_JWT_SECRET", secret)
			if err := Init(true); err == nil {
				t.Fatalf("Init(production) accepted secret %q", secret)
			}
		})
	}
	t.Setenv("BETADRAFT_JWT_SECRET", strings.Repeat("x", minSecretLen))
	if err := Init(true); err != nil {
		t.Fatalf("Init(production) rejected a strong secret: %v", err)
	}
	if !secureCookies {
		t.Fatal("production cookies should be Secure")
	}
}

func TestTokenRoundTripAndAlgorithmPinning(t *testing.T) {
	t.Setenv("BETADRAFT_JWT_SECRET", "")
	if err := Init(false); err != nil {
		t.Fatal(err)
	}
	tok, err := GenerateToken("u1", "a@b.c")
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.AddCookie(&http.Cookie{Name: cookieName, Value: tok})
	claims, err := ValidateRequest(req)
	if err != nil || claims.UserID != "u1" {
		t.Fatalf("valid token rejected: %v", err)
	}

	// An unsigned ("alg":"none") token must never validate.
	none := "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJ1c2VySWQiOiJ1MSIsImVtYWlsIjoiYUBiLmMifQ."
	req = httptest.NewRequest(http.MethodGet, "/", nil)
	req.AddCookie(&http.Cookie{Name: cookieName, Value: none})
	if _, err := ValidateRequest(req); err == nil {
		t.Fatal("alg=none token accepted")
	}
}

func TestPasswords(t *testing.T) {
	hash, err := HashPassword("correct horse")
	if err != nil {
		t.Fatal(err)
	}
	if !CheckPassword(hash, "correct horse") {
		t.Fatal("right password rejected")
	}
	if CheckPassword(hash, "wrong horse") {
		t.Fatal("wrong password accepted")
	}
	if CheckPassword("", "") {
		t.Fatal("account without a hash accepted a login")
	}
	if _, err := HashPassword("short"); err == nil {
		t.Fatal("short password hashed")
	}
}

func TestServiceToken(t *testing.T) {
	req := httptest.NewRequest(http.MethodPost, "/graphql", nil)
	req.Header.Set("Authorization", "Bearer s3cret")

	t.Setenv("MESH_PROCESSOR_TOKEN", "")
	if ServiceFromRequest(req) {
		t.Fatal("service access granted with no token configured")
	}
	t.Setenv("MESH_PROCESSOR_TOKEN", "other")
	if ServiceFromRequest(req) {
		t.Fatal("wrong token accepted")
	}
	t.Setenv("MESH_PROCESSOR_TOKEN", "s3cret")
	if !ServiceFromRequest(req) {
		t.Fatal("right token rejected")
	}
	if IsService(context.Background()) || !IsService(WithService(context.Background())) {
		t.Fatal("IsService doesn't reflect WithService")
	}
}

func TestLoginLimiter(t *testing.T) {
	t.Skip("enable once LoginLimiter.Allow is implemented (see TODO in ratelimit.go)")

	clock := time.Date(2026, 12, 14, 12, 0, 0, 0, time.UTC)
	l := NewLoginLimiter(3, time.Minute)
	l.now = func() time.Time { return clock }

	for i := 0; i < 3; i++ {
		if !l.Allow("a") {
			t.Fatalf("blocked after %d failures, limit is 3", i)
		}
		l.RecordFailure("a")
	}
	if l.Allow("a") {
		t.Fatal("allowed after 3 failures inside the window")
	}
	if !l.Allow("b") {
		t.Fatal("one key's failures blocked another key")
	}

	clock = clock.Add(61 * time.Second)
	if !l.Allow("a") {
		t.Fatal("still blocked after the window passed")
	}
	if _, ok := l.attempts["a"]; ok {
		t.Fatal("expired failures were not pruned from the map")
	}

	l.RecordFailure("a")
	l.Reset("a")
	if _, ok := l.attempts["a"]; ok {
		t.Fatal("Reset left failures behind")
	}
}
