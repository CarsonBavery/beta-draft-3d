// Command hashpw prints a bcrypt hash for a password, for seeding users:
//
//	go run ./cmd/hashpw 'my password'
package main

import (
	"fmt"
	"os"

	"github.com/betadraft3d/core-api/internal/auth"
)

func main() {
	if len(os.Args) != 2 {
		fmt.Fprintln(os.Stderr, "usage: hashpw <password>")
		os.Exit(2)
	}
	hash, err := auth.HashPassword(os.Args[1])
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	fmt.Println(hash)
}
