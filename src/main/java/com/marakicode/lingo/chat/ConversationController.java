package com.marakicode.lingo.chat;

import com.marakicode.lingo.chat.dto.ConversationResponse;
import com.marakicode.lingo.chat.dto.CreateConversationRequest;
import com.marakicode.lingo.chat.dto.MessageRequest;
import com.marakicode.lingo.chat.dto.MessageResponse;
import com.marakicode.lingo.common.dto.ApiResponse;
import com.marakicode.lingo.common.dto.PagedResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;

@RestController
@RequestMapping("/api/v1/conversations")
@RequiredArgsConstructor
public class ConversationController {

    private final ConversationService conversationService;
    private final ChatService chatService;

    @PostMapping
    @PreAuthorize("hasAnyRole('USER', 'AGENT', 'ADMIN')")
    public ResponseEntity<ApiResponse<ConversationResponse>> createConversation(
            @Valid @RequestBody CreateConversationRequest request) {
        var conversation = conversationService.createConversation(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Conversation created", conversation));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER', 'AGENT', 'ADMIN')")
    public ResponseEntity<ApiResponse<PagedResponse<ConversationResponse>>> getConversations(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        var conversations = conversationService.getUserConversations(page, size);
        return ResponseEntity.ok(ApiResponse.success("Conversations retrieved", conversations));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER', 'AGENT', 'ADMIN')")
    public ResponseEntity<ApiResponse<ConversationResponse>> getConversation(@PathVariable Long id) {
        var conversation = conversationService.getConversation(id);
        return ResponseEntity.ok(ApiResponse.success("Conversation retrieved", conversation));
    }

    @GetMapping("/{id}/messages")
    @PreAuthorize("hasAnyRole('USER', 'AGENT', 'ADMIN')")
    public ResponseEntity<ApiResponse<PagedResponse<MessageResponse>>> getMessages(
            @PathVariable Long id,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        var messages = chatService.getMessages(id, page, size);
        return ResponseEntity.ok(ApiResponse.success("Messages retrieved", messages));
    }

    @PostMapping("/{id}/messages")
    @PreAuthorize("hasAnyRole('USER', 'AGENT', 'ADMIN')")
    public ResponseEntity<ApiResponse<MessageResponse>> sendMessage(
            @PathVariable Long id,
            @Valid @RequestBody MessageRequest request) {
        var message = chatService.sendMessage(id, request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Message sent", message));
    }

    @PostMapping("/{id}/read")
    @PreAuthorize("hasAnyRole('USER', 'AGENT', 'ADMIN')")
    public ResponseEntity<ApiResponse<Void>> markAsRead(@PathVariable Long id) {
        chatService.markAsRead(id);
        return ResponseEntity.ok(ApiResponse.<Void>builder()
                .success(true)
                .message("Marked as read")
                .timestamp(Instant.now())
                .build());
    }

    @PostMapping("/{conversationId}/participants/{userId}")
    @PreAuthorize("hasAnyRole('USER', 'AGENT', 'ADMIN')")
    public ResponseEntity<ApiResponse<ConversationResponse>> addParticipant(
            @PathVariable Long conversationId,
            @PathVariable Long userId) {
        var conversation = conversationService.addParticipant(conversationId, userId);
        return ResponseEntity.ok(ApiResponse.success("Participant added", conversation));
    }

    @DeleteMapping("/{conversationId}/participants/{userId}")
    @PreAuthorize("hasAnyRole('USER', 'AGENT', 'ADMIN')")
    public ResponseEntity<ApiResponse<ConversationResponse>> removeParticipant(
            @PathVariable Long conversationId,
            @PathVariable Long userId) {
        var conversation = conversationService.removeParticipant(conversationId, userId);
        return ResponseEntity.ok(ApiResponse.success("Participant removed", conversation));
    }
}
