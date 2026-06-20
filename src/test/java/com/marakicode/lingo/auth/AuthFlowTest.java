package com.marakicode.lingo.auth;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.web.client.RestClient;

import java.util.Map;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Sql(scripts = "/seed-roles.sql", executionPhase = Sql.ExecutionPhase.BEFORE_TEST_CLASS)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class AuthFlowTest {

    @LocalServerPort
    private int port;

    private RestClient restClient;

    private static String accessToken;
    private static String refreshToken;

    private static final String USERNAME = "testuser";
    private static final String EMAIL = "test@example.com";
    private static final String PASSWORD = "P@ssw0rd123";
    private static final String FIRST_NAME = "Test";
    private static final String LAST_NAME = "User";

    private static final Pattern REFRESH_COOKIE_PATTERN = Pattern.compile("refreshToken=([^;]+)");

    @BeforeEach
    void setUp() {
        restClient = RestClient.create("http://localhost:" + port);
    }

    @Test
    @Order(1)
    void register_shouldSucceed() {
        var body = Map.of(
                "username", USERNAME,
                "email", EMAIL,
                "password", PASSWORD,
                "firstName", FIRST_NAME,
                "lastName", LAST_NAME
        );

        var response = restClient.post()
                .uri("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.CREATED);

                    @SuppressWarnings("unchecked")
                    var responseMap = res.bodyTo(Map.class);

                    var token = extractAccessToken(responseMap);
                    assertThat(token).isNotBlank();
                    accessToken = token;

                    var setCookie = res.getHeaders().getFirst(HttpHeaders.SET_COOKIE);
                    assertThat(setCookie).isNotNull();
                    var matcher = REFRESH_COOKIE_PATTERN.matcher(setCookie);
                    assertThat(matcher.find()).isTrue();
                    refreshToken = matcher.group(1);

                    return responseMap;
                });
    }

    @Test
    @Order(2)
    void register_shouldRejectDuplicateUsername() {
        var body = Map.of(
                "username", USERNAME,
                "email", "other@example.com",
                "password", PASSWORD,
                "firstName", FIRST_NAME,
                "lastName", LAST_NAME
        );

        var response = restClient.post()
                .uri("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
                    return res.bodyTo(Map.class);
                });
    }

    @Test
    @Order(3)
    void register_shouldRejectDuplicateEmail() {
        var body = Map.of(
                "username", "otheruser",
                "email", EMAIL,
                "password", PASSWORD,
                "firstName", FIRST_NAME,
                "lastName", LAST_NAME
        );

        var response = restClient.post()
                .uri("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
                    return res.bodyTo(Map.class);
                });
    }

    @Test
    @Order(4)
    void register_shouldRejectInvalidInput() {
        var body = Map.of(
                "username", "",
                "email", "not-an-email",
                "password", "12",
                "firstName", "",
                "lastName", ""
        );

        var response = restClient.post()
                .uri("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

                    @SuppressWarnings("unchecked")
                    var bodyMap = res.bodyTo(Map.class);
                    assertThat(bodyMap.get("errors")).isNotNull();

                    return bodyMap;
                });
    }

    @Test
    @Order(5)
    void login_shouldSucceed() {
        var body = Map.of(
                "usernameOrEmail", EMAIL,
                "password", PASSWORD
        );

        var response = restClient.post()
                .uri("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.OK);

                    @SuppressWarnings("unchecked")
                    var bodyMap = res.bodyTo(Map.class);
                    assertThat(extractAccessToken(bodyMap)).isNotBlank();

                    return bodyMap;
                });
    }

    @Test
    @Order(6)
    void login_shouldRejectWrongPassword() {
        var body = Map.of(
                "usernameOrEmail", EMAIL,
                "password", "wrongpassword"
        );

        var response = restClient.post()
                .uri("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
                    return res.bodyTo(Map.class);
                });
    }

    @Test
    @Order(7)
    void me_shouldReturnProfileWhenAuthenticated() {
        var response = restClient.get()
                .uri("/api/v1/auth/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.OK);

                    @SuppressWarnings("unchecked")
                    var bodyMap = res.bodyTo(Map.class);
                    var data = (Map<String, Object>) bodyMap.get("data");
                    assertThat(data).isNotNull();
                    assertThat(data.get("username")).isEqualTo(USERNAME);
                    assertThat(data.get("firstName")).isEqualTo(FIRST_NAME);
                    assertThat(data.get("lastName")).isEqualTo(LAST_NAME);

                    return bodyMap;
                });
    }

    @Test
    @Order(8)
    void me_shouldReturn401WhenUnauthenticated() {
        restClient.get()
                .uri("/api/v1/auth/me")
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
                    return res.bodyTo(Map.class);
                });
    }

    @Test
    @Order(9)
    void refresh_shouldReturnNewToken() {
        var response = restClient.post()
                .uri("/api/v1/auth/refresh")
                .header(HttpHeaders.COOKIE, "refreshToken=" + refreshToken)
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.OK);

                    @SuppressWarnings("unchecked")
                    var bodyMap = res.bodyTo(Map.class);
                    assertThat(extractAccessToken(bodyMap)).isNotBlank();

                    return bodyMap;
                });
    }

    @Test
    @Order(10)
    void refresh_shouldRejectInvalidToken() {
        restClient.post()
                .uri("/api/v1/auth/refresh")
                .header(HttpHeaders.COOKIE, "refreshToken=invalid-token-value")
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
                    return res.bodyTo(Map.class);
                });
    }

    @SuppressWarnings("unchecked")
    private String extractAccessToken(Map<String, Object> body) {
        if (body.containsKey("data")) {
            var data = (Map<String, Object>) body.get("data");
            if (data.containsKey("accessToken")) {
                return (String) data.get("accessToken");
            }
        }
        return null;
    }
}
