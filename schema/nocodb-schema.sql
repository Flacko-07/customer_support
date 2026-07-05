-- ============================================
-- NocoDB Logical Schema for AI Support Ticket Automation
-- ============================================

CREATE TABLE IF NOT EXISTS tickets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ticket_id VARCHAR(50) NOT NULL UNIQUE,
    customer_name VARCHAR(255) NOT NULL,
    company VARCHAR(255) DEFAULT NULL,
    sender_email VARCHAR(255) NOT NULL,
    email_subject VARCHAR(500) NOT NULL,
    email_body LONGTEXT,
    issue_summary TEXT,
    detailed_description TEXT,
    category VARCHAR(50) NOT NULL DEFAULT 'General Inquiry',
    priority VARCHAR(20) NOT NULL DEFAULT 'Medium',
    priority_justification TEXT,
    sentiment VARCHAR(20) NOT NULL DEFAULT 'Neutral',
    product VARCHAR(255) DEFAULT NULL,
    suggested_department VARCHAR(100) DEFAULT NULL,
    tags VARCHAR(500) DEFAULT NULL,
    confidence_score DECIMAL(3,2) DEFAULT NULL,
    assigned_team VARCHAR(100) NOT NULL DEFAULT 'Customer Success',
    status VARCHAR(50) NOT NULL DEFAULT 'Open',
    internal_notes LONGTEXT,
    attachments TEXT DEFAULT NULL,
    sla_deadline DATETIME DEFAULT NULL,
    escalated BOOLEAN DEFAULT FALSE,
    language VARCHAR(10) DEFAULT 'en',
    warnings TEXT DEFAULT NULL,
    received_at DATETIME NOT NULL,
    last_updated DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    
    INDEX idx_status (status),
    INDEX idx_priority (priority),
    INDEX idx_category (category),
    INDEX idx_assigned_team (assigned_team),
    INDEX idx_sender_email (sender_email),
    INDEX idx_sla_deadline (sla_deadline)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    action VARCHAR(100) NOT NULL,
    ticket_id VARCHAR(50) DEFAULT NULL,
    details TEXT NOT NULL,
    performed_by VARCHAR(255) NOT NULL,
    timestamp DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    
    INDEX idx_ticket_id (ticket_id),
    INDEX idx_action (action),
    INDEX idx_timestamp (timestamp)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;