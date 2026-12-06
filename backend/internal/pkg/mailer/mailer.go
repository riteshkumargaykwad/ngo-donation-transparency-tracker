package mailer

import (
	"fmt"
	"log"
	"net/smtp"

	"github.com/riteshkumargaykwad/ngo-donation-transparency-tracker/backend/internal/config"
)

// Sender abstracts console development logging vs live SMTP email delivery.
type Sender interface {
	Send(toEmail, subject, plainBody string) error
}

func NewSender(cfg *config.Config) Sender {
	if cfg.MailDriver == "smtp" && cfg.SMTPUser != "" && cfg.SMTPPass != "" {
		return &SMTPSender{
			host: cfg.SMTPHost,
			port: cfg.SMTPPort,
			user: cfg.SMTPUser,
			pass: cfg.SMTPPass,
			from: cfg.SMTPFrom,
		}
	}
	return &LogSender{}
}

type LogSender struct{}

func (l *LogSender) Send(toEmail, subject, plainBody string) error {
	log.Printf("[MAIL-LOG] To=%s | Subject=%q | Body=%s", toEmail, subject, plainBody)
	return nil
}

type SMTPSender struct {
	host string
	port int
	user string
	pass string
	from string
}

func (s *SMTPSender) Send(toEmail, subject, plainBody string) error {
	auth := smtp.PlainAuth("", s.user, s.pass, s.host)
	addr := fmt.Sprintf("%s:%d", s.host, s.port)
	msg := fmt.Sprintf(
		"From: %s\r\nTo: %s\r\nSubject: %s\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=\"UTF-8\"\r\n\r\n%s\r\n",
		s.from, toEmail, subject, plainBody,
	)
	return smtp.SendMail(addr, auth, s.user, []string{toEmail}, []byte(msg))
}
