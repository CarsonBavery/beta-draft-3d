package main

import (
	"context"
	"encoding/json"
	"log"
	"net/http"
	"os"

	"github.com/99designs/gqlgen/graphql/handler"
	"github.com/99designs/gqlgen/graphql/playground"
	"github.com/betadraft3d/core-api/internal/auth"
	"github.com/betadraft3d/core-api/internal/db"
	"github.com/betadraft3d/core-api/internal/graph"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/jackc/pgx/v5/pgxpool"
)

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	connStr := os.Getenv("DATABASE_URL")
	if connStr == "" {
		connStr = "postgres://postgres:betadraft_dev@localhost:5432/betadraft3d?sslmode=disable"
	}

	pool, err := db.New(context.Background(), connStr)
	if err != nil {
		log.Fatalf("db connect: %v", err)
	}
	defer pool.Close()
	log.Printf("connected to postgres at %s", connStr)

	gqlHandler := handler.NewDefaultServer(
		graph.NewExecutableSchema(graph.Config{
			Resolvers: graph.NewResolver(pool),
		}),
	)

	r := chi.NewRouter()
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(corsMiddleware)

	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"status":"ok"}`))
	})

	// Inject auth claims into context for every GraphQL request that carries a valid cookie.
	r.Handle("/graphql", authContextMiddleware(gqlHandler))
	r.Get("/playground", playground.Handler("BetaDraft3D GraphQL", "/graphql"))

	r.Post("/auth/login", handleLogin(pool))
	r.Post("/auth/logout", handleLogout)
	r.Get("/auth/me", handleMe)

	log.Printf("core-api listening on :%s  (playground → http://localhost:%s/playground)", port, port)
	if err := http.ListenAndServe(":"+port, r); err != nil {
		log.Fatal(err)
	}
}

// authContextMiddleware validates the auth cookie (if present) and stores claims in context.
// Unauthenticated requests pass through — resolvers decide whether auth is required.
func authContextMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if claims, err := auth.ValidateRequest(r); err == nil {
			r = r.WithContext(auth.WithUser(r.Context(), claims))
		}
		next.ServeHTTP(w, r)
	})
}

// corsMiddleware permits the Next.js dev server and direct playground access.
func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin == "" {
			origin = "http://localhost:3000"
		}
		w.Header().Set("Access-Control-Allow-Origin", origin)
		w.Header().Set("Access-Control-Allow-Credentials", "true")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func handleLogin(pool *pgxpool.Pool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Email    string `json:"email"`
			Password string `json:"password"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			http.Error(w, "bad request", http.StatusBadRequest)
			return
		}

		// Dev-mode password check: any user in the DB can log in with DEV_PASSWORD.
		// Production: replace with bcrypt.CompareHashAndPassword.
		devPwd := os.Getenv("DEV_PASSWORD")
		if devPwd == "" {
			devPwd = "betadraft_dev"
		}
		if body.Password != devPwd {
			http.Error(w, "invalid credentials", http.StatusUnauthorized)
			return
		}

		var userID, email string
		err := pool.QueryRow(r.Context(),
			`SELECT id::text, email FROM users WHERE email = $1`, body.Email,
		).Scan(&userID, &email)
		if err != nil {
			http.Error(w, "invalid credentials", http.StatusUnauthorized)
			return
		}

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
