package com.roadvision.service;

import com.roadvision.dto.*;
import com.roadvision.entity.Incident;
import com.roadvision.entity.Team;
import com.roadvision.entity.User;
import com.roadvision.enums.Role;
import com.roadvision.enums.TeamType;
import com.roadvision.exception.BadRequestException;
import com.roadvision.exception.ResourceNotFoundException;
import com.roadvision.repository.IncidentRepository;
import com.roadvision.repository.TeamRepository;
import com.roadvision.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class TeamService {

    private final TeamRepository teamRepository;
    private final UserRepository userRepository;
    private final IncidentRepository incidentRepository;
    private final PasswordEncoder passwordEncoder;

    // ==================== QUẢN LÝ TỔ ĐỘI (TEAMS) ====================

    @Transactional(readOnly = true)
    public List<TeamResponse> getAllTeams() {
        List<Team> teams = teamRepository.findByIsActiveTrue();
        if (teams.isEmpty()) {
            return Collections.emptyList();
        }

        List<Long> teamIds = teams.stream().map(Team::getId).toList();

        // Batch query 1: Toàn bộ nhân sự của các đội (1 query thay vì N query)
        Map<Long, List<User>> membersByTeam = new HashMap<>();
        for (User member : userRepository.findByTeamIdIn(teamIds)) {
            if (member.getTeam() != null) {
                membersByTeam.computeIfAbsent(member.getTeam().getId(), k -> new ArrayList<>()).add(member);
            }
        }

        // Batch query 2: Toàn bộ sự cố đang hoạt động của các đội (1 query thay vì N query)
        Map<Long, List<Incident>> activeIncidentsByTeam = new HashMap<>();
        for (Incident inc : incidentRepository.findActiveIncidentsByTeamIds(teamIds)) {
            if (inc.getInspectionTeam() != null && teamIds.contains(inc.getInspectionTeam().getId())
                    && (inc.getStatus() == com.roadvision.enums.IncidentStatus.INSPECTION_ASSIGNED
                        || inc.getStatus() == com.roadvision.enums.IncidentStatus.INSPECTING)) {
                activeIncidentsByTeam.computeIfAbsent(inc.getInspectionTeam().getId(), k -> new ArrayList<>()).add(inc);
            }
            if (inc.getAssignedTeam() != null && teamIds.contains(inc.getAssignedTeam().getId())
                    && (inc.getStatus() == com.roadvision.enums.IncidentStatus.ASSIGNED
                        || inc.getStatus() == com.roadvision.enums.IncidentStatus.IN_PROGRESS
                        || inc.getStatus() == com.roadvision.enums.IncidentStatus.REWORK_REQUIRED)) {
                List<Incident> list = activeIncidentsByTeam.computeIfAbsent(inc.getAssignedTeam().getId(), k -> new ArrayList<>());
                if (list.stream().noneMatch(existing -> existing.getId().equals(inc.getId()))) {
                    list.add(inc);
                }
            }
        }

        return teams.stream()
                .map(team -> {
                    List<User> members = membersByTeam.getOrDefault(team.getId(), Collections.emptyList());
                    List<Incident> activeIncidents = activeIncidentsByTeam.getOrDefault(team.getId(), Collections.emptyList());
                    return buildTeamResponse(team, members, activeIncidents, (long) activeIncidents.size());
                })
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public TeamResponse getTeamById(Long id) {
        Team team = teamRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tổ đội có ID: " + id));
        return mapToTeamResponse(team);
    }

    /**
     * Lấy thông tin tổ đội hiện tại của nhân viên kỹ thuật đang đăng nhập.
     */
    @Transactional(readOnly = true)
    public TeamResponse getMyTeam(Long staffId) {
        User staff = userRepository.findById(staffId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản nhân viên."));
        if (staff.getTeam() == null) {
            throw new ResourceNotFoundException("Bạn hiện chưa được phân vào tổ đội nào.");
        }
        return mapToTeamResponse(staff.getTeam());
    }

    @Transactional
    public TeamResponse createTeam(TeamRequest request) {
        User leader = null;
        if (request.getLeaderId() != null) {
            leader = userRepository.findById(request.getLeaderId())
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tổ trưởng có ID: " + request.getLeaderId()));
        }

        Team team = Team.builder()
                .name(request.getName().trim())
                .teamType(request.getTeamType())
                .corridor(request.getCorridor())
                .zoneName(request.getZoneName())
                .description(request.getDescription())
                .baseLatitude(request.getBaseLatitude())
                .baseLongitude(request.getBaseLongitude())
                .baseAddress(request.getBaseAddress())
                .leader(leader)
                .isActive(request.getIsActive() != null ? request.getIsActive() : true)
                .build();

        Team saved = teamRepository.save(team);

        // Nếu chỉ định tổ trưởng, gán luôn user đó vào team và bật cờ isTeamLeader
        if (leader != null) {
            leader.setTeam(saved);
            leader.setIsTeamLeader(true);
            userRepository.save(leader);
        }

        // Gán các thành viên được chọn vào tổ đội
        if (request.getMemberIds() != null && !request.getMemberIds().isEmpty()) {
            for (Long mId : request.getMemberIds()) {
                if (leader != null && leader.getId().equals(mId)) continue;
                userRepository.findById(mId).ifPresent(u -> {
                    u.setTeam(saved);
                    u.setIsTeamLeader(false);
                    userRepository.save(u);
                });
            }
        }

        log.info("Tạo mới tổ đội thành công: {} (ID: {})", saved.getName(), saved.getId());
        return mapToTeamResponse(saved);
    }

    @Transactional
    public TeamResponse updateTeam(Long id, TeamRequest request) {
        Team team = teamRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tổ đội có ID: " + id));

        team.setName(request.getName().trim());
        team.setTeamType(request.getTeamType());
        team.setCorridor(request.getCorridor());
        team.setZoneName(request.getZoneName());
        team.setDescription(request.getDescription());
        team.setBaseLatitude(request.getBaseLatitude());
        team.setBaseLongitude(request.getBaseLongitude());
        team.setBaseAddress(request.getBaseAddress());
        if (request.getIsActive() != null) {
            team.setIsActive(request.getIsActive());
        }

        // Cập nhật tổ trưởng nếu có thay đổi
        if (request.getLeaderId() != null) {
            if (team.getLeader() == null || !team.getLeader().getId().equals(request.getLeaderId())) {
                // Hạ chức tổ trưởng cũ nếu có
                if (team.getLeader() != null) {
                    team.getLeader().setIsTeamLeader(false);
                    userRepository.save(team.getLeader());
                }

                User newLeader = userRepository.findById(request.getLeaderId())
                        .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tổ trưởng có ID: " + request.getLeaderId()));
                newLeader.setTeam(team);
                newLeader.setIsTeamLeader(true);
                userRepository.save(newLeader);
                team.setLeader(newLeader);
            }
        } else if (team.getLeader() != null) {
            team.getLeader().setIsTeamLeader(false);
            userRepository.save(team.getLeader());
            team.setLeader(null);
        }

        // Đồng bộ danh sách thành viên nếu request có truyền memberIds
        if (request.getMemberIds() != null) {
            List<User> curMembers = userRepository.findByTeamId(id);
            for (User cur : curMembers) {
                // Không gỡ tổ trưởng
                if (team.getLeader() != null && team.getLeader().getId().equals(cur.getId())) continue;
                if (!request.getMemberIds().contains(cur.getId())) {
                    cur.setTeam(null);
                    cur.setIsTeamLeader(false);
                    userRepository.save(cur);
                }
            }
            for (Long mId : request.getMemberIds()) {
                if (team.getLeader() != null && team.getLeader().getId().equals(mId)) continue;
                userRepository.findById(mId).ifPresent(u -> {
                    u.setTeam(team);
                    u.setIsTeamLeader(false);
                    userRepository.save(u);
                });
            }
        }

        Team updated = teamRepository.save(team);
        return mapToTeamResponse(updated);
    }

    @Transactional
    public void deleteTeam(Long id) {
        Team team = teamRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tổ đội có ID: " + id));

        // Rời toàn bộ thành viên ra khỏi team trước khi giải thể (trở thành nhân sự tự do)
        List<User> members = userRepository.findByTeamId(id);
        for (User u : members) {
            u.setTeam(null);
            u.setIsTeamLeader(false);
            userRepository.save(u);
        }

        team.setLeader(null);
        team.setIsActive(false);

        try {
            teamRepository.delete(team);
            log.info("Đã xóa vĩnh viễn tổ đội ID: {}", id);
        } catch (Exception ex) {
            // Trường hợp có hồ sơ sự cố lịch sử trỏ tới team này bằng khóa ngoại, chuyển sang giải thể an toàn (Soft Delete)
            teamRepository.save(team);
            log.warn("Tổ đội ID: {} có dữ liệu nhiệm vụ liên kết, đã giải thể và ngưng hoạt động an toàn", id);
        }
    }

    @Transactional
    public TeamResponse addMemberToTeam(Long teamId, Long staffId) {
        Team team = teamRepository.findById(teamId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tổ đội có ID: " + teamId));
        User staff = userRepository.findById(staffId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nhân viên có ID: " + staffId));

        if (staff.getRole() != Role.ROLE_STAFF) {
            throw new BadRequestException("Chỉ tài khoản Cán bộ kỹ thuật (ROLE_STAFF) mới có thể gán vào tổ đội");
        }

        // Nếu nhân viên đang là tổ trưởng của tổ đội khác, gỡ chức vụ tổ trưởng ở đội cũ
        if (staff.getTeam() != null && !staff.getTeam().getId().equals(teamId)) {
            Team oldTeam = staff.getTeam();
            if (oldTeam.getLeader() != null && oldTeam.getLeader().getId().equals(staff.getId())) {
                oldTeam.setLeader(null);
                teamRepository.save(oldTeam);
            }
        }

        staff.setTeam(team);
        staff.setIsTeamLeader(false);
        userRepository.save(staff);

        log.info("Đã thêm nhân viên {} vào tổ đội {}", staff.getFullName(), team.getName());
        return mapToTeamResponse(team);
    }

    @Transactional
    public TeamResponse removeMemberFromTeam(Long teamId, Long staffId) {
        Team team = teamRepository.findById(teamId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tổ đội có ID: " + teamId));
        User staff = userRepository.findById(staffId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nhân viên có ID: " + staffId));

        if (staff.getTeam() == null || !staff.getTeam().getId().equals(teamId)) {
            throw new BadRequestException("Nhân viên này không thuộc tổ đội " + team.getName());
        }

        if (team.getLeader() != null && team.getLeader().getId().equals(staff.getId())) {
            team.setLeader(null);
            teamRepository.save(team);
        }

        staff.setTeam(null);
        staff.setIsTeamLeader(false);
        userRepository.save(staff);

        log.info("Đã đưa nhân viên {} ra khỏi tổ đội {}", staff.getFullName(), team.getName());
        return mapToTeamResponse(team);
    }

    @Transactional
    public TeamResponse setTeamLeader(Long teamId, Long staffId) {
        Team team = teamRepository.findById(teamId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tổ đội có ID: " + teamId));
        User staff = userRepository.findById(staffId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nhân viên có ID: " + staffId));

        if (staff.getRole() != Role.ROLE_STAFF) {
            throw new BadRequestException("Chỉ tài khoản Cán bộ kỹ thuật (ROLE_STAFF) mới có thể làm tổ trưởng");
        }

        // Đảm bảo nhân viên thuộc tổ đội này
        staff.setTeam(team);
        staff.setIsTeamLeader(true);

        // Hạ cờ tổ trưởng cũ nếu có
        if (team.getLeader() != null && !team.getLeader().getId().equals(staff.getId())) {
            User oldLeader = team.getLeader();
            oldLeader.setIsTeamLeader(false);
            userRepository.save(oldLeader);
        }

        team.setLeader(staff);
        userRepository.save(staff);
        Team updated = teamRepository.save(team);

        log.info("Đã chỉ định {} làm tổ trưởng cho {}", staff.getFullName(), team.getName());
        return mapToTeamResponse(updated);
    }

    // ==================== QUẢN LÝ NHÂN VIÊN (STAFF) ====================

    @Transactional(readOnly = true)
    public List<StaffResponse> getAllStaff(Long teamId, TeamType teamType, Boolean isActive) {
        List<User> staffList = userRepository.findByRole(Role.ROLE_STAFF);

        return staffList.stream()
                .filter(u -> teamId == null || (u.getTeam() != null && u.getTeam().getId().equals(teamId)))
                .filter(u -> teamType == null || (u.getTeam() != null && u.getTeam().getTeamType() == teamType))
                .filter(u -> isActive == null || u.getIsActive().equals(isActive))
                .map(this::mapToStaffResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public StaffResponse getStaffById(Long id) {
        User staff = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nhân viên có ID: " + id));
        if (staff.getRole() != Role.ROLE_STAFF) {
            throw new BadRequestException("Người dùng ID " + id + " không phải là nhân viên kỹ thuật");
        }
        return mapToStaffResponse(staff);
    }

    @Transactional
    public StaffResponse createStaff(StaffCreateRequest request) {
        if (userRepository.existsByEmail(request.getEmail().trim())) {
            throw new BadRequestException("Email " + request.getEmail() + " đã tồn tại trong hệ thống");
        }

        Team team = null;
        if (request.getTeamId() != null) {
            team = teamRepository.findById(request.getTeamId())
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tổ đội có ID: " + request.getTeamId()));
        }

        String rawPassword = (request.getPassword() != null && !request.getPassword().trim().isEmpty())
                ? request.getPassword().trim()
                : "12345678";

        String corridor = request.getCorridor();
        String zoneName = request.getZoneName();
        if (team != null) {
            corridor = team.getCorridor();
            zoneName = team.getZoneName();
        }

        User staff = User.builder()
                .fullName(request.getFullName().trim())
                .email(request.getEmail().trim().toLowerCase())
                .password(passwordEncoder.encode(rawPassword))
                .phone(request.getPhone() != null ? request.getPhone().trim() : null)
                .role(Role.ROLE_STAFF)
                .team(team)
                .isTeamLeader(request.getIsTeamLeader() != null ? request.getIsTeamLeader() : false)
                .specialization(request.getSpecialization())
                .corridor(corridor)
                .zoneName(zoneName)
                .isActive(true)
                .build();

        User saved = userRepository.save(staff);

        // Nếu đặt làm tổ trưởng, cập nhật luôn vào team và chuyển tổ trưởng cũ về làm thành viên thường
        if (team != null && Boolean.TRUE.equals(request.getIsTeamLeader())) {
            if (team.getLeader() != null && !team.getLeader().getId().equals(saved.getId())) {
                User oldLeader = team.getLeader();
                oldLeader.setIsTeamLeader(false);
                userRepository.save(oldLeader);
            }
            team.setLeader(saved);
            teamRepository.save(team);
        }

        log.info("Tạo mới nhân viên kỹ thuật thành công: {} ({})", saved.getFullName(), saved.getEmail());
        return mapToStaffResponse(saved);
    }

    @Transactional
    public StaffResponse updateStaff(Long id, StaffUpdateRequest request) {
        User staff = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nhân viên có ID: " + id));

        if (staff.getRole() != Role.ROLE_STAFF) {
            throw new BadRequestException("Người dùng ID " + id + " không phải là nhân viên");
        }

        staff.setFullName(request.getFullName().trim());
        staff.setPhone(request.getPhone() != null ? request.getPhone().trim() : null);
        staff.setSpecialization(request.getSpecialization());
        if (request.getCorridor() != null) {
            staff.setCorridor(request.getCorridor());
        }
        if (request.getZoneName() != null) {
            staff.setZoneName(request.getZoneName());
        }
        if (request.getIsActive() != null) {
            staff.setIsActive(request.getIsActive());
        }

        // Cập nhật tổ đội
        if (request.getTeamId() != null) {
            if (staff.getTeam() == null || !staff.getTeam().getId().equals(request.getTeamId())) {
                Team newTeam = teamRepository.findById(request.getTeamId())
                        .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tổ đội có ID: " + request.getTeamId()));
                staff.setTeam(newTeam);
                staff.setCorridor(newTeam.getCorridor());
                staff.setZoneName(newTeam.getZoneName());
            }
        } else {
            staff.setTeam(null);
            staff.setIsTeamLeader(false);
        }

        if (request.getIsTeamLeader() != null) {
            staff.setIsTeamLeader(request.getIsTeamLeader());
            if (staff.getTeam() != null && request.getIsTeamLeader()) {
                Team curTeam = staff.getTeam();
                if (curTeam.getLeader() != null && !curTeam.getLeader().getId().equals(staff.getId())) {
                    User oldLeader = curTeam.getLeader();
                    oldLeader.setIsTeamLeader(false);
                    userRepository.save(oldLeader);
                }
                curTeam.setLeader(staff);
                teamRepository.save(curTeam);
            }
        }

        User updated = userRepository.save(staff);
        return mapToStaffResponse(updated);
    }

    @Transactional
    public StaffResponse toggleStaffStatus(Long id) {
        User staff = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy nhân viên có ID: " + id));

        staff.setIsActive(!Boolean.TRUE.equals(staff.getIsActive()));
        User updated = userRepository.save(staff);
        log.info("Cập nhật trạng thái nhân viên ID {}: active = {}", id, updated.getIsActive());
        return mapToStaffResponse(updated);
    }

    // ==================== MAPPERS ====================

    private TeamResponse mapToTeamResponse(Team team) {
        List<User> members = userRepository.findByTeamId(team.getId());
        List<Incident> activeIncidents = incidentRepository.findActiveIncidentsByTeamId(team.getId());
        return buildTeamResponse(team, members, activeIncidents, null);
    }

    private TeamResponse buildTeamResponse(Team team, List<User> members, List<Incident> activeIncidents, Long precomputedTeamTaskCount) {
        List<StaffResponse> memberResponses = members.stream()
                .map(member -> mapToStaffResponse(member, precomputedTeamTaskCount))
                .collect(Collectors.toList());

        Long leaderId = null;
        String leaderName = null;
        String leaderPhone = null;

        if (team.getLeader() != null) {
            leaderId = team.getLeader().getId();
            leaderName = team.getLeader().getFullName();
            leaderPhone = team.getLeader().getPhone();
        } else {
            // Thử tìm thành viên có isTeamLeader = true
            User leaderMember = members.stream()
                    .filter(u -> Boolean.TRUE.equals(u.getIsTeamLeader()))
                    .findFirst()
                    .orElse(null);
            if (leaderMember != null) {
                leaderId = leaderMember.getId();
                leaderName = leaderMember.getFullName();
                leaderPhone = leaderMember.getPhone();
            }
        }

        int activeCount = activeIncidents != null ? activeIncidents.size() : 0;
        String availability = Boolean.FALSE.equals(team.getIsActive()) ? "INACTIVE"
                : (activeCount == 0 ? "AVAILABLE" : (activeCount >= 3 ? "OVERLOADED" : "BUSY"));

        String currentTicket = (activeIncidents != null && !activeIncidents.isEmpty())
                ? activeIncidents.get(0).getTicketCode() : null;
        String currentTitle = (activeIncidents != null && !activeIncidents.isEmpty())
                ? activeIncidents.get(0).getTitle() : null;

        List<TeamActiveTaskDto> activeTasks = (activeIncidents != null) ? activeIncidents.stream()
                .map(inc -> TeamActiveTaskDto.builder()
                        .id(inc.getId())
                        .ticketCode(inc.getTicketCode())
                        .title(inc.getTitle())
                        .address(inc.getAddress())
                        .category(inc.getCategory())
                        .status(inc.getStatus())
                        .severity(inc.getSeverity())
                        .plannedDeadline(inc.getPlannedDeadline())
                        .createdAt(inc.getCreatedAt())
                        .build())
                .collect(Collectors.toList()) : new ArrayList<>();

        return TeamResponse.builder()
                .id(team.getId())
                .name(team.getName())
                .teamType(team.getTeamType())
                .corridor(team.getCorridor())
                .zoneName(team.getZoneName())
                .description(team.getDescription())
                .baseLatitude(team.getBaseLatitude())
                .baseLongitude(team.getBaseLongitude())
                .baseAddress(team.getBaseAddress())
                .isActive(team.getIsActive())
                .memberCount(members.size())
                .leaderId(leaderId)
                .leaderName(leaderName)
                .leaderPhone(leaderPhone)
                .members(memberResponses)
                .activeTaskCount(activeCount)
                .availabilityStatus(availability)
                .currentActiveIncidentTicket(currentTicket)
                .currentActiveIncidentTitle(currentTitle)
                .activeTasks(activeTasks)
                .createdAt(team.getCreatedAt())
                .updatedAt(team.getUpdatedAt())
                .build();
    }

    private StaffResponse mapToStaffResponse(User staff) {
        return mapToStaffResponse(staff, null);
    }

    private StaffResponse mapToStaffResponse(User staff, Long precomputedActiveTasks) {
        Long activeTasks = precomputedActiveTasks != null
                ? precomputedActiveTasks
                : incidentRepository.countActiveTasksByStaffId(staff.getId());

        Long teamId = null;
        String teamName = null;
        TeamType teamType = null;
        String corridor = staff.getCorridor();
        String zoneName = staff.getZoneName();

        if (staff.getTeam() != null) {
            teamId = staff.getTeam().getId();
            teamName = staff.getTeam().getName();
            teamType = staff.getTeam().getTeamType();
            if (staff.getTeam().getCorridor() != null) {
                corridor = staff.getTeam().getCorridor();
            }
            if (staff.getTeam().getZoneName() != null) {
                zoneName = staff.getTeam().getZoneName();
            }
        }

        return StaffResponse.builder()
                .id(staff.getId())
                .fullName(staff.getFullName())
                .email(staff.getEmail())
                .phone(staff.getPhone())
                .role(staff.getRole())
                .isActive(staff.getIsActive())
                .teamId(teamId)
                .teamName(teamName)
                .teamType(teamType)
                .corridor(corridor)
                .zoneName(zoneName)
                .isTeamLeader(Boolean.TRUE.equals(staff.getIsTeamLeader()))
                .specialization(staff.getSpecialization())
                .activeTasksCount(activeTasks)
                .createdAt(staff.getCreatedAt())
                .build();
    }
}
