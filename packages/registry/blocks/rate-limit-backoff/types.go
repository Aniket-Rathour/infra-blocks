package ratelimit

import (
	"context"
	"time"
)

// Decision is the limiter's answer.
type Decision struct {
	Allowed    bool
	RetryAfter time.Duration // how long to wait, when not allowed
}

// RateLimiter counts failed attempts per key. Keys look like "login:ip:203.0.113.9".
type RateLimiter interface {
	Allow(ctx context.Context, key string) (Decision, error)
	Fail(ctx context.Context, key string) error
	Reset(ctx context.Context, key string) error
}

// Clock tells the time. Tests use a clock they can move.
type Clock interface{ Now() time.Time }
