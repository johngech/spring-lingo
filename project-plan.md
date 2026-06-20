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
| Auth | JWT (jjwt 0.12.x) |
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
| `PUT` | `/api/v1/users/me` | 200 | Update display name, languages, bio, avatar |
| `GET` | `/api/v1/users/{id}` | 200 / 404 | Get user by ID |
| `GET` | `/api/v1/users/search?q=` | 200 | Search users by display_name/username (paginated) |

### Conversations (auth required)

| Method | Path | Status | Description |
|---|---|---|---|
| `GET` | `/api/v1/conversations` | 200 | List user's conversations (paginated, with last message + unread count) |
| `POST` | `/api/v1/conversations` | 201 | Create 1-on-1 conversation (idempotent — returns existing if any) |
| `GET` | `/api/v1/conversations/{id}` | 200 / 404 | Conversation details + participants |
| `GET` | `/api/v1/conversations/{id}/messages` | 200 | Message history (paginated, newest first) |
| `DELETE` | `/api/v1/conversations/{id}` | 204 | Soft-delete conversation |

---

## WebSocket STOMP Endpoints

| Direction | Destination | Payload | Purpose |
|---|---|---|---|
| Client → | `CONNECT` | — | JWT auth via `Authorization` header in `STOMP CONNECT` frame |
| Client → | `/app/chat.send` | `{conversationId, content}` | Persist + broadcast message |
| Client → | `/app/chat.typing` | `{conversationId, userId}` | Broadcast typing indicator |
| Client → | `/app/chat.read` | `{conversationId, userId}` | Mark messages as read, broadcast receipt |
| ← Server | `/topic/conversations/{id}` | `MessageResponse` | New message delivered to participants |
| ← Server | `/topic/conversations/{id}/typing` | `{userId, displayName}` | Typing indicator to participants |
| ← Server | `/topic/conversations/{id}/read` | `{userId, readAt}` | Read receipt to participants |

WebSocket endpoint: `/ws`

---

## Flyway Migration (`V1__init.sql`)

```sql
CREATE TABLE users (
    id BIGSERIAL PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    display_name VARCHAR(100) NOT NULL,
    native_language VARCHAR(50),
    learning_language VARCHAR(50),
    bio TEXT,
    avatar_url VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE conversations (
    id BIGSERIAL PRIMARY KEY,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE conversation_participants (
    id BIGSERIAL PRIMARY KEY,
    conversation_id BIGINT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    joined_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    last_read_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    UNIQUE (conversation_id, user_id)
);

CREATE TABLE messages (
    id BIGSERIAL PRIMARY KEY,
    conversation_id BIGINT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    edited_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT fk_conversation FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
    CONSTRAINT fk_sender FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_messages_conversation_created ON messages(conversation_id, created_at DESC);
CREATE INDEX idx_conversation_participants_user ON conversation_participants(user_id);
```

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

---

## Implementation Order

| Step | What | Details |
|---|---|---|
| 1 | **Dependencies** | Update `build.gradle.kts` with Lombok (annotation processor), websocket, security, data-jpa, validation, jjwt, flyway |
| 2 | **Config** | `application.yaml` with datasource, JPA (ddl-auto: validate), Flyway, JWT, server port |
| 3 | **Flyway** | Create `V1__init.sql` |
| 4 | **JWT Auth** | `JwtTokenProvider`, `JwtAuthenticationFilter`, `SecurityConfig` |
| 5 | **User domain** | `User` entity, `UserRepository`, `UserService`, `UserController` |
| 6 | **Auth controller** | `AuthController` + `AuthService` (register, login) |
| 7 | **Chat domain** | `Conversation`, `ConversationParticipant`, `Message` entities, repositories |
| 8 | **Chat service + REST** | `ConversationService` + `ChatController` |
| 9 | **WebSocket** | `WebSocketConfig`, `ChatWebSocketController`, JWT interceptor |
| 10 | **Error handling** | `GlobalExceptionHandler`, `ErrorResponse`, `ApiResponse` |
| 11 | **Verify** | Build + run; test auth, REST, STOMP |
