package com.marakicode.lingo.user;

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

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Sql(scripts = "/seed-roles.sql", executionPhase = Sql.ExecutionPhase.BEFORE_TEST_CLASS)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class UserFlowTest {

    @LocalServerPort
    private int port;

    private RestClient restClient;

    private static String accessToken;

    private static final String USERNAME = "usertest";
    private static final String EMAIL = "user@example.com";
    private static final String PASSWORD = "P@ssw0rd456";
    private static final String FIRST_NAME = "User";
    private static final String LAST_NAME = "Test";

    @BeforeEach
    void setUp() {
        restClient = RestClient.create("http://localhost:" + port);
    }

    @Test
    @Order(1)
    void registerAndGetCurrentUser_shouldReturnProfileWhenAuthenticated() {
        var registerBody = Map.of(
                "username", USERNAME,
                "email", EMAIL,
                "password", PASSWORD,
                "firstName", FIRST_NAME,
                "lastName", LAST_NAME
        );

        var registerResponse = restClient.post()
                .uri("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .body(registerBody)
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.CREATED);
                    return res.bodyTo(Map.class);
                });

        accessToken = extractAccessToken(registerResponse);
        assertThat(accessToken).isNotBlank();

        var getProfileResponse = restClient.get()
                .uri("/api/v1/users/me")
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
    @Order(2)
    void updateCurrentUser_shouldUpdateProfile() {
        var updateBody = Map.of(
                "firstName", "UpdatedFirstName",
                "lastName", "UpdatedLastName",
                "bio", "Updated bio"
        );

        var updateResponse = restClient.patch()
                .uri("/api/v1/users/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                .contentType(MediaType.APPLICATION_JSON)
                .body(updateBody)
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.OK);

                    @SuppressWarnings("unchecked")
                    var bodyMap = res.bodyTo(Map.class);
                    var data = (Map<String, Object>) bodyMap.get("data");
                    assertThat(data).isNotNull();
                    assertThat(data.get("firstName")).isEqualTo("UpdatedFirstName");
                    assertThat(data.get("lastName")).isEqualTo("UpdatedLastName");
                    assertThat(data.get("bio")).isEqualTo("Updated bio");

                    return bodyMap;
                });
    }

    @Test
    @Order(3)
    void updateCurrentUser_shouldRejectUnauthenticatedRequest() {
        restClient.patch()
                .uri("/api/v1/users/me")
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
                    return res.bodyTo(Map.class);
                });
    }

    @Test
    @Order(4)
    void searchUsers_shouldReturn403ForUserRole() {
        var searchResponse = restClient.get()
                .uri("/api/v1/users/search?q=" + FIRST_NAME)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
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