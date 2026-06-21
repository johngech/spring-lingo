package com.marakicode.lingo.chat;

import com.marakicode.lingo.auth.AuthService;
import com.marakicode.lingo.chat.dto.ConversationResponse;
import com.marakicode.lingo.chat.dto.CreateConversationRequest;
import com.marakicode.lingo.chat.dto.MessageResponse;
import com.marakicode.lingo.chat.dto.ParticipantResponse;
import com.marakicode.lingo.chat.exception.ConversationNotFoundException;
import com.marakicode.lingo.common.dto.PagedResponse;
import com.marakicode.lingo.common.exception.BadRequestException;
import com.marakicode.lingo.user.User;
import com.marakicode.lingo.user.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class ConversationService {

    private final ConversationRepository conversationRepository;
    private final ConversationParticipantRepository participantRepository;
    private final UserRepository userRepository;
    private final AuthService authService;
    private final ChatService chatService;

    @Transactional
    public ConversationResponse createConversation(CreateConversationRequest request) {
        var currentUser = authService.getCurrentUser();

        // Include the current user in the participant list if not already there
        var participantIds = new ArrayList<>(request.getParticipantIds());
        if (participantIds.stream().noneMatch(id -> id.equals(currentUser.getId()))) {
            participantIds.add(currentUser.getId());
        }

        // Deduplicate
        participantIds = participantIds.stream()
                .distinct()
                .collect(Collectors.toCollection(ArrayList::new));

        if (participantIds.size() < 2) {
            throw new BadRequestException("A conversation requires at least 2 participants");
        }

        // Determine type
        var type = participantIds.size() == 2 ? ConversationType.ONE_ON_ONE : ConversationType.GROUP;

        // For group chats, name is required
        if (type == ConversationType.GROUP && (request.getName() == null || request.getName().isBlank())) {
            throw new BadRequestException("Group conversation requires a name");
        }

        // Validate all users exist
        var users = userRepository.findAllById(participantIds);
        if (users.size() != participantIds.size()) {
            throw new BadRequestException("One or more participants not found");
        }

        // Build conversation
        var conversation = Conversation.builder()
                .type(type)
                .name(type == ConversationType.ONE_ON_ONE ? null : request.getName())
                .createdBy(currentUser)
                .build();

        // Build participant entries
        var participants = new ArrayList<ConversationParticipant>();
        for (var user : users) {
            var participant = ConversationParticipant.builder()
                    .conversation(conversation)
                    .user(user)
                    .build();
            participants.add(participant);
        }
        conversation.setParticipants(participants);

        conversation = conversationRepository.save(conversation);

        return toConversationResponse(conversation);
    }

    @Transactional(readOnly = true)
    public ConversationResponse getConversation(Long id) {
        var currentUser = authService.getCurrentUser();
        var conversation = conversationRepository.findById(id)
                .orElseThrow(() -> new ConversationNotFoundException(id));

        if (!conversationRepository.isParticipant(id, currentUser.getId())) {
            throw new AccessDeniedException("User is not a participant of this conversation");
        }

        return toConversationResponse(conversation);
    }

    @Transactional(readOnly = true)
    public PagedResponse<ConversationResponse> getUserConversations(int page, int size) {
        var currentUser = authService.getCurrentUser();

        var pageable = PageRequest.of(page, size);
        var conversations = conversationRepository.findByParticipantUserId(currentUser.getId(), pageable);

        var conversationResponses = conversations.stream()
                .map(this::toConversationResponse)
                .toList();

        return new PagedResponse<>(
                conversationResponses,
                conversations.getNumber(),
                conversations.getSize(),
                conversations.getTotalElements(),
                conversations.getTotalPages(),
                conversations.isLast()
        );
    }

    @Transactional
    public ConversationResponse addParticipant(Long conversationId, Long userId) {
        var currentUser = authService.getCurrentUser();
        var conversation = conversationRepository.findById(conversationId)
                .orElseThrow(() -> new ConversationNotFoundException(conversationId));

        if (conversation.getType() != ConversationType.GROUP) {
            throw new BadRequestException("Cannot add participants to a 1-on-1 conversation");
        }

        if (!conversation.getCreatedBy().getId().equals(currentUser.getId())) {
            throw new BadRequestException("Only the conversation creator can add participants");
        }

        if (conversationRepository.isParticipant(conversationId, userId)) {
            throw new BadRequestException("User is already a participant");
        }

        var user = userRepository.findById(userId)
                .orElseThrow(() -> new BadRequestException("User not found"));

        var participant = ConversationParticipant.builder()
                .conversation(conversation)
                .user(user)
                .build();

        participantRepository.save(participant);

        // Refresh to get updated participants
        conversation = conversationRepository.findById(conversationId)
                .orElseThrow(() -> new ConversationNotFoundException(conversationId));

        return toConversationResponse(conversation);
    }

    @Transactional
    public ConversationResponse removeParticipant(Long conversationId, Long userId) {
        var currentUser = authService.getCurrentUser();
        var conversation = conversationRepository.findById(conversationId)
                .orElseThrow(() -> new ConversationNotFoundException(conversationId));

        if (conversation.getType() != ConversationType.GROUP) {
            throw new BadRequestException("Cannot remove participants from a 1-on-1 conversation");
        }

        if (!conversation.getCreatedBy().getId().equals(currentUser.getId())) {
            throw new BadRequestException("Only the conversation creator can remove participants");
        }

        var participant = participantRepository.findByConversationIdAndUserId(conversationId, userId)
                .orElseThrow(() -> new BadRequestException("User is not a participant"));

        participantRepository.delete(participant);

        // Refresh to get updated participants
        conversation = conversationRepository.findById(conversationId)
                .orElseThrow(() -> new ConversationNotFoundException(conversationId));

        return toConversationResponse(conversation);
    }

    private ConversationResponse toConversationResponse(Conversation conversation) {
        var participants = conversation.getParticipants().stream()
                .map(cp -> {
                    var user = cp.getUser();
                    var profile = user.getProfile();
                    return ParticipantResponse.builder()
                            .id(user.getId())
                            .username(user.getUsername())
                            .firstName(profile != null ? profile.getFirstName() : null)
                            .lastName(profile != null ? profile.getLastName() : null)
                            .avatarUrl(profile != null ? profile.getAvatarUrl() : null)
                            .build();
                })
                .toList();

        MessageResponse lastMessage = null;
        try {
            lastMessage = chatService.getLastMessage(conversation.getId());
        } catch (Exception e) {
            log.warn("Failed to fetch last message for conversation {}: {}", conversation.getId(), e.getMessage());
        }

        return ConversationResponse.builder()
                .id(conversation.getId())
                .type(conversation.getType().name())
                .name(conversation.getName())
                .participants(participants)
                .lastMessage(lastMessage)
                .unreadCount(0)
                .createdAt(conversation.getCreatedAt())
                .build();
    }
}
