package com.marakicode.lingo.user;

import com.marakicode.lingo.user.dto.UpdateProfileRequest;
import com.marakicode.lingo.user.dto.UserProfile;
import com.marakicode.lingo.common.dto.ApiResponse;
import com.marakicode.lingo.common.dto.PagedResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;

    @GetMapping("/me")
    @PreAuthorize("hasAnyRole('USER', 'AGENT', 'ADMIN')")
    public ResponseEntity<ApiResponse<UserProfile>> getCurrentUser() {
        var profile = userService.getCurrentUserProfile();
        return ResponseEntity.ok(ApiResponse.success("Profile retrieved", profile));
    }

    @PatchMapping("/me")
    @PreAuthorize("hasAnyRole('USER', 'AGENT', 'ADMIN')")
    public ResponseEntity<ApiResponse<UserProfile>> updateCurrentUser(
            @Valid @RequestBody UpdateProfileRequest request) {
        var profile = userService.updateUserProfile(request);
        return ResponseEntity.ok(ApiResponse.success("Profile updated", profile));
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<PagedResponse<UserProfile>>> listUsers(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        var response = userService.listAllUsers(page, size);
        return ResponseEntity.ok(ApiResponse.success("Users retrieved", response));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<UserProfile>> getUserById(@PathVariable Long id) {
        var profile = userService.getUserById(id);
        return ResponseEntity.ok(ApiResponse.success("User retrieved", profile));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Void>> deleteUser(@PathVariable Long id) {
        userService.deleteUser(id);
        return ResponseEntity.ok(ApiResponse.<Void>builder()
                .success(true)
                .message("User deleted")
                .build());
    }

    @GetMapping("/search")
    @PreAuthorize("hasAnyRole('ADMIN', 'AGENT')")
    public ResponseEntity<ApiResponse<PagedResponse<UserProfile>>> searchUsers(
            @RequestParam String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        var response = userService.searchUsers(q, page, size);
        return ResponseEntity.ok(ApiResponse.success("Users searched", response));
    }
}