package com.marakicode.lingo.auth;

import com.marakicode.lingo.auth.dto.JwtResponse;
import com.marakicode.lingo.auth.dto.LoginRequest;
import com.marakicode.lingo.auth.dto.RegisterRequest;
import com.marakicode.lingo.common.exception.BadRequestException;
import com.marakicode.lingo.common.exception.InvalidOrExpiredTokenException;
import com.marakicode.lingo.common.exception.UserNotFoundException;
import com.marakicode.lingo.user.Profile;
import com.marakicode.lingo.user.RoleRepository;
import com.marakicode.lingo.user.User;
import com.marakicode.lingo.user.UserRepository;
import com.marakicode.lingo.user.dto.UserProfile;
import com.marakicode.lingo.user.mapper.UserMapper;
import jakarta.servlet.http.HttpServletResponse;
import lombok.AllArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@AllArgsConstructor
@Service
public class AuthService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final JwtConfig jwtConfig;
    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;

    @Transactional
    public JwtResponse register(RegisterRequest request, HttpServletResponse response) {
        if (userRepository.existsByUsername(request.getUsername())) {
            throw new BadRequestException("Username is already taken");
        }
        if (userRepository.existsByEmail(request.getEmail())) {
            throw new BadRequestException("Email is already registered");
        }

        var userRole = roleRepository.findByName("USER")
                .orElseThrow(() -> new RuntimeException("Default role not found"));

        var profile = Profile.builder()
                .firstName(request.getFirstName())
                .lastName(request.getLastName())
                .build();

        var user = User.builder()
                .username(request.getUsername())
                .email(request.getEmail())
                .passwordHash(passwordEncoder.encode(request.getPassword()))
                .role(userRole)
                .profile(profile)
                .build();
        profile.setUser(user);

        try {
            user = userRepository.save(user);
        } catch (DataIntegrityViolationException ex) {
            throw new BadRequestException("Username or email is already taken");
        }

        var accessToken = jwtService.generateAccessToken(user);
        var refreshToken = jwtService.generateRefreshToken(user);

        setRefreshCookie(response, refreshToken.toString());

        return new JwtResponse(accessToken.toString());
    }

    public JwtResponse login(LoginRequest request, HttpServletResponse response) {
        authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(
                        request.getUsernameOrEmail(),
                        request.getPassword()
                )
        );

        var user = userRepository.findByUsernameOrEmail(request.getUsernameOrEmail())
                .orElseThrow(UserNotFoundException::new);

        var accessToken = jwtService.generateAccessToken(user);
        var refreshToken = jwtService.generateRefreshToken(user);

        setRefreshCookie(response, refreshToken.toString());

        return new JwtResponse(accessToken.toString());
    }

    public UserProfile me() {
        return userMapper.toDto(getCurrentUser());
    }

    public JwtResponse refresh(String token) {
        var jwt = jwtService.parseToken(token);
        if (jwt == null || jwt.isExpired()) {
            throw new InvalidOrExpiredTokenException();
        }
        var user = userRepository.findById(jwt.getUserId())
                .orElseThrow(UserNotFoundException::new);
        var accessToken = jwtService.generateAccessToken(user);
        return new JwtResponse(accessToken.toString());
    }

    public User getCurrentUser() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof AuthUser authUser)) {
            throw new UserNotFoundException();
        }
        return userRepository.findById(authUser.userId())
                .orElseThrow(UserNotFoundException::new);
    }

    private void setRefreshCookie(HttpServletResponse response, String refreshToken) {
        response.addHeader("Set-Cookie",
                String.format("refreshToken=%s; Path=/api/v1/auth/refresh; HttpOnly; Secure; SameSite=Strict; Max-Age=%d",
                        refreshToken, jwtConfig.getRefreshTokenExpiration()));
    }
}
