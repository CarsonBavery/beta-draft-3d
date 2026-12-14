package main

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/99designs/gqlgen/graphql/handler"
	"github.com/99designs/gqlgen/graphql/playground"
	"github.com/betadraft3d/core-api/internal/auth"
	"github.com/betadraft3d/core-api/internal/db"
	"github.com/betadraft3d/core-api/internal/graph"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func main() {
	production := os.Getenv("APP_ENV") == "production"
	if err := auth.Init(production); err != nil {
		log.Fatalf("auth config: %v", err)
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	connStr := os.Getenv("DATABASE_URL")
	if connStr == "" {
		if production {
			log.Fatal("DATABASE_URL must be set in production")
		}
		connStr = "postgres://postgres:betadraft_dev@localhost:5432/betadraft3d?sslmode=disable"
	}

	pool, err := db.New(context.Background(), connStr)
	if err != nil {
		log.Fatalf("db connect: %v", err)
	}
	defer pool.Close()
	log.Printf("connected to postgres at %s", redactDSN(connStr))

	gqlHandler := handler.NewDefaultServer(
		graph.NewExecutableSchema(graph.Config{
			Resolvers: graph.NewResolver(pool),
		}),
	)

	r := chi.NewRouter()
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(corsMiddleware(allowedOrigins()))

	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"status":"ok"}`))
	})

	// Inject auth claims into context for every GraphQL request that carries a valid cookie.
	r.Handle("/graphql", authContextMiddleware(gqlHandler))
	if !production {
		r.Get("/playground", playground.Handler("BetaDraft3D GraphQL", "/graphql"))
	}

	limiter := auth.NewLoginLimiter(5, 15*time.Minute)
	r.Post("/auth/login", handleLogin(pool, limiter))
	r.Post("/auth/logout", handleLogout)
	r.Get("/auth/me", handleMe)

	log.Printf("core-api listening on :%s (production=%v)", port, production)
	if err := http.ListenAndServe(":"+port, r); err != nil {
		log.Fatal(err)
	}
}

// redactDSN hides the password in a postgres:// URL so it never reaches logs.
func redactDSN(dsn string) string {
	u, err := url.Parse(dsn)
	if err != nil || u.Host == "" {
		return "(unparseable DSN)"
	}
	return u.Redacted()
}

// authContextMiddleware validates the auth cookie (if present) and the service
// token (if present) and records them in context. Unauthenticated requests pass
// through: resolvers decide whether auth is required.
func authContextMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ctx := r.Context()
		if claims, err := auth.ValidateRequest(r); err == nil {
			ctx = auth.WithUser(ctx, claims)
		}
		if auth.ServiceFromRequest(r) {
			ctx = auth.WithService(ctx)
		}
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// allowedOrigins reads ALLOWED_ORIGINS (comma-separated). Defaults to the
// Next.js dev server. The browser normally reaches the API same-origin through
// the Next.js /api rewrite, so this only matters for direct cross-origin calls.
func allowedOrigins() map[string]bool {
	raw := os.Getenv("ALLOWED_ORIGINS")
	if raw == "" {
		raw = "http://localhost:3000"
	}
	out := map[string]bool{}
	for _, o := range strings.Split(raw, ",") {
		if o = strings.TrimSpace(o); o != "" {
			out[o] = true
		}
	}
	return out
}

// corsMiddleware grants credentialed cross-origin access only to listed
// origins. Reflecting any Origin would let any website call the API with the
// visitor's auth cookie.
func corsMiddleware(allowed map[string]bool) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Add("Vary", "Origin")
			origin := r.Header.Get("Origin")
			if allowed[origin] {
				w.Header().Set("Access-Control-Allow-Origin", origin)
				w.Header().Set("Access-Control-Allow-Credentials", "true")
				w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
				w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
			}
			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func handleLogin(pool *pgxpool.Pool, limiter *auth.LoginLimiter) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Email    string `json:"email"`
			Password string `json:"password"`
		}
		r.Body = http.MaxBytesReader(w, r.Body, 4<<10)
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}
		key := strings.ToLower(strings.TrimSpace(body.Email))
		if !limiter.Allow(key) {
			w.Header().Set("Retry-After", "900")
			http.Error(w, "too many attempts, try again later", http.StatusTooManyRequests)
			return
		}

		var userID, email string
		var hash *string
		err := pool.QueryRow(r.Context(),
			`SELECT id::text, email, password_hash FROM users WHERE lower(email) = $1`, key,
		).Scan(&userID, &email, &hash)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			http.Error(w, "internal error", http.StatusInternalServerError)
			return
		}
		stored := ""
		if hash != nil {
			stored = *hash
		}
		// Runs bcrypt even for unknown emails, so timing doesn't leak which exist.
		if !auth.CheckPassword(stored, body.Password) {
			limiter.RecordFailure(key)
			http.Error(w, "invalid credentials", http.StatusUnauthorized)
			return
		}
		limiter.Reset(key)

		token, err := auth.GenerateToken(userID, email)
		if err != nil {
			http.Error(w, "internal error", http.StatusInternalServerError)
			return
		}

		auth.SetCookie(w, token)
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]string{"userId": userID, "email": email})
	}
}

func handleLogout(w http.ResponseWriter, r *http.Request) {
	auth.ClearCookie(w)
	w.WriteHeader(http.StatusNoContent)
}

func handleMe(w http.ResponseWriter, r *http.Request) {
	claims, err := auth.ValidateRequest(r)
	if err != nil {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"userId": claims.UserID, "email": claims.Email})
}
