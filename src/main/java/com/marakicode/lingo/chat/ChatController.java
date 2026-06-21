package com.marakicode.lingo.chat;

import com.marakicode.lingo.auth.AuthUser;
import com.marakicode.lingo.chat.dto.MessageRequest;
import com.marakicode.lingo.chat.dto.MessageResponse;
import com.marakicode.lingo.chat.dto.SendMessageRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.stereotype.Controller;

@Controller
@RequiredArgsConstructor
public class ChatController {

    private final ChatService chatService;

    @MessageMapping("/chat.sendMessage")
    public void sendMessage(@Payload SendMessageRequest request, SimpMessageHeaderAccessor headerAccessor) {
        var authUser = (AuthUser) headerAccessor.getUser();
        if (authUser == null) {
            throw new SecurityException("Not authenticated");
        }

        var messageRequest = MessageRequest.builder()
                .content(request.getContent())
                .messageType(request.getMessageType())
                .build();

        chatService.sendMessage(request.getConversationId(), messageRequest);
    }
}
