package com.roadvision.service;

import com.roadvision.dto.TeamResponse;
import com.roadvision.entity.Incident;
import com.roadvision.entity.Team;
import com.roadvision.entity.User;
import com.roadvision.enums.IncidentStatus;
import com.roadvision.enums.Role;
import com.roadvision.enums.Severity;
import com.roadvision.enums.TeamType;
import com.roadvision.exception.ResourceNotFoundException;
import com.roadvision.repository.IncidentRepository;
import com.roadvision.repository.TeamRepository;
import com.roadvision.repository.UserRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("Kiểm thử TeamService.getMyTeam cho nhân viên kỹ thuật")
class StaffTeamServiceTest {

    @Mock
    private TeamRepository teamRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private IncidentRepository incidentRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @InjectMocks
    private TeamService teamService;

    @Test
    @DisplayName("Trả về đầy đủ thông tin tổ đội, thành viên và việc đang làm khi nhân viên thuộc một tổ")
    void getMyTeam_returnsTeamResponseWithMembersAndTasks() {
        User leader = User.builder()
                .id(10L)
                .fullName("Nguyễn Văn A")
                .email("lead@roadvision.vn")
                .phone("0901112222")
                .role(Role.ROLE_STAFF)
                .isActive(true)
                .isTeamLeader(true)
                .specialization("Sửa chữa mặt đường")
                .build();

        User member = User.builder()
                .id(11L)
                .fullName("Trần Văn B")
                .email("staff@roadvision.vn")
                .phone("0903334444")
                .role(Role.ROLE_STAFF)
                .isActive(true)
                .isTeamLeader(false)
                .specialization("Trải thảm nhựa")
                .build();

        Team team = Team.builder()
                .id(5L)
                .name("Đội Thi Công 1")
                .teamType(TeamType.CONSTRUCTION)
                .zoneName("Đà Nẵng")
                .corridor("Khu vực Trung tâm")
                .baseAddress("123 Lê Duẩn, Hải Châu, Đà Nẵng")
                .baseLatitude(16.0712)
                .baseLongitude(108.2205)
                .leader(leader)
                .isActive(true)
                .build();

        leader.setTeam(team);
        member.setTeam(team);

        Incident activeTask = Incident.builder()
                .id(101L)
                .ticketCode("RC-0101")
                .title("Ổ gà đường Lê Duẩn")
                .status(IncidentStatus.IN_PROGRESS)
                .severity(Severity.HIGH)
                .build();

        when(userRepository.findById(11L)).thenReturn(Optional.of(member));
        when(userRepository.findByTeamId(5L)).thenReturn(List.of(leader, member));
        when(incidentRepository.countActiveTasksByStaffId(10L)).thenReturn(1L);
        when(incidentRepository.countActiveTasksByStaffId(11L)).thenReturn(1L);
        when(incidentRepository.findActiveIncidentsByTeamId(5L)).thenReturn(List.of(activeTask));

        TeamResponse response = teamService.getMyTeam(11L);

        assertEquals(5L, response.getId());
        assertEquals("Đội Thi Công 1", response.getName());
        assertEquals(TeamType.CONSTRUCTION, response.getTeamType());
        assertEquals("Nguyễn Văn A", response.getLeaderName());
        assertEquals(2, response.getMemberCount());
        assertEquals(1, response.getActiveTaskCount());
        assertEquals("BUSY", response.getAvailabilityStatus());
        assertEquals(1, response.getActiveTasks().size());
        assertEquals("RC-0101", response.getActiveTasks().get(0).getTicketCode());
    }

    @Test
    @DisplayName("Ném ResourceNotFoundException khi nhân viên chưa được phân vào tổ đội nào")
    void getMyTeam_throwsWhenStaffHasNoTeam() {
        User unassigned = User.builder()
                .id(12L)
                .fullName("Nhân viên tự do")
                .email("free@roadvision.vn")
                .role(Role.ROLE_STAFF)
                .team(null)
                .build();

        when(userRepository.findById(12L)).thenReturn(Optional.of(unassigned));

        ResourceNotFoundException ex = assertThrows(
                ResourceNotFoundException.class,
                () -> teamService.getMyTeam(12L)
        );
        assertTrue(ex.getMessage().contains("chưa được phân vào tổ đội"));
    }
}
