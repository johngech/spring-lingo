# Agent Memory — Lingo

## Project
HelloTalk-style chat API — 1-on-1 text chat with user profiles, language preferences, and real-time streaming via STOMP over WebSocket.

## Tech Stack
- **Framework**: Spring Boot 4.1.0
- **Language**: Java 25 (toolchain in build.gradle.kts)
- **Build**: Gradle 9.6.0 (single module)
- **Database**: PostgreSQL (runtime dependency only, no embedded DB)
- **Migrations**: Flyway 12.9.0 (configured entirely in build.gradle.kts)
- **ORM**: Spring Data JPA + Hibernate
- **Validation**: Jakarta Bean Validation (`@Valid` on DTOs)
- **Boilerplate**: Lombok (`@Data`, `@Builder`, `@AllArgsConstructor`, etc.)
- **Auth**: Stateless JWT (jjwt 0.12.x) with Spring Security (`AuthenticationManager`)
- **Real-time**: STOMP over WebSocket (native, no SockJS)
- **API style**: RESTful, versioned under `/api/v1`

## Package
`com.marakicode.lingo` — group `com.marakicode`, artifact `lingo`

## Current State
- **Phase 1 (complete)**: Project config, Flyway migration, normalized DB schema, JWT auth (access + refresh tokens via httpOnly cookie), auth endpoints (register/login/me/refresh), all 10 AuthFlowTest tests passing
- **Phase 2 (complete)**: User management implemented (GET/PATCH /users/me, GET /users/{id}, GET /users/search, DELETE /users/{id}), role hierarchy ADMIN > AGENT > USER, RBAC via JWT claims + @PreAuthorize, all 4 UserFlowTest tests passing
- **Phase 3**: Not started — chat module (1-on-1 + group, WebSocket)

## Implemented Files
### Auth
- `auth/Jwt.java` — domain object wrapping `SecretKey` + `Claims`, with `isExpired()`, `getUserId()`, `toString()` (re-signs)
- `auth/JwtConfig.java` — `@ConfigurationProperties(prefix = "spring.jwt")`, fields `secretKey`, `accessTokenExpiration`, `refreshTokenExpiration` (seconds); caches `SecretKey` internally
- `auth/JwtService.java` — generate access/refresh tokens, `parseToken()` (returns null on expiry), `getUserIdFromToken()`
- `auth/JwtAuthenticationFilter.java` — `OncePerRequestFilter`, extracts Bearer token via `substring(7)`, sets `AuthUser` as principal
- `auth/AuthUser.java` — `record AuthUser(Long userId)`
- `auth/SecurityConfig.java` — stateless JWT, `AuthenticationManager` bean, permits register/login/refresh, requires auth for everything else
- `auth/UserDetailsServiceImpl.java` — `@Service`, `UserDetailsService` for `AuthenticationManager`
- `auth/AuthService.java` — register (creates User + Profile with cascade persist, catches `DataIntegrityViolationException` for race conditions), login (via `AuthenticationManager`), me, refresh (cookie-based); `getCurrentUser()` throws `UserNotFoundException`
- `auth/AuthController.java` — `POST /register`, `POST /login`, `GET /me`, `POST /refresh`
- `auth/dto/RegisterRequest.java` — `@NotBlank` username, email, password, firstName, lastName
- `auth/dto/LoginRequest.java` — `@NotBlank` usernameOrEmail, password
- `auth/dto/JwtResponse.java` — `record JwtResponse(String accessToken)`

### User
- `user/Role.java` — JPA entity (`roles` table), fields `id`, `name`; `@JsonIgnoreProperties({"hibernateLazyInitializer"})`
- `user/RoleRepository.java` — `findByName(String)`
- `user/User.java` — core auth entity (`users` table): id, username, email, passwordHash, `@ManyToOne Role`, `@OneToOne Profile`, timestamps
- `user/UserRepository.java` — `findByUsername`, `findByEmail`, `findByUsernameOrEmail` (with `@Query`), existence checks; `findById` and `findAll` override with `@EntityGraph("User.withProfileAndRole")`
- `user/Profile.java` — entity (`profiles` table): id, `@OneToOne User`, firstName, lastName, bio, avatarUrl, nativeLanguage, learningLanguage
- `user/ProfileRepository.java` — `findByUserId`, search by firstName/lastName with `@EntityGraph({"user", "user.role", "user.profile"})`
- `user/UserService.java` — service layer: getCurrentUserProfile, updateUserProfile (partial/PATCH via dirty checking), getUserById, listAllUsers, searchUsers
- `user/UserController.java` — REST controller: GET/PATCH /users/me, GET /users/{id}, DELETE /users/{id}, GET /users/search
- `user/mapper/UserMapper.java` — MapStruct mapper (User → UserProfile)
- `user/dto/UserProfile.java` — response DTO: id, username, firstName, lastName, role, bio, avatarUrl, languages, createdAt
- `user/dto/UpdateProfileRequest.java` — nullable DTO for partial updates (PATCH)

