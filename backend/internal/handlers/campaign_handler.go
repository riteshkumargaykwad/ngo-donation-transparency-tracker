package handlers

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/middleware"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/response"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/services"
)

type CampaignHandler struct {
	campSvc *services.CampaignService
}

func NewCampaignHandler(campSvc *services.CampaignService) *CampaignHandler {
	return &CampaignHandler{campSvc: campSvc}
}

func (h *CampaignHandler) ListPublic(c *gin.Context) {
	list, err := h.campSvc.ListPublic(c.Query("search"), c.Query("category"), c.Query("status"))
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, err.Error())
		return
	}
	response.OK(c, "Campaigns fetched", list)
}

func (h *CampaignHandler) GetDetail(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid campaign id")
		return
	}
	detail, err := h.campSvc.GetDetail(uint(id))
	if err != nil {
		response.Fail(c, http.StatusNotFound, err.Error())
		return
	}
	response.OK(c, "Campaign detail fetched", detail)
}

func (h *CampaignHandler) FlagCampaign(c *gin.Context) {
	uid := middleware.CurrentUserID(c)
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid campaign id")
		return
	}
	var in services.FlagCampaignInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	rep, err := h.campSvc.FlagCampaign(uid, uint(id), in)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	response.Created(c, "Suspicious campaign report submitted for Admin compliance review", rep)
}

func (h *CampaignHandler) NGODashboard(c *gin.Context) {
	uid := middleware.CurrentUserID(c)
	data, err := h.campSvc.GetNGODashboard(uid)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	response.OK(c, "NGO dashboard fetched", data)
}

func (h *CampaignHandler) CreateCampaign(c *gin.Context) {
	uid := middleware.CurrentUserID(c)
	var in services.CreateCampaignInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	camp, err := h.campSvc.CreateCampaign(uid, in)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	response.Created(c, "Campaign created successfully", camp)
}

func (h *CampaignHandler) SubmitCampaignForApproval(c *gin.Context) {
	uid := middleware.CurrentUserID(c)
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid campaign id")
		return
	}
	camp, err := h.campSvc.SubmitDraftForApproval(uid, uint(id))
	if err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	response.OK(c, "Campaign submitted for Platform Admin approval", camp)
}

func (h *CampaignHandler) SubmitMilestoneEvidence(c *gin.Context) {
	uid := middleware.CurrentUserID(c)
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid milestone id")
		return
	}
	var in services.SubmitMilestoneEvidenceInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	ms, err := h.campSvc.SubmitMilestoneEvidence(uid, uint(id), in)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	response.OK(c, "Milestone evidence submitted; awaiting Admin fund release verification", ms)
}

func (h *CampaignHandler) LogExpense(c *gin.Context) {
	uid := middleware.CurrentUserID(c)
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid milestone id")
		return
	}
	var in services.CreateExpenseInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	exp, err := h.campSvc.LogExpense(uid, uint(id), in)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	response.Created(c, "Invoice-backed expense logged and transparency score updated", exp)
}

func (h *CampaignHandler) SubmitCompletionReport(c *gin.Context) {
	uid := middleware.CurrentUserID(c)
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid campaign id")
		return
	}
	var in services.SubmitCompletionInput
	if err := c.ShouldBindJSON(&in); err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	camp, err := h.campSvc.SubmitCompletionReport(uid, uint(id), in)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}
	response.OK(c, "Final completion report published; campaign marked Completed!", camp)
}
