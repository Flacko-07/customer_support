# AI Customer Support Ticket Automation

> **100% local · zero-cost · privacy-first** — a self-hosted AI pipeline that reads support emails, classifies issues, prioritises and routes tickets, and manages the full lifecycle without sending a single byte to a third-party API.

---

## Table of Contents

1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Tech Stack](#tech-stack)
4. [How It Works](#how-it-works)
5. [Project Structure](#project-structure)
6. [Quick Start](#quick-start)
7. [Configuration](#configuration)
8. [NocoDB Schema Setup](#nocodb-schema-setup)
9. [Importing the n8n Workflow](#importing-the-n8n-workflow)
10. [Testing](#testing)
11. [Design Decisions](#design-decisions)
12. [Troubleshooting](#troubleshooting)
13. [Contributing](#contributing)

---

## Overview

This system automates the first-response layer of customer support using a **fully local LLM stack**. Incoming support emails are:

- **Classified** into issue categories (billing, technical, general, etc.)
- **Prioritised** as `critical`, `high`, `medium`, or `low`
- **Routed** to the correct team queue in NocoDB
- **Acknowledged** with an automated reply via Mailpit (or a real SMTP relay)

If the LLM produces unparseable output, a rule-based keyword fallback silently takes over — ensuring 100 % uptime for ticket processing.

**Total infrastructure cost: $0.00** (runs entirely on your own hardware).

---

## Architecture

```
Incoming Email (Mailpit SMTP :1025)
        │
        ▼
┌───────────────────────────────────────────────────────────┐
│  n8n Workflow Engine  (localhost:5678)                    │
│                                                           │
│  1. Email Trigger / Webhook                               │
│  2. Code Node → httpRequest to Ollama                     │
│     ├─ Primary: Llama 3.2 3B JSON classification         │
│     └─ Fallback: Keyword-based rule engine               │
│  3. Code Node → httpRequest to NocoDB REST API           │
│     └─ Create / update ticket row                        │
│  4. Code Node → httpRequest to Mailpit                   │
│     └─ Send acknowledgement email                        │
└───────────────────────────────────────────────────────────┘
        │                     │
        ▼                     ▼
Ollama (localhost:11434)   NocoDB (localhost:8080)
Llama 3.2 3B               Agent Portal (MySQL 8.0 backend)
```

All inter-service calls are made via **`this.helpers.httpRequest`** inside n8n Code nodes (not the HTTP Request node) to prevent JSON payload mangling.

---

## Tech Stack

| Layer | Tool | Port |
|---|---|---|
| Workflow Engine | [n8n](https://n8n.io) (self-hosted) | 5678 |
| Local LLM | [Ollama](https://ollama.ai) + Llama 3.2 3B | 11434 |
| Agent Portal / DB UI | [NocoDB](https://nocodb.com) | 8080 |
| Email Catcher | [Mailpit](https://mailpit.axllent.org) | 1025 (SMTP) / 8025 (UI) |
| Database | MySQL 8.0 | 3306 (internal) |
| Container Runtime | Docker Compose | — |

---

## How It Works

### 1 · Email Ingestion
n8n polls the Mailpit IMAP interface (or accepts a webhook) for new messages. Each email is extracted into `subject`, `body`, and `sender` fields.

### 2 · AI Classification (with Fallback)

A Code node sends the email text to Ollama's `/api/generate` endpoint and requests a structured JSON response:

```json
{
  "category": "billing",
  "priority": "high",
  "summary": "Customer cannot access invoice for March 2025",
  "suggested_team": "billing-team"
}
```

If Ollama times out or returns malformed JSON, a **keyword-matching fallback** scans the email for signals (`refund`, `invoice`, `down`, `urgent`, etc.) and synthesises the same JSON shape — the rest of the pipeline never knows the difference.

### 3 · Ticket Persistence
A second Code node calls the NocoDB REST API to create a row in the `tickets` table, stamping: `ticket_id`, `status`, `category`, `priority`, `team`, `created_at`, `sender`, `summary`.

### 4 · Acknowledgement
A third Code node fires a templated reply through Mailpit so the customer receives confirmation within seconds.

---

## Project Structure

```
customer_support/
├── docker-compose.yml          # Full infrastructure definition
├── .env.example                # Environment variable template
├── .gitignore
├── README.md
│
├── workflow/
│   └── ticket-processing.json  # n8n workflow export (import this)
│
├── schema/
│   └── nocodb-schema.sql       # MySQL DDL for the tickets table
│
├── prompts/
│   └── classify.txt            # System prompt sent to Llama 3.2 3B
│
├── src/
│   └── (n8n Code node snippets for reference)
│
└── test-data/
    └── (sample emails for manual testing)
```

---

## Quick Start

### Prerequisites
- Docker ≥ 24 and Docker Compose v2
- ~6 GB free RAM (Llama 3.2 3B requires ~3.5 GB)
- ~5 GB free disk (model weights + Docker images)

### 1 · Clone & Configure

```bash
git clone https://github.com/Flacko-07/customer_support.git
cd customer_support
cp .env.example .env
# Edit .env — change passwords and JWT secret before first run
```

### 2 · Start All Services

```bash
docker compose up -d
```

Check everything is healthy:

```bash
docker compose ps
```

### 3 · Pull the AI Model

```bash
docker exec -it ollama-llm ollama pull llama3.2:3b
```

> **Tip:** Model weights are stored in the `ollama_data` Docker volume, so you only need to pull once. On subsequent `docker compose up` the model is already available.

### 4 · Import the n8n Workflow

1. Open n8n at **http://localhost:5678**
2. Log in with the credentials from your `.env` file (`N8N_USERNAME` / `N8N_PASSWORD`)
3. Click **"New Workflow" → "Import from file"**
4. Select `workflow/ticket-processing.json`
5. Activate the workflow with the toggle in the top-right corner

### 5 · Set Up NocoDB Schema

1. Open NocoDB at **http://localhost:8080**
2. Connect to the existing MySQL database (auto-detected via `NC_DB` env var)
3. Run the DDL in `schema/nocodb-schema.sql` from the MySQL shell, or paste it into the NocoDB SQL editor:

```bash
docker exec -i nocodb-mysql mysql -uroot -pdbpassword123 support_db < schema/nocodb-schema.sql
```

4. In NocoDB, generate an **API Token** (`Team & Settings → API Tokens`) and paste it into `.env` as `NOCODB_API_TOKEN`
5. Reload the n8n workflow so it picks up the new token

### 6 · Send a Test Email

Open Mailpit at **http://localhost:8025**, then send a test message via the SMTP relay:

```bash
# Using curl (swaks works too)
curl -s smtp://localhost:1025 \
  --mail-from "customer@example.com" \
  --mail-rcpt "support@company.com" \
  --upload-file test-data/billing-issue.eml
```

Watch the n8n execution log and the NocoDB `tickets` table to confirm the ticket was created.

---

## Configuration

Copy `.env.example` to `.env` and fill in every value before starting:

```dotenv
# n8n
N8N_USERNAME=admin
N8N_PASSWORD=your-secure-password

# MySQL / NocoDB
MYSQL_ROOT_PASSWORD=your-db-password
NC_AUTH_JWT_SECRET=change-this-to-a-random-string

# NocoDB API (generate after first login)
NOCODB_API_TOKEN=
NOCODB_BASE_URL=http://nocodb-support-db:8080

# Ollama
OLLAMA_BASE_URL=http://ollama-llm:11434
OLLAMA_MODEL=llama3.2:3b

# Mailpit SMTP (internal)
SMTP_HOST=mailpit
SMTP_PORT=1025
```

> **Security note:** Never commit `.env` to version control. The `.gitignore` already excludes it.

---

## NocoDB Schema Setup

The `tickets` table schema (see `schema/nocodb-schema.sql`) creates the following columns:

| Column | Type | Notes |
|---|---|---|
| `id` | INT AUTO_INCREMENT | Primary key |
| `ticket_id` | VARCHAR(20) | e.g. `TKT-00042` |
| `sender_email` | VARCHAR(255) | Originating address |
| `subject` | TEXT | Raw email subject |
| `summary` | TEXT | LLM-generated one-liner |
| `category` | ENUM | billing, technical, general, feedback, other |
| `priority` | ENUM | critical, high, medium, low |
| `team` | VARCHAR(100) | Routing destination |
| `status` | ENUM | open, in_progress, resolved, closed |
| `created_at` | DATETIME | Auto-set on insert |
| `updated_at` | DATETIME | Auto-updated on change |

---

## Importing the n8n Workflow

The exported workflow (`workflow/ticket-processing.json`) contains three Code nodes. After import:

1. **Verify Ollama URL** — the Code node uses `http://ollama-llm:11434` (Docker internal hostname). Change to `http://localhost:11434` if running n8n outside Docker.
2. **Set NocoDB credentials** — update the `NOCODB_API_TOKEN` and `NOCODB_BASE_URL` values in the Code node environment section, or pass them via n8n's Credentials store.
3. **Activate the workflow** — the trigger is a Mailpit email poller; confirm it shows "Active" in green.

---

## Testing

Sample `.eml` files are in `test-data/`. To exercise the full pipeline:

```bash
# Billing issue
curl -s smtp://localhost:1025 --mail-from test@example.com \
  --mail-rcpt support@company.com --upload-file test-data/billing-issue.eml

# Critical outage report
curl -s smtp://localhost:1025 --mail-from test@example.com \
  --mail-rcpt support@company.com --upload-file test-data/critical-outage.eml
```

Then verify:

- n8n execution log shows a successful run with no errors
- NocoDB `tickets` table contains the new row with correct `category` and `priority`
- Mailpit UI shows the outbound acknowledgement email

---

## Design Decisions

### Why Ollama + Llama 3.2 3B instead of GPT-4?

Customer support emails often contain PII (names, account numbers, billing info). Sending this data to any external API introduces GDPR / data-residency risk. Running Llama 3.2 3B locally via Ollama eliminates that surface area entirely at zero cost.

### Why `this.helpers.httpRequest` instead of the HTTP Request node?

n8n's built-in HTTP Request node serialises its body through a schema-validation layer that can silently drop or coerce keys in complex JSON payloads. Code nodes with `this.helpers.httpRequest` bypass this layer and give precise control over headers, body encoding, and error handling — critical when parsing LLM JSON responses.

### Why the rule-based fallback?

Production support systems need near-100 % uptime. A 3B model occasionally produces truncated or non-JSON output under load. Rather than failing the ticket, the fallback uses fast regex/keyword matching to guarantee every email produces a valid classification, even if slightly less nuanced.

---

## Troubleshooting

| Symptom | Likely Cause | Fix |
|---|---|---|
| n8n can't reach Ollama | Wrong hostname | Use `ollama-llm` (Docker) or `localhost` (host network) |
| `ollama pull` hangs | No internet in container | Pull from host: `ollama pull llama3.2:3b` then restart |
| NocoDB shows "DB connection failed" | MySQL not ready | Wait 30 s, then `docker compose restart nocodb` |
| Tickets not appearing in NocoDB | API token missing / wrong table name | Re-generate token; confirm table name matches schema |
| Emails not triggering workflow | Workflow not activated | Toggle to "Active" in n8n; check Mailpit SMTP port |

---

## Contributing

1. Fork the repo and create a feature branch: `git checkout -b feat/your-feature`
2. Make your changes and add tests to `test-data/` where applicable
3. Open a pull request with a clear description of what changed and why

Bug reports and feature requests are welcome via [GitHub Issues](https://github.com/Flacko-07/customer_support/issues).

---

*Built with n8n · Ollama · NocoDB · Mailpit · MySQL — 100 % self-hosted, 100 % free.*
