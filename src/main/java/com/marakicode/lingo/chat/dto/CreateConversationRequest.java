package com.marakicode.lingo.chat.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreateConversationRequest {

    @NotEmpty(message = "At least one participant is required")
    @Size(min = 1, message = "At least one participant is required")
    private List<Long> participantIds;

    private String name;
}
