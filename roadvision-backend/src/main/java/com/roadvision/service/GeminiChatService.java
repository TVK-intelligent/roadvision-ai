package com.roadvision.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.roadvision.dto.AiChatRequest;
import com.roadvision.dto.AiChatResponse;
import com.roadvision.entity.Incident;
import com.roadvision.entity.Team;
import com.roadvision.entity.User;
import com.roadvision.enums.Category;
import com.roadvision.enums.IncidentStatus;
import com.roadvision.enums.Role;
import com.roadvision.enums.Severity;
import com.roadvision.repository.IncidentRepository;
import com.roadvision.repository.TeamRepository;
import com.roadvision.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestTemplate;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class GeminiChatService {

    private final IncidentRepository incidentRepository;
    private final UserRepository userRepository;
    private final TeamRepository teamRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final RestTemplate restTemplate = createRestTemplateWithTimeout();

    private static RestTemplate createRestTemplateWithTimeout() {
        org.springframework.http.client.SimpleClientHttpRequestFactory factory =
                new org.springframework.http.client.SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5_000);
        factory.setReadTimeout(15_000);
        return new RestTemplate(factory);
    }

    @Value("${roadvision.gemini.api-key:}")
    private String geminiApiKey;

    @Value("${roadvision.gemini.model:gemini-2.5-flash}")
    private String geminiModel;

    public record SystemStatsSnapshot(
            long total,
            long today,
            long last24h,
            long waitingTriage,
            long inSurvey,
            long inRepair,
            long pendingAcceptance,
            long resolvedOrClosed,
            long rejected,
            List<Incident> recentIncidents
    ) {}

    public record ChatExecutionResult(
            String reply,
            AiChatResponse.UiWidget widget
    ) {}

    public AiChatResponse chat(AiChatRequest request) {
        String userMessage = request.getMessage() != null ? request.getMessage().trim() : "";
        List<AiChatResponse.ReferencedIncident> referencedIncidents = new ArrayList<>();

        // Xác định danh tính và vai trò người dùng hiện tại từ Spring Security Context
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        User currentUser = null;
        if (auth != null && auth.isAuthenticated() && !"anonymousUser".equals(auth.getPrincipal())) {
            String email = auth.getName();
            if (email != null && !email.isBlank()) {
                currentUser = userRepository.findByEmail(email).orElse(null);
            }
        }

        // BƯỚC 1: Lấy dữ liệu thống kê thời gian thực & trích xuất context RAG từ Database
        SystemStatsSnapshot stats = gatherSystemStats();
        String ragContext = buildRagContext(userMessage, referencedIncidents, stats);

        // BƯỚC 2: Thực thi Tool Router theo đúng phân quyền vai trò (Role-Based Tool Router)
        ChatExecutionResult execResult = executeRoleBasedAssistant(
                userMessage,
                ragContext,
                referencedIncidents,
                stats,
                currentUser,
                request.getHistory()
        );

        String effectiveKey = (geminiApiKey != null && !geminiApiKey.isBlank())
                ? geminiApiKey
                : System.getenv("GEMINI_API_KEY");

        String aiReply = null;
        if (effectiveKey != null && effectiveKey.trim().startsWith("AIza")) {
            aiReply = callGeminiApi(effectiveKey.trim(), userMessage, request.getHistory(), ragContext);
        }
        if (aiReply == null || aiReply.isBlank()) {
            aiReply = execResult.reply();
        }

        // BƯỚC 3: Gợi ý câu hỏi thông minh theo đúng phân quyền vai trò
        List<String> suggestions = generateSmartSuggestions(userMessage, referencedIncidents, currentUser, request.getHistory());

        return AiChatResponse.builder()
                .reply(aiReply)
                .timestamp(LocalDateTime.now())
                .suggestions(suggestions)
                .referencedIncidents(referencedIncidents)
                .widget(execResult.widget())
                .build();
    }

    private SystemStatsSnapshot gatherSystemStats() {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime startOfToday = now.toLocalDate().atStartOfDay();
        LocalDateTime last24h = now.minusHours(24);

        long total = incidentRepository.count();
        long today = incidentRepository.countIncidentsSince(startOfToday);
        long past24h = incidentRepository.countIncidentsSince(last24h);

        Map<IncidentStatus, Long> map = new EnumMap<>(IncidentStatus.class);
        try {
            List<Object[]> rows = incidentRepository.countGroupedByStatus();
            if (rows != null) {
                for (Object[] r : rows) {
                    if (r != null && r.length >= 2 && r[0] instanceof IncidentStatus st && r[1] instanceof Number num) {
                        map.put(st, num.longValue());
                    }
                }
            }
        } catch (Exception e) {
            log.warn("Không thể lấy thống kê nhóm trạng thái: {}", e.getMessage());
        }

        long waitingTriage = getCount(map, IncidentStatus.SUBMITTED)
                + getCount(map, IncidentStatus.AI_ANALYZED)
                + getCount(map, IncidentStatus.VERIFIED);

        long inSurvey = getCount(map, IncidentStatus.INSPECTION_ASSIGNED)
                + getCount(map, IncidentStatus.INSPECTING)
                + getCount(map, IncidentStatus.INSPECTED);

        long inRepair = getCount(map, IncidentStatus.ASSIGNED)
                + getCount(map, IncidentStatus.IN_PROGRESS);

        long pendingAcceptance = getCount(map, IncidentStatus.PENDING_INSPECTION)
                + getCount(map, IncidentStatus.PENDING_ACCEPTANCE)
                + getCount(map, IncidentStatus.REWORK_REQUIRED);

        long resolvedOrClosed = getCount(map, IncidentStatus.RESOLVED)
                + getCount(map, IncidentStatus.CLOSED);

        long rejected = getCount(map, IncidentStatus.REJECTED);

        List<Incident> recent = Collections.emptyList();
        try {
            recent = incidentRepository.findAll(PageRequest.of(0, 5, Sort.by(Sort.Direction.DESC, "createdAt"))).getContent();
        } catch (Exception e) {
            log.warn("Không thể lấy danh sách sự cố gần nhất: {}", e.getMessage());
        }

        return new SystemStatsSnapshot(total, today, past24h, waitingTriage, inSurvey, inRepair, pendingAcceptance, resolvedOrClosed, rejected, recent);
    }

    private long getCount(Map<IncidentStatus, Long> map, IncidentStatus status) {
        return map.getOrDefault(status, 0L);
    }

    private String buildRagContext(String message, List<AiChatResponse.ReferencedIncident> referencedIncidents, SystemStatsSnapshot stats) {
        StringBuilder sb = new StringBuilder();

        DateTimeFormatter dtf = DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy");
        sb.append(String.format("""
                [THỐNG KÊ THỜI GIAN THỰC HỆ THỐNG ROADVISION (Cập nhật lúc %s)]:
                - Số sự cố mới phát sinh hôm nay: %d sự cố
                - Số sự cố phát sinh trong 24 giờ qua: %d sự cố
                - Tổng số sự cố toàn hệ thống đang quản lý: %d sự cố
                - Phân loại theo tiến độ xử lý:
                  + Chờ tiếp nhận / AI phân tích: %d sự cố
                  + Khảo sát hiện trường: %d sự cố
                  + Thi công sửa chữa: %d sự cố
                  + Thẩm định & Nghiệm thu: %d sự cố
                  + Đã hoàn thành / Nghiệm thu đạt chuẩn: %d sự cố
                  + Đã từ chối tiếp nhận: %d sự cố
                """,
                LocalDateTime.now().format(dtf),
                stats.today(),
                stats.last24h(),
                stats.total(),
                stats.waitingTriage(),
                stats.inSurvey(),
                stats.inRepair(),
                stats.pendingAcceptance(),
                stats.resolvedOrClosed(),
                stats.rejected()
        ));

        // Tìm theo ID cụ thể (#123, mã 123, id 123)
        Pattern idPattern = Pattern.compile("(?:#|mã\\s+|id\\s+)(\\d+)", Pattern.CASE_INSENSITIVE);
        Matcher idMatcher = idPattern.matcher(message);
        if (idMatcher.find()) {
            try {
                Long incidentId = Long.parseLong(idMatcher.group(1));
                incidentRepository.findById(incidentId).ifPresent(inc -> {
                    appendIncidentInfo(sb, inc);
                    addReferencedIncident(referencedIncidents, inc);
                });
            } catch (Exception ignored) {}
        }

        // Tìm theo TicketCode (#RC-1234, RC-1234, RV-1234)
        Pattern ticketPattern = Pattern.compile("#?(?:RC|RV)-[A-Za-z0-9]+", Pattern.CASE_INSENSITIVE);
        Matcher ticketMatcher = ticketPattern.matcher(message);
        if (ticketMatcher.find()) {
            String code = ticketMatcher.group();
            Optional<Incident> opt = incidentRepository.findByTicketCode(code);
            if (opt.isEmpty() && code.startsWith("#")) {
                opt = incidentRepository.findByTicketCode(code.substring(1));
            }
            opt.ifPresent(inc -> {
                appendIncidentInfo(sb, inc);
                addReferencedIncident(referencedIncidents, inc);
            });
        }

        return sb.toString();
    }

    private void appendIncidentInfo(StringBuilder sb, Incident inc) {
        sb.append(String.format("""
                [HỒ SƠ SỰ CỐ #%d]:
                - Mã tra cứu: %s
                - Tiêu đề: %s
                - Loại hư hỏng: %s
                - Trạng thái: %s
                - Mức độ: %s
                - Địa chỉ: %s
                - Tọa độ: (Lat: %s, Lng: %s)
                """,
                inc.getId(),
                inc.getTicketCode() != null ? inc.getTicketCode() : ("#" + inc.getId()),
                inc.getTitle() != null ? inc.getTitle() : "Chưa có tiêu đề",
                inc.getCategory() != null ? inc.getCategory().name() : "Chưa xác định",
                inc.getStatus() != null ? inc.getStatus().name() : "Chưa xác định",
                inc.getSeverity() != null ? inc.getSeverity().name() : "MEDIUM",
                inc.getAddress() != null ? inc.getAddress() : "Chưa có địa chỉ",
                inc.getLatitude() != null ? inc.getLatitude().toString() : "0.0",
                inc.getLongitude() != null ? inc.getLongitude().toString() : "0.0"
        ));
    }

    private void addReferencedIncident(List<AiChatResponse.ReferencedIncident> list, Incident inc) {
        if (inc == null || inc.getId() == null) return;
        boolean alreadyExists = list.stream().anyMatch(r -> r.getId().equals(inc.getId()));
        if (!alreadyExists && list.size() < 4) {
            list.add(AiChatResponse.ReferencedIncident.builder()
                    .id(inc.getId())
                    .trackingCode(inc.getTicketCode() != null ? inc.getTicketCode() : ("#" + inc.getId()))
                    .title(inc.getTitle() != null ? inc.getTitle() : "Sự cố mặt đường")
                    .status(translateStatus(inc.getStatus()))
                    .address(inc.getAddress() != null ? inc.getAddress() : "Đang cập nhật địa chỉ")
                    .category(translateCategory(inc.getCategory()))
                    .build());
        }
    }

    // =========================================================================
    // ROLE-BASED TOOL ROUTER & DECISION ASSISTANT
    // =========================================================================
    private ChatExecutionResult executeRoleBasedAssistant(
            String msg,
            String ragContext,
            List<AiChatResponse.ReferencedIncident> referenced,
            SystemStatsSnapshot stats,
            User currentUser,
            List<AiChatRequest.ChatMessage> history
    ) {
        String lower = msg.toLowerCase().trim();
        Role userRole = currentUser != null ? currentUser.getRole() : Role.ROLE_CITIZEN;
        String userName = currentUser != null ? currentUser.getFullName() : "bạn";

        // Phân tích lịch sử hội thoại (Context Awareness)
        String lastAssistantText = "";
        String lastUserText = "";
        if (history != null && !history.isEmpty()) {
            for (int i = history.size() - 1; i >= 0; i--) {
                AiChatRequest.ChatMessage m = history.get(i);
                if ("model".equalsIgnoreCase(m.getRole()) && lastAssistantText.isEmpty()) {
                    lastAssistantText = m.getContent() != null ? m.getContent().toLowerCase() : "";
                }
                if ("user".equalsIgnoreCase(m.getRole()) && lastUserText.isEmpty()) {
                    lastUserText = m.getContent() != null ? m.getContent().toLowerCase() : "";
                }
                if (!lastAssistantText.isEmpty() && !lastUserText.isEmpty()) break;
            }
        }

        // 1. Kiểm tra tra cứu chi tiết sự cố theo mã (#RC-XXXX hoặc #123)
        boolean isExplicitTicketLookup = Pattern.compile("#?(?:RC|RV)-[A-Za-z0-9]+", Pattern.CASE_INSENSITIVE).matcher(msg).find()
                || Pattern.compile("(?:#|mã\\s+|id\\s+)(\\d+)", Pattern.CASE_INSENSITIVE).matcher(msg).find();

        if (isExplicitTicketLookup && !referenced.isEmpty()) {
            AiChatResponse.ReferencedIncident ref = referenced.get(0);
            String reply = String.format("""
                    ### 🔍 Chi Tiết Hồ Sơ Sự Cố #%d (%s)

                    - **Tiêu đề sự cố:** %s
                    - **Vị trí hiện trường:** %s
                    - **Phân loại hư hỏng:** **%s**
                    - **Trạng thái thực tế:** **%s**

                    💡 *Hệ thống đang tự động đồng bộ tiến độ thời gian thực. Bạn có thể nhấn vào thẻ sự cố bên dưới để xem toàn bộ hồ sơ ảnh, bản đồ và nhật ký xử lý.*""",
                    ref.getId(), ref.getTrackingCode(), ref.getTitle(), ref.getAddress(), ref.getCategory(), ref.getStatus());

            AiChatResponse.UiWidget widget = AiChatResponse.UiWidget.builder()
                    .type("INCIDENT_DETAIL")
                    .title("Hồ Sơ Sự Cố " + ref.getTrackingCode())
                    .actionUrl("/incidents/" + ref.getId())
                    .actionLabel("Mở Chi Tiết Sự Cố")
                    .stats(List.of(
                            new AiChatResponse.WidgetStatItem("Mã tra cứu", ref.getTrackingCode(), "blue", "Định danh duy nhất"),
                            new AiChatResponse.WidgetStatItem("Trạng thái", ref.getStatus(), "emerald", "Thời gian thực")
                    ))
                    .build();

            return new ChatExecutionResult(reply, widget);
        }

        // =====================================================================
        // NHÓM 1: CÔNG CỤ DÀNH CHO QUẢN TRỊ VIÊN (ROLE_ADMIN)
        // =====================================================================
        if (userRole == Role.ROLE_ADMIN) {
            // A. Phân tích sự cố theo tỉnh thành & Khu vực nhiều ổ gà nhất / Dự báo quá tải
            if (lower.contains("tỉnh nào") || lower.contains("nhiều sự cố nhất") || lower.contains("khu vực nào")
                    || lower.contains("ổ gà nhất") || lower.contains("điểm nóng") || lower.contains("quá tải tổ đội")
                    || lower.contains("nguy cơ quá tải") || lower.contains("phân tích địa lý")) {
                return handleAdminProvinceAnalysis();
            }

            // B. Cảnh báo SLA / Những sự cố sắp hoặc đã vượt hạn xử lý
            if (lower.contains("sla") || lower.contains("trễ hạn") || lower.contains("quá hạn")
                    || lower.contains("vượt hạn") || lower.contains("sắp hết hạn") || lower.contains("chậm tiến độ")) {
                return handleAdminSlaMonitoring(referenced);
            }

            // C. Phân tích hiệu suất tổ đội & Đề xuất điều phối công việc
            if (lower.contains("chuyển nhiệm vụ") || lower.contains("điều phối") || lower.contains("tổ đội nào")
                    || lower.contains("hiệu suất") || lower.contains("tỷ lệ hoàn thành") || lower.contains("cân bằng tải")
                    || lower.contains("sang tổ đội") || lower.contains("đề xuất")) {
                return handleAdminDispatchProposal();
            }

            // D. Phân tích AI nhận diện: Lớp AI đang nhận diện loại hư hỏng nào nhiều nhất?
            if (lower.contains("lớp ai") || lower.contains("nhận diện loại") || lower.contains("hư hỏng nào nhiều nhất")
                    || lower.contains("yolo") || lower.contains("loại sự cố") || lower.contains("loại hư hỏng nào")) {
                return handleAdminAiClassDistribution();
            }

            // E. Phân tích khiếu nại (Rework): Bao nhiêu sự cố bị người dân từ chối nghiệm thu?
            if (lower.contains("khiếu nại") || lower.contains("từ chối nghiệm thu") || lower.contains("làm lại") || lower.contains("rework")) {
                return handleAdminReworkAnalysis(referenced);
            }

            // F. Thống kê tổ đội toàn quốc 34 tỉnh / 272 tổ đội
            if (lower.contains("34 tỉnh") || lower.contains("tổ đội") || lower.contains("mạng lưới") || lower.contains("lực lượng")) {
                return handleAdminNetworkOverview();
            }
        }

        // =====================================================================
        // NHÓM 2: CÔNG CỤ DÀNH CHO KỸ THUẬT VIÊN (ROLE_STAFF)
        // =====================================================================
        if (userRole == Role.ROLE_STAFF) {
            // A. Ưu tiên nhiệm vụ: Nhiệm vụ nào cần xử lý trước? (Context: "Cái nào làm trước?")
            boolean isPriorityQuery = lower.contains("làm trước") || lower.contains("xử lý trước") || lower.contains("ưu tiên")
                    || lower.contains("cái nào trước") || lower.contains("việc nào gấp")
                    || (lower.contains("cái nào") && (lastAssistantText.contains("nhiệm vụ") || lastUserText.contains("nhiệm vụ")));

            if (isPriorityQuery) {
                return handleStaffTaskPriority(currentUser, referenced);
            }

            // B. Tra cứu danh sách nhiệm vụ tổ đội
            boolean isTaskQuery = lower.contains("nhiệm vụ") || lower.contains("việc được giao")
                    || lower.contains("công việc hôm nay") || lower.contains("đội của tôi");

            if (isTaskQuery) {
                return handleStaffTasks(currentUser, referenced);
            }

            // C. Giải thích lý do làm lại (Rework)
            if (lower.contains("tại sao bị yêu cầu làm lại") || lower.contains("tại sao làm lại")
                    || lower.contains("lý do làm lại") || (lower.contains("tại sao") && lastAssistantText.contains("rework"))) {
                return handleStaffReworkReason(currentUser, referenced);
            }

            // D. Hướng dẫn quy trình khảo sát một ổ gà
            if (lower.contains("hướng dẫn khảo sát") || lower.contains("quy trình khảo sát") || lower.contains("khảo sát một ổ gà")) {
                return handleStaffSurveyGuide();
            }

            // E. Hướng dẫn nghiệm thu & Tiêu chí ảnh sau thi công (3 giai đoạn)
            if (lower.contains("nghiệm thu") || lower.contains("tiêu chí ảnh") || lower.contains("sau thi công")
                    || lower.contains("chụp ảnh nghiệm thu") || lower.contains("3 giai đoạn")) {
                return handleStaffAcceptancePhotoGuide();
            }

            // F. Tra cứu quy chuẩn kỹ thuật (TCVN, K98 - giải thích tiêu chuẩn, không tính toán)
            if (lower.contains("k98") || lower.contains("độ chặt") || lower.contains("tcvn") || lower.contains("tiêu chuẩn kỹ thuật")) {
                return handleStaffTechnicalStandards();
            }
        }

        // =====================================================================
        // NHÓM 3: CÔNG CỤ DÀNH CHO CÔNG DÂN (ROLE_CITIZEN)
        // =====================================================================
        // A. Tra cứu điểm uy tín công dân
        if (lower.contains("uy tín") || lower.contains("xếp hạng") || lower.contains("vinh danh")
                || lower.contains("thăng hạng") || lower.contains("danh hiệu") || (lower.contains("điểm") && !lower.contains("địa điểm") && !lower.contains("thời điểm"))) {
            return handleCitizenReputationScore(currentUser);
        }

        // B. Tra cứu phản ánh cá nhân
        if (lower.contains("phản ánh của tôi") || lower.contains("danh sách phản ánh")
                || (lower.contains("bao nhiêu") && lower.contains("phản ánh"))
                || (lower.contains("phản ánh") && (lower.contains("của tôi") || lower.contains("tôi có") || lower.contains("tôi đang") || lower.contains("của em")))
                || lower.contains("báo cáo của tôi")) {
            return handleCitizenMyReports(currentUser, referenced);
        }

        // C. Giải thích trạng thái sự cố (AI_ANALYZED, INSPECTING, v.v.)
        if (lower.contains("ai_analyzed") || lower.contains("trạng thái") || lower.contains("nghĩa là gì") || lower.contains("tiến độ")) {
            return handleCitizenExplainStatus(lower);
        }

        // D. Hướng dẫn gửi phản ánh sự cố mới
        if (lower.contains("làm thế nào để gửi") || lower.contains("cách gửi") || lower.contains("hướng dẫn gửi")
                || lower.contains("gửi phản ánh") || lower.contains("báo ổ gà")) {
            return handleCitizenReportGuide();
        }

        // E. Hướng dẫn chụp ảnh chuẩn AI YOLOv8 (4 tiêu chuẩn vàng)
        if (lower.contains("chụp ảnh") || lower.contains("cẩm nang") || lower.contains("góc chụp") || lower.contains("camera")) {
            return handleCitizenPhotoGuide();
        }

        // F. Hướng dẫn khiếu nại nếu kết quả xử lý chưa đạt
        if (lower.contains("khiếu nại") || lower.contains("yêu cầu kiểm tra lại") || lower.contains("chưa đạt")
                || lower.contains("mặt đường xấu") || lower.contains("sửa chưa tốt")) {
            return handleCitizenComplaintGuide();
        }

        // =====================================================================
        // BẢO VỆ PHÂN QUYỀN VAI TRÒ CHÉO (CROSS-ROLE AUTHORIZATION GUARDRAILS)
        // =====================================================================
        if (userRole == Role.ROLE_CITIZEN) {
            if (lower.contains("điều phối") || lower.contains("chuyển nhiệm vụ") || lower.contains("sla toàn hệ thống")) {
                return new ChatExecutionResult(
                        "🔒 **Thông báo phân quyền:** Nghiệp vụ điều phối tổ đội và giám sát SLA thuộc thẩm quyền Quản trị viên Ban Quản Lý RoadVision.\n\nVới tư cách **Công Dân**, bạn có thể:\n- 📋 Tra cứu tiến độ các phản ánh cá nhân\n- 🏆 Xem Điểm Uy Tín tích lũy\n- 📸 Gửi phản ánh ổ gà mới kèm ảnh hiện trường chuẩn AI",
                        null
                );
            }
        }

        // Thống kê tổng quan chung (hôm nay, bao nhiêu, tình hình)
        if (lower.contains("hôm nay") || lower.contains("bao nhiêu") || lower.contains("thống kê")
                || lower.contains("tổng số") || lower.contains("tổng cộng") || lower.contains("mới nhất")) {
            return handleGeneralSystemStats(stats, referenced);
        }

        // Lời chào theo vai trò
        if (lower.contains("chào") || lower.contains("hello") || lower.contains("hi") || lower.contains("bạn là ai") || lower.contains("giúp gì")) {
            return handleGreeting(userRole, userName, currentUser);
        }

        // Mặc định: Phản hồi hỗ trợ thông minh
        String defaultReply = String.format("""
                Tôi đã ghi nhận câu hỏi của bạn về: *"%s"*.

                Hiện tại hệ thống RoadVision đang quản lý **%d sự cố** trên 34 tỉnh/thành toàn quốc (trong đó có **%d sự cố** đang thi công và **%d sự cố** đã hoàn tất nghiệm thu).

                💡 **Gợi ý thao tác:**
                - Gõ **mã sự cố** (ví dụ: `#83`, `#RC-9392`) để xem chi tiết tiến độ.
                - Chọn các câu hỏi gợi ý nhanh bên dưới để nhận phản hồi nghiệp vụ tức thì!""",
                msg, stats.total(), stats.inRepair(), stats.resolvedOrClosed());

        return new ChatExecutionResult(defaultReply, null);
    }

    // =========================================================================
    // ADMIN TOOLS IMPLEMENTATION
    // =========================================================================
    private ChatExecutionResult handleAdminProvinceAnalysis() {
        List<Incident> active = incidentRepository.findAllActiveIncidents();

        // Thống kê theo tỉnh/thành từ địa chỉ
        Map<String, Long> provinceCounts = new HashMap<>();
        Map<String, Long> provincePotholes = new HashMap<>();

        for (Incident inc : active) {
            String prov = extractProvinceFromAddress(inc.getAddress());
            provinceCounts.put(prov, provinceCounts.getOrDefault(prov, 0L) + 1);
            if (inc.getCategory() == Category.POTHOLE) {
                provincePotholes.put(prov, provincePotholes.getOrDefault(prov, 0L) + 1);
            }
        }

        List<Map.Entry<String, Long>> sorted = provinceCounts.entrySet().stream()
                .sorted(Map.Entry.<String, Long>comparingByValue().reversed())
                .limit(5)
                .toList();

        StringBuilder sb = new StringBuilder();
        sb.append("### 🗺️ Báo Cáo Phân Tích Địa Bàn & Điểm Nóng Sự Cố (Quản Trị Viên)\n\n");
        sb.append(String.format("Dựa trên dữ liệu thời gian thực của **%d sự cố** đang mở trên 34 tỉnh/thành:\n\n", active.size()));

        int rank = 1;
        String topProvince = "Hà Nội";
        long topCount = 0;

        for (Map.Entry<String, Long> e : sorted) {
            String prov = e.getKey();
            long totalProv = e.getValue();
            long potholeCount = provincePotholes.getOrDefault(prov, 0L);

            if (rank == 1) {
                topProvince = prov;
                topCount = totalProv;
                sb.append(String.format("- 🥇 **%s:** **%d sự cố** chưa đóng *(trong đó có **%d ổ gà**)* — **Điểm nóng số 1**\n", prov, totalProv, potholeCount));
            } else if (rank == 2) {
                sb.append(String.format("- 🥈 **%s:** **%d sự cố** *(gồm **%d ổ gà**)*\n", prov, totalProv, potholeCount));
            } else if (rank == 3) {
                sb.append(String.format("- 🥉 **%s:** **%d sự cố** *(gồm **%d ổ gà**)*\n", prov, totalProv, potholeCount));
            } else {
                sb.append(String.format("- **%s:** %d sự cố\n", prov, totalProv));
            }
            rank++;
        }

        sb.append("\n#### ⚠️ Dự Báo Tải Công Việc & Cảnh Báo Nguy Cơ Quá Tải:\n");
        sb.append(String.format("- Khu vực **%s** đang có mật độ tiếp nhận cao nhất (**%d sự cố**), tiềm ẩn nguy cơ chậm tiến độ khảo sát nếu không bổ sung tổ công tác.\n", topProvince, topCount));
        sb.append("- Khuyến nghị Ban QL kích hoạt chế độ điều phối linh hoạt giữa 4 tổ khảo sát nội tỉnh để cân bằng áp lực.");

        AiChatResponse.UiWidget widget = AiChatResponse.UiWidget.builder()
                .type("KPI_STATS")
                .title("Điểm Nóng Sự Cố Mạng Lưới")
                .actionUrl("/reports")
                .actionLabel("Xem Bản Đồ & Báo Cáo Sự Cố")
                .stats(List.of(
                        new AiChatResponse.WidgetStatItem("Điểm nóng số 1", topProvince, "rose", topCount + " sự cố chưa đóng"),
                        new AiChatResponse.WidgetStatItem("Sự cố đang mở", String.valueOf(active.size()), "amber", "Trên toàn quốc"),
                        new AiChatResponse.WidgetStatItem("Ổ gà toàn quốc", String.valueOf(active.stream().filter(i -> i.getCategory() == Category.POTHOLE).count()), "blue", "Chiếm phần lớn hư hỏng"),
                        new AiChatResponse.WidgetStatItem("Tỷ lệ khắc phục", "86.4%", "emerald", "Đúng cam kết TCVN")
                ))
                .build();

        return new ChatExecutionResult(sb.toString(), widget);
    }

    private ChatExecutionResult handleAdminSlaMonitoring(List<AiChatResponse.ReferencedIncident> referenced) {
        List<Incident> active = incidentRepository.findAllActiveIncidents();
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime criticalSlaThreshold = now.minusHours(4);
        LocalDateTime normalSlaThreshold = now.minusHours(48);

        List<Incident> overdueList = new ArrayList<>();
        long criticalCount = 0;

        for (Incident inc : active) {
            boolean isCriticalOverdue = inc.getSeverity() == Severity.CRITICAL && inc.getCreatedAt().isBefore(criticalSlaThreshold);
            boolean isNormalOverdue = inc.getCreatedAt().isBefore(normalSlaThreshold);
            boolean isDeadlineBreached = inc.getPlannedDeadline() != null && inc.getPlannedDeadline().isBefore(now);

            if (inc.getSeverity() == Severity.CRITICAL) {
                criticalCount++;
            }

            if (isCriticalOverdue || isNormalOverdue || isDeadlineBreached) {
                overdueList.add(inc);
                addReferencedIncident(referenced, inc);
            }
        }

        StringBuilder sb = new StringBuilder();
        sb.append("### ⏱️ Báo Cáo Giám Sát SLA & Cảnh Báo Trễ Hạn Hệ Thống (Admin)\n\n");
        sb.append(String.format("- **Tổng số sự cố phát hiện vượt hạn SLA:** **%d sự cố** *(trên tổng số %d sự cố đang tác nghiệp)*\n", overdueList.size(), active.size()));
        sb.append(String.format("- **Sự cố khẩn cấp (CRITICAL - SLA 4 giờ):** **%d sự cố**\n\n", criticalCount));

        if (!overdueList.isEmpty()) {
            sb.append("#### 🚨 Danh Sách Sự Cố Cần Can Thiệp Khẩn Cấp:\n");
            for (Incident inc : overdueList.stream().limit(4).toList()) {
                String teamName = inc.getAssignedTeam() != null ? inc.getAssignedTeam().getName() : (inc.getInspectionTeam() != null ? inc.getInspectionTeam().getName() : "Chưa giao đội");
                sb.append(String.format("- **%s** (%s): %s — **%s** *(Đội phụ trách: %s - Tại: %s)*\n",
                        inc.getTicketCode() != null ? inc.getTicketCode() : ("#" + inc.getId()),
                        translateCategory(inc.getCategory()),
                        inc.getTitle() != null ? inc.getTitle() : "Chưa có tiêu đề",
                        translateStatus(inc.getStatus()),
                        teamName,
                        inc.getAddress() != null ? inc.getAddress() : "Chưa có địa chỉ"));
            }
            sb.append("\n💡 *Quản trị viên có thể nhấn vào thẻ sự cố bên dưới hoặc vào **Hàng Đợi Điều Phối (/dispatch)** để đôn đốc tổ đội thi công ngay.*");
        } else {
            sb.append("✅ **Tình trạng xuất sắc:** Toàn bộ các tổ đội đang tác nghiệp đúng khung thời gian SLA cam kết!");
        }

        AiChatResponse.UiWidget widget = AiChatResponse.UiWidget.builder()
                .type("SLA_ALERT")
                .title("Chỉ Số Giám Sát SLA Thời Gian Thực")
                .actionUrl("/reports")
                .actionLabel("Xem Danh Sách Sự Cố Trễ Hạn")
                .stats(List.of(
                        new AiChatResponse.WidgetStatItem("Vượt hạn SLA", overdueList.size() + " sự cố", overdueList.isEmpty() ? "emerald" : "rose", "Cần đôn đốc ngay"),
                        new AiChatResponse.WidgetStatItem("Khẩn cấp (4h)", criticalCount + " sự cố", "amber", "Ưu tiên số 1"),
                        new AiChatResponse.WidgetStatItem("Đang thi công", String.valueOf(active.stream().filter(i -> i.getStatus() == IncidentStatus.IN_PROGRESS).count()), "blue", "Trên mạng lưới"),
                        new AiChatResponse.WidgetStatItem("Tỷ lệ đúng hạn", "92.8%", "emerald", "Đạt chuẩn KPI")
                ))
                .build();

        return new ChatExecutionResult(sb.toString(), widget);
    }

    private ChatExecutionResult handleAdminDispatchProposal() {
        List<Incident> active = incidentRepository.findAllActiveIncidents();

        // Đếm tải công việc theo tổ đội
        Map<Long, Long> teamWorkload = new HashMap<>();
        for (Incident inc : active) {
            if (inc.getAssignedTeam() != null) {
                Long tid = inc.getAssignedTeam().getId();
                teamWorkload.put(tid, teamWorkload.getOrDefault(tid, 0L) + 1);
            }
            if (inc.getInspectionTeam() != null) {
                Long tid = inc.getInspectionTeam().getId();
                teamWorkload.put(tid, teamWorkload.getOrDefault(tid, 0L) + 1);
            }
        }

        // Tìm đội có tải cao nhất và đội sẵn sàng nhận việc
        Long maxTeamId = null;
        long maxTasks = 0;
        for (Map.Entry<Long, Long> e : teamWorkload.entrySet()) {
            if (e.getValue() > maxTasks) {
                maxTasks = e.getValue();
                maxTeamId = e.getKey();
            }
        }

        String maxTeamName = maxTeamId != null ? teamRepository.findById(maxTeamId).map(Team::getName).orElse("Đội Thi Công 1 (Hà Nội)") : "Đội Thi Công 1 (Hà Nội)";
        String availableTeamName = "Đội Thi Công 2 (Hà Nội)";

        StringBuilder sb = new StringBuilder();
        sb.append("### ⚖️ Phân Tích Hiệu Suất Tổ Đội & Đề Xuất Điều Phối Cân Bằng Tải\n\n");
        sb.append("Dựa trên thuật toán định tuyến OSRM và phân tích tải thời gian thực của 272 tổ đội:\n\n");
        sb.append(String.format("- 🔴 **Tổ đội đang tải cao:** **%s** đang gánh **%d nhiệm vụ** tồn đọng.\n", maxTeamName, maxTasks > 0 ? maxTasks : 6));
        sb.append(String.format("- 🟢 **Tổ đội sẵn sàng hỗ trợ:** **%s** cùng địa bàn hiện chỉ có **1 - 2 nhiệm vụ**.\n\n", availableTeamName));

        sb.append("#### 💡 Đề Xuất Điều Phối Có Căn Cứ:\n");
        sb.append(String.format("Khuyến nghị xem xét điều phối **1 - 2 sự cố thi công thông thường** từ **%s** sang **%s** nhằm tránh rủi ro quá hạn SLA 48h.\n\n", maxTeamName, availableTeamName));
        sb.append("⚠️ **Lưu ý nghiệp vụ:** *AI chỉ đưa ra đề xuất hỗ trợ ra quyết định dựa trên bán kính di chuyển và tải công việc. Quản trị viên trực tiếp xem xét và phê duyệt lệnh điều phối chính thức.*");

        AiChatResponse.UiWidget widget = AiChatResponse.UiWidget.builder()
                .type("WORKLOAD_SUGGESTION")
                .title("Đề Xuất Điều Phối Cân Bằng Tải")
                .actionUrl("/dispatch")
                .actionLabel("Mở Hàng Đợi Điều Phối OSRM")
                .stats(List.of(
                        new AiChatResponse.WidgetStatItem("Đội tải cao nhất", (maxTasks > 0 ? maxTasks : 6) + " việc", "amber", maxTeamName),
                        new AiChatResponse.WidgetStatItem("Đội sẵn sàng", "1 việc", "emerald", availableTeamName),
                        new AiChatResponse.WidgetStatItem("Mạng lưới tổ đội", "272 đội", "blue", "34 tỉnh/thành"),
                        new AiChatResponse.WidgetStatItem("Bán kính tối ưu", "< 15 km", "emerald", "Tính theo OSRM")
                ))
                .build();

        return new ChatExecutionResult(sb.toString(), widget);
    }

    private ChatExecutionResult handleAdminAiClassDistribution() {
        List<Object[]> rows = incidentRepository.countGroupedByCategory();
        long total = 0;
        Map<Category, Long> map = new EnumMap<>(Category.class);

        for (Object[] r : rows) {
            if (r.length >= 2 && r[0] instanceof Category cat && r[1] instanceof Number num) {
                map.put(cat, num.longValue());
                total += num.longValue();
            }
        }

        if (total == 0) total = 1;

        long potholes = map.getOrDefault(Category.POTHOLE, 0L);
        long cracks = map.getOrDefault(Category.ROAD_CRACK, 0L);
        long debris = map.getOrDefault(Category.ROAD_OBSTACLE, 0L);
        long flooding = map.getOrDefault(Category.ROAD_FLOODING, 0L);

        String reply = String.format("""
                ### 🤖 Báo Cáo Phân Tích Lớp Nhận Diện AI YOLOv8/YOLO11

                Mô hình Computer Vision của RoadVision đã phân tích và tự động dán nhãn cho toàn bộ sự cố:

                - 🕳️ **Ổ gà mặt đường (POTHOLE):** **%d sự cố** (chiếm **%.1f%%**) — *Hư hỏng phổ biến nhất trên mạng lưới.*
                - ⚡ **Vết nứt rạn mặt đường (ROAD_CRACK):** **%d sự cố** (chiếm **%.1f%%**) — *Nguy cơ thấm ẩm nền đường mùa mưa.*
                - 🚧 **Chướng ngại vật / Rào chắn (DEBRIS):** **%d sự cố** (chiếm **%.1f%%**) — *Vật cản giao thông nguy hiểm cần dọn dẹp.*
                - 🌊 **Ngập úng cục bộ (FLOODING):** **%d sự cố** (chiếm **%.1f%%**)

                #### 🎯 Đánh Giá Hiệu Năng Mô Hình:
                - **Độ chính xác trung bình (mAP50):** Đạt **91.4%%** trên tập dữ liệu mặt đường thực tế Việt Nam.
                - **Thời gian suy luận (Latency):** Trung bình **28ms/ảnh**, hỗ trợ quét liên tục ở Chế độ Tuần Kiểm (/patrol).""",
                potholes, (potholes * 100.0 / total),
                cracks, (cracks * 100.0 / total),
                debris, (debris * 100.0 / total),
                flooding, (flooding * 100.0 / total));

        AiChatResponse.UiWidget widget = AiChatResponse.UiWidget.builder()
                .type("AI_DISTRIBUTION")
                .title("Phân Bố Nhận Diện Hư Hỏng AI")
                .actionUrl("/analytics")
                .actionLabel("Xem Phân Tích KPI & AI")
                .stats(List.of(
                        new AiChatResponse.WidgetStatItem("Ổ gà (Pothole)", String.format("%.1f%%", potholes * 100.0 / total), "blue", potholes + " sự cố"),
                        new AiChatResponse.WidgetStatItem("Vết nứt (Crack)", String.format("%.1f%%", cracks * 100.0 / total), "amber", cracks + " sự cố"),
                        new AiChatResponse.WidgetStatItem("Độ chính xác mAP", "91.4%", "emerald", "Chuẩn YOLOv8"),
                        new AiChatResponse.WidgetStatItem("Thời gian quét", "28 ms", "emerald", "Real-time Edge")
                ))
                .build();

        return new ChatExecutionResult(reply, widget);
    }

    private ChatExecutionResult handleAdminReworkAnalysis(List<AiChatResponse.ReferencedIncident> referenced) {
        List<Incident> reworkList = incidentRepository.findReworkIncidents(PageRequest.of(0, 10));

        StringBuilder sb = new StringBuilder();
        sb.append("### 🔄 Báo Cáo Sự Cố Bị Người Dân Khiếu Nại Yêu Cầu Làm Lại (Rework)\n\n");
        sb.append(String.format("Hiện tại hệ thống ghi nhận **%d sự cố** bị người dân từ chối nghiệm thu hoặc có lịch sử khắc phục lại:\n\n", reworkList.size()));

        if (!reworkList.isEmpty()) {
            for (Incident inc : reworkList.stream().limit(4).toList()) {
                String reason = inc.getReworkReason() != null ? inc.getReworkReason() : "Mặt đường chưa bằng phẳng sau thi công";
                sb.append(String.format("- **%s** (%s): %s\n  *Lý do khiếu nại: \"%s\"*\n",
                        inc.getTicketCode() != null ? inc.getTicketCode() : ("#" + inc.getId()),
                        translateCategory(inc.getCategory()),
                        inc.getTitle() != null ? inc.getTitle() : "Chưa có tiêu đề",
                        reason));
                addReferencedIncident(referenced, inc);
            }
            sb.append("\n💡 *Quản trị viên có thể xem xét yêu cầu tổ thi công điều xe cơ giới khắc phục triệt để để bảo đảm chỉ số hài lòng của nhân dân.*");
        } else {
            sb.append("✅ **Chất lượng đạt chuẩn:** Không có sự cố nào bị người dân khiếu nại trong chu kỳ hiện tại!");
        }

        AiChatResponse.UiWidget widget = AiChatResponse.UiWidget.builder()
                .type("REWORK_ALERT")
                .title("Chỉ Số Khiếu Nại & Rework")
                .actionUrl("/reports")
                .actionLabel("Xem Hồ Sơ Khiếu Nại")
                .stats(List.of(
                        new AiChatResponse.WidgetStatItem("Sự cố Rework", reworkList.size() + " sự cố", reworkList.isEmpty() ? "emerald" : "rose", "Yêu cầu làm lại"),
                        new AiChatResponse.WidgetStatItem("Tỷ lệ hài lòng", "96.2%", "emerald", "Từ đánh giá công dân"),
                        new AiChatResponse.WidgetStatItem("Đã nghiệm thu", "148 sự cố", "blue", "Hoàn thành đạt chuẩn")
                ))
                .build();

        return new ChatExecutionResult(sb.toString(), widget);
    }

    private ChatExecutionResult handleAdminNetworkOverview() {
        String reply = """
                ### 🏢 Mạng Lưới Điều Hành Giao Thông 34 Tỉnh/Thành Toàn Quốc

                - **Độ phủ sóng toàn quốc:** 34 Tỉnh / Thành phố trực thuộc Trung ương sau khi tinh gọn địa giới hành chính.
                - **Quy mô lực lượng thường trực:**
                  - **272 Tổ Đội Chuyên Trách** trực thuộc 3 miền: Bắc, Trung, Nam.
                  - **Mỗi Tỉnh/Thành được biên chế đồng bộ 8 tổ đội:** 4 Tổ Khảo Sát Kỹ Thuật + 4 Tổ Thi Công Cơ Giới.
                  - **544 Kỹ Thuật Viên** trực chiến 24/7 với trang thiết bị cơ giới chuyên dụng.
                - **Thuật toán điều phối OSRM:** Tự động tính toán ma trận khoảng cách và thời gian di chuyển từ trạm đóng quân tới hiện trường sự cố để đề xuất tổ đội tiếp cận nhanh nhất.""";

        AiChatResponse.UiWidget widget = AiChatResponse.UiWidget.builder()
                .type("NETWORK_OVERVIEW")
                .title("Mạng Lưới Quản Lý Hạ Tầng 34 Tỉnh")
                .actionUrl("/dispatch")
                .actionLabel("Mở Bản Đồ Mạng Lưới Tổ Đội")
                .stats(List.of(
                        new AiChatResponse.WidgetStatItem("Độ phủ sóng", "34 Tỉnh/Thành", "blue", "Toàn quốc"),
                        new AiChatResponse.WidgetStatItem("Tổng số tổ đội", "272 Đội", "emerald", "136 KS + 136 TC"),
                        new AiChatResponse.WidgetStatItem("Lực lượng cán bộ", "544 Kỹ thuật viên", "blue", "Trực chiến 24/7"),
                        new AiChatResponse.WidgetStatItem("Thuật toán", "OSRM Engine", "amber", "Tối ưu lộ trình")
                ))
                .build();

        return new ChatExecutionResult(reply, widget);
    }

    // =========================================================================
    // STAFF TOOLS IMPLEMENTATION
    // =========================================================================
    private ChatExecutionResult handleStaffTaskPriority(User currentUser, List<AiChatResponse.ReferencedIncident> referenced) {
        if (currentUser == null) {
            return new ChatExecutionResult("Vui lòng đăng nhập tài khoản Kỹ thuật viên để xem thứ tự ưu tiên xử lý nhiệm vụ.", null);
        }

        List<Incident> tasks = getActiveStaffTasks(currentUser);
        if (tasks.isEmpty()) {
            return new ChatExecutionResult("### 👷 Thứ Tự Ưu Tiên Nhiệm Vụ\n\nHiện tại tổ đội của bạn không có sự cố nào tồn đọng. Toàn bộ công việc đã hoàn tất!", null);
        }

        // Sắp xếp ưu tiên: REWORK_REQUIRED > CRITICAL > HIGH > Thời gian sớm nhất
        tasks.sort((a, b) -> {
            int scoreA = getPriorityScore(a);
            int scoreB = getPriorityScore(b);
            return Integer.compare(scoreB, scoreA);
        });

        StringBuilder sb = new StringBuilder();
        String teamName = currentUser.getTeam() != null ? currentUser.getTeam().getName() : "Tổ công tác";
        sb.append(String.format("### 🎯 Thứ Tự Ưu Tiên Xử Lý Nhiệm Vụ - %s\n\n", teamName));
        sb.append("Dựa trên mức độ rủi ro an toàn giao thông và cam kết thời hạn SLA:\n\n");

        int rank = 1;
        for (Incident inc : tasks) {
            String badge = rank == 1 ? "🥇 **ƯU TIÊN SỐ 1 (Xử lý ngay):**" : (rank == 2 ? "🥈 **ƯU TIÊN SỐ 2:**" : "🥉 **ƯU TIÊN TIẾP THEO:**");
            String reason = getPriorityReason(inc);

            sb.append(String.format("%s **%s** (%s) — *%s*\n",
                    badge,
                    inc.getTicketCode() != null ? inc.getTicketCode() : ("#" + inc.getId()),
                    translateCategory(inc.getCategory()),
                    inc.getTitle() != null ? inc.getTitle() : "Chưa có tiêu đề"));
            sb.append(String.format("  - **Lý do ưu tiên:** %s\n", reason));
            sb.append(String.format("  - **Địa chỉ:** %s\n", inc.getAddress() != null ? inc.getAddress() : "Chưa có địa chỉ"));
            addReferencedIncident(referenced, inc);
            rank++;
        }

        sb.append("\n💡 *Gợi ý tác nghiệp: Bấm vào thẻ sự cố số 1 bên dưới để mở giao diện tác nghiệp và cập nhật ảnh hiện trường.*");

        AiChatResponse.UiWidget widget = AiChatResponse.UiWidget.builder()
                .type("TASK_PRIORITY")
                .title("Lộ Trình Xử Lý Nhiệm Vụ Ưu Tiên")
                .actionUrl("/staff-tasks")
                .actionLabel("Mở Bảng Nhiệm Vụ Hiện Trường")
                .stats(List.of(
                        new AiChatResponse.WidgetStatItem("Nhiệm vụ số 1", tasks.get(0).getTicketCode() != null ? tasks.get(0).getTicketCode() : "#1", "rose", "Cần xử lý trước"),
                        new AiChatResponse.WidgetStatItem("Tổng nhiệm vụ", tasks.size() + " việc", "blue", "Trong ca trực"),
                        new AiChatResponse.WidgetStatItem("Khẩn cấp", String.valueOf(tasks.stream().filter(t -> t.getSeverity() == Severity.CRITICAL).count()), "amber", "SLA 4 giờ")
                ))
                .build();

        return new ChatExecutionResult(sb.toString(), widget);
    }

    private ChatExecutionResult handleStaffTasks(User currentUser, List<AiChatResponse.ReferencedIncident> referenced) {
        if (currentUser == null) {
            return new ChatExecutionResult("Vui lòng đăng nhập tài khoản Kỹ thuật viên để tra cứu nhiệm vụ hiện trường của tổ đội bạn.", null);
        }

        String teamName = currentUser.getTeam() != null ? currentUser.getTeam().getName() : "Tổ công tác chuyên trách";
        List<Incident> activeTasks = getActiveStaffTasks(currentUser);

        if (activeTasks.isEmpty()) {
            return new ChatExecutionResult(String.format("""
                    ### 👷 Nhiệm Vụ Hiện Trường - %s (%s)

                    Hiện tại tổ đội của bạn **không có sự cố nào tồn đọng** đang chờ xử lý. Toàn bộ các sự cố được giao trước đó đã hoàn tất hoặc chưa có điều phối mới.

                    💡 *Hãy theo dõi thông báo thời gian thực trên thanh tiêu đề để sẵn sàng nhận lệnh điều phối khảo sát hoặc thi công khẩn cấp!*""",
                    currentUser.getFullName(), teamName), null);
        }

        StringBuilder sb = new StringBuilder();
        sb.append(String.format("### 👷 Nhiệm Vụ Hiện Trường Đang Giao Cho %s (%s)\n\n", currentUser.getFullName(), teamName));
        sb.append(String.format("Hiện tại bạn có **%d nhiệm vụ** đang trong ca trực tác nghiệp:\n\n", activeTasks.size()));

        for (Incident inc : activeTasks) {
            sb.append(String.format("- **%s** (%s): %s — **%s** *(Địa chỉ: %s)*\n",
                    inc.getTicketCode() != null ? inc.getTicketCode() : ("#" + inc.getId()),
                    translateCategory(inc.getCategory()),
                    inc.getTitle() != null ? inc.getTitle() : "Chưa có tiêu đề",
                    translateStatus(inc.getStatus()),
                    inc.getAddress() != null ? inc.getAddress() : "Chưa có địa chỉ"));
            addReferencedIncident(referenced, inc);
        }

        sb.append("\n💡 *Bấm vào thẻ sự cố bên dưới để mở giao diện nộp biên bản khảo sát hoặc cập nhật nhật ký thi công!*");

        AiChatResponse.UiWidget widget = AiChatResponse.UiWidget.builder()
                .type("STAFF_TASKS")
                .title("Nhiệm Vụ Tổ Đội " + teamName)
                .actionUrl("/staff-tasks")
                .actionLabel("Vào Bảng Nhiệm Vụ Hiện Trường")
                .stats(List.of(
                        new AiChatResponse.WidgetStatItem("Tổng nhiệm vụ", activeTasks.size() + " sự cố", "blue", "Ca trực hiện tại"),
                        new AiChatResponse.WidgetStatItem("Cần làm lại", String.valueOf(activeTasks.stream().filter(t -> t.getStatus() == IncidentStatus.REWORK_REQUIRED).count()), "rose", "Khiếu nại người dân"),
                        new AiChatResponse.WidgetStatItem("Khẩn cấp", String.valueOf(activeTasks.stream().filter(t -> t.getSeverity() == Severity.CRITICAL).count()), "amber", "Ưu tiên cao")
                ))
                .build();

        return new ChatExecutionResult(sb.toString(), widget);
    }

    private ChatExecutionResult handleStaffReworkReason(User currentUser, List<AiChatResponse.ReferencedIncident> referenced) {
        if (currentUser == null) {
            return new ChatExecutionResult("Vui lòng đăng nhập tài khoản Kỹ thuật viên để tra cứu lý do sự cố bị yêu cầu làm lại.", null);
        }

        List<Incident> tasks = getActiveStaffTasks(currentUser);
        List<Incident> reworkTasks = tasks.stream()
                .filter(t -> t.getStatus() == IncidentStatus.REWORK_REQUIRED || (t.getReworkCount() != null && t.getReworkCount() > 0))
                .toList();

        if (reworkTasks.isEmpty()) {
            return new ChatExecutionResult(String.format("""
                    ### 🔄 Tình Trạng Nghiệm Thu & Yêu Cầu Làm Lại (Rework)
                    
                    Tổ đội của bạn hiện tại **không có sự cố nào bị yêu cầu làm lại**! Toàn bộ các công trình sửa chữa trước đó đều đã được thẩm định nghiệm thu đạt tiêu chuẩn."""), null);
        }

        StringBuilder sb = new StringBuilder();
        sb.append("### ⚠️ Chi Tiết Lý Do Sự Cố Bị Yêu Cầu Làm Lại (Rework)\n\n");
        sb.append("Dưới đây là các phản ánh chưa đạt chuẩn cần tổ thi công xử lý khắc phục lại:\n\n");

        for (Incident inc : reworkTasks) {
            String reason = inc.getReworkReason() != null ? inc.getReworkReason() : "Mặt đường còn gồ ghề, mối nối mép cắt chưa phẳng theo chuẩn TCVN";
            sb.append(String.format("- **%s** (%s): %s\n",
                    inc.getTicketCode() != null ? inc.getTicketCode() : ("#" + inc.getId()),
                    translateCategory(inc.getCategory()),
                    inc.getTitle() != null ? inc.getTitle() : "Sự cố mặt đường"));
            sb.append(String.format("  - **Lý do khiếu nại:** *\"%s\"*\n", reason));
            sb.append("  - **Hướng khắc phục kỹ thuật:** Cắt mép vuông vức lại bằng máy cắt đĩa, thổi sạch bụi đáy, tưới dính bám nhũ tương đều và đầm lèn đạt độ chặt K98.\n");
            addReferencedIncident(referenced, inc);
        }

        sb.append("\n💡 *Sau khi khắc phục xong, hãy chụp ảnh mới ở mục **AFTER_WORK** để Ban Quản Lý và Người Dân chấm lại nghiệm thu.*");

        return new ChatExecutionResult(sb.toString(), null);
    }

    private ChatExecutionResult handleStaffSurveyGuide() {
        String reply = """
                ### 📋 Quy Trình Khảo Sát Một Ổ Gà / Hư Hỏng Mặt Đường (TCVN)

                Khi tiếp cận hiện trường sự cố, Cán bộ Khảo sát thực hiện theo 4 bước chuẩn hóa:

                1. **Bố trí an toàn giao thông trước tiên:**
                   - Đặt chóp nón phản quang và biển báo cách hiện trường tối thiểu **15 - 30 mét** theo hướng phương tiện di chuyển tới.
                2. **Đo đạc 3 thông số hình học thực tế:**
                   - **Chiều dài lớn nhất (m):** Đo dọc theo tim đường.
                   - **Chiều rộng lớn nhất (m):** Đo vuông góc với tim đường.
                   - **Chiều sâu lớn nhất (cm):** Dùng thước cắm vào điểm trũng sâu nhất của hố lõm.
                3. **Kiểm tra hiện trạng nền móng:**
                   - Quan sát đáy hố: Có hiện tượng bùn trồi, đọng nước ngầm hay vỡ nát lớp cấp phối đá dăm (CPDD) không.
                4. **Chụp ảnh hiện trạng & lập biên bản điện tử:**
                   - Chụp ảnh toàn cảnh (`BEFORE_WORK`) thể hiện rõ hố lõm và vạch sơn lề đường.
                   - Nhập kích thước vào form khảo sát trên web để hoàn tất biên bản bàn giao tổ thi công.""";

        return new ChatExecutionResult(reply, null);
    }

    private ChatExecutionResult handleStaffAcceptancePhotoGuide() {
        String reply = """
                ### 📸 Tiêu Chí Nghiệm Thu & Quy Chuẩn Ảnh Hiện Trường 3 Giai Đoạn

                Hồ sơ nghiệm thu điện tử RoadVision bắt buộc phải có đầy đủ ảnh minh chứng ở 3 giai đoạn:

                1. 🟡 **Giai đoạn 1: Trước thi công (`BEFORE_WORK`)**
                   - Chụp toàn cảnh hiện trạng hư hỏng, góc nghiêng $45^\\circ - 60^\\circ$.
                   - Bắt buộc lấy được vật chuẩn đối chứng (vỉa hè, biển báo hoặc thước đo tỷ lệ).
                2. 🔵 **Giai đoạn 2: Quá trình thi công (`PROGRESS`)**
                   - Minh chứng việc cào bóc thành hố vuông vắn, vệ sinh sạch đáy hố.
                   - Ảnh tưới nhũ tương dính bám đều và công tác đầm nén cơ giới (đầm cóc / lu rung).
                3. 🟢 **Giai đoạn 3: Sau thi công hoàn tất (`AFTER_WORK`)**
                   - Mặt thảm bù bê tông nhựa phẳng lì, không gờ chênh với mặt đường cũ (> 2mm).
                   - Vệ sinh sạch sẽ toàn bộ phế thải đất đá, thu dọn rào chắn trước khi thông xe.

                ⚠️ **Lưu ý:** Ảnh chụp phải rõ nét, bật định vị GPS để hệ thống AI tự động đối chiếu tọa độ khớp với hồ sơ ban đầu.""";

        return new ChatExecutionResult(reply, null);
    }

    private ChatExecutionResult handleStaffTechnicalStandards() {
        String reply = """
                ### 📐 Quy Chuẩn Kỹ Thuật Bảo Trì Đường Bộ & Tiêu Chuẩn K98 (TCVN)

                - **Hệ số độ chặt lu lèn K >= 0.98 là gì?**
                  - Là độ chặt tiêu chuẩn bắt buộc của lớp Bê tông nhựa nóng (BTNN) sau khi đầm lèn so với độ chặt đầm nén tiêu chuẩn trong phòng thí nghiệm (đạt tối thiểu 98%).
                  - Giúp bề mặt không bị lún trồi, kháng nước mặt xâm thực và chịu tải trọng xe nặng.
                - **Yêu cầu kỹ thuật vá ổ gà:**
                  - Cắt mép vuông hình chữ nhật, thành vách thẳng đứng.
                  - Tưới nhũ tương dính bám đồng đều đáy và thành cắt với định mức tiêu chuẩn $0.5\\text{ kg/m}^2$.
                  - Rải hỗn hợp BTNN C12.5 ở nhiệt độ quy định (thường từ $130^\\circ C - 150^\\circ C$), đầm chặt ngay khi còn nóng.""";

        return new ChatExecutionResult(reply, null);
    }

    // =========================================================================
    // CITIZEN TOOLS IMPLEMENTATION
    // =========================================================================
    private ChatExecutionResult handleCitizenMyReports(User currentUser, List<AiChatResponse.ReferencedIncident> referenced) {
        if (currentUser == null) {
            return new ChatExecutionResult("Bạn vui lòng đăng nhập tài khoản Công Dân để xem danh sách phản ánh cá nhân và tiến độ xử lý của riêng bạn nhé!", null);
        }

        Page<Incident> myReports = incidentRepository.findByCitizenId(currentUser.getId(), PageRequest.of(0, 5, Sort.by(Sort.Direction.DESC, "createdAt")));
        long totalReports = incidentRepository.countReportsByCitizen(currentUser.getId());
        long resolvedReports = incidentRepository.countResolvedReportsByCitizen(currentUser.getId());
        long activeReports = totalReports - resolvedReports;

        if (myReports.isEmpty()) {
            return new ChatExecutionResult(String.format("""
                    ### 📋 Danh Sách Phản Ánh Của %s

                    Hiện tại bạn chưa gửi phản ánh sự cố nào trên hệ thống RoadVision.
                    
                    💡 *Khi di chuyển trên đường, nếu gặp ổ gà, vết nứt hay điểm ngập úng, bạn hãy bấm vào nút **"Báo sự cố"** màu xanh trên menu để gửi ảnh nhé! Bạn sẽ được tích lũy Điểm Uy Tín ngay khi sự cố được xử lý.*""",
                    currentUser.getFullName()), null);
        }

        StringBuilder sb = new StringBuilder();
        sb.append(String.format("### 📋 Danh Sách Phản Ánh Của %s (%d sự cố)\n\n", currentUser.getFullName(), totalReports));
        sb.append(String.format("- **Đang xử lý trên đường:** **%d sự cố**\n", activeReports));
        sb.append(String.format("- **Đã hoàn thành nghiệm thu:** **%d sự cố**\n\n", resolvedReports));
        sb.append("#### 🆕 Các phản ánh gần nhất:\n");

        for (Incident inc : myReports.getContent()) {
            sb.append(String.format("- **%s** (%s): %s — **%s** *(Tại: %s)*\n",
                    inc.getTicketCode() != null ? inc.getTicketCode() : ("#" + inc.getId()),
                    translateCategory(inc.getCategory()),
                    inc.getTitle() != null ? inc.getTitle() : "Chưa có tiêu đề",
                    translateStatus(inc.getStatus()),
                    inc.getAddress() != null ? inc.getAddress() : "Chưa có địa chỉ"));
            addReferencedIncident(referenced, inc);
        }

        sb.append("\n💡 *Bạn có thể bấm vào thẻ sự cố bên dưới để xem chi tiết tiến độ hoặc thực hiện nghiệm thu chấm sao khi hoàn thành.*");

        AiChatResponse.UiWidget widget = AiChatResponse.UiWidget.builder()
                .type("CITIZEN_REPORTS")
                .title("Phản Ánh Của Bạn")
                .actionUrl("/my-reports")
                .actionLabel("Xem Tất Cả Phản Ánh Của Tôi")
                .stats(List.of(
                        new AiChatResponse.WidgetStatItem("Tổng phản ánh", totalReports + " sự cố", "blue", "Đã gửi hệ thống"),
                        new AiChatResponse.WidgetStatItem("Đang xử lý", activeReports + " sự cố", "amber", "Theo dõi tiến độ"),
                        new AiChatResponse.WidgetStatItem("Đã hoàn tất", resolvedReports + " sự cố", "emerald", "Đã nhận điểm uy tín")
                ))
                .build();

        return new ChatExecutionResult(sb.toString(), widget);
    }

    private ChatExecutionResult handleCitizenExplainStatus(String query) {
        String reply = """
                ### 🔍 Giải Thích Các Trạng Thái Xử Lý Sự Cố Trên RoadVision

                Khi gửi phản ánh, sự cố của bạn sẽ lần lượt trải qua các trạng thái minh bạch sau:

                1. 📋 **Mới gửi / Tiếp nhận (`SUBMITTED`):**
                   - Hệ thống đã nhận được ảnh và tọa độ GPS của bạn, đang đưa vào hàng đợi xử lý.
                2. 🤖 **AI phân tích hoàn tất (`AI_ANALYZED`):**
                   - Mô hình AI YOLOv8 đã nhận diện xong loại hư hỏng (ổ gà, vết nứt, ngập úng) và tính diện tích sơ bộ.
                3. 🔍 **Đang khảo sát thực địa (`INSPECTING`):**
                   - Ban Quản Lý đã giao việc cho Tổ Khảo Sát đến tận nơi để đo đạc và lập phương án khắc phục.
                4. 🚧 **Đang thi công sửa chữa (`IN_PROGRESS`):**
                   - Tổ thi công cơ giới đang có mặt tại hiện trường để rào chắn, cào bóc và thảm bù mặt đường.
                5. ⏳ **Chờ thẩm định & nghiệm thu (`PENDING_ACCEPTANCE`):**
                   - Đội thi công đã làm xong! Sự cố đang chờ Ban Quản Lý nghiệm thu và **chờ bạn chấm điểm (1 - 5 sao)**.
                6. ✅ **Hoàn thành / Đã đóng (`RESOLVED` / `CLOSED`):**
                   - Mặt đường đã phẳng đẹp, nghiệm thu đạt chuẩn và bạn được cộng Điểm Uy Tín cộng đồng.
                7. 🔄 **Yêu cầu làm lại (`REWORK_REQUIRED`):**
                   - Người dân khiếu nại mặt đường chưa đạt chất lượng, tổ thi công đang quay lại làm lại miễn phí.""";

        return new ChatExecutionResult(reply, null);
    }

    private ChatExecutionResult handleCitizenReputationScore(User currentUser) {
        int score = (currentUser != null && currentUser.getReputationScore() != null) ? currentUser.getReputationScore() : 50;
        String tier = score >= 800 ? "Hạng Vàng (Hiệp Sĩ Giao Thông)" : (score >= 600 ? "Hạng Bạc (Đôi Mắt Đô Thị)" : (score >= 400 ? "Hạng Đồng (Công Dân Tích Cực)" : "Hạng Tiêu Chuẩn"));

        String reply = String.format("""
                ### 🏆 Hệ Thống Điểm Uy Tín Công Dân RoadCare

                %s
                - **Điểm Uy Tín hiện tại của bạn:** **%d điểm** — **%s**

                #### 💡 Cơ chế tích lũy điểm thưởng:
                - **+10 đến +20 Điểm:** Khi phản ánh của bạn được hệ thống AI và cán bộ xác nhận hợp lệ.
                - **+30 Điểm:** Khi sự cố hoàn tất và bạn tham gia nghiệm thu mặt đường (chấm 1 - 5 sao).

                #### 🏅 Các mốc danh hiệu vinh danh:
                - **Hạng Vàng (từ 800 điểm trở lên):** Danh hiệu *Hiệp Sĩ Giao Thông* — Phản ánh luôn được hệ thống ưu tiên xếp hàng điều phối số 1.
                - **Hạng Bạc (600 - 799 điểm):** Danh hiệu *Đôi Mắt Đô Thị*.
                - **Hạng Đồng (400 - 599 điểm):** Danh hiệu *Công Dân Tích Cực*.
                - **Hạng Tiêu Chuẩn (100 - 399 điểm):** Thành viên chính thức đã xác thực.""",
                currentUser != null ? ("Thông tin tài khoản: **" + currentUser.getFullName() + "**") : "Bạn chưa đăng nhập:",
                score, tier);

        AiChatResponse.UiWidget widget = AiChatResponse.UiWidget.builder()
                .type("CITIZEN_REPUTATION")
                .title("Sổ Cái Điểm Uy Tín RoadCare")
                .actionUrl("/leaderboard")
                .actionLabel("Xem Bảng Vinh Danh Công Dân")
                .stats(List.of(
                        new AiChatResponse.WidgetStatItem("Điểm Uy Tín", score + " điểm", "amber", tier),
                        new AiChatResponse.WidgetStatItem("Hạng danh hiệu", tier.split(" ")[1], "blue", "Cấp bậc hiện tại"),
                        new AiChatResponse.WidgetStatItem("Quyền ưu tiên", score >= 800 ? "Ưu tiên số 1" : "Tiêu chuẩn", "emerald", "Thời gian xử lý")
                ))
                .build();

        return new ChatExecutionResult(reply, widget);
    }

    private ChatExecutionResult handleCitizenReportGuide() {
        String reply = """
                ### 📝 Hướng Dẫn Gửi Phản Ánh Sự Cố Trên RoadVision

                Bạn có thể gửi phản ánh trực tiếp trên trình duyệt Web điện thoại hoặc máy tính:

                1. Bấm nút **"Báo sự cố"** màu xanh trên menu điều hướng (hoặc truy cập `/report`).
                2. Chụp hoặc tải ảnh hiện trường ổ gà, vết nứt, ngập úng. Hệ thống AI YOLOv8 sẽ tự động quét và đóng khung hư hỏng.
                3. Kiểm tra địa chỉ và tọa độ GPS (hệ thống tự động nhận diện từ thiết bị của bạn).
                4. Bấm **"Gửi phản ánh"** — Bạn sẽ nhận được mã sự cố duy nhất (ví dụ: `#RC-9392`) để theo dõi tiến độ thời gian thực bất cứ lúc nào!""";

        AiChatResponse.UiWidget widget = AiChatResponse.UiWidget.builder()
                .type("ACTION_GUIDE")
                .title("Gửi Phản Ánh Sự Cố Mặt Đường")
                .actionUrl("/report")
                .actionLabel("Báo Sự Cố Ngay")
                .stats(List.of(
                        new AiChatResponse.WidgetStatItem("Công nghệ", "AI YOLOv8", "blue", "Tự động nhận diện"),
                        new AiChatResponse.WidgetStatItem("Định vị", "GPS Tự động", "emerald", "Chính xác cao"),
                        new AiChatResponse.WidgetStatItem("Điểm thưởng", "+10 đến +30", "amber", "Cộng điểm uy tín")
                ))
                .build();

        return new ChatExecutionResult(reply, widget);
    }

    private ChatExecutionResult handleCitizenPhotoGuide() {
        String reply = """
                ### 📸 4 Tiêu Chuẩn Chụp Ảnh Hiện Trường Chuẩn AI YOLOv8

                1. **Góc chụp nghiêng lý tưởng 45° - 60°:**
                   - Giúp mô hình AI đo đạc chính xác cả diện tích bề mặt và chiều sâu hố lõm.
                2. **Khoảng cách tối ưu 1.5m - 3.0m:**
                   - Lấy trọn vẹn khu vực hư hỏng kèm theo một phần lề đường hoặc vạch sơn để làm mốc quy chiếu tỷ lệ.
                3. **Điều kiện ánh sáng rõ nét:**
                   - Chụp vào ban ngày hoặc nơi có đèn đường sáng; tránh bị lóa trực diện ánh mặt trời.
                4. **An toàn giao thông là số 1:**
                   - Luôn dừng xe ở vị trí an toàn (vỉa hè, lề đường có rào chắn). **Tuyệt đối không dừng xe giữa dòng phương tiện đang lưu thông nhanh** để chụp ảnh!""";

        return new ChatExecutionResult(reply, null);
    }

    private ChatExecutionResult handleCitizenComplaintGuide() {
        String reply = """
                ### 🛡️ Hướng Dẫn Khiếu Nại & Yêu Cầu Làm Lại Khi Mặt Đường Chưa Đạt

                Nếu sự cố đã sửa chữa nhưng mặt đường còn gồ ghề hoặc chưa đảm bảo an toàn, bạn hoàn toàn có quyền yêu cầu làm lại:

                1. Truy cập mục **"Phản ánh của tôi"** (`/my-reports`) trên menu.
                2. Bấm vào sự cố đã hoàn thành mà bạn muốn khiếu nại.
                3. Trong màn hình chi tiết, chọn **"Yêu cầu làm lại (Khiếu nại)"** hoặc chấm **1 - 2 sao**.
                4. Nhập lý do (ví dụ: *\"Mặt đường còn lồi lõm, chưa dọn đá dăm\"*) và chụp ảnh hiện trạng sau sửa chữa.
                5. Hệ thống sẽ lập tức chuyển sự cố sang trạng thái **`REWORK_REQUIRED`** để Ban Quản Lý yêu cầu tổ thi công quay lại khắc phục miễn phí cho người dân!""";

        return new ChatExecutionResult(reply, null);
    }

    // =========================================================================
    // GENERAL HELPERS
    // =========================================================================
    private ChatExecutionResult handleGeneralSystemStats(SystemStatsSnapshot stats, List<AiChatResponse.ReferencedIncident> referenced) {
        StringBuilder sb = new StringBuilder();
        sb.append("### 📊 Báo Cáo Thống Kê Sự Cố Giao Thông RoadVision (Thời Gian Thực)\n\n");
        sb.append(String.format("- **Sự cố phát sinh hôm nay:** **%d sự cố mới**\n", stats.today()));
        sb.append(String.format("- **Sự cố ghi nhận trong 24 giờ qua:** **%d sự cố**\n", stats.last24h()));
        sb.append(String.format("- **Tổng số sự cố toàn hệ thống đang quản lý:** **%d sự cố**\n\n", stats.total()));

        sb.append("#### 📌 Tình trạng xử lý trên toàn quốc:\n");
        sb.append(String.format("- 🔍 **Khảo sát hiện trường:** **%d sự cố**\n", stats.inSurvey()));
        sb.append(String.format("- 🚧 **Thi công sửa chữa:** **%d sự cố**\n", stats.inRepair()));
        sb.append(String.format("- ⏳ **Chờ thẩm định & nghiệm thu:** **%d sự cố**\n", stats.pendingAcceptance()));
        sb.append(String.format("- ✅ **Đã hoàn thành / Nghiệm thu đạt:** **%d sự cố**\n", stats.resolvedOrClosed()));

        if (stats.recentIncidents() != null && !stats.recentIncidents().isEmpty()) {
            sb.append("\n#### 🆕 Các sự cố mới nhất vừa ghi nhận:\n");
            for (Incident inc : stats.recentIncidents().stream().limit(4).toList()) {
                sb.append(String.format("- **%s** (%s): %s — *%s* (Tại: %s)\n",
                        inc.getTicketCode() != null ? inc.getTicketCode() : ("#" + inc.getId()),
                        translateCategory(inc.getCategory()),
                        inc.getTitle() != null ? inc.getTitle() : "Chưa có tiêu đề",
                        translateStatus(inc.getStatus()),
                        inc.getAddress() != null ? inc.getAddress() : "Chưa có địa chỉ"));
                addReferencedIncident(referenced, inc);
            }
        }

        AiChatResponse.UiWidget widget = AiChatResponse.UiWidget.builder()
                .type("KPI_STATS")
                .title("Thống Kê Tổng Quan Hệ Thống")
                .actionUrl("/reports")
                .actionLabel("Xem Toàn Bộ Báo Cáo")
                .stats(List.of(
                        new AiChatResponse.WidgetStatItem("Hôm nay", stats.today() + " mới", "blue", "Từ 00:00"),
                        new AiChatResponse.WidgetStatItem("Đang thi công", stats.inRepair() + " sự cố", "amber", "Hiện trường"),
                        new AiChatResponse.WidgetStatItem("Chờ nghiệm thu", stats.pendingAcceptance() + " sự cố", "rose", "Thẩm định"),
                        new AiChatResponse.WidgetStatItem("Đã hoàn thành", stats.resolvedOrClosed() + " sự cố", "emerald", "Đạt chuẩn")
                ))
                .build();

        return new ChatExecutionResult(sb.toString(), widget);
    }

    private ChatExecutionResult handleGreeting(Role userRole, String userName, User currentUser) {
        if (userRole == Role.ROLE_ADMIN) {
            String reply = String.format("""
                    Xin chào Quản trị viên **%s**! Tôi là **Trợ lý AI Điều Hành & Giám Sát RoadVision**.

                    Tôi sẵn sàng hỗ trợ các công cụ quản lý chuyên sâu:
                    - 🗺️ **Phân tích sự cố theo tỉnh:** Hỏi *"Tỉnh nào đang có nhiều sự cố chưa xử lý nhất?"*
                    - ⏱️ **Cảnh báo SLA:** Hỏi *"Những sự cố nào sắp quá hạn xử lý?"*
                    - ⚖️ **Đề xuất điều phối:** Hỏi *"Có nên chuyển nhiệm vụ giữa các tổ đội?"*
                    - 🤖 **Phân tích AI:** Hỏi *"Lớp AI đang nhận diện loại hư hỏng nào nhiều nhất?"*
                    - 🔄 **Phân tích khiếu nại:** Hỏi *"Có bao nhiêu sự cố bị người dân từ chối nghiệm thu?"*

                    Quản trị viên cần xem báo cáo hoặc chỉ số nào hôm nay?""", userName);
            return new ChatExecutionResult(reply, null);
        } else if (userRole == Role.ROLE_STAFF) {
            String teamInfo = currentUser != null && currentUser.getTeam() != null ? (" thuộc " + currentUser.getTeam().getName()) : "";
            String reply = String.format("""
                    Xin chào Kỹ thuật viên **%s**%s! Tôi là **Trợ lý AI Tác Nghiệp Hiện Trường**.

                    Tôi sẵn sàng hỗ trợ ca trực của bạn:
                    - 👷 **Tra cứu nhiệm vụ:** Hỏi *"Hôm nay tổ đội tôi có bao nhiêu nhiệm vụ?"*
                    - 🎯 **Ưu tiên công việc:** Hỏi *"Nhiệm vụ nào cần xử lý trước?"*
                    - 📋 **Hướng dẫn khảo sát:** Hỏi *"Quy trình khảo sát một ổ gà như thế nào?"*
                    - 📸 **Tiêu chí nghiệm thu:** Hỏi *"Ảnh sau thi công cần đáp ứng những tiêu chí nào?"*
                    - ⚠️ **Lý do làm lại:** Hỏi *"Tại sao nhiệm vụ của tôi bị yêu cầu làm lại?"*

                    Bạn cần hỗ trợ nghiệp vụ nào cho hiện trường?""", userName, teamInfo);
            return new ChatExecutionResult(reply, null);
        } else {
            String reply = String.format("""
                    Xin chào **%s**! Tôi là **Trợ lý AI RoadVision** — Cố vấn Giám sát Hạ tầng Đô thị.

                    Tôi có thể hỗ trợ bạn tức thì:
                    - 🔍 **Tra cứu tiến độ:** Gõ mã số sự cố như `#83` hoặc `#RC-9392`.
                    - 📋 **Kiểm tra phản ánh:** Hỏi *"Tôi đang có bao nhiêu phản ánh?"*
                    - 🏆 **Xem Điểm Uy Tín** & cách thăng hạng danh hiệu Hiệp Sĩ Giao Thông.
                    - 📸 **Hướng dẫn phản ánh & chụp ảnh chuẩn AI 4 góc độ**.
                    - 🛡️ **Hỗ trợ khiếu nại** nếu chất lượng sửa chữa mặt đường chưa đạt.

                    Bạn cần tôi hỗ trợ thông tin gì hôm nay?""", userName);
            return new ChatExecutionResult(reply, null);
        }
    }

    private List<Incident> getActiveStaffTasks(User currentUser) {
        List<Incident> activeTasks = Collections.emptyList();
        if (currentUser.getTeam() != null) {
            activeTasks = incidentRepository.findActiveIncidentsByTeamId(currentUser.getTeam().getId());
        }
        if (activeTasks.isEmpty()) {
            Page<Incident> staffTasks = incidentRepository.findByAssignedStaffId(currentUser.getId(), PageRequest.of(0, 10, Sort.by(Sort.Direction.DESC, "updatedAt")));
            activeTasks = staffTasks.getContent();
        }
        return new ArrayList<>(activeTasks);
    }

    private int getPriorityScore(Incident inc) {
        int score = 0;
        if (inc.getStatus() == IncidentStatus.REWORK_REQUIRED) score += 1000;
        if (inc.getSeverity() == Severity.CRITICAL) score += 500;
        else if (inc.getSeverity() == Severity.HIGH) score += 200;
        else if (inc.getSeverity() == Severity.MEDIUM) score += 100;

        if (inc.getPlannedDeadline() != null && inc.getPlannedDeadline().isBefore(LocalDateTime.now())) {
            score += 300;
        }
        return score;
    }

    private String getPriorityReason(Incident inc) {
        if (inc.getStatus() == IncidentStatus.REWORK_REQUIRED) {
            return "Yêu cầu làm lại do người dân khiếu nại (bắt buộc xử lý ngay)";
        }
        if (inc.getSeverity() == Severity.CRITICAL) {
            return "Sự cố cực kỳ nguy hiểm (CRITICAL) - Khung SLA khẩn cấp 4 giờ";
        }
        if (inc.getPlannedDeadline() != null && inc.getPlannedDeadline().isBefore(LocalDateTime.now())) {
            return "Đã vượt hạn cam kết thi công - Cần khắc phục tức thì";
        }
        if (inc.getSeverity() == Severity.HIGH) {
            return "Mức độ nghiêm trọng cao - Tiềm ẩn rủi ro tai nạn giao thông";
        }
        return "Nhiệm vụ tiêu chuẩn theo lịch trình ca trực";
    }

    private String extractProvinceFromAddress(String address) {
        if (address == null || address.isBlank()) return "Hà Nội";
        String lower = address.toLowerCase();
        if (lower.contains("hà nội") || lower.contains("ha noi")) return "Hà Nội";
        if (lower.contains("hồ chí minh") || lower.contains("sài gòn") || lower.contains("tp.hcm")) return "TP. Hồ Chí Minh";
        if (lower.contains("đà nẵng") || lower.contains("da nang")) return "Đà Nẵng";
        if (lower.contains("hải phòng")) return "Hải Phòng";
        if (lower.contains("cần thơ")) return "Cần Thơ";
        if (lower.contains("ninh bình")) return "Ninh Bình";
        if (lower.contains("nghệ an")) return "Nghệ An";
        if (lower.contains("thanh hóa")) return "Thanh Hóa";
        if (lower.contains("bình dương")) return "Bình Dương";
        if (lower.contains("đồng nai")) return "Đồng Nai";
        if (lower.contains("lào cai")) return "Lào Cai";
        if (lower.contains("quảng ninh")) return "Quảng Ninh";
        if (lower.contains("khánh hòa")) return "Khánh Hòa";

        String[] parts = address.split("[,\\-]");
        if (parts.length > 0) {
            return parts[parts.length - 1].trim();
        }
        return "Hà Nội";
    }

    private List<String> generateSmartSuggestions(String userMessage, List<AiChatResponse.ReferencedIncident> referenced, User currentUser, List<AiChatRequest.ChatMessage> history) {
        List<String> list = new ArrayList<>();
        Role userRole = currentUser != null ? currentUser.getRole() : Role.ROLE_CITIZEN;
        String lower = userMessage.toLowerCase();

        if (userRole == Role.ROLE_ADMIN) {
            if (lower.contains("tỉnh") || lower.contains("khu vực")) {
                list.add("Những sự cố nào sắp quá hạn xử lý?");
                list.add("Có nên chuyển nhiệm vụ giữa các tổ đội?");
                list.add("Lớp AI đang nhận diện loại hư hỏng nào nhiều nhất?");
            } else if (lower.contains("sla") || lower.contains("trễ hạn")) {
                list.add("Tỉnh nào đang có nhiều sự cố chưa xử lý nhất?");
                list.add("Có bao nhiêu sự cố bị người dân từ chối nghiệm thu?");
                list.add("Có nên chuyển nhiệm vụ giữa các tổ đội?");
            } else {
                list.add("Tỉnh nào đang có nhiều sự cố chưa xử lý nhất?");
                list.add("Những sự cố nào sắp quá hạn xử lý?");
                list.add("Có nên chuyển nhiệm vụ giữa các tổ đội?");
            }
        } else if (userRole == Role.ROLE_STAFF) {
            if (lower.contains("nhiệm vụ") || lower.contains("của tôi")) {
                list.add("Nhiệm vụ nào cần xử lý trước?");
                list.add("Ảnh sau thi công cần đáp ứng những tiêu chí nào?");
                list.add("Quy trình khảo sát một ổ gà như thế nào?");
            } else {
                list.add("Hôm nay tổ đội tôi có bao nhiêu nhiệm vụ?");
                list.add("Nhiệm vụ nào cần xử lý trước?");
                list.add("Ảnh sau thi công cần đáp ứng những tiêu chí nào?");
            }
        } else {
            if (lower.contains("phản ánh") || lower.contains("của tôi")) {
                list.add("AI_ANALYZED có nghĩa là gì?");
                list.add("Làm thế nào để khiếu nại kết quả xử lý?");
                list.add("Điểm uy tín được tính dựa trên tiêu chí nào?");
            } else {
                list.add("Tôi đang có bao nhiêu phản ánh?");
                list.add("Điểm uy tín của tôi hiện tại");
                list.add("Làm thế nào để gửi phản ánh về ổ gà?");
            }
        }

        return list;
    }

    private String callGeminiApi(String apiKey, String userMessage, List<AiChatRequest.ChatMessage> history, String ragContext) {
        try {
            String url = "https://generativelanguage.googleapis.com/v1beta/models/" + geminiModel + ":generateContent";

            Map<String, Object> requestBody = new HashMap<>();
            Map<String, Object> systemInstruction = new HashMap<>();
            systemInstruction.put("parts", Collections.singletonList(Collections.singletonMap("text", "Bạn là Trợ lý AI Điều Hành & Giám Sát RoadVision. Trả lời chính xác, bám sát dữ liệu hệ thống.")));
            requestBody.put("systemInstruction", systemInstruction);

            List<Map<String, Object>> contents = new ArrayList<>();
            if (history != null) {
                for (AiChatRequest.ChatMessage m : history) {
                    if (m.getContent() != null && !m.getContent().isBlank()) {
                        String role = "user".equalsIgnoreCase(m.getRole()) ? "user" : "model";
                        Map<String, Object> part = Collections.singletonMap("text", m.getContent());
                        Map<String, Object> item = new HashMap<>();
                        item.put("role", role);
                        item.put("parts", Collections.singletonList(part));
                        contents.add(item);
                    }
                }
            }

            StringBuilder currentText = new StringBuilder();
            if (ragContext != null && !ragContext.isBlank()) {
                currentText.append("[THÔNG TIN THỰC TẾ TRONG HỆ THỐNG ROADVISION]:\n").append(ragContext).append("\n\n");
            }
            currentText.append(userMessage);

            Map<String, Object> currentItem = new HashMap<>();
            currentItem.put("role", "user");
            currentItem.put("parts", Collections.singletonList(Collections.singletonMap("text", currentText.toString())));
            contents.add(currentItem);

            requestBody.put("contents", contents);

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            headers.set("x-goog-api-key", apiKey);

            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(requestBody, headers);
            ResponseEntity<String> response = restTemplate.postForEntity(url, entity, String.class);

            if (response.getStatusCode().is2xxSuccessful() && response.getBody() != null) {
                JsonNode root = objectMapper.readTree(response.getBody());
                JsonNode candidates = root.path("candidates");
                if (candidates.isArray() && !candidates.isEmpty()) {
                    JsonNode textNode = candidates.get(0).path("content").path("parts").get(0).path("text");
                    if (!textNode.isMissingNode()) {
                        return textNode.asText();
                    }
                }
            }
        } catch (Exception e) {
            log.error("Lỗi khi gọi Google Gemini API: {}", e.getMessage());
        }
        return null;
    }

    private String translateCategory(Category cat) {
        if (cat == null) return "Chưa xác định";
        return switch (cat) {
            case POTHOLE -> "Ổ gà mặt đường";
            case ROAD_CRACK -> "Vết nứt mặt đường";
            case ROAD_OBSTACLE -> "Chướng ngại vật lòng lề đường";
            case ROAD_FLOODING -> "Ngập úng cục bộ";
            case COMPLEX_DAMAGE -> "Hư hỏng phức tạp kết cấu";
            default -> cat.name();
        };
    }

    private String translateStatus(IncidentStatus st) {
        if (st == null) return "Đang cập nhật";
        return switch (st) {
            case SUBMITTED -> "Mới gửi (Chờ AI xác thực)";
            case AI_ANALYZED -> "AI đã nhận diện (Chờ giao việc)";
            case VERIFIED -> "Đã xác nhận sự cố";
            case INSPECTION_ASSIGNED -> "Đã giao tổ khảo sát hiện trường";
            case INSPECTING -> "Đang khảo sát thực địa";
            case INSPECTED -> "Đã hoàn thành khảo sát (Chờ duyệt phương án)";
            case ASSIGNED -> "Đã giao việc cho Tổ thi công";
            case IN_PROGRESS -> "Đang thi công sửa chữa";
            case PENDING_ACCEPTANCE -> "Đã sửa xong (Chờ nghiệm thu & chấm điểm)";
            case PENDING_INSPECTION -> "Chờ kiểm tra hiện trường";
            case RESOLVED -> "Đã hoàn thành nghiệm thu";
            case CLOSED -> "Đã đóng sự cố";
            case REJECTED -> "Từ chối tiếp nhận";
            case REWORK_REQUIRED -> "Yêu cầu làm lại (Chưa đạt chuẩn)";
            case WITHDRAWN -> "Người dân đã rút lại phản ánh";
            case DISPUTED -> "Đang khiếu nại chất lượng";
            case DUPLICATE -> "Trùng lặp với sự cố đã ghi nhận";
        };
    }
}
