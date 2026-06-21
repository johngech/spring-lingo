package com.marakicode.lingo.chat;

import com.marakicode.lingo.auth.AuthUser;
import com.marakicode.lingo.auth.JwtService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.stereotype.Component;

import java.util.List;

@Slf4j
@Component
@RequiredArgsConstructor
public class WebSocketAuthInterceptor implements ChannelInterceptor {

    private final JwtService jwtService;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        var accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);

        if (accessor != null && StompCommand.CONNECT.equals(accessor.getCommand())) {
            List<String> authHeaders = accessor.getNativeHeader("Authorization");

            if (authHeaders == null || authHeaders.isEmpty()) {
                log.warn("WebSocket CONNECT without Authorization header");
                throw new IllegalArgumentException("Missing Authorization header");
            }

            var authHeader = authHeaders.get(0);
            if (authHeader == null || !authHeader.startsWith("Bearer ")) {
                log.warn("WebSocket CONNECT with invalid Authorization header");
                throw new IllegalArgumentException("Invalid Authorization header format");
            }

            var token = authHeader.substring(7);
            var jwt = jwtService.parseToken(token);

            if (jwt == null || jwt.isExpired()) {
                log.warn("WebSocket CONNECT with invalid or expired token");
                throw new IllegalArgumentException("Invalid or expired token");
            }

            var authUser = new AuthUser(jwt.getUserId());
            accessor.setUser(authUser);
            log.debug("WebSocket authenticated for user: {}", jwt.getUserId());
        }

        return message;
    }
}
