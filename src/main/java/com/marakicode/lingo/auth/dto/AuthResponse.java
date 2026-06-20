package com.marakicode.lingo.auth.dto;

import com.marakicode.lingo.user.Role;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;

import java.time.Instant;

@Data
@Builder
@AllArgsConstructor
public class AuthResponse {
    private String token;
    private String refreshToken;
    private Long userId;
    private String username;
    private String firstName;
    private String lastName;
    private Role role;
    private Instant expiresAt;
}
