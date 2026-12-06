package middleware

import (
	"log"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/jwtutil"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/response"
)

const (
	CtxUserIDKey = "auth_user_id"
	CtxEmailKey  = "auth_email"
	CtxRoleKey   = "auth_role"
)

// CORS configures production-safe Cross-Origin Resource Sharing headers.
func CORS(frontendURL string) gin.HandlerFunc {
	origins := []string{frontendURL, "http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000"}
	return cors.New(cors.Config{
		AllowOrigins:     origins,
		AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept", "Authorization"},
		ExposeHeaders:    []string{"Content-Length", "Content-Disposition"},
		AllowCredentials: true,
		MaxAge:           12 * time.Hour,
	})
}

// RequestLogger logs method, path, status, client IP, and latency for observability.
func RequestLogger() gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		path := c.Request.URL.Path
		raw := c.Request.URL.RawQuery

		c.Next()

		latency := time.Since(start)
		if raw != "" {
			path = path + "?" + raw
		}
		log.Printf("[API] %3d | %10v | %15s | %-7s %s",
			c.Writer.Status(),
			latency.Round(time.Microsecond),
			c.ClientIP(),
			c.Request.Method,
			path,
		)
	}
}

// AuthRequired validates the Bearer JWT header and populates user context keys.
func AuthRequired(jwtMgr *jwtutil.Manager) gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" {
			// Also support ?token= query param for direct browser receipt downloads
			if qTok := c.Query("token"); qTok != "" {
				authHeader = "Bearer " + qTok
			}
		}

		if authHeader == "" || !strings.HasPrefix(authHeader, "Bearer ") {
			response.Fail(c, http.StatusUnauthorized, "missing or malformed Authorization Bearer token")
			return
		}

		rawToken := strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
		claims, err := jwtMgr.ValidateToken(rawToken)
		if err != nil {
			response.Fail(c, http.StatusUnauthorized, "invalid or expired authentication token")
			return
		}

		c.Set(CtxUserIDKey, claims.UserID)
		c.Set(CtxEmailKey, claims.Email)
		c.Set(CtxRoleKey, claims.Role)
		c.Next()
	}
}

// RequireRoles enforces Role-Based Access Control (RBAC) for protected routes.
func RequireRoles(allowedRoles ...string) gin.HandlerFunc {
	allowed := make(map[string]bool, len(allowedRoles))
	for _, r := range allowedRoles {
		allowed[r] = true
	}

	return func(c *gin.Context) {
		roleVal, exists := c.Get(CtxRoleKey)
		if !exists {
			response.Fail(c, http.StatusUnauthorized, "authentication required")
			return
		}
		role, _ := roleVal.(string)
		if !allowed[role] {
			response.Fail(c, http.StatusForbidden, "insufficient permissions for your role ("+role+")")
			return
		}
		c.Next()
	}
}

// SimpleIPRateLimiter protects sensitive endpoints (like login/register) from brute-force spikes.
type ipBucket struct {
	count     int
	expiresAt time.Time
}

func SimpleIPRateLimiter(maxRequests int, window time.Duration) gin.HandlerFunc {
	var mu sync.Mutex
	buckets := make(map[string]*ipBucket)

	return func(c *gin.Context) {
		ip := c.ClientIP()
		now := time.Now()

		mu.Lock()
		b, ok := buckets[ip]
		if !ok || now.After(b.expiresAt) {
			buckets[ip] = &ipBucket{count: 1, expiresAt: now.Add(window)}
			mu.Unlock()
			c.Next()
			return
		}
		if b.count >= maxRequests {
			mu.Unlock()
			response.Fail(c, http.StatusTooManyRequests, "rate limit exceeded; please retry shortly")
			return
		}
		b.count++
		mu.Unlock()
		c.Next()
	}
}

// CurrentUserID extracts the authenticated user ID from Gin context.
func CurrentUserID(c *gin.Context) uint {
	v, ok := c.Get(CtxUserIDKey)
	if !ok {
		return 0
	}
	id, _ := v.(uint)
	return id
}

// CurrentRole extracts the authenticated user's role from Gin context.
func CurrentRole(c *gin.Context) string {
	v, ok := c.Get(CtxRoleKey)
	if !ok {
		return ""
	}
	r, _ := v.(string)
	return r
}
