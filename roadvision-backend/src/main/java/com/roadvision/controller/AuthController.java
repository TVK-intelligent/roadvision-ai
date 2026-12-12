package com.roadvision.controller;

import com.roadvision.dto.AuthResponse;
import com.roadvision.dto.ChangePasswordRequest;
import com.roadvision.dto.LoginRequest;
import com.roadvision.dto.RegisterRequest;
import com.roadvision.dto.UpdateProfileRequest;
import com.roadvision.entity.User;
import com.roadvision.exception.ResourceNotFoundException;
import com.roadvision.repository.UserRepository;
import com.roadvision.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
@Tag(name = "Authentication", description = "Các API đăng nhập, đăng ký và cấp phát Token JWT")
public class AuthController {

    private final UserService userService;
    private final UserRepository userRepository;

    @PostMapping("/register")
    @Operation(summary = "Đăng ký tài khoản công dân mới")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
        return new ResponseEntity<>(userService.register(request), HttpStatus.CREATED);
    }

    @PostMapping("/login")
    @Operation(summary = "Đăng nhập hệ thống và nhận Bearer Token")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
        return ResponseEntity.ok(userService.login(request));
    }

    @GetMapping("/me")
    @Operation(summary = "Lấy thông tin người dùng hiện tại kèm điểm uy tín mới nhất")
    public ResponseEntity<AuthResponse> getCurrentUser(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        User user = userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy người dùng"));
        return ResponseEntity.ok(userService.getUserProfile(user.getId()));
    }

    @PutMapping("/profile")
    @Operation(summary = "Người dùng tự cập nhật họ tên và số điện thoại cá nhân")
    public ResponseEntity<AuthResponse> updateOwnProfile(
            @Valid @RequestBody UpdateProfileRequest request,
            Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        User user = userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy người dùng"));
        return ResponseEntity.ok(userService.updateOwnProfile(user.getId(), request));
    }

    @PutMapping("/change-password")
    @Operation(summary = "Người dùng tự đổi mật khẩu tài khoản hiện tại")
    public ResponseEntity<java.util.Map<String, String>> changeOwnPassword(
            @Valid @RequestBody ChangePasswordRequest request,
            Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        User user = userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy người dùng"));
        userService.changeOwnPassword(user.getId(), request);
        return ResponseEntity.ok(java.util.Map.of("message", "Đã đổi mật khẩu thành công"));
    }
}
