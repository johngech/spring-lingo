package com.marakicode.lingo.chat;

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

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Sql(scripts = "/seed-roles.sql", executionPhase = Sql.ExecutionPhase.BEFORE_TEST_CLASS)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class ChatFlowTest {

    @LocalServerPort
    private int port;

    private RestClient restClient;

    private static String user1Token;
    private static String user2Token;
    private static String user3Token;

    private static Long user1Id;
    private static Long user2Id;
    private static Long user3Id;

    private static Long conversationId;
    private static Long groupConversationId;

    private static final String USER1 = "chatuser1";
    private static final String EMAIL1 = "chat1@example.com";
    private static final String USER2 = "chatuser2";
    private static final String EMAIL2 = "chat2@example.com";
    private static final String USER3 = "chatuser3";
    private static final String EMAIL3 = "chat3@example.com";
    private static final String PASSWORD = "P@ssw0rd789";

    @BeforeEach
    void setUp() {
        restClient = RestClient.create("http://localhost:" + port);
    }

    @SuppressWarnings("unchecked")
    private String registerUser(String username, String email) {
        var body = Map.of(
                "username", username,
                "email", email,
                "password", PASSWORD,
                "firstName", "Chat",
                "lastName", username
        );

        return restClient.post()
                .uri("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.CREATED);

                    var bodyMap = res.bodyTo(Map.class);
                    var data = (Map<String, Object>) bodyMap.get("data");
                    return (String) data.get("accessToken");
                });
    }

    @SuppressWarnings("unchecked")
    private Long getUserId(String token) {
        return restClient.get()
                .uri("/api/v1/auth/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .exchange((req, res) -> {
                    var bodyMap = res.bodyTo(Map.class);
                    var data = (Map<String, Object>) bodyMap.get("data");
                    return ((Integer) data.get("id")).longValue();
                });
    }

    @Test
    @Order(1)
    void registerUsers_shouldSucceed() {
        user1Token = registerUser(USER1, EMAIL1);
        user2Token = registerUser(USER2, EMAIL2);
        user3Token = registerUser(USER3, EMAIL3);

        assertThat(user1Token).isNotBlank();
        assertThat(user2Token).isNotBlank();
        assertThat(user3Token).isNotBlank();

        user1Id = getUserId(user1Token);
        user2Id = getUserId(user2Token);
        user3Id = getUserId(user3Token);
    }

    @Test
    @Order(2)
    void create1on1Conversation_shouldSucceed() {
        var body = Map.of(
                "participantIds", List.of(user2Id)
        );

        @SuppressWarnings("unchecked")
        var response = restClient.post()
                .uri("/api/v1/conversations")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + user1Token)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.CREATED);

                    var bodyMap = res.bodyTo(Map.class);
                    var data = (Map<String, Object>) bodyMap.get("data");
                    assertThat(data).isNotNull();

                    // Including the creator, so there are 2 participants
                    var participants = (List<Map<String, Object>>) data.get("participants");
                    assertThat(participants).hasSize(2);

                    var type = (String) data.get("type");
                    assertThat(type).isEqualTo("ONE_ON_ONE");

                    var id = (Integer) data.get("id");
                    conversationId = id.longValue();

                    return bodyMap;
                });
    }

    @Test
    @Order(3)
    void listConversations_shouldReturnCreatedConversation() {
        @SuppressWarnings("unchecked")
        var response = restClient.get()
                .uri("/api/v1/conversations")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + user1Token)
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.OK);

                    var bodyMap = res.bodyTo(Map.class);
                    var data = (Map<String, Object>) bodyMap.get("data");
                    assertThat(data).isNotNull();

                    var content = (List<Map<String, Object>>) data.get("content");
                    assertThat(content).isNotEmpty();

                    var firstConv = content.get(0);
                    assertThat(firstConv.get("id")).isEqualTo(conversationId.intValue());
                    assertThat(firstConv.get("type")).isEqualTo("ONE_ON_ONE");

                    return bodyMap;
                });
    }

    @Test
    @Order(4)
    void getConversation_shouldReturnDetails() {
        @SuppressWarnings("unchecked")
        var response = restClient.get()
                .uri("/api/v1/conversations/{id}", conversationId)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + user1Token)
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.OK);

                    var bodyMap = res.bodyTo(Map.class);
                    var data = (Map<String, Object>) bodyMap.get("data");
                    assertThat(data).isNotNull();
                    assertThat(data.get("id")).isEqualTo(conversationId.intValue());

                    var participants = (List<Map<String, Object>>) data.get("participants");
                    assertThat(participants).hasSize(2);

                    return bodyMap;
                });
    }

    @Test
    @Order(5)
    void sendMessageViaRest_shouldSucceed() {
        var body = Map.of(
                "content", "Hello from user1!",
                "messageType", "TEXT"
        );

        @SuppressWarnings("unchecked")
        var response = restClient.post()
                .uri("/api/v1/conversations/{id}/messages", conversationId)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + user1Token)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.CREATED);

                    var bodyMap = res.bodyTo(Map.class);
                    var data = (Map<String, Object>) bodyMap.get("data");
                    assertThat(data).isNotNull();
                    assertThat(data.get("content")).isEqualTo("Hello from user1!");
                    assertThat(data.get("messageType")).isEqualTo("TEXT");

                    return bodyMap;
                });
    }

    @Test
    @Order(6)
    void getMessages_shouldReturnPaginatedMessages() {
        @SuppressWarnings("unchecked")
        var response = restClient.get()
                .uri("/api/v1/conversations/{id}/messages", conversationId)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + user1Token)
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.OK);

                    var bodyMap = res.bodyTo(Map.class);
                    var data = (Map<String, Object>) bodyMap.get("data");
                    assertThat(data).isNotNull();

                    var content = (List<Map<String, Object>>) data.get("content");
                    assertThat(content).isNotEmpty();

                    var message = content.get(0);
                    assertThat(message.get("content")).isEqualTo("Hello from user1!");
                    assertThat(message.get("conversationId")).isEqualTo(conversationId.intValue());

                    return bodyMap;
                });
    }

    @Test
    @Order(7)
    void sendMessageAsOtherUser_shouldSucceed() {
        var body = Map.of(
                "content", "Hello back from user2!"
        );

        @SuppressWarnings("unchecked")
        var response = restClient.post()
                .uri("/api/v1/conversations/{id}/messages", conversationId)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + user2Token)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.CREATED);

                    var bodyMap = res.bodyTo(Map.class);
                    var data = (Map<String, Object>) bodyMap.get("data");
                    assertThat(data).isNotNull();
                    assertThat(data.get("content")).isEqualTo("Hello back from user2!");

                    return bodyMap;
                });
    }

    @Test
    @Order(8)
    void createGroupConversation_shouldSucceed() {
        var body = Map.of(
                "participantIds", List.of(user2Id, user3Id),
                "name", "Test Group Chat"
        );

        @SuppressWarnings("unchecked")
        var response = restClient.post()
                .uri("/api/v1/conversations")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + user1Token)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.CREATED);

                    var bodyMap = res.bodyTo(Map.class);
                    var data = (Map<String, Object>) bodyMap.get("data");
                    assertThat(data).isNotNull();
                    assertThat(data.get("type")).isEqualTo("GROUP");
                    assertThat(data.get("name")).isEqualTo("Test Group Chat");

                    var participants = (List<Map<String, Object>>) data.get("participants");
                    assertThat(participants).hasSize(3);

                    var id = (Integer) data.get("id");
                    groupConversationId = id.longValue();

                    return bodyMap;
                });
    }

    @Test
    @Order(9)
    void unauthenticatedRequest_shouldReturn401() {
        restClient.get()
                .uri("/api/v1/conversations")
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
                    return res.bodyTo(Map.class);
                });
    }

    @Test
    @Order(10)
    void nonParticipantAccess_shouldReturnForbidden() {
        // user3 should not be in the 1-on-1 conversation
        restClient.get()
                .uri("/api/v1/conversations/{id}", conversationId)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + user3Token)
                .exchange((req, res) -> {
                    assertThat(res.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
                    return res.bodyTo(Map.class);
                });
    }
}
