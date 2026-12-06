package response

import "github.com/gin-gonic/gin"

// Envelope standardizes all JSON responses across the REST API.
type Envelope struct {
	Success bool   `json:"success"`
	Message string `json:"message,omitempty"`
	Data    any    `json:"data,omitempty"`
	Error   string `json:"error,omitempty"`
	Meta    any    `json:"meta,omitempty"`
}

func OK(c *gin.Context, message string, data any) {
	c.JSON(200, Envelope{
		Success: true,
		Message: message,
		Data:    data,
	})
}

func OKWithMeta(c *gin.Context, message string, data any, meta any) {
	c.JSON(200, Envelope{
		Success: true,
		Message: message,
		Data:    data,
		Meta:    meta,
	})
}

func Created(c *gin.Context, message string, data any) {
	c.JSON(201, Envelope{
		Success: true,
		Message: message,
		Data:    data,
	})
}

func Fail(c *gin.Context, statusCode int, errMsg string) {
	c.AbortWithStatusJSON(statusCode, Envelope{
		Success: false,
		Error:   errMsg,
	})
}
