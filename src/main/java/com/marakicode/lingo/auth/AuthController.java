package com.marakicode.lingo.auth;

import com.marakicode.lingo.auth.dto.JwtResponse;
import com.marakicode.lingo.auth.dto.LoginRequest;
import com.marakicode.lingo.auth.dto.RegisterRequest;
import com.marakicode.lingo.common.dto.ApiResponse;
import com.marakicode.lingo.common.exception.InvalidOrExpiredTokenException;
import com.marakicode.lingo.user.dto.UserProfile;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Arrays;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<JwtResponse>> register(@Valid @RequestBody RegisterRequest request,
                                                             HttpServletResponse response) {
        var jwtResponse = authService.register(request, response);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Registration successful", jwtResponse));
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<JwtResponse>> login(@Valid @RequestBody LoginRequest request,
                                                          HttpServletResponse response) {
        var jwtResponse = authService.login(request, response);
        return ResponseEntity.ok(ApiResponse.success("Login successful", jwtResponse));
    }

    @GetMapping("/me")
    public ResponseEntity<ApiResponse<UserProfile>> me() {
        var profile = authService.me();
        return ResponseEntity.ok(ApiResponse.success("Profile retrieved", profile));
    }

    @PostMapping("/refresh")
    public ResponseEntity<ApiResponse<JwtResponse>> refresh(HttpServletRequest request) {
        var token = extractRefreshToken(request);
        var jwtResponse = authService.refresh(token);
        return ResponseEntity.ok(ApiResponse.success("Token refreshed", jwtResponse));
    }

    private String extractRefreshToken(HttpServletRequest request) {
        var cookies = request.getCookies();
        if (cookies != null) {
            return Arrays.stream(cookies)
                    .filter(c -> c.getName().equals("refreshToken"))
                    .findFirst()
                    .map(Cookie::getValue)
                    .orElseThrow(InvalidOrExpiredTokenException::new);
        }
        throw new InvalidOrExpiredTokenException();
    }
}
