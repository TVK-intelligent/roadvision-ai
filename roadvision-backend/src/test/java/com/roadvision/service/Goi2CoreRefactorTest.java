package com.roadvision.service;

import com.roadvision.dto.SystemSettingsDto;
import com.roadvision.entity.*;
import com.roadvision.enums.IncidentStatus;
import com.roadvision.enums.Role;
import com.roadvision.enums.TeamType;
import com.roadvision.exception.BadRequestException;
import com.roadvision.repository.*;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDateTime;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class Goi2CoreRefactorTest {

    @Mock private SystemSettingRepository systemSettingRepository;
    @Mock private UserRepository userRepository;
    @InjectMocks private SystemSettingService systemSettingService;

    @Mock private NotificationRepository notificationRepository;
    @Mock private NotificationReadRepository notificationReadRepository;
    @Mock private SimpMessagingTemplate messagingTemplate;
    @InjectMocks private NotificationService notificationService;

    @Mock private TeamRepository teamRepository;
    @Mock private IncidentRepository incidentRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @InjectMocks private TeamService teamService;

    @Mock private UserReputationTransactionRepository reputationTransactionRepository;
    @InjectMocks private IncidentService incidentService;

    @Test
    @DisplayName("SystemSettings: validates bounds and updates runtime duplicateRadiusMeters cache")
    void systemSettingsValidationAndRuntimeCache() {
        SystemSettingsDto invalid = SystemSettingsDto.builder()
                .config(Map.of("duplicateRadiusMeters", 5000))
                .build();
        assertThrows(BadRequestException.class,
                () -> systemSettingService.updateSettings(invalid, "admin@roadcare.gov.vn"));

        when(userRepository.findByEmail("admin@roadcare.gov.vn")).thenReturn(Optional.empty());
        when(systemSettingRepository.findBySettingKey(anyString())).thenReturn(Optional.empty());
        when(systemSettingRepository.save(any(SystemSetting.class))).thenAnswer(inv -> inv.getArgument(0));

        SystemSettingsDto valid = SystemSettingsDto.builder()
                .config(Map.of("duplicateRadiusMeters", 40, "slaCriticalHours", 6))
                .build();
        systemSettingService.updateSettings(valid, "admin@roadcare.gov.vn");

        assertEquals(40.0, systemSettingService.getDuplicateRadiusMeters());
        assertEquals(6, systemSettingService.getSlaCriticalHours());
    }

    @Test
    @DisplayName("Broadcast Notification: markAsRead writes to notification_reads without mutating shared isRead")
    void broadcastMarkAsReadDoesNotMutateSharedRow() {
        Notification broadcast = Notification.builder()
                .id(55L)
                .title("Broadcast Admin")
                .message("New incident")
                .type("INFO")
                .targetRole("ROLE_ADMIN")
                .targetUserId(null)
                .isRead(false)
                .build();

        when(notificationRepository.findById(55L)).thenReturn(Optional.of(broadcast));
        when(notificationReadRepository.existsByNotificationIdAndUserId(55L, 1L)).thenReturn(false);

        notificationService.markAsRead(55L, 1L, "ROLE_ADMIN");

        assertFalse(broadcast.isRead(), "Shared broadcast row must NOT have isRead flipped");
        verify(notificationRepository, never()).save(any());
        verify(notificationReadRepository).save(any(NotificationRead.class));
    }

    @Test
    @DisplayName("TeamService.getAllTeams: uses 3 batch queries instead of N+1")
    void getAllTeamsUsesBatchQueriesNoNPlusOne() {
        Team t1 = Team.builder().id(1L).name("Team 1").teamType(TeamType.INSPECTION).isActive(true).build();
        Team t2 = Team.builder().id(2L).name("Team 2").teamType(TeamType.CONSTRUCTION).isActive(true).build();
        User u1 = User.builder().id(10L).fullName("Staff 1").role(Role.ROLE_STAFF).team(t1).isActive(true).build();
        Incident inc = Incident.builder().id(100L).ticketCode("#RC-100001").assignedTeam(t2).status(IncidentStatus.IN_PROGRESS).build();

        when(teamRepository.findByIsActiveTrue()).thenReturn(List.of(t1, t2));
        when(userRepository.findByTeamIdIn(List.of(1L, 2L))).thenReturn(List.of(u1));
        when(incidentRepository.findActiveIncidentsByTeamIds(List.of(1L, 2L))).thenReturn(List.of(inc));

        var result = teamService.getAllTeams();

        assertEquals(2, result.size());
        assertEquals(1, result.get(0).getMemberCount());
        assertEquals(1, result.get(1).getActiveTaskCount());
        verify(userRepository, never()).findByTeamId(anyLong());
        verify(incidentRepository, never()).findActiveIncidentsByTeamId(anyLong());
        verify(incidentRepository, never()).countActiveTasksByStaffId(anyLong());
    }

    @Test
    @DisplayName("IncidentService.getCitizenLeaderboard: uses batch GROUP BY instead of 3N+1")
    void leaderboardUsesBatchAggregates() {
        User c1 = User.builder().id(1L).fullName("Citizen A").role(Role.ROLE_CITIZEN)
                .reputationScore(850).createdAt(LocalDateTime.now().minusDays(10)).build();
        when(userRepository.findByRole(Role.ROLE_CITIZEN)).thenReturn(List.of(c1));
        when(reputationTransactionRepository.getMonthlyCitizenLeaderboard(any())).thenReturn(
                Collections.singletonList(new Object[]{1L, "Citizen A", null, 150, LocalDateTime.now()})
        );
        when(incidentRepository.countReportsGroupedByCitizen()).thenReturn(
                Collections.singletonList(new Object[]{1L, 5L})
        );
        when(incidentRepository.countResolvedReportsGroupedByCitizen()).thenReturn(
                Collections.singletonList(new Object[]{1L, 4L})
        );

        var list = incidentService.getCitizenLeaderboard("month");

        assertEquals(1, list.size());
        assertEquals(150, list.get(0).getMonthlyPoints());
        assertEquals(5L, list.get(0).getReportsSent());
        assertEquals(4L, list.get(0).getResolvedReports());
        verify(userRepository, never()).findAll();
        verify(incidentRepository, never()).countReportsByCitizen(anyLong());
    }
}
