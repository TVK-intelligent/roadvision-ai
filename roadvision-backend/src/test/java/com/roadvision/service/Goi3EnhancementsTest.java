package com.roadvision.service;

import com.roadvision.controller.AdminAnalyticsController;
import com.roadvision.dto.IncidentResponse;
import com.roadvision.entity.Incident;
import com.roadvision.entity.Team;
import com.roadvision.enums.Category;
import com.roadvision.enums.IncidentStatus;
import com.roadvision.enums.Severity;
import com.roadvision.repository.IncidentAuditLogRepository;
import com.roadvision.repository.IncidentRepository;
import com.roadvision.repository.UserRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class Goi3EnhancementsTest {

    @Mock private IncidentRepository incidentRepository;
    @Mock private IncidentAuditLogRepository incidentAuditLogRepository;
    @Mock private NotificationService notificationService;
    @Mock private UserRepository userRepository;
    @InjectMocks private IncidentService incidentService;

    @Mock private IncidentService mockIncidentService;
    @Mock private AiInferenceService mockAiInferenceService;
    @InjectMocks private AdminAnalyticsController adminAnalyticsController;

    @Test
    @DisplayName("SLA Escalation Job flags overdue & soon-due incidents and skips already-flagged")
    void escalateSlaBreachesFlagsCorrectlyAndIsIdempotent() {
        Team team = Team.builder().id(1L).name("Đội Thi Công 1").build();
        Incident overdue = Incident.builder()
                .id(1L).ticketCode("#RC-100001").title("Ổ gà lớn")
                .status(IncidentStatus.IN_PROGRESS).assignedTeam(team)
                .plannedDeadline(LocalDateTime.now().minusHours(1))
                .build();
        Incident warning = Incident.builder()
                .id(2L).ticketCode("#RC-100002").title("Vết nứt dài")
                .status(IncidentStatus.ASSIGNED).assignedTeam(team)
                .plannedDeadline(LocalDateTime.now().plusMinutes(45))
                .build();
        Incident alreadyOverdue = Incident.builder()
                .id(3L).ticketCode("#RC-100003").title("Ngập úng")
                .status(IncidentStatus.IN_PROGRESS).flag("SLA_OVERDUE")
                .plannedDeadline(LocalDateTime.now().minusHours(5))
                .build();

        when(incidentRepository.findActiveIncidentsWithDeadline())
                .thenReturn(List.of(overdue, warning, alreadyOverdue));
        when(userRepository.findByTeamId(1L)).thenReturn(Collections.emptyList());

        int count = incidentService.escalateSlaBreaches();

        assertEquals(2, count);
        assertEquals("SLA_OVERDUE", overdue.getFlag());
        assertEquals("SLA_WARNING", warning.getFlag());
        verify(notificationService, times(1)).notifyAdmins(contains("QUÁ HẠN SLA"), anyString(), eq("URGENT"), eq(overdue));
        verify(incidentAuditLogRepository, times(1)).save(any());
    }

    @Test
    @DisplayName("CSV Export includes UTF-8 BOM and neutralizes Excel formula injection")
    void exportCsvIncludesBomAndNeutralizesFormulas() {
        IncidentResponse row = IncidentResponse.builder()
                .id(1L)
                .ticketCode("#RC-100001")
                .title("=SUM(A1:A2) Ổ gà nguy hiểm")
                .category(Category.POTHOLE)
                .severity(Severity.CRITICAL)
                .status(IncidentStatus.IN_PROGRESS)
                .flag("SLA_OVERDUE")
                .latitude(new BigDecimal("21.02850000"))
                .longitude(new BigDecimal("105.85420000"))
                .upvoteCount(5)
                .build();
        when(mockIncidentService.getAllIncidentsForMap()).thenReturn(List.of(row));

        var response = adminAnalyticsController.exportCsv();
        assertEquals(200, response.getStatusCode().value());
        assertNotNull(response.getBody());

        String csv = new String(response.getBody(), StandardCharsets.UTF_8);
        assertTrue(csv.startsWith("\uFEFFMã hồ sơ,"), "CSV must start with UTF-8 BOM for Excel");
        assertTrue(csv.contains("\"'=SUM(A1:A2) Ổ gà nguy hiểm\""), "Formula cell must be neutralized with leading apostrophe");
    }
}
