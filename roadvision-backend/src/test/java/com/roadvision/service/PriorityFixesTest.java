package com.roadvision.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.roadvision.dto.DisputeRequest;
import com.roadvision.dto.RejectionRequest;
import com.roadvision.entity.Incident;
import com.roadvision.entity.User;
import com.roadvision.enums.IncidentStatus;
import com.roadvision.enums.Role;
import com.roadvision.exception.BadRequestException;
import com.roadvision.repository.*;
import com.roadvision.security.PublicIpRateLimiter;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockHttpServletRequest;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PriorityFixesTest {

    @Mock private IncidentRepository incidentRepository;
    @Mock private AiDetectionRepository aiDetectionRepository;
    @Mock private AssignmentRepository assignmentRepository;
    @Mock private ResolutionRepository resolutionRepository;
    @Mock private IncidentUpvoteRepository incidentUpvoteRepository;
    @Mock private FeedbackRepository feedbackRepository;
    @Mock private UserRepository userRepository;
    @Mock private TeamRepository teamRepository;
    @Mock private IncidentInspectionRepository incidentInspectionRepository;
    @Mock private IncidentEvidenceRepository incidentEvidenceRepository;
    @Mock private FileStorageService fileStorageService;
    @Mock private AiInferenceService aiInferenceService;
    @Mock private NotificationService notificationService;
    @Mock private UserReputationTransactionRepository reputationTransactionRepository;
    @Mock private UserViolationRepository violationRepository;
    @Mock private IncidentAuditLogRepository incidentAuditLogRepository;
    @Mock private SystemSettingService systemSettingService;
    @Mock private ObjectMapper objectMapper;

    @InjectMocks
    private IncidentService incidentService;

    @Test
    void testPublicIpRateLimiterBlocksBurst() {
        PublicIpRateLimiter limiter = new PublicIpRateLimiter();
        MockHttpServletRequest req = new MockHttpServletRequest();
        req.setRemoteAddr("10.0.0.5");

        assertTrue(limiter.tryAcquire("ai-chat", req, 2, 60_000L));
        assertTrue(limiter.tryAcquire("ai-chat", req, 2, 60_000L));
        assertFalse(limiter.tryAcquire("ai-chat", req, 2, 60_000L));
    }

    @Test
    void testWithdrawSetsWithdrawnStatusAndBlocksAfterVerified() {
        User citizen = User.builder().id(10L).email("c@test.vn").role(Role.ROLE_CITIZEN).build();
        Incident inc = Incident.builder().id(1L).ticketCode("RC-1001").citizen(citizen).status(IncidentStatus.SUBMITTED).build();

        when(incidentRepository.findById(1L)).thenReturn(Optional.of(inc));
        when(incidentRepository.save(any(Incident.class))).thenAnswer(inv -> inv.getArgument(0));

        var res = incidentService.withdrawCitizenIncident(1L, 10L);
        assertEquals(IncidentStatus.WITHDRAWN, res.getStatus());

        inc.setStatus(IncidentStatus.VERIFIED);
        assertThrows(BadRequestException.class, () -> incidentService.withdrawCitizenIncident(1L, 10L));
    }

    @Test
    void testDuplicateRejectSetsDuplicateStatusWithoutStrike() {
        User citizen = User.builder().id(10L).email("c@test.vn").reputationScore(500).spamStrikes(0).build();
        Incident inc = Incident.builder().id(2L).ticketCode("RC-1002").citizen(citizen).status(IncidentStatus.AI_ANALYZED).build();

        when(incidentRepository.findById(2L)).thenReturn(Optional.of(inc));
        when(incidentRepository.save(any(Incident.class))).thenAnswer(inv -> inv.getArgument(0));

        RejectionRequest req = new RejectionRequest();
        req.setRejectionReason("Trùng lặp sự cố đã báo trước đó");
        var res = incidentService.rejectIncident(2L, req);

        assertEquals(IncidentStatus.DUPLICATE, res.getStatus());
        assertEquals(0, citizen.getSpamStrikes());
        assertEquals(500, citizen.getReputationScore());
    }

    @Test
    void testDisputeAndAdminResolveDisputeFlow() {
        User citizen = User.builder().id(10L).email("c@test.vn").role(Role.ROLE_CITIZEN).build();
        Incident inc = Incident.builder().id(3L).ticketCode("RC-1003").citizen(citizen).status(IncidentStatus.CLOSED).build();

        when(incidentRepository.findById(3L)).thenReturn(Optional.of(inc));
        when(incidentRepository.save(any(Incident.class))).thenAnswer(inv -> inv.getArgument(0));

        DisputeRequest dReq = new DisputeRequest();
        dReq.setReason("Mặt đường vẫn bị lún sau sửa");
        var disputed = incidentService.disputeIncident(3L, dReq, 10L, Role.ROLE_CITIZEN);
        assertEquals(IncidentStatus.DISPUTED, disputed.getStatus());

        var reopened = incidentService.resolveDispute(3L, "REOPEN", "Thi công lại ngay", 1L);
        assertEquals(IncidentStatus.REWORK_REQUIRED, reopened.getStatus());
        assertEquals(1, inc.getReworkCount());

        inc.setStatus(IncidentStatus.DISPUTED);
        var dismissed = incidentService.resolveDispute(3L, "DISMISS", "Đã kiểm tra đạt chuẩn", 1L);
        assertEquals(IncidentStatus.CLOSED, dismissed.getStatus());
    }
}
