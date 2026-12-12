package com.roadvision.controller;

import com.roadvision.dto.SystemSettingsDto;
import com.roadvision.service.SystemSettingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/settings")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Admin Settings", description = "Quản lý cấu hình hệ thống đồng bộ cơ sở dữ liệu")
public class AdminSettingsController {

    private final SystemSettingService systemSettingService;

    @GetMapping
    @Operation(summary = "Lấy toàn bộ cấu hình hệ thống và danh mục sự cố")
    public ResponseEntity<SystemSettingsDto> getSettings() {
        return ResponseEntity.ok(systemSettingService.getSettings());
    }

    @PutMapping
    @Operation(summary = "Cập nhật cấu hình hệ thống và lưu xuống cơ sở dữ liệu")
    public ResponseEntity<SystemSettingsDto> updateSettings(
            @RequestBody SystemSettingsDto request,
            Authentication authentication) {
        String email = authentication != null ? authentication.getName() : null;
        return ResponseEntity.ok(systemSettingService.updateSettings(request, email));
    }

    @PostMapping("/reset")
    @Operation(summary = "Khôi phục toàn bộ cấu hình hệ thống về mặc định")
    public ResponseEntity<SystemSettingsDto> resetSettings(Authentication authentication) {
        String email = authentication != null ? authentication.getName() : null;
        return ResponseEntity.ok(systemSettingService.resetSettings(email));
    }
}
