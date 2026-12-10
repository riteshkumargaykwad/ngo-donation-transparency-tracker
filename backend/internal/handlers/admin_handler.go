package handlers

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/middleware"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/response"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/services"
)

type AdminHandler struct {
	adminSvc *services.AdminService
	auditSvc *services.AuditService
}

func NewAdminHandler(adminSvc *services.AdminService, auditSvc *services.AuditService) *AdminHandler {
	return &AdminHandler{adminSvc: adminSvc, auditSvc: auditSvc}
}

func (h *AdminHandler) Overview(c *gin.Context) {
	data, err := h.adminSvc.GetOverview()
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, err.Error())
		return
	}
	response.OK(c, "Admin platform overview fetched", data)
}

func (h *AdminHandler) ListNGOs(c *gin.Context) {
	list, err := h.adminSvc.ListNGOs(c.Query("status"))
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, err.Error())
		return
	}
	response.OK(c, "NGOs fetched", list)
}

func (h *AdminHandler) ReviewNGO(c *gin.Context) {
	adminID := middleware.CurrentUserID(c)
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid NGO id")
		return
	}
	var in services.ReviewDecisionInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	ngo, err := h.adminSvc.ReviewNGO(adminID, uint(id), in)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	response.OK(c, "NGO verification status updated", ngo)
}

func (h *AdminHandler) ListCampaigns(c *gin.Context) {
	list, err := h.adminSvc.ListCampaignsForAdmin(c.Query("status"))
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, err.Error())
		return
	}
	response.OK(c, "Admin campaigns list fetched", list)
}

func (h *AdminHandler) ReviewCampaign(c *gin.Context) {
	adminID := middleware.CurrentUserID(c)
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid campaign id")
		return
	}
	var in services.ReviewDecisionInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	camp, err := h.adminSvc.ReviewCampaign(adminID, uint(id), in)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	response.OK(c, "Campaign review decision recorded", camp)
}

func (h *AdminHandler) ListSubmittedMilestones(c *gin.Context) {
	list, err := h.adminSvc.ListSubmittedMilestones()
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, err.Error())
		return
	}
	response.OK(c, "Submitted milestones awaiting review", list)
}

func (h *AdminHandler) ReviewMilestone(c *gin.Context) {
	adminID := middleware.CurrentUserID(c)
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid milestone id")
		return
	}
	var in services.ReviewDecisionInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	ms, err := h.adminSvc.ReviewMilestoneAndReleaseFunds(adminID, uint(id), in)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	response.OK(c, "Milestone decision processed", ms)
}

func (h *AdminHandler) AuditLogs(c *gin.Context) {
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "100"))
	logs, err := h.auditSvc.List(limit, c.Query("entity_type"))
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, err.Error())
		return
	}
	chainStatus, err := h.auditSvc.VerifyChain()
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, err.Error())
		return
	}
	response.OKWithMeta(c, "Cryptographic hash-chained audit logs fetched", logs, chainStatus)
}

func (h *AdminHandler) VerifyAuditChain(c *gin.Context) {
	res, err := h.auditSvc.VerifyChain()
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, err.Error())
		return
	}
	response.OK(c, "Audit ledger cryptographic integrity verified", res)
}

func (h *AdminHandler) ListFraudReports(c *gin.Context) {
	list, err := h.adminSvc.ListFraudReports(c.Query("status"))
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, err.Error())
		return
	}
	response.OK(c, "Fraud reports fetched", list)
}

func (h *AdminHandler) ResolveFraudReport(c *gin.Context) {
	adminID := middleware.CurrentUserID(c)
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid report id")
		return
	}
	var in services.ResolveFraudInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	rep, err := h.adminSvc.ResolveFraudReport(adminID, uint(id), in)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	response.OK(c, "Fraud report updated", rep)
}

func (h *AdminHandler) SystemReport(c *gin.Context) {
	rep, err := h.adminSvc.GenerateSystemReport()
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, err.Error())
		return
	}
	response.OK(c, "System compliance & financial report generated", rep)
}

func (h *AdminHandler) ListUsers(c *gin.Context) {
	users, err := h.adminSvc.ListUsers(c.Query("role"))
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, err.Error())
		return
	}
	response.OK(c, "Platform users directory fetched", users)
}

func (h *AdminHandler) UpdateUserAccess(c *gin.Context) {
	adminID := middleware.CurrentUserID(c)
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid user id")
		return
	}
	var in services.UserAccessActionInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	u, err := h.adminSvc.UpdateUserAccess(adminID, uint(id), in)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	response.OK(c, "User security status updated", u)
}
