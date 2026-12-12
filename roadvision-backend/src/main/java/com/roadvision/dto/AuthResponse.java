package com.roadvision.dto;

import com.roadvision.enums.Role;
import com.roadvision.enums.TeamType;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AuthResponse {
    private String token;
    @Builder.Default
    private String type = "Bearer";
    private Long userId;
    private String email;
    private String fullName;
    private String phone;
    private Role role;
    private Integer reputationScore;
    private Integer spamStrikes;
    private LocalDateTime suspendedUntil;
    private String suspendReason;
    private Long teamId;
    private String teamName;
    private TeamType teamType;
    private Boolean isTeamLeader;
}
