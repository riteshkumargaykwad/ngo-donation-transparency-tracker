package handlers

import (
	"fmt"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/middleware"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/response"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/services"
)

type DonationHandler struct {
	donSvc *services.DonationService
}

func NewDonationHandler(donSvc *services.DonationService) *DonationHandler {
	return &DonationHandler{donSvc: donSvc}
}

func (h *DonationHandler) InitiateOrder(c *gin.Context) {
	uid := middleware.CurrentUserID(c)
	var in services.InitiateDonationInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	res, err := h.donSvc.InitiateOrder(uid, in)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	response.Created(c, "Payment order initialized", res)
}

func (h *DonationHandler) VerifyPayment(c *gin.Context) {
	uid := middleware.CurrentUserID(c)
	var in services.VerifyDonationInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	don, err := h.donSvc.VerifyAndCapture(uid, in)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	response.OK(c, "Donation verified, captured, and recorded in SHA-256 audit ledger!", don)
}

func (h *DonationHandler) DonorDashboard(c *gin.Context) {
	uid := middleware.CurrentUserID(c)
	data, err := h.donSvc.GetDonorDashboard(uid)
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, err.Error())
		return
	}
	response.OK(c, "Donor impact dashboard fetched", data)
}

func (h *DonationHandler) DownloadReceipt(c *gin.Context) {
	uid := middleware.CurrentUserID(c)
	role := middleware.CurrentRole(c)
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid donation id")
		return
	}

	htmlDoc, rcptNo, err := h.donSvc.BuildReceiptHTML(uid, role, uint(id))
	if err != nil {
		response.Fail(c, http.StatusForbidden, err.Error())
		return
	}

	if c.Query("download") == "1" {
		c.Header("Content-Disposition", fmt.Sprintf("attachment; filename=%s.html", rcptNo))
	}
	c.Data(http.StatusOK, "text/html; charset=utf-8", []byte(htmlDoc))
}
