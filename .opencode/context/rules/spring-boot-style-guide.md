# Spring Boot Style Guide for Lingo

## Project Conventions

### Architecture
- Package: `com.marakicode.lingo`
- Layered architecture: Controller → Service → Repository → Entity
- DTOs in separate `dto/` package per domain module

### Dependency Injection
- Constructor injection only (never `@Autowired` on fields)
- Use `@AllArgsConstructor` from Lombok for constructor injection
- Prefer `@RequiredArgsConstructor` for final fields

### Response Wrappers
- All REST responses wrapped in `ApiResponse<T>`: `{success, message, data, timestamp}`
- Paginated endpoints return `PagedResponse<T>`: `{content, page, size, totalElements, totalPages, last}`
- Error responses: `{status, error, message, path, timestamp, errors[]}`

### REST API
- Base path: `/api/v1/...`
- WebSocket endpoint: `/ws`
- STOMP broker prefix: `/topic`
- Application prefix: `/app`

### Database
- PostgreSQL (runtime)
- H2 (testing)
- Flyway migrations in `src/main/resources/db/migration/`
- JPA `ddl-auto: validate` — schema managed entirely by Flyway

### Testing
- `@SpringBootTest` with JUnit Platform
- H2 in PostgreSQL mode for tests
- Disable Flyway in tests (use Hibernate DDL auto)
- `@Sql(seed-roles.sql)` for test data setup
- `RestClient` for HTTP testing

### Security
- Stateless JWT (no HTTP sessions)
- Access token + Refresh token (httpOnly cookie)
- Role hierarchy: ADMIN > AGENT > USER
- RBAC via JWT claims + `@PreAuthorize`

### Code Style
- Lombok on entities: `@Data`, `@Builder`, `@NoArgsConstructor`, `@AllArgsConstructor`
- Auditing: `@CreatedDate`, `@LastModifiedDate` with JPA auditing
- Records for immutable DTOs
- `@Valid` on request DTOs

### Exception Handling
- `ResourceNotFoundException` — 404
- `UserNotFoundException` — 404 (extends ResourceNotFoundException)
- `InvalidOrExpiredTokenException` — 401
- `BadRequestException` — 400
- Global exception handler in `GlobalExceptionHandler`

### Common Patterns
```java
// Controller
@RestController
@RequestMapping("/api/v1/{module}")
@AllArgsConstructor
public class ModuleController {
    private final ModuleService moduleService;

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<ModuleResponse>> getById(@PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.of("Success", moduleService.getById(id)));
    }
}

// Service
@Service
@AllArgsConstructor
public class ModuleService {
    private final ModuleRepository moduleRepository;
    // Constructor injection via @AllArgsConstructor
}

// Entity
@Entity
@Table(name = "modules")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@EntityListeners(AuditingEntityListener.class)
public class Module {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @LastModifiedDate
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;
}

// DTO
@Data
public class CreateModuleRequest {
    @NotBlank
    private String name;
}

public record ModuleResponse(
    Long id,
    String name,
    LocalDateTime createdAt,
    LocalDateTime updatedAt
) {}
```

## Key Files Reference
- `auth/` — JWT, Spring Security, register/login/refresh
- `user/` — Profiles, roles, RBAC
- `common/` — ApiResponse, PagedResponse, ErrorResponse, exceptions
- `src/test/` — Integration tests with @SpringBootTest + H2
