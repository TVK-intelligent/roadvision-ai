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
    private final com.roadvision.security.JwtTokenProvider jwtTokenProvider;
    private final com.roadvision.security.TokenBlacklistService tokenBlacklistService;
    private final org.springframework.security.core.userdetails.UserDetailsService userDetailsService;
    private final org.springframework.security.crypto.password.PasswordEncoder passwordEncoder;

    private record ResetCodeEntry(String code, long expiresAtMs) {}
    private final java.util.Map<String, ResetCodeEntry> resetCodes = new java.util.concurrent.ConcurrentHashMap<>();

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

    @PostMapping("/logout")
    @Operation(summary = "Đăng xuất và thu hồi Bearer Token hiện tại")
    public ResponseEntity<java.util.Map<String, String>> logout(
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            String jwt = authHeader.substring(7);
            tokenBlacklistService.revoke(jwt, 24L * 60 * 60 * 1000);
        }
        return ResponseEntity.ok(java.util.Map.of("message", "Đã đăng xuất và thu hồi token"));
    }

    @PostMapping("/refresh")
    @Operation(summary = "Làm mới JWT Token từ phiên đang hợp lệ (thu hồi token cũ)")
    public ResponseEntity<AuthResponse> refreshToken(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        User user = userRepository.findByEmail(authentication.getName())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy người dùng"));
        var ud = userDetailsService.loadUserByUsername(user.getEmail());
        String newJwt = jwtTokenProvider.generateToken(ud, user.getId(), user.getRole().name(), user.getFullName());
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            tokenBlacklistService.revoke(authHeader.substring(7), 24L * 60 * 60 * 1000);
        }
        AuthResponse profile = userService.getUserProfile(user.getId());
        profile.setToken(newJwt);
        return ResponseEntity.ok(profile);
    }

    @PostMapping("/forgot-password")
    @Operation(summary = "Yêu cầu mã khôi phục mật khẩu (hiệu lực 15 phút)")
    public ResponseEntity<java.util.Map<String, String>> forgotPassword(
            @RequestBody java.util.Map<String, String> body) {
        String email = body != null ? body.get("email") : null;
        if (email == null || email.isBlank()) {
            return ResponseEntity.badRequest().body(java.util.Map.of("message", "Email không được để trống"));
        }
        userRepository.findByEmail(email.trim()).ifPresent(u -> {
            String code = String.format("%06d", new java.security.SecureRandom().nextInt(1_000_000));
            resetCodes.put(u.getEmail().toLowerCase(), new ResetCodeEntry(code, System.currentTimeMillis() + 15 * 60_000L));
        });
        return ResponseEntity.ok(java.util.Map.of("message", "Nếu email tồn tại, mã xác thực khôi phục đã được tạo (hiệu lực 15 phút)."));
    }

    @PostMapping("/reset-password")
    @Operation(summary = "Đặt lại mật khẩu bằng mã khôi phục")
    public ResponseEntity<java.util.Map<String, String>> resetPasswordWithCode(
            @RequestBody java.util.Map<String, String> body) {
        String email = body != null ? body.get("email") : null;
        String code = body != null ? body.get("code") : null;
        String newPassword = body != null ? body.get("newPassword") : null;
        if (email == null || code == null || newPassword == null || newPassword.length() < 6) {
            return ResponseEntity.badRequest().body(java.util.Map.of("message", "Thông tin đặt lại mật khẩu không hợp lệ (mật khẩu >= 6 ký tự)"));
        }
        ResetCodeEntry entry = resetCodes.get(email.trim().toLowerCase());
        if (entry == null || entry.expiresAtMs() < System.currentTimeMillis() || !entry.code().equals(code.trim())) {
            return ResponseEntity.badRequest().body(java.util.Map.of("message", "Mã khôi phục không đúng hoặc đã hết hạn"));
        }
        User user = userRepository.findByEmail(email.trim())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy người dùng"));
        userService.resetPassword(user.getId(), newPassword);
        resetCodes.remove(email.trim().toLowerCase());
        return ResponseEntity.ok(java.util.Map.of("message", "Đặt lại mật khẩu thành công"));
    }
}
