package com.marakicode.lingo.chat.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;

import java.time.Instant;
import java.util.List;

@Data
@Builder
@AllArgsConstructor
public class ConversationResponse {

    private Long id;
    private String type;
    private String name;
    private List<ParticipantResponse> participants;
    private MessageResponse lastMessage;
    private long unreadCount;
    private Instant createdAt;
}
