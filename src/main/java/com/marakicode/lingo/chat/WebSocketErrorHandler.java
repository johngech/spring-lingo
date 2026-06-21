package com.marakicode.lingo.chat;

import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.StompSubProtocolErrorHandler;

import java.nio.charset.StandardCharsets;

@Slf4j
@Component
public class WebSocketErrorHandler extends StompSubProtocolErrorHandler {

    @Override
    public Message<byte[]> handleClientMessageProcessingError(Message<byte[]> clientMessage, Throwable ex) {
        log.error("STOMP error processing message: {}", ex.getMessage());

        var accessor = StompHeaderAccessor.create(StompCommand.ERROR);
        accessor.setMessage(ex.getMessage());

        if (ex instanceof IllegalArgumentException) {
            accessor.setReceiptId("auth_error");
            var errorPayload = ("{\"error\":\"Authentication failed\",\"message\":\"" +
                    ex.getMessage() + "\"}").getBytes(StandardCharsets.UTF_8);
            return MessageBuilder.createMessage(errorPayload, accessor.getMessageHeaders());
        }

        return super.handleClientMessageProcessingError(clientMessage, ex);
    }
}
