# Omnistream System (Communication Aggregator System)

This project implements a simplified communication aggregator composed of three independent microservices that coordinate via RabbitMQ and record observability logs in Elasticsearch.

## Contents

- Architecture overview and diagram
- Communication method and reasoning
- Service responsibilities and endpoints
- Setup and run steps
- Postman collection and CLI examples
- Observability: logs, Kibana, Elasticsearch
- Simple persistence in Delivery service
- Troubleshooting and common pitfalls
- Optional security settings and how to enable them

## Tech Stack

- `Node.js` with `Express`
- `RabbitMQ` using `amqplib`
- `Elasticsearch` using `@elastic/elasticsearch`
- `Kibana` for log exploration
- `Docker` and `Docker Compose`
- `axios`, `uuid`, `body-parser`
- `Postman` for API testing
- `PowerShell` and `curl` for CLI examples
- `Mermaid` for the architecture diagram

## Architecture Overview

- Router Service (`http://localhost:3000`)
  - Accepts messages via REST, validates payloads, deduplicates identical bodies, and routes them to the correct queue.
  - Emits structured logs with `traceId` and spans to the Logging Service.
- Delivery Service (worker)
  - Consumes `email_queue`, `sms_queue`, `whatsapp_queue` from RabbitMQ.
  - Simulates delivery with retry (up to 3 attempts) and persists final result to `delivery/data/deliveries.json`.
  - Emits attempt/final logs.
- Logging Service (`http://localhost:3002`)
  - Receives logs via REST and indexes them into Elasticsearch (`http://localhost:9200`).
  - Adds simple retry/backoff for transient ES connectivity issues.
- Infra
  - RabbitMQ (`5672`, management UI `15672`)
  - Elasticsearch (`9200`) and Kibana (`5601`)

```mermaid
flowchart LR
  Client[Client] -->|POST /api/messages| Router
  Router -->|publishToQueue| RabbitMQ[(RabbitMQ)]
  Router -->|POST /logs| Logging
  RabbitMQ -->|consume email/sms/whatsapp| Delivery
  Delivery -->|POST /logs| Logging
  Logging -->|index| Elasticsearch[(Elasticsearch)]
  Kibana[Kibana] -->|reads| Elasticsearch
```

## Communication Method & Reasoning

- Asynchronous queues (RabbitMQ) decouple request handling (Router) from delivery processing (Delivery):
  - Router returns quickly; Delivery work happens out of band.
  - Enables retry policies and horizontal scaling of consumers.
- Logging via synchronous HTTP keeps code straightforward and ensures logs are flushed for each step.

## Responsibilities & Endpoints

- Router
  - Endpoint: `POST http://localhost:3000/api/messages`
  - Body: `{ "channel": "email|sms|whatsapp", "to": "string", "body": "string" }`
  - Validates inputs; deduplicates by `channel:to:body`; enqueues; logs `router.request_received` and `router.routed`.
- Delivery
  - Consumes `email_queue`, `sms_queue`, `whatsapp_queue`; simulates send and retry; persists results.
- Logging
  - Endpoint: `POST http://localhost:3002/logs`
  - Body: `{ traceId, span, message, level?, meta?, timestamp? }`
  - Index: `service-logs`

## Setup

### Prerequisites

- Docker (and Docker Compose)
- Node.js (for running microservices locally)

### Start Infra

From repo root:

```sh
docker compose up -d rabbitmq elasticsearch kibana
```

### Start Services

Run each in a separate terminal:

```sh
cd logging && npm start
cd router && npm start
cd delivery && npm start
```

### Ports

- Router: `3000`
- Logging: `3002`
- RabbitMQ: `5672` (for broker), `15672` (for management UI)
- Elasticsearch: `9200`
- Kibana: `5601`

## Configuration

- `RABBIT_URL` RabbitMQ connection string. Default `amqp://localhost`
- `LOGGING_URL` Logging service base URL. Default `http://localhost:3002`
- `ELASTIC_URL` Elasticsearch URL. Default `http://127.0.0.1:9200`
- `PORT` Per‑service port override (`router`, `logging`)

## Testing

### Postman

- Import `postman_collection.json` from repo root.
- Try requests for `email`, `sms`, and `whatsapp` to `POST /api/messages`.

### CLI Examples

Windows PowerShell (recommended for Windows):

```powershell
$body = @{channel='sms'; to='+918551896366'; body='Hello Team, we are just testing the system for SMS!'} | ConvertTo-Json
Invoke-WebRequest -Method POST -Uri http://localhost:3000/api/messages -Body $body -ContentType 'application/json'
```

Linux/macOS (curl):

```bash
curl -X POST http://localhost:3000/api/messages \
  -H 'Content-Type: application/json' \
  -d '{"channel":"sms","to":"+918551896366","body":"Hello Team, we are just testing the system for SMS!"}'
```

Expected response:

```json
{ "status": "queued", "traceId": "..." }
```

Duplicates (same `channel:to:body`) return:

```json
{ "status": "duplicate_ignored", "traceId": "..." }
```

## Observability

- Router and Delivery post logs with `traceId` and spans such as:
  - `router.request_received`, `router.routed`, `delivery.attempt`, `delivery.final`
- Query Elasticsearch:

```sh
curl http://localhost:9200/service-logs/_search
```

- Open Kibana: `http://localhost:5601`, create an index pattern for `service-logs` to explore logs.

## Simple Persistence (Delivery)

- Delivery appends results to `delivery/data/deliveries.json` with fields:
  - `channel`, `to`, `body`, `status` (`delivered|failed`), `attempts`, `traceId`
- Inspect:

```powershell
Get-Content .\delivery\data\deliveries.json | Select-Object -First 50
```

## Troubleshooting

- Elasticsearch connection closures (“other side closed”):
  - Cause: transient restarts or IPv6 loopback. Fix: client uses `http://127.0.0.1:9200` and retries with backoff.
- RabbitMQ not reachable:
  - Ensure container is up and port `5672` is open. Check UI at `http://localhost:15672` (guest/guest).
- Duplicate suppression:
  - In‑memory set resets on restart; duplicates are only suppressed within process lifetime.

## Optional Security

- For quick local testing, Elasticsearch security is disabled in `docker-compose.yml`.
- To enable security:
  - Remove `xpack.security.enabled=false` from `elasticsearch` service.
  - Restart ES and Kibana, then generate a Kibana enrollment token and configure clients for HTTPS and credentials.

## Project Structure

```
router/
  src/index.js
  src/routes.js
  src/rabbitmq.js
  src/loggerClient.js
delivery/
  src/index.js
  src/deliveryHandlers.js
  src/loggerClient.js
  data/deliveries.json (created at runtime)
logging/
  src/index.js
  src/elasticClient.js
docker-compose.yml
postman_collection.json
README.md
```

## Future Work

- Switch Router API to GraphQL and preserve trace metadata.
- Use Redis/Kafka for queueing; compare delivery semantics and throughput.
- Persist dedupe keys to a real datastore.
- Add structured log schema and dashboard templates in Kibana.
