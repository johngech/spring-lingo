# HelloTalk-style Chat API — Build Plan

## Tech Stack

| Concern | Choice |
|---|---|
| Framework | Spring Boot 4.1.0 / Java 25 |
| Database | PostgreSQL |
| Migrations | Flyway |
| ORM | Spring Data JPA + Hibernate |
| Validation | Jakarta Bean Validation (`@Valid`) |
| Boilerplate | Lombok (`@Data`, `@Builder`, `@Slf4j`, etc.) |
| Auth | JWT (jjwt 0.12.x) with Spring Security |
| Real-time | STOMP over WebSocket |
| API style | RESTful, versioned under `/api/v1` |

---

## Package Structure

```
com.marakicode.lingo
├── LingoApplication.java
├── config/
│   ├── WebSocketConfig.java
│   ├── SecurityConfig.java
│   ├── JpaAuditingConfig.java
│   └── JwtConfig.java
├── auth/
│   ├── JwtTokenProvider.java
│   ├── JwtAuthenticationFilter.java
│   ├── AuthController.java
│   ├── AuthService.java
│   ├── dto/LoginRequest.java
│   ├── dto/RegisterRequest.java
│   └── dto/AuthResponse.java
├── user/
│   ├── User.java
│   ├── Role.java                        # Enum: USER, ADMIN, MODERATOR
│   ├── Permission.java                  # Enum or class for granular permissions
│   ├── UserRepository.java
│   ├── UserService.java
│   ├── UserController.java
│   └── dto/UserProfile.java
├── chat/
│   ├── Conversation.java
│   ├── ConversationParticipant.java
│   ├── Message.java
│   ├── ConversationRepository.java
│   ├── MessageRepository.java
│   ├── ConversationService.java
│   ├── ChatController.java
│   ├── ChatWebSocketController.java
│   ├── dto/CreateConversationRequest.java
│   ├── dto/SendMessageRequest.java
│   └── dto/MessageResponse.java
├── common/
│   ├── exception/
│   │   ├── ResourceNotFoundException.java
│   │   ├── BadRequestException.java
│   │   └── GlobalExceptionHandler.java
│   └── dto/
│       ├── ApiResponse.java
│       ├── PagedResponse.java
│       └── ErrorResponse.java
```

---

## Phase 1: Project Configuration & Authentication (Current)

**Goal:** Set up the project skeleton, database, and full auth flow.

### Steps
1. **Dependencies** — Update `build.gradle.kts` with Lombok, websocket, security, data-jpa, validation, jjwt, flyway
2. **Config** — `application.yaml` with datasource, JPA (ddl-auto: validate), Flyway, JWT (secret + expiry), server port
3. **Flyway** — Create `V1__init.sql` with users table (including role, profile fields), plus role/permission infrastructure
4. **Common infrastructure** — `ApiResponse<T>`, `ErrorResponse`, `GlobalExceptionHandler`
5. **JWT auth** — `JwtTokenProvider`, `JwtAuthenticationFilter`, `SecurityConfig`
6. **User entity** — `User` with role, profile fields (display_name, bio, avatar, native/learning languages)
7. **Auth endpoints** — `POST /api/v1/auth/register`, `POST /api/v1/auth/login`
8. **Test** — Verify register, login, JWT validation, protected endpoints

### Database Tables (V1)
- `users` — id, username, email, password_hash, display_name, role, bio, avatar_url, native_language, learning_language, created_at, updated_at

---

## Phase 2: User Management

**Goal:** Deep user profiles, RBAC, ownerships, permissions.

### Steps
1. **RBAC infrastructure** — Roles (USER, ADMIN, MODERATOR) + granular permissions
2. **Ownership model** — Ownership checks on resources (users own their profile, conversations they're in, etc.)
3. **Profile depth** — Additional profile fields, language preferences, account settings
4. **User endpoints** — `GET/PUT /api/v1/users/me`, `GET /api/v1/users/{id}`, `GET /api/v1/users/search`, admin endpoints
5. **Permission checks** — `@PreAuthorize` annotations, custom permission evaluators
6. **Test** — Full user management module tests

### Database Tables (V2)
- `roles` — id, name, description
- `permissions` — id, name, description
- `role_permissions` — role_id, permission_id
- `user_roles` — user_id, role_id

---

## Phase 3: Chat Module

**Goal:** 1-on-1 and group chat with REST + WebSocket.

### Steps
1. **Chat entities** — `Conversation`, `ConversationParticipant`, `Message`
2. **Conversation service** — Create (idempotent for 1-on-1), list, get details, delete
3. **Message service** — Send, fetch history (paginated), mark read
4. **REST endpoints** — CRUD conversations, message history
5. **WebSocket config** — `/ws` endpoint, STOMP broker
6. **STOMP handlers** — Real-time message delivery, typing indicators, read receipts
7. **JWT on WS connect** — Channel interceptor for STOMP CONNECT
8. **Group chat** — Multi-participant conversations
9. **Test** — REST + WebSocket messaging flow

### Database Tables (V3)
- `conversations` — id, type (ONE_ON_ONE, GROUP), name (for groups), created_at, updated_at
- `conversation_participants` — id, conversation_id, user_id, role (OWNER, ADMIN, MEMBER), joined_at, last_read_at
- `messages` — id, conversation_id, sender_id, content, created_at, edited_at

---

## Phase 4: TBD

---

## REST Endpoints

### Auth (no auth required)
| Method | Path | Status | Description |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | 201 | Create account, return JWT |
| `POST` | `/api/v1/auth/login` | 200 | Authenticate, return JWT |

### Users (auth required)
| Method | Path | Status | Description |
|---|---|---|---|
| `GET` | `/api/v1/users/me` | 200 | Current user profile |
| `PUT` | `/api/v1/users/me` | 200 | Update profile |
| `GET` | `/api/v1/users/{id}` | 200 / 404 | Get user by ID |
| `GET` | `/api/v1/users/search?q=` | 200 | Search users (paginated) |

### Conversations (auth required)
| Method | Path | Status | Description |
|---|---|---|---|
| `GET` | `/api/v1/conversations` | 200 | List user's conversations (paginated, last message + unread count) |
| `POST` | `/api/v1/conversations` | 201 | Create conversation (idempotent for 1-on-1) |
| `GET` | `/api/v1/conversations/{id}` | 200 / 404 | Details + participants |
| `GET` | `/api/v1/conversations/{id}/messages` | 200 | Message history (paginated) |
| `DELETE` | `/api/v1/conversations/{id}` | 204 | Delete conversation |

---

## WebSocket STOMP Endpoints

| Direction | Destination | Payload | Purpose |
|---|---|---|---|
| Client → | `CONNECT` | — | JWT auth via `Authorization` header |
| Client → | `/app/chat.send` | `{conversationId, content}` | Persist + broadcast message |
| Client → | `/app/chat.typing` | `{conversationId, userId}` | Broadcast typing indicator |
| Client → | `/app/chat.read` | `{conversationId, userId}` | Mark read, broadcast receipt |
| ← Server | `/topic/conversations/{id}` | `MessageResponse` | New message to participants |
| ← Server | `/topic/conversations/{id}/typing` | `{userId, displayName}` | Typing indicator |
| ← Server | `/topic/conversations/{id}/read` | `{userId, readAt}` | Read receipt |

WebSocket endpoint: `/ws`

---

## Error Response Format

```json
{
  "status": 400,
  "error": "Bad Request",
  "message": "Validation failed for argument",
  "path": "/api/v1/conversations",
  "timestamp": "2026-06-20T12:00:00Z",
  "errors": [
    { "field": "participantId", "message": "must not be null" }
  ]
}
```
