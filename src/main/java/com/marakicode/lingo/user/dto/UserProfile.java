package com.marakicode.lingo.user.dto;

import com.marakicode.lingo.user.Role;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;

import java.time.Instant;

@Data
@Builder
@AllArgsConstructor
public class UserProfile {
    private Long id;
    private String username;
    private String firstName;
    private String lastName;
    private Role role;
    private String bio;
    private String avatarUrl;
    private String nativeLanguage;
    private String learningLanguage;
    private Instant createdAt;
}
