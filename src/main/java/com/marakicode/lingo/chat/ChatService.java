package com.marakicode.lingo.chat;

import com.marakicode.lingo.auth.AuthService;
import com.marakicode.lingo.chat.dto.MessageRequest;
import com.marakicode.lingo.chat.dto.MessageResponse;
import com.marakicode.lingo.chat.dto.ParticipantResponse;
import com.marakicode.lingo.chat.exception.ConversationNotFoundException;
import com.marakicode.lingo.common.dto.PagedResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.data.domain.PageRequest;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

@Service
@RequiredArgsConstructor
public class ChatService {

    private final MessageRepository messageRepository;
    private final ConversationRepository conversationRepository;
    private final ConversationParticipantRepository participantRepository;
    private final AuthService authService;
    private final SimpMessagingTemplate messagingTemplate;

    @Transactional
    public MessageResponse sendMessage(Long conversationId, MessageRequest request) {
        var currentUser = authService.getCurrentUser();

        var conversation = conversationRepository.findById(conversationId)
                .orElseThrow(() -> new ConversationNotFoundException(conversationId));

        if (!conversationRepository.isParticipant(conversationId, currentUser.getId())) {
            throw new AccessDeniedException("User is not a participant of this conversation");
        }

        var message = Message.builder()
                .conversation(conversation)
                .sender(currentUser)
                .content(request.getContent())
                .messageType(request.getMessageType() != null ? request.getMessageType() : MessageType.TEXT)
                .build();

        message = messageRepository.save(message);

        var response = toMessageResponse(message);

        // Broadcast via WebSocket to all conversation participants
        var destination = "/topic/conversations/" + conversationId;
        messagingTemplate.convertAndSend(destination, response);

        return response;
    }

    @Transactional(readOnly = true)
    public PagedResponse<MessageResponse> getMessages(Long conversationId, int page, int size) {
        var currentUser = authService.getCurrentUser();

        if (!conversationRepository.isParticipant(conversationId, currentUser.getId())) {
            throw new AccessDeniedException("User is not a participant of this conversation");
        }

        var pageable = PageRequest.of(page, size);
        var messages = messageRepository.findByConversationIdOrderByCreatedAtDesc(conversationId, pageable);

        var messageResponses = messages.stream()
                .map(this::toMessageResponse)
                .toList();

        return new PagedResponse<>(
                messageResponses,
                messages.getNumber(),
                messages.getSize(),
                messages.getTotalElements(),
                messages.getTotalPages(),
                messages.isLast()
        );
    }

    @Transactional
    public void markAsRead(Long conversationId) {
        var currentUser = authService.getCurrentUser();

        var participant = participantRepository.findByConversationIdAndUserId(conversationId, currentUser.getId())
                .orElseThrow(() -> new AccessDeniedException("User is not a participant of this conversation"));

        participant.setLastReadAt(Instant.now());
        participantRepository.save(participant);
    }

    @Transactional(readOnly = true)
    public long getUnreadCount(Long conversationId, Long userId) {
        var participant = participantRepository.findByConversationIdAndUserId(conversationId, userId);
        if (participant.isEmpty()) {
            return 0;
        }

        var lastReadAt = participant.get().getLastReadAt();
        return messageRepository.countMessagesAfter(conversationId, lastReadAt);
    }

    @Transactional(readOnly = true)
    public MessageResponse getLastMessage(Long conversationId) {
        var pageable = PageRequest.of(0, 1);
        var messages = messageRepository.findLatestByConversationId(conversationId, pageable);
        return messages.isEmpty() ? null : toMessageResponse(messages.getFirst());
    }

    private MessageResponse toMessageResponse(Message message) {
        var sender = message.getSender();
        var profile = sender.getProfile();

        var senderResponse = ParticipantResponse.builder()
                .id(sender.getId())
                .username(sender.getUsername())
                .firstName(profile != null ? profile.getFirstName() : null)
                .lastName(profile != null ? profile.getLastName() : null)
                .avatarUrl(profile != null ? profile.getAvatarUrl() : null)
                .build();

        return MessageResponse.builder()
                .id(message.getId())
                .conversationId(message.getConversation().getId())
                .sender(senderResponse)
                .content(message.getContent())
                .messageType(message.getMessageType().name())
                .createdAt(message.getCreatedAt())
                .build();
    }
}
