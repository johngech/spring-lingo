package com.marakicode.lingo.auth;

import com.marakicode.lingo.user.User;
import com.marakicode.lingo.user.dto.UserProfile;
import org.springframework.stereotype.Component;

@Component
public class UserMapper {

    public UserProfile toDto(User user) {
        var profile = user.getProfile();
        return UserProfile.builder()
                .id(user.getId())
                .username(user.getUsername())
                .firstName(profile.getFirstName())
                .lastName(profile.getLastName())
                .role(user.getRole())
                .bio(profile.getBio())
                .avatarUrl(profile.getAvatarUrl())
                .nativeLanguage(profile.getNativeLanguage())
                .learningLanguage(profile.getLearningLanguage())
                .createdAt(user.getCreatedAt())
                .build();
    }
}
