# NexCareer API Documentation

API docs are auto-generated from OpenAPI and available at:
- **Swagger UI**: http://localhost:8080/docs
- **ReDoc**: http://localhost:8080/redoc

## Base URL
`/api/v1`

## Authentication
Bearer token in `Authorization` header. Refresh via httpOnly cookie.

## Error Format
```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable message",
    "details": {},
    "request_id": "uuid"
  }
}
```

## Pagination
Query params: `?page=1&page_size=20`
Response: `{items: [], total: N, page: 1, page_size: 20}`

*Endpoint details populated as routes are implemented.*
