package com.roadvision.controller;

import com.roadvision.dto.TeamResponse;
import com.roadvision.security.JwtTokenProvider;
import com.roadvision.service.TeamService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * API dành cho nhân viên kỹ thuật (ROLE_STAFF) xem thông tin tổ đội của mình.
 */
@RestController
@RequestMapping("/api/v1/staff")
@RequiredArgsConstructor
@Tag(name = "Staff Team", description = "Thông tin tổ đội của nhân viên kỹ thuật")
@PreAuthorize("hasRole('STAFF')")
public class StaffTeamController {

    private final TeamService teamService;
    private final JwtTokenProvider jwtTokenProvider;

    @GetMapping("/my-team")
    @Operation(summary = "Lấy thông tin tổ đội hiện tại của nhân viên đang đăng nhập")
    public ResponseEntity<TeamResponse> getMyTeam(@RequestHeader("Authorization") String authHeader) {
        String token = authHeader.substring(7);
        Long staffId = jwtTokenProvider.extractUserId(token);
        return ResponseEntity.ok(teamService.getMyTeam(staffId));
    }
}
