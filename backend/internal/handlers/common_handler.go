package handlers

import (
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/middleware"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/response"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/storage"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/services"
	"gorm.io/gorm"
)

type CommonHandler struct {
	db       *gorm.DB
	storage  storage.Provider
	notifSvc *services.NotificationService
	auditSvc *services.AuditService
}

func NewCommonHandler(db *gorm.DB, st storage.Provider, notifSvc *services.NotificationService, auditSvc *services.AuditService) *CommonHandler {
	return &CommonHandler{
		db:       db,
		storage:  st,
		notifSvc: notifSvc,
		auditSvc: auditSvc,
	}
}

func (h *CommonHandler) Health(c *gin.Context) {
	sqlDB, err := h.db.DB()
	dbStatus := "up"
	if err != nil || sqlDB.Ping() != nil {
		dbStatus = "down"
	}

	chainRes, _ := h.auditSvc.VerifyChain()

	response.OK(c, "NGO Donation Transparency Tracker API healthy", gin.H{
		"status":         "ok",
		"database":       dbStatus,
		"audit_chain_ok": chainRes != nil && chainRes.Valid,
		"audit_entries":  func() int { if chainRes != nil { return chainRes.TotalEntries }; return 0 }(),
		"timestamp_utc":  time.Now().UTC(),
	})
}

func (h *CommonHandler) UploadKYCDocPublic(c *gin.Context) {
	fileHeader, err := c.FormFile("file")
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "missing 'file' in multipart form data")
		return
	}

	f, err := fileHeader.Open()
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "unable to read uploaded file")
		return
	}
	defer f.Close()

	url, err := h.storage.Save(f, fileHeader, "ngo_docs")
	if err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}

	response.Created(c, "NGO KYC verification document uploaded", gin.H{
		"url":      url,
		"filename": fileHeader.Filename,
		"size":     fileHeader.Size,
	})
}

func (h *CommonHandler) UploadFile(c *gin.Context) {
	folder := c.DefaultPostForm("folder", "misc")
	fileHeader, err := c.FormFile("file")
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "missing 'file' in multipart form data")
		return
	}

	f, err := fileHeader.Open()
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "unable to read uploaded file")
		return
	}
	defer f.Close()

	url, err := h.storage.Save(f, fileHeader, folder)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, err.Error())
		return
	}

	response.Created(c, "File uploaded successfully", gin.H{
		"url":      url,
		"filename": fileHeader.Filename,
		"size":     fileHeader.Size,
		"folder":   folder,
	})
}

func (h *CommonHandler) ListNotifications(c *gin.Context) {
	uid := middleware.CurrentUserID(c)
	list, unread, err := h.notifSvc.ListByUser(uid)
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, err.Error())
		return
	}
	response.OKWithMeta(c, "Notifications fetched", list, gin.H{"unread_count": unread})
}

func (h *CommonHandler) MarkNotificationRead(c *gin.Context) {
	uid := middleware.CurrentUserID(c)
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid notification id")
		return
	}
	if err := h.notifSvc.MarkRead(uid, uint(id)); err != nil {
		response.Fail(c, http.StatusInternalServerError, err.Error())
		return
	}
	response.OK(c, "Notification marked as read", nil)
}

func (h *CommonHandler) MarkAllNotificationsRead(c *gin.Context) {
	uid := middleware.CurrentUserID(c)
	if err := h.notifSvc.MarkAllRead(uid); err != nil {
		response.Fail(c, http.StatusInternalServerError, err.Error())
		return
	}
	response.OK(c, "All notifications marked as read", nil)
}
