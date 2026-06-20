# Agent Memory — Lingo

## Project
HelloTalk-style chat API — 1-on-1 text chat with user profiles, language preferences, and real-time streaming via STOMP over WebSocket.

## Tech Stack
- **Framework**: Spring Boot 4.1.0
- **Language**: Java 25 (toolchain in build.gradle.kts)
- **Build**: Gradle 9.5.1 (single module)
- **Database**: PostgreSQL (runtime dependency only, no embedded DB)
- **Migrations**: Flyway
- **ORM**: Spring Data JPA + Hibernate
- **Validation**: Jakarta Bean Validation (`@Valid` on DTOs)
- **Boilerplate**: Lombok (`@Data`, `@Builder`, `@Slf4j`, `@RequiredArgsConstructor` etc.)
- **Auth**: Stateless JWT (jjwt 0.12.x) with Spring Security
- **Real-time**: STOMP over WebSocket (native, no SockJS)
- **API style**: RESTful, versioned under `/api/v1`

## Package
`com.marakicode.lingo` — group `com.marakicode`, artifact `lingo`

## Current State
- Scaffold only: `LingoApplication.java` (entrypoint), `LingoApplicationTests.java` (`@SpringBootTest` contextLoads)
- No custom business logic written yet
- Build plan at `project-plan.md`
- 1 commit: initial project + `.gitignore` update

## Conventions
- Constructor injection (never `@Autowired` on fields)
- DTOs in separate `dto/` package per domain module
- Uniform error response: `{status, error, message, path, timestamp, errors[]}`
- API responses wrapped in `ApiResponse<T>`: `{success, message, data, timestamp}`
- Paginated endpoints return `PagedResponse<T>`: `{content, page, size, totalElements, totalPages, last}`
- REST endpoints at `/api/v1/...`
- WebSocket endpoint at `/ws`
- STOMP broker prefix `/topic`, application prefix `/app`
- Lombok on entities: `@Data`, `@Builder`, `@NoArgsConstructor`, `@AllArgsConstructor`
- Auditing: `@CreatedDate`, `@LastModifiedDate` with JPA auditing where applicable
- JPA `ddl-auto: validate` — schema managed entirely by Flyway
- Flyway migrations in `src/main/resources/db/migration/`

## Dependencies to Add (not yet in build.gradle.kts)
- `spring-boot-starter-websocket`
- `spring-boot-starter-security`
- `spring-boot-starter-data-jpa`
- `spring-boot-starter-validation`
- `io.jsonwebtoken:jjwt-api:0.12.6`, `jjwt-impl:0.12.6`, `jjwt-jackson:0.12.6`
- `org.flywaydb:flyway-core` + `flyway-database-postgresql`
- `org.projectlombok:lombok` (annotation processor)

## Configuration Needed
- `application.yaml`: datasource (Postgres), JPA (ddl-auto: validate), Flyway, JWT (secret + expiry), server port
- `application-dev.yaml` or env vars for local Postgres connection

## Database Schema (planned in V1__init.sql)
Tables: `users`, `conversations`, `conversation_participants`, `messages`
See `project-plan.md` for full DDL.

## REST Endpoints (planned)
See `project-plan.md` §REST Endpoints — auth (register/login), users (me/search/{id}), conversations (CRUD + messages).

## WebSocket Endpoints (planned)
- `/app/chat.send` — send message
- `/app/chat.typing` — typing indicator
- `/app/chat.read` — read receipt
- `/topic/conversations/{id}` — message broadcast
- `/topic/conversations/{id}/typing` — typing broadcast
- `/topic/conversations/{id}/read` — read receipt broadcast
- JWT auth on STOMP CONNECT via channel interceptor

## Custom Agents
- `.opencode/agents/task-breakdown.md` — decomposes large tasks (read+grep allowed)
- `.opencode/agents/spring-boot-code-reviewer.md` — code review (read+grep allowed)

## Notes
- Lombok + Java 25 compatibility: may need a recent Lombok version
- Spring Boot 4.1.0 and Java 25 are cutting-edge — dependency resolution may need care
- Tests use `@SpringBootTest` with JUnit Platform — verify with `gradlew test`
- Postgres must be running for app to start (no H2/embedded fallback)
