package com.marakicode.lingo.user;

import com.marakicode.lingo.user.dto.UpdateProfileRequest;
import com.marakicode.lingo.user.dto.UserProfile;
import com.marakicode.lingo.user.mapper.UserMapper;
import com.marakicode.lingo.common.exception.ResourceNotFoundException;
import com.marakicode.lingo.common.dto.PagedResponse;
import com.marakicode.lingo.auth.AuthService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepository;
    private final ProfileRepository profileRepository;
    private final UserMapper userMapper;
    private final AuthService authService;

    public UserProfile getCurrentUserProfile() {
        return userMapper.toDto(authService.getCurrentUser());
    }

    @Transactional
    public UserProfile updateUserProfile(UpdateProfileRequest request) {
        var user = authService.getCurrentUser();

        var profile = user.getProfile();
        if (profile == null) {
            throw new ResourceNotFoundException("Profile", "userId", user.getId());
        }

        if (request.getFirstName() != null) profile.setFirstName(request.getFirstName());
        if (request.getLastName() != null) profile.setLastName(request.getLastName());
        if (request.getBio() != null) profile.setBio(request.getBio());
        if (request.getAvatarUrl() != null) profile.setAvatarUrl(request.getAvatarUrl());
        if (request.getNativeLanguage() != null) profile.setNativeLanguage(request.getNativeLanguage());
        if (request.getLearningLanguage() != null) profile.setLearningLanguage(request.getLearningLanguage());

        return userMapper.toDto(user);
    }

    public UserProfile getUserById(Long id) {
        var user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", id));
        return userMapper.toDto(user);
    }

    public PagedResponse<UserProfile> listAllUsers(int page, int size) {
        Pageable pageable = PageRequest.of(page, size);
        var users = userRepository.findAll(pageable);
        var userProfiles = users.stream()
                .map(userMapper::toDto)
                .toList();

        return new PagedResponse<>(
                userProfiles,
                users.getNumber(),
                users.getSize(),
                users.getTotalElements(),
                users.getTotalPages(),
                users.isLast()
        );
    }

    @Transactional
    public void deleteUser(Long id) {
        var user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", id));
        userRepository.delete(user);
    }

    @Transactional(readOnly = true)
    public PagedResponse<UserProfile> searchUsers(String query, int page, int size) {
        Pageable pageable = PageRequest.of(page, size);
        var profiles = profileRepository.searchByFirstNameOrLastName(query, pageable);
        
        var userProfiles = profiles.stream()
                .map(profile -> userMapper.toDto(profile.getUser()))
                .toList();

        return new PagedResponse<>
                (userProfiles,
                 profiles.getNumber(),
                 profiles.getSize(),
                 profiles.getTotalElements(),
                 profiles.getTotalPages(),
                 profiles.isLast()
                );
    }
}