package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestCORSOnlyAllowsListedOrigins(t *testing.T) {
	h := corsMiddleware(map[string]bool{"https://app.example": true})(
		http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {}),
	)
	for origin, want := range map[string]string{
		"https://app.example":  "https://app.example",
		"https://evil.example": "",
		"":                     "",
	} {
		req := httptest.NewRequest(http.MethodPost, "/graphql", nil)
		if origin != "" {
			req.Header.Set("Origin", origin)
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if got := rec.Header().Get("Access-Control-Allow-Origin"); got != want {
			t.Errorf("origin %q: Allow-Origin = %q, want %q", origin, got, want)
		}
	}
}

func TestRedactDSN(t *testing.T) {
	got := redactDSN("postgres://postgres:hunter2@db:5432/x?sslmode=disable")
	if strings.Contains(got, "hunter2") {
		t.Fatalf("password leaked: %s", got)
	}
}
