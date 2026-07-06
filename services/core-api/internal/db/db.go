package db

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"
)

// New opens a pgx connection pool from the given connection string.
// The caller is responsible for calling pool.Close().
func New(ctx context.Context, connStr string) (*pgxpool.Pool, error) {
	return pgxpool.New(ctx, connStr)
}
