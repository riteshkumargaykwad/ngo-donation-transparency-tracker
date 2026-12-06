package services

import (
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/domain"
	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/pkg/mailer"
	"gorm.io/gorm"
)

type NotificationService struct {
	db     *gorm.DB
	mailer mailer.Sender
}

func NewNotificationService(db *gorm.DB, m mailer.Sender) *NotificationService {
	return &NotificationService{db: db, mailer: m}
}

func (s *NotificationService) Notify(tx *gorm.DB, userID uint, email, title, message, notifType string) {
	conn := s.db
	if tx != nil {
		conn = tx
	}
	n := domain.Notification{
		UserID:    userID,
		Title:     title,
		Message:   message,
		NotifType: notifType,
	}
	_ = conn.Create(&n).Error

	if email != "" && s.mailer != nil {
		go func() {
			_ = s.mailer.Send(email, title, message)
		}()
	}
}

func (s *NotificationService) ListByUser(userID uint) ([]domain.Notification, int64, error) {
	var list []domain.Notification
	if err := s.db.Where("user_id = ?", userID).Order("sent_at DESC").Limit(50).Find(&list).Error; err != nil {
		return nil, 0, err
	}
	var unread int64
	_ = s.db.Model(&domain.Notification{}).Where("user_id = ? AND is_read = false", userID).Count(&unread).Error
	return list, unread, nil
}

func (s *NotificationService) MarkRead(userID, notifID uint) error {
	return s.db.Model(&domain.Notification{}).
		Where("notif_id = ? AND user_id = ?", notifID, userID).
		Update("is_read", true).Error
}

func (s *NotificationService) MarkAllRead(userID uint) error {
	return s.db.Model(&domain.Notification{}).
		Where("user_id = ? AND is_read = false", userID).
		Update("is_read", true).Error
}
