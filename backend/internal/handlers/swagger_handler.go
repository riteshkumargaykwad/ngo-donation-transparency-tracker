package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

const openAPISpec = `{
  "openapi": "3.0.3",
  "info": {
    "title": "NGO Donation Transparency Tracker API",
    "version": "1.0.0",
    "description": "Production 3-Tier REST API featuring Milestone-Gated Fund Releases, Invoice-Backed Expense Tracking, Real-Time Transparency Scoring, and SHA-256 Hash-Chained Audit Logs."
  },
  "servers": [{ "url": "/api/v1" }],
  "components": {
    "securitySchemes": {
      "BearerAuth": { "type": "http", "scheme": "bearer", "bearerFormat": "JWT" }
    }
  },
  "paths": {
    "/health": {
      "get": { "tags": ["System"], "summary": "Live DB & SHA-256 Audit Chain health check", "responses": { "200": { "description": "Healthy" } } }
    },
    "/auth/register": {
      "post": { "tags": ["Auth"], "summary": "Register Donor or NGO Admin account", "responses": { "201": { "description": "Created" } } }
    },
    "/auth/login": {
      "post": { "tags": ["Auth"], "summary": "Authenticate and issue JWT Bearer token", "responses": { "200": { "description": "OK" } } }
    },
    "/auth/me": {
      "get": { "tags": ["Auth"], "security": [{"BearerAuth": []}], "summary": "Fetch authenticated user & NGO profile", "responses": { "200": { "description": "OK" } } }
    },
    "/campaigns": {
      "get": { "tags": ["Public Campaigns"], "summary": "Search & filter active/in-progress/completed campaigns", "responses": { "200": { "description": "OK" } } }
    },
    "/campaigns/{id}": {
      "get": { "tags": ["Public Campaigns"], "summary": "Get campaign detail, milestones, vendor invoices, and escrow stats", "parameters": [{"name":"id","in":"path","required":true,"schema":{"type":"integer"}}], "responses": { "200": { "description": "OK" } } }
    },
    "/donations/initiate": {
      "post": { "tags": ["Donor"], "security": [{"BearerAuth": []}], "summary": "Create Razorpay/Mock payment order for donation", "responses": { "201": { "description": "Created" } } }
    },
    "/donations/verify": {
      "post": { "tags": ["Donor"], "security": [{"BearerAuth": []}], "summary": "Verify payment signature, capture escrow funds & issue receipt", "responses": { "200": { "description": "Captured" } } }
    },
    "/donor/dashboard": {
      "get": { "tags": ["Donor"], "security": [{"BearerAuth": []}], "summary": "Donor contributions, receipts & milestone impact timeline", "responses": { "200": { "description": "OK" } } }
    },
    "/ngo/dashboard": {
      "get": { "tags": ["NGO Admin"], "security": [{"BearerAuth": []}], "summary": "NGO campaigns, escrow/utilization metrics & transparency score", "responses": { "200": { "description": "OK" } } }
    },
    "/ngo/campaigns": {
      "post": { "tags": ["NGO Admin"], "security": [{"BearerAuth": []}], "summary": "Create campaign with tiers & phased milestones", "responses": { "201": { "description": "Created" } } }
    },
    "/ngo/milestones/{id}/submit": {
      "post": { "tags": ["NGO Admin"], "security": [{"BearerAuth": []}], "summary": "Upload milestone evidence & request next-phase fund release", "parameters": [{"name":"id","in":"path","required":true,"schema":{"type":"integer"}}], "responses": { "200": { "description": "Submitted" } } }
    },
    "/ngo/milestones/{id}/expenses": {
      "post": { "tags": ["NGO Admin"], "security": [{"BearerAuth": []}], "summary": "Log vendor GST invoice against milestone", "parameters": [{"name":"id","in":"path","required":true,"schema":{"type":"integer"}}], "responses": { "201": { "description": "Created" } } }
    },
    "/admin/overview": {
      "get": { "tags": ["Platform Admin"], "security": [{"BearerAuth": []}], "summary": "Platform KPIs, category analytics & SHA-256 audit chain health", "responses": { "200": { "description": "OK" } } }
    },
    "/admin/ngos/{id}/review": {
      "patch": { "tags": ["Platform Admin"], "security": [{"BearerAuth": []}], "summary": "Verify or reject NGO registration documents", "parameters": [{"name":"id","in":"path","required":true,"schema":{"type":"integer"}}], "responses": { "200": { "description": "Updated" } } }
    },
    "/admin/milestones/{id}/review": {
      "patch": { "tags": ["Platform Admin"], "security": [{"BearerAuth": []}], "summary": "Verify milestone evidence & release gated funds from escrow", "parameters": [{"name":"id","in":"path","required":true,"schema":{"type":"integer"}}], "responses": { "200": { "description": "Released" } } }
    },
    "/admin/audit-logs/verify": {
      "get": { "tags": ["Platform Admin"], "security": [{"BearerAuth": []}], "summary": "Recompute & verify entire SHA-256 cryptographic hash chain", "responses": { "200": { "description": "Verified" } } }
    }
  }
}`

const swaggerUIHTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>NGO Transparency Tracker — Swagger API Docs</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui.css" />
</head>
<body style="margin:0; background:#f8fafc;">
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui-bundle.js"></script>
  <script>
    window.onload = function() {
      SwaggerUIBundle({
        url: '/api/v1/openapi.json',
        dom_id: '#swagger-ui',
        deepLinking: true
      });
    };
  </script>
</body>
</html>`

func ServeOpenAPISpec(c *gin.Context) {
	c.Data(http.StatusOK, "application/json; charset=utf-8", []byte(openAPISpec))
}

func ServeSwaggerUI(c *gin.Context) {
	c.Data(http.StatusOK, "text/html; charset=utf-8", []byte(swaggerUIHTML))
}
