package auth

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"os"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

type contextKey string

const userContextKey contextKey = "auth_user"

// WithUser stores validated claims in the request context.
func WithUser(ctx context.Context, claims *Claims) context.Context {
	return context.WithValue(ctx, userContextKey, claims)
}

// UserFromContext retrieves claims set by WithUser. Returns nil if unauthenticated.
func UserFromContext(ctx context.Context) *Claims {
	claims, _ := ctx.Value(userContextKey).(*Claims)
	return claims
}

const cookieName = "auth_token"

// DevJWTSecret is used when BETADRAFT_JWT_SECRET is unset outside production.
// Must stay in sync with the fallback in apps/web/src/middleware.ts.
const DevJWTSecret = "betadraft_dev_secret_change_in_production_now!!"

// minSecretLen is the shortest HS256 key accepted in production (256 bits).
const minSecretLen = 32

// Settings fixed at startup by Init.
var (
	jwtSecret     = []byte(DevJWTSecret)
	secureCookies bool
)

// Init loads the signing secret and cookie policy. In production it refuses to
// start with a missing, default or short secret, and marks cookies Secure.
func Init(production bool) error {
	s := os.Getenv("BETADRAFT_JWT_SECRET")
	if production {
		if s == "" || s == DevJWTSecret {
			return errors.New("BETADRAFT_JWT_SECRET must be set to a non-default value in production")
		}
		if len(s) < minSecretLen {
			return fmt.Errorf("BETADRAFT_JWT_SECRET must be at least %d characters", minSecretLen)
		}
	}
	if s == "" {
		s = DevJWTSecret
	}
	jwtSecret = []byte(s)
	secureCookies = production
	return nil
}

// Claims is embedded in every issued JWT.
type Claims struct {
	UserID string `json:"userId"`
	Email  string `json:"email"`
	jwt.RegisteredClaims
}

func GenerateToken(userID, email string) (string, error) {
	claims := Claims{
		UserID: userID,
		Email:  email,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(24 * time.Hour)),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
		},
	}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString(jwtSecret)
}

func ValidateRequest(r *http.Request) (*Claims, error) {
	cookie, err := r.Cookie(cookieName)
	if err != nil {
		return nil, errors.New("no auth cookie")
	}
	token, err := jwt.ParseWithClaims(cookie.Value, &Claims{}, func(t *jwt.Token) (interface{}, error) {
		return jwtSecret, nil
	}, jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}))
	if err != nil || !token.Valid {
		return nil, errors.New("invalid or expired token")
	}
	return token.Claims.(*Claims), nil
}

func SetCookie(w http.ResponseWriter, token string) {
	http.SetCookie(w, &http.Cookie{
		Name:     cookieName,
		Value:    token,
		Path:     "/",
		MaxAge:   86400,
		HttpOnly: true,
		Secure:   secureCookies,
		SameSite: http.SameSiteLaxMode,
	})
}

func ClearCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name:     cookieName,
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   secureCookies,
		SameSite: http.SameSiteLaxMode,
	})
}
