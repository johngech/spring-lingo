package com.marakicode.lingo.chat.dto;

import com.marakicode.lingo.chat.MessageType;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MessageRequest {

    @NotBlank(message = "Message content is required")
    private String content;

    @Builder.Default
    private MessageType messageType = MessageType.TEXT;
}
