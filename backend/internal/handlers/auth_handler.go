package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/middleware"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/response"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/services"
)

type AuthHandler struct {
	authSvc *services.AuthService
}

func NewAuthHandler(authSvc *services.AuthService) *AuthHandler {
	return &AuthHandler{authSvc: authSvc}
}

func (h *AuthHandler) SendOTP(c *gin.Context) {
	var in services.SendOTPInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}

	res, err := h.authSvc.SendOTP(in, c.ClientIP())
	if err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	response.OK(c, "6-digit verification OTP sent to mobile number", res)
}

func (h *AuthHandler) VerifyOTPLogin(c *gin.Context) {
	var in services.VerifyOTPLoginInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}

	res, err := h.authSvc.VerifyOTPLogin(in, c.ClientIP())
	if err != nil {
		response.Fail(c, http.StatusUnauthorized, err.Error())
		return
	}
	response.OK(c, "Mobile OTP verified; signed in successfully", res)
}

func (h *AuthHandler) BindPhone(c *gin.Context) {
	uid := middleware.CurrentUserID(c)
	var in services.VerifyOTPLoginInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}

	user, err := h.authSvc.BindPhoneWithOTP(uid, in, c.ClientIP())
	if err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	response.OK(c, "Mobile number verified and linked to your account", user)
}

func (h *AuthHandler) Register(c *gin.Context) {
	var in services.RegisterInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}

	res, err := h.authSvc.Register(in, c.ClientIP())
	if err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}

	response.Created(c, "Verified enterprise registration successful", res)
}

func (h *AuthHandler) Login(c *gin.Context) {
	var in services.LoginInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}

	res, err := h.authSvc.Login(in, c.ClientIP())
	if err != nil {
		response.Fail(c, http.StatusUnauthorized, err.Error())
		return
	}

	response.OK(c, "Login successful", res)
}

func (h *AuthHandler) Me(c *gin.Context) {
	uid := middleware.CurrentUserID(c)
	user, err := h.authSvc.GetProfile(uid)
	if err != nil {
		response.Fail(c, http.StatusNotFound, "user not found")
		return
	}
	response.OK(c, "Authenticated profile", user)
}

func (h *AuthHandler) UpdateNGOProfile(c *gin.Context) {
	uid := middleware.CurrentUserID(c)
	var in services.UpdateNGOProfileInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}

	ngo, err := h.authSvc.UpdateNGOProfile(uid, in)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	response.OK(c, "NGO profile & verification documents updated", ngo)
}
