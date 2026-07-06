package graph

import "github.com/jackc/pgx/v5/pgxpool"

// Resolver is the root dependency-injection struct.
// Phase 5: holds the pgx connection pool used by all resolvers.
type Resolver struct {
	DB *pgxpool.Pool
}

func NewResolver(db *pgxpool.Pool) *Resolver {
	return &Resolver{DB: db}
}
