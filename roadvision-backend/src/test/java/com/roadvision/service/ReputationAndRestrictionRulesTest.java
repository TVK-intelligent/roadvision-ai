package com.roadvision.service;

import com.roadvision.dto.AuthResponse;
import com.roadvision.dto.IncidentCreateRequest;
import com.roadvision.dto.IncidentResponse;
import com.roadvision.entity.AiDetection;
import com.roadvision.entity.Incident;
import com.roadvision.entity.User;
import com.roadvision.enums.Role;
import com.roadvision.exception.BadRequestException;
import com.roadvision.repository.AiDetectionRepository;
import com.roadvision.repository.IncidentAuditLogRepository;
import com.roadvision.repository.IncidentRepository;
import com.roadvision.repository.UserRepository;
import com.roadvision.util.ImageTensorUtil;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ReputationAndRestrictionRulesTest {

    @Mock private IncidentRepository incidentRepository;
    @Mock private UserRepository userRepository;
    @Mock private FileStorageService fileStorageService;
    @Mock private AiInferenceService aiInferenceService;
    @Mock private AiDetectionRepository aiDetectionRepository;
    @Mock private NotificationService notificationService;
    @Mock private IncidentAuditLogRepository incidentAuditLogRepository;

    @InjectMocks private IncidentService incidentService;
    @InjectMocks private UserService userService;

    private IncidentCreateRequest buildValidRequest() {
        IncidentCreateRequest req = new IncidentCreateRequest();
        req.setTitle("Ổ gà sâu trên mặt đường");
        req.setDescription("Mặt đường hư hại nặng");
        req.setLatitude(new BigDecimal("21.02850000"));
        req.setLongitude(new BigDecimal("105.85420000"));
        req.setAddress("Quận Ba Đình, Hà Nội");
        return req;
    }

    private MockMultipartFile buildMockImage() {
        return new MockMultipartFile("image", "pothole.jpg", "image/jpeg", new byte[]{1, 2, 3, 4});
    }

    private void stubCommonCreatePipeline() {
        when(incidentRepository.existsByImageSha256(anyString())).thenReturn(false);
        when(incidentRepository.countRecentReportsByCitizenAndStatus(anyLong(), any(), any())).thenReturn(0L);
        when(fileStorageService.storeFile(any(), eq("incidents"))).thenReturn("/uploads/incidents/test.jpg");
        when(incidentRepository.existsByTicketCode(anyString())).thenReturn(false);
        when(aiInferenceService.getConfidenceThreshold()).thenReturn(0.20f);
        when(aiInferenceService.getCachedInference(anyString())).thenReturn(
                new AiInferenceService.CachedInference(
                        List.of(new ImageTensorUtil.BoundingBox(10, 10, 100, 80, 0.9f, "POTHOLE", null, null)),
                        640, 480, "HIGH", System.currentTimeMillis()
                )
        );
        when(incidentRepository.save(any(Incident.class))).thenAnswer(inv -> {
            Incident inc = inv.getArgument(0);
            if (inc.getId() == null) inc.setId(99L);
            return inc;
        });
        when(aiDetectionRepository.save(any(AiDetection.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    @DisplayName("Case 1: TRUSTED_REPORT requires reputation >= 800, verified >= 3, and spamStrikes < 3")
    void trustedReportRequiresHighScoreAndLowStrikes() {
        User trustedUser = User.builder()
                .id(10L).email("trusted@gmail.com").fullName("Công dân uy tín")
                .role(Role.ROLE_CITIZEN).reputationScore(850).spamStrikes(0)
                .build();
        when(userRepository.findById(10L)).thenReturn(Optional.of(trustedUser));
        when(incidentRepository.countRecentReportsByCitizen(eq(10L), any())).thenReturn(1L);
        when(incidentRepository.countVerifiedReportsByCitizen(10L)).thenReturn(4L);
        stubCommonCreatePipeline();

        IncidentResponse res = incidentService.createIncident(buildValidRequest(), buildMockImage(), 10L);
        assertEquals("TRUSTED_REPORT", res.getFlag());
    }

    @Test
    @DisplayName("Case 1b: Reputation 80 (< 100) is RESTRICTED and flagged NEEDS_MANUAL_REVIEW, NOT TRUSTED_REPORT")
    void reputation80IsRestrictedNotTrusted() {
        User lowRepUser = User.builder()
                .id(11L).email("lowrep@gmail.com").fullName("Điểm thấp 80")
                .role(Role.ROLE_CITIZEN).reputationScore(80).spamStrikes(0)
                .build();
        when(userRepository.findById(11L)).thenReturn(Optional.of(lowRepUser));
        when(incidentRepository.countRecentReportsByCitizen(eq(11L), any())).thenReturn(1L);
        when(incidentRepository.countVerifiedReportsByCitizen(11L)).thenReturn(5L);
        stubCommonCreatePipeline();

        IncidentResponse res = incidentService.createIncident(buildValidRequest(), buildMockImage(), 11L);
        assertEquals("NEEDS_MANUAL_REVIEW", res.getFlag());
    }

    @Test
    @DisplayName("Case 2: RESTRICTED user (spamStrikes >= 3 or rep < 100) gets HTTP 429 after 3 reports in 10 minutes")
    void restrictedUserRateLimitedAt3ReportsPer10Minutes() {
        User restrictedByStrikes = User.builder()
                .id(12L).email("strikes3@gmail.com").fullName("3 lần vi phạm")
                .role(Role.ROLE_CITIZEN).reputationScore(850).spamStrikes(3)
                .build();
        when(userRepository.findById(12L)).thenReturn(Optional.of(restrictedByStrikes));
        when(incidentRepository.countRecentReportsByCitizen(eq(12L), any())).thenReturn(3L);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> incidentService.createIncident(buildValidRequest(), buildMockImage(), 12L));

        assertEquals(HttpStatus.TOO_MANY_REQUESTS, ex.getStatusCode());
        assertNotNull(ex.getReason());
        assertTrue(ex.getReason().contains("3 báo cáo trong 10 phút"));
        verify(incidentRepository, never()).save(any());
    }

    @Test
    @DisplayName("Case 3: Suspended user blocked with Vietnamese dd/MM/yyyy HH:mm format instead of raw ISO")
    void suspendedUserGetsFormattedViDateTime() {
        LocalDateTime until = LocalDateTime.of(2099, 12, 25, 16, 45, 30);
        User suspendedUser = User.builder()
                .id(13L).email("banned@gmail.com").fullName("Bị tạm khóa")
                .role(Role.ROLE_CITIZEN).reputationScore(200).spamStrikes(5)
                .suspendedUntil(until)
                .suspendReason("Đạt 5 vi phạm tin giả")
                .build();
        when(userRepository.findById(13L)).thenReturn(Optional.of(suspendedUser));

        BadRequestException ex = assertThrows(BadRequestException.class,
                () -> incidentService.createIncident(buildValidRequest(), buildMockImage(), 13L));

        assertTrue(ex.getMessage().contains("25/12/2099 16:45"), "Expected dd/MM/yyyy HH:mm in: " + ex.getMessage());
        assertFalse(ex.getMessage().contains("2099-12-25T"), "Must not leak raw ISO timestamp");
        assertTrue(ex.getMessage().contains("Đạt 5 vi phạm tin giả"));
    }

    @Test
    @DisplayName("Case 4: AuthResponse (/api/v1/auth/me) exposes spamStrikes, suspendedUntil, suspendReason")
    void getUserProfileIncludesSuspensionAndStrikesMetadata() {
        LocalDateTime until = LocalDateTime.of(2099, 12, 25, 16, 45);
        User citizen = User.builder()
                .id(14L).email("citizen@gmail.com").fullName("Nguyễn Văn A")
                .role(Role.ROLE_CITIZEN).reputationScore(70).spamStrikes(3)
                .suspendedUntil(until).suspendReason("Spam liên tiếp")
                .build();
        when(userRepository.findById(14L)).thenReturn(Optional.of(citizen));

        AuthResponse profile = userService.getUserProfile(14L);

        assertEquals(70, profile.getReputationScore());
        assertEquals(3, profile.getSpamStrikes());
        assertEquals(until, profile.getSuspendedUntil());
        assertEquals("Spam liên tiếp", profile.getSuspendReason());
    }
}