### Common
- `common/dto/ApiResponse.java` — `{success, message, data, timestamp}`
- `common/dto/PagedResponse.java` — `{content, page, size, totalElements, totalPages, last}`
- `common/dto/ErrorResponse.java` — `{status, error, message, path, timestamp, errors[]}`
- `common/JpaAuditingConfig.java` — `@EnableJpaAuditing`
- `common/RoleSeeder.java` — (deleted — redundant with Flyway V1 and test `@Sql`)
- `common/exception/ResourceNotFoundException.java` — 404
- `common/exception/UserNotFoundException.java` — 404, extends `ResourceNotFoundException`
- `common/exception/InvalidOrExpiredTokenException.java` — 401
- `common/exception/BadRequestException.java` — 400
- `common/exception/GlobalExceptionHandler.java` — handles all exceptions including `InvalidOrExpiredTokenException` (401), `UserNotFoundException` (404); logs unhandled exceptions via `@Slf4j`

### Tests
- `auth/AuthFlowTest.java` — 10 ordered integration tests (register/login/me/refresh), uses `RestClient` + H2 + `@Sql(seed-roles.sql)`
- `user/UserFlowTest.java` — 4 ordered integration tests (register/get/update/search), uses `RestClient` + H2 + `@Sql(seed-roles.sql)`

## Conventions
- Constructor injection (never `@Autowired` on fields) — `@AllArgsConstructor` preferred over `@RequiredArgsConstructor`
- DTOs in separate `dto/` package per domain module
- Uniform error response: `{status, error, message, path, timestamp, errors[]}`
- API responses wrapped in `ApiResponse<T>`: `{success, message, data, timestamp}`
- Paginated endpoints return `PagedResponse<T>`: `{content, page, size, totalElements, totalPages, last}`
- REST endpoints at `/api/v1/...`
- WebSocket endpoint at `/ws`
- STOMP broker prefix `/topic`, application prefix `/app`
- Lombok on entities: `@Data`, `@Builder`, `@NoArgsConstructor`, `@AllArgsConstructor`
- Auditing: `@CreatedDate`, `@LastModifiedDate` with JPA auditing
- JPA `ddl-auto: validate` — schema managed entirely by Flyway
- Flyway migrations in `src/main/resources/db/migration/`
- Flyway tasks (clean/info/migrate/baseline/validate/repair) configured in `build.gradle.kts` with `dependsOn("classes")`
- Refresh token sent as httpOnly cookie with `Secure` + `SameSite=Strict` (`/api/v1/auth/refresh` path)
- No `config` package — security/JPA config lives in `auth` and `common` packages respectively

## Database Schema
### V1__init.sql (normalized)
- `roles` — id, name (`USER`/`ADMIN`/`AGENT` seeded)
- `users` — id, username, email, password_hash, role_id → FK roles, created_at, updated_at
- `profiles` — id, user_id → FK users (unique), first_name, last_name, bio, avatar_url, native_language, learning_language

## REST Endpoints
### Auth (no auth required)
| Method | Path | Status | Returns |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | 201 | `JwtResponse` + sets `refreshToken` cookie |
| `POST` | `/api/v1/auth/login` | 200 | `JwtResponse` + sets `refreshToken` cookie |
| `POST` | `/api/v1/auth/refresh` | 200 | `JwtResponse` (reads refreshToken cookie) |

### Auth (auth required)
| Method | Path | Status | Returns |
|---|---|---|---|
| `GET` | `/api/v1/auth/me` | 200 | `UserProfile` |

### Users (auth required — Phase 2)
| Method | Path | Status |
|---|---|---|
| `GET` | `/api/v1/users/me` | Done |
| `PATCH` | `/api/v1/users/me` | Done |
| `GET` | `/api/v1/users/{id}` | Done (Admin only) |
| `DELETE` | `/api/v1/users/{id}` | Done (Admin only) |
| `GET` | `/api/v1/users/search?q=` | Done (Admin/Agent) |

### Conversations (auth required — Phase 3)
All not yet implemented.

## Custom Agents
- `.opencode/agents/task-breakdown.md` — decomposes large tasks (read+grep allowed)
- `.opencode/agents/spring-boot-code-reviewer.md` — code review (read+grep allowed)

## Notes
- Flyway 12.9.0 uses deprecated `Project.getProperties()` — suppressed via `org.gradle.warning.mode=none` in `gradle.properties`
- `flywayClean` requires `cleanDisabled = false` in `flyway {}` block
- DB URL defaults to `jdbc:postgresql://localhost:5432/postgres` (override with `-PDB_URL=`)
- PostgreSQL must be running — `yohannes` / `MyP@ssword!123` on `localhost:5432`
- Tests use `@SpringBootTest` with JUnit Platform — verify with `gradle test`
- Entries in `application.yaml` are under `spring.jwt` prefix (e.g., `spring.jwt.secret-key`)
- `JwtService.parseToken` catches all `JwtException` (not only `ExpiredJwtException`) so any token parsing failure returns null and triggers `InvalidOrExpiredTokenException` (401)
- `SecurityConfig` explicitly configures `HttpStatusEntryPoint(UNAUTHORIZED)` to ensure Spring Security returns 401 (not 403) when no authentication is present
- Tests use H2 (PostgreSQL mode) with Flyway disabled and Hibernate DDL auto, roles seeded via `@Sql(seed-roles.sql)`
- `JwtConfig.getSecretKey()` caches the derived `SecretKey` to avoid re-computation per request
- `AuthService.register()` catches `DataIntegrityViolationException` to handle race-condition duplicate inserts gracefully (returns 400 instead of 500)
