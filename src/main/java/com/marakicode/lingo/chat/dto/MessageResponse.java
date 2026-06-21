package com.marakicode.lingo.chat.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;

import java.time.Instant;

@Data
@Builder
@AllArgsConstructor
public class MessageResponse {

    private Long id;
    private Long conversationId;
    private ParticipantResponse sender;
    private String content;
    private String messageType;
    private Instant createdAt;
}
