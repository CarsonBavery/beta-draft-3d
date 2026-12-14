package auth

import (
	"sync"
	"time"
)

// LoginLimiter throttles failed sign-in attempts so passwords can't be
// brute-forced. One limiter is shared by all requests; keys are chosen by the
// caller. handleLogin keys by email, not IP: the browser reaches the API
// through the Next.js rewrite, so every request arrives from the same address.
type LoginLimiter struct {
	mu       sync.Mutex
	attempts map[string][]time.Time // recent failures per key, oldest first

	MaxFailures int           // failures allowed inside Window before blocking
	Window      time.Duration // how far back failures count
	now         func() time.Time
}

func NewLoginLimiter(maxFailures int, window time.Duration) *LoginLimiter {
	return &LoginLimiter{
		attempts:    map[string][]time.Time{},
		MaxFailures: maxFailures,
		Window:      window,
		now:         time.Now,
	}
}

// RecordFailure notes one failed attempt for key.
func (l *LoginLimiter) RecordFailure(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.attempts[key] = append(l.attempts[key], l.now())
}

// Reset forgets key's failures, e.g. after a successful sign-in.
func (l *LoginLimiter) Reset(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.attempts, key)
}

// Allow reports whether key may attempt to sign in now.
func (l *LoginLimiter) Allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()

	// TODO(you): decide the throttling policy (5-10 lines).
	//   l.attempts[key] holds this key's failure times, oldest first.
	//   - Drop entries older than l.now().Add(-l.Window). Write the trimmed
	//     slice back (or delete the key when it's empty) so the map can't
	//     grow forever.
	//   - Return false once MaxFailures failures remain inside the window.
	// Until this is written every attempt is allowed: the limiter is a no-op.
	return true
}
