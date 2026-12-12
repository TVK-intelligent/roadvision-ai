package com.roadvision.service;

import com.roadvision.dto.RegisterRequest;
import com.roadvision.dto.RejectionRequest;
import com.roadvision.entity.Incident;
import com.roadvision.entity.Notification;
import com.roadvision.entity.Team;
import com.roadvision.entity.User;
import com.roadvision.enums.IncidentStatus;
import com.roadvision.enums.Role;
import com.roadvision.exception.BadRequestException;
import com.roadvision.repository.*;
import com.roadvision.security.JwtTokenProvider;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SecurityAndAccessControlFixTest {

    @Mock private UserRepository userRepository;
    @Mock private TeamRepository teamRepository;
    @Mock private UserReputationTransactionRepository reputationTransactionRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private JwtTokenProvider jwtTokenProvider;
    @Mock private AuthenticationManager authenticationManager;
    @Mock private UserDetailsService userDetailsService;

    @InjectMocks private UserService userService;

    @Mock private NotificationRepository notificationRepository;
    @Mock private org.springframework.messaging.simp.SimpMessagingTemplate messagingTemplate;
    @InjectMocks private NotificationService notificationService;

    @Mock private IncidentRepository incidentRepository;
    @Mock private IncidentUpvoteRepository incidentUpvoteRepository;
    @InjectMocks private IncidentService incidentService;

    @Test
    @DisplayName("DEF-002: Public register always creates ROLE_CITIZEN and normalizes email")
    void registerAlwaysAssignsCitizenRole() {
        RegisterRequest req = RegisterRequest.builder()
                .email("  NewUser@Example.com ")
                .password("secret123")
                .fullName("Nguyen Van A")
                .phone("0901234567")
                .build();

        when(userRepository.existsByEmail(anyString())).thenReturn(false);
        when(passwordEncoder.encode("secret123")).thenReturn("encoded");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(99L);
            return u;
        });
        UserDetails mockDetails = mock(UserDetails.class);
        when(userDetailsService.loadUserByUsername("newuser@example.com")).thenReturn(mockDetails);
        when(jwtTokenProvider.generateToken(eq(mockDetails), eq(99L), eq("ROLE_CITIZEN"), eq("Nguyen Van A")))
                .thenReturn("jwt-token");

        var res = userService.register(req);

        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(captor.capture());
        assertEquals(Role.ROLE_CITIZEN, captor.getValue().getRole());
        assertEquals("newuser@example.com", captor.getValue().getEmail());
        assertEquals(Role.ROLE_CITIZEN, res.getRole());
    }

    @Test
    @DisplayName("DEF-010: Notification markAsRead blocks IDOR from another user")
    void markAsReadBlocksUnauthorizedUser() {
        Notification adminNoti = Notification.builder()
                .id(10L)
                .title("Admin Alert")
                .message("Secret")
                .type("URGENT")
                .targetRole("ROLE_ADMIN")
                .targetUserId(null)
                .isRead(false)
                .build();
        when(notificationRepository.findById(10L)).thenReturn(Optional.of(adminNoti));

        assertThrows(AccessDeniedException.class,
                () -> notificationService.markAsRead(10L, 42L, "ROLE_CITIZEN"));
        verify(notificationRepository, never()).save(any());
    }

    @Test
    @DisplayName("DEF-010: Notification markAsRead allows owner")
    void markAsReadAllowsOwner() {
        Notification userNoti = Notification.builder()
                .id(11L)
                .title("User Alert")
                .message("Hello")
                .type("INFO")
                .targetUserId(42L)
                .isRead(false)
                .build();
        when(notificationRepository.findById(11L)).thenReturn(Optional.of(userNoti));

        notificationService.markAsRead(11L, 42L, "ROLE_CITIZEN");
        assertTrue(userNoti.isRead());
        verify(notificationRepository).save(userNoti);
    }

    @Test
    @DisplayName("DEF-003: ROLE_STAFF cannot set CLOSED via updateStatus")
    void staffCannotSetClosedViaUpdateStatus() {
        Team team = Team.builder().id(1L).name("Team A").build();
        User staff = User.builder().id(5L).role(Role.ROLE_STAFF).team(team).build();
        Incident inc = Incident.builder().id(100L).status(IncidentStatus.ASSIGNED).assignedTeam(team).build();

        when(incidentRepository.findById(100L)).thenReturn(Optional.of(inc));
        when(userRepository.findById(5L)).thenReturn(Optional.of(staff));

        assertThrows(AccessDeniedException.class,
                () -> incidentService.updateStatus(100L, IncidentStatus.CLOSED, 5L));
    }

    @Test
    @DisplayName("DEF-003: Unassigned ROLE_STAFF cannot set IN_PROGRESS via updateStatus")
    void unassignedStaffCannotStartProgress() {
        Team teamA = Team.builder().id(1L).name("Team A").build();
        Team teamB = Team.builder().id(2L).name("Team B").build();
        User staffB = User.builder().id(6L).role(Role.ROLE_STAFF).team(teamB).build();
        Incident inc = Incident.builder().id(101L).status(IncidentStatus.ASSIGNED).assignedTeam(teamA).build();

        when(incidentRepository.findById(101L)).thenReturn(Optional.of(inc));
        when(userRepository.findById(6L)).thenReturn(Optional.of(staffB));

        assertThrows(AccessDeniedException.class,
                () -> incidentService.updateStatus(101L, IncidentStatus.IN_PROGRESS, 6L));
    }

    @Test
    @DisplayName("DEF-013: Cannot reject an already CLOSED incident")
    void rejectClosedIncidentThrowsBadRequest() {
        Incident inc = Incident.builder().id(102L).status(IncidentStatus.CLOSED).build();
        when(incidentRepository.findById(102L)).thenReturn(Optional.of(inc));

        RejectionRequest req = new RejectionRequest();
        req.setRejectionReason("Invalid rejection attempt on closed ticket");

        assertThrows(BadRequestException.class,
                () -> incidentService.rejectIncident(102L, req));
    }

    @Test
    @DisplayName("DEF-013: Citizen cannot upvote own or CLOSED incident")
    void upvoteGuardBlocksOwnAndClosedIncident() {
        User citizen = User.builder().id(20L).role(Role.ROLE_CITIZEN).build();
        Incident ownInc = Incident.builder().id(103L).status(IncidentStatus.AI_ANALYZED).citizen(citizen).build();
        Incident closedInc = Incident.builder().id(104L).status(IncidentStatus.CLOSED).build();

        when(incidentRepository.findById(103L)).thenReturn(Optional.of(ownInc));
        when(incidentRepository.findById(104L)).thenReturn(Optional.of(closedInc));

        assertThrows(BadRequestException.class, () -> incidentService.upvoteIncident(103L, 20L));
        assertThrows(BadRequestException.class, () -> incidentService.upvoteIncident(104L, 21L));
    }
}
