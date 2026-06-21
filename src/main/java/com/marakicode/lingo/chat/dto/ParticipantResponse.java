package com.marakicode.lingo.chat.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;

@Data
@Builder
@AllArgsConstructor
public class ParticipantResponse {

    private Long id;
    private String username;
    private String firstName;
    private String lastName;
    private String avatarUrl;
}
