package com.roadvision.controller;

import com.roadvision.dto.AdminAnalyticsResponse;
import com.roadvision.dto.IncidentResponse;
import com.roadvision.enums.Category;
import com.roadvision.enums.IncidentStatus;
import com.roadvision.enums.Severity;
import com.roadvision.service.AiInferenceService;
import com.roadvision.service.IncidentService;
import com.roadvision.util.SimpleXlsxExporter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

@RestController
@RequiredArgsConstructor
@Tag(name = "Admin Analytics & AI Telemetry", description = "Trung tâm phân tích KPI, xuất GeoJSON và theo dõi viễn trắc AI")
public class AdminAnalyticsController {

    private final IncidentService incidentService;
    private final AiInferenceService aiInferenceService;

    /**
     * BÁO CÁO & PHÂN TÍCH KPI TỔNG THỂ DÀNH CHO QUẢN TRỊ VIÊN
     * Phục vụ màn hình Stitch: roadcare_admin_control_center_analytics
     */
    @GetMapping("/api/v1/admin/analytics")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Lấy dữ liệu KPI, phân bổ danh mục, và luồng viễn trắc AI phục vụ Dashboard điều hành")
    public ResponseEntity<AdminAnalyticsResponse> getAdminAnalytics(
            @RequestParam(value = "timeframe", required = false, defaultValue = "30d") String timeframe,
            @RequestParam(value = "district", required = false, defaultValue = "ALL") String district) {
        return ResponseEntity.ok(incidentService.getAdminAnalytics(timeframe, district));
    }

    /**
     * XUẤT TOÀN BỘ SỰ CỐ DƯỚI ĐỊNH DẠNG GIS GEOJSON
     * Hỗ trợ đồng bộ dữ liệu vào QGIS / ArcGIS / Bản đồ quy hoạch đô thị
     */
    @GetMapping(value = "/api/v1/admin/export-geojson", produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Xuất toàn bộ tọa độ và hồ sơ sự cố theo chuẩn chuẩn GIS GeoJSON FeatureCollection")
    public ResponseEntity<Map<String, Object>> exportGeoJson() {
        List<IncidentResponse> incidents = incidentService.getAllIncidentsForMap();

        List<Map<String, Object>> features = new ArrayList<>();
        for (IncidentResponse inc : incidents) {
            if (inc.getLatitude() == null || inc.getLongitude() == null) continue;

            Map<String, Object> feature = new LinkedHashMap<>();
            feature.put("type", "Feature");

            Map<String, Object> geometry = new LinkedHashMap<>();
            geometry.put("type", "Point");
            geometry.put("coordinates", Arrays.asList(inc.getLongitude(), inc.getLatitude()));
            feature.put("geometry", geometry);

            Map<String, Object> properties = new LinkedHashMap<>();
            properties.put("id", inc.getId());
            properties.put("ticketCode", inc.getTicketCode());
            properties.put("title", inc.getTitle());
            properties.put("status", inc.getStatus());
            properties.put("category", inc.getCategory());
            properties.put("severity", inc.getSeverity());
            properties.put("routeCorridor", inc.getRouteCorridor());
            properties.put("zoneName", inc.getZoneName());
            properties.put("address", inc.getAddress());
            properties.put("createdAt", inc.getCreatedAt());
            properties.put("upvotes", inc.getUpvoteCount());
            feature.put("properties", properties);

            features.add(feature);
        }

        Map<String, Object> geoJson = new LinkedHashMap<>();
        geoJson.put("type", "FeatureCollection");
        geoJson.put("name", "RoadCare_Infrastructure_Incidents");
        geoJson.put("crs", Map.of(
                "type", "name",
                "properties", Map.of("name", "urn:ogc:def:crs:OGC:1.3:CRS84")
        ));
        geoJson.put("features", features);

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"roadcare_incidents_" + System.currentTimeMillis() + ".geojson\"")
                .body(geoJson);
    }

    private static final DateTimeFormatter VI_DT_FORMAT = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    private static final Map<String, String> PROVINCE_LABELS = Map.ofEntries(
            Map.entry("HANOI", "TP. Hà Nội"),
            Map.entry("TPHCM", "TP. Hồ Chí Minh"),
            Map.entry("HAIPHONG", "TP. Hải Phòng"),
            Map.entry("DANANG", "TP. Đà Nẵng"),
            Map.entry("CANTHO", "TP. Cần Thơ"),
            Map.entry("HUE", "TP. Huế"),
            Map.entry("LAICHAU", "Lai Châu"),
            Map.entry("DIENBIEN", "Điện Biên"),
            Map.entry("SONLA", "Sơn La"),
            Map.entry("CAOBANG", "Cao Bằng"),
            Map.entry("LANGSON", "Lạng Sơn"),
            Map.entry("QUANGNINH", "Quảng Ninh"),
            Map.entry("THANHHOA", "Thanh Hóa"),
            Map.entry("NGHEAN", "Nghệ An"),
            Map.entry("HATINH", "Hà Tĩnh"),
            Map.entry("TUYENQUANG", "Tuyên Quang"),
            Map.entry("LAOCAI", "Lào Cai"),
            Map.entry("THAINGUYEN", "Thái Nguyên"),
            Map.entry("PHUTHO", "Phú Thọ"),
            Map.entry("BACNINH", "Bắc Ninh"),
            Map.entry("HUNGYEN", "Hưng Yên"),
            Map.entry("NINHBINH", "Ninh Bình"),
            Map.entry("QUANGTRI", "Quảng Trị"),
            Map.entry("QUANGNGAI", "Quảng Ngãi"),
            Map.entry("GIALAI", "Gia Lai"),
            Map.entry("KHANHHOA", "Khánh Hòa"),
            Map.entry("LAMDONG", "Lâm Đồng"),
            Map.entry("DAKLAK", "Đắk Lắk"),
            Map.entry("DONGNAI", "Đồng Nai"),
            Map.entry("TAYNINH", "Tây Ninh"),
            Map.entry("VINHLONG", "Vĩnh Long"),
            Map.entry("DONGTHAP", "Đồng Tháp"),
            Map.entry("ANGIANG", "An Giang"),
            Map.entry("CAMAU", "Cà Mau")
    );

    private String formatCategoryVi(Category c) {
        if (c == null) return "";
        return switch (c) {
            case POTHOLE -> "Ổ gà / Hố sụt";
            case ROAD_CRACK -> "Vết nứt mặt đường";
            case ROAD_FLOODING -> "Điểm ngập úng";
            case ROAD_OBSTACLE -> "Chướng ngại vật";
            case COMPLEX_DAMAGE -> "Hư hỏng phức hợp";
            case OTHER -> "Hư hỏng khác";
        };
    }

    private String formatSeverityVi(Severity s) {
        if (s == null) return "";
        return switch (s) {
            case CRITICAL -> "Khẩn cấp";
            case HIGH -> "Nghiêm trọng";
            case MEDIUM -> "Trung bình";
            case LOW -> "Nhẹ";
        };
    }

    private String formatStatusVi(IncidentStatus st) {
        if (st == null) return "";
        return switch (st) {
            case SUBMITTED -> "Mới tiếp nhận";
            case AI_ANALYZED -> "AI đã phân tích";
            case VERIFIED -> "Đã xác minh";
            case INSPECTION_ASSIGNED -> "Chờ khảo sát";
            case INSPECTING -> "Đang khảo sát";
            case INSPECTED -> "Đã khảo sát";
            case ASSIGNED -> "Đã giao thi công";
            case IN_PROGRESS -> "Đang thi công";
            case PENDING_INSPECTION -> "Chờ kiểm tra";
            case PENDING_ACCEPTANCE -> "Chờ nghiệm thu";
            case REWORK_REQUIRED -> "Yêu cầu làm lại";
            case RESOLVED -> "Đã sửa xong";
            case CLOSED -> "Đã đóng hồ sơ";
            case REJECTED -> "Đã từ chối";
            case WITHDRAWN -> "Người dân đã rút";
            case DISPUTED -> "Đang khiếu nại";
            case DUPLICATE -> "Trùng lặp";
        };
    }

    private String formatFlagVi(String flag) {
        if (flag == null || flag.isBlank()) return "—";
        return switch (flag.toUpperCase()) {
            case "SLA_OVERDUE" -> "Quá hạn SLA";
            case "SLA_WARNING" -> "Sắp quá hạn SLA";
            case "NEEDS_MANUAL_REVIEW" -> "Cần kiểm duyệt";
            case "TRUSTED_REPORT" -> "Tin cậy cao";
            case "FAST_TRACK" -> "Thi công khẩn cấp";
            case "SUSPECTED_DUPLICATE_IMAGE" -> "Nghi trùng ảnh";
            case "LOW_PRIORITY_REVIEW" -> "Ưu tiên kiểm duyệt thấp";
            case "FRAUD_REVOKED" -> "Thu hồi gian lận";
            case "DUPLICATE" -> "Trùng lặp";
            case "INVALID_LOCATION" -> "Sai vị trí";
            default -> flag;
        };
    }

    private String formatProvinceVi(String code, String zoneName) {
        if (code != null && !code.isBlank()) {
            String mapped = PROVINCE_LABELS.get(code.trim().toUpperCase());
            if (mapped != null) return mapped;
        }
        return (zoneName != null && !zoneName.isBlank()) ? zoneName : (code != null ? code : "");
    }

    private String formatDateTimeVi(LocalDateTime dt) {
        return dt != null ? dt.format(VI_DT_FORMAT) : "—";
    }

    private List<List<String>> buildFormattedIncidentRows(List<IncidentResponse> incidents) {
        List<List<String>> rows = new ArrayList<>(incidents.size());
        int stt = 1;
        for (IncidentResponse inc : incidents) {
            String aiConf = (inc.getAiDetection() != null && inc.getAiDetection().getConfidence() != null)
                    ? String.format(Locale.US, "%.1f%%", inc.getAiDetection().getConfidence().doubleValue() * 100.0)
                    : "—";
            String coords = (inc.getLatitude() != null && inc.getLongitude() != null)
                    ? String.format(Locale.US, "%.5f, %.5f", inc.getLatitude().doubleValue(), inc.getLongitude().doubleValue())
                    : "—";
            rows.add(Arrays.asList(
                    String.valueOf(stt++),
                    inc.getTicketCode() != null ? inc.getTicketCode() : "",
                    inc.getTitle() != null ? inc.getTitle() : "",
                    formatCategoryVi(inc.getCategory()),
                    formatSeverityVi(inc.getSeverity()),
                    formatStatusVi(inc.getStatus()),
                    formatFlagVi(inc.getFlag()),
                    formatProvinceVi(inc.getRouteCorridor(), inc.getZoneName()),
                    inc.getAddress() != null ? inc.getAddress() : "",
                    coords,
                    aiConf,
                    inc.getUpvoteCount() != null ? String.valueOf(inc.getUpvoteCount()) : "0",
                    formatDateTimeVi(inc.getPlannedDeadline()),
                    formatDateTimeVi(inc.getCreatedAt()),
                    formatDateTimeVi(inc.getResolvedAt())
            ));
        }
        return rows;
    }

    /**
     * XUẤT BÁO CÁO DANH SÁCH SỰ CỐ RA EXCEL CHUẨN ĐỊNH DẠNG (.XLSX)
     */
    @GetMapping(value = "/api/v1/admin/export-excel", produces = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Xuất báo cáo tổng hợp danh sách sự cố ra tệp Microsoft Excel (.xlsx) định dạng đẹp")
    public ResponseEntity<byte[]> exportExcel() {
        List<IncidentResponse> incidents = incidentService.getAllIncidentsForMap();
        List<String> headers = Arrays.asList(
                "STT", "Mã hồ sơ", "Tiêu đề sự cố", "Danh mục", "Mức độ",
                "Trạng thái", "Cờ cảnh báo", "Tỉnh / Thành phố", "Địa chỉ chi tiết",
                "Tọa độ GPS", "Độ tin cậy AI", "Đồng tình", "Hạn SLA", "Ngày tiếp nhận", "Ngày hoàn thành"
        );
        int[] minWidths = {6, 12, 34, 20, 15, 18, 18, 18, 36, 22, 14, 11, 18, 18, 18};
        int[] maxWidths = {8, 15, 48, 24, 18, 22, 24, 24, 52, 26, 16, 13, 20, 20, 20};
        boolean[] centerCols = {true, true, false, false, true, true, true, false, false, true, true, true, true, true, true};

        String subtitle = "Ngày xuất báo cáo: " + LocalDateTime.now().format(VI_DT_FORMAT)
                + "   |   Tổng số hồ sơ: " + incidents.size() + " sự cố";

        byte[] xlsxBytes = SimpleXlsxExporter.generateWorkbook(
                "BaoCaoSuCo",
                "BÁO CÁO TỔNG HỢP SỰ CỐ HẠ TẦNG ĐƯỜNG BỘ — ROADVISION",
                subtitle,
                headers,
                buildFormattedIncidentRows(incidents),
                minWidths,
                maxWidths,
                centerCols
        );

        String dateTag = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd"));
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"roadvision_bao_cao_su_co_" + dateTag + ".xlsx\"")
                .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .body(xlsxBytes);
    }

    /**
     * XUẤT BÁO CÁO DANH SÁCH SỰ CỐ RA EXCEL / CSV (UTF-8 BOM)
     */
    @GetMapping(value = "/api/v1/admin/export-csv", produces = "text/csv; charset=UTF-8")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Xuất báo cáo tổng hợp danh sách sự cố và SLA ra tệp CSV (mở trực tiếp bằng Excel)")
    public ResponseEntity<byte[]> exportCsv() {
        List<IncidentResponse> incidents = incidentService.getAllIncidentsForMap();
        StringBuilder sb = new StringBuilder("\uFEFF");
        sb.append("Mã hồ sơ,Tiêu đề,Danh mục,Mức độ,Trạng thái,Cờ cảnh báo,Tỉnh/Thành phố,Địa chỉ,Vĩ độ,Kinh độ,Độ tin cậy AI,Đồng tình,Hạn SLA,Ngày tạo,Ngày hoàn thành\n");

        for (IncidentResponse inc : incidents) {
            String aiConf = (inc.getAiDetection() != null && inc.getAiDetection().getConfidence() != null)
                    ? String.format(Locale.US, "%.1f%%", inc.getAiDetection().getConfidence().doubleValue() * 100.0)
                    : "";
            sb.append(csvCell(inc.getTicketCode())).append(',')
              .append(csvCell(inc.getTitle())).append(',')
              .append(csvCell(formatCategoryVi(inc.getCategory()))).append(',')
              .append(csvCell(formatSeverityVi(inc.getSeverity()))).append(',')
              .append(csvCell(formatStatusVi(inc.getStatus()))).append(',')
              .append(csvCell(formatFlagVi(inc.getFlag()))).append(',')
              .append(csvCell(formatProvinceVi(inc.getRouteCorridor(), inc.getZoneName()))).append(',')
              .append(csvCell(inc.getAddress())).append(',')
              .append(csvCell(inc.getLatitude() != null ? inc.getLatitude().toPlainString() : "")).append(',')
              .append(csvCell(inc.getLongitude() != null ? inc.getLongitude().toPlainString() : "")).append(',')
              .append(csvCell(aiConf)).append(',')
              .append(csvCell(inc.getUpvoteCount() != null ? String.valueOf(inc.getUpvoteCount()) : "0")).append(',')
              .append(csvCell(formatDateTimeVi(inc.getPlannedDeadline()))).append(',')
              .append(csvCell(formatDateTimeVi(inc.getCreatedAt()))).append(',')
              .append(csvCell(formatDateTimeVi(inc.getResolvedAt())))
              .append('\n');
        }

        byte[] bytes = sb.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"roadvision_report_" + System.currentTimeMillis() + ".csv\"")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(bytes);
    }

    private String csvCell(String value) {
        if (value == null) return "\"\"";
        String safe = value.replace("\r", " ").replace("\n", " ");
        // Chống CSV Formula Injection khi mở bằng Excel
        if (!safe.isEmpty() && (safe.startsWith("=") || safe.startsWith("+") || safe.startsWith("-") || safe.startsWith("@"))) {
            safe = "'" + safe;
        }
        return "\"" + safe.replace("\"", "\"\"") + "\"";
    }

    /**
     * GIÁM SÁT VIỄN TRẮC MÔ HÌNH AI (AI ENGINE TELEMETRY)
     * Phục vụ tài liệu: roadcare_ai_incident_engine
     */
    @GetMapping("/api/v1/ai/telemetry")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Giám sát trạng thái hoạt động viễn trắc của mô hình YOLOv8 ONNX Runtime")
    public ResponseEntity<Map<String, Object>> getAiTelemetry() {
        AdminAnalyticsResponse analytics = incidentService.getAdminAnalytics("30d", "ALL");
        Map<String, Object> telemetry = new LinkedHashMap<>();
        telemetry.put("modelName", "YOLOv8-RoadCare");
        telemetry.put("modelVersion", analytics.getAiModelVersion());
        telemetry.put("runtimeEngine", "Microsoft ONNX Runtime 1.18.0");
        telemetry.put("targetResolution", "640x640 RGB (NCHW)");
        telemetry.put("hardwareAccelerator", "In-Process CPU TensorRT Optimized");
        telemetry.put("activeConfidenceThreshold", aiInferenceService.getConfidenceThreshold());
        telemetry.put("supportedClasses", Arrays.asList("pothole", "crack", "flooding", "obstacle", "complex_damage"));
        telemetry.put("medianLatencyMs", analytics.getAvgInferenceLatencyMs());
        telemetry.put("status", aiInferenceService.isModelLoaded() ? "ACTIVE_HEALTHY" : "MODEL_STANDBY");
        telemetry.put("timestamp", System.currentTimeMillis());
        return ResponseEntity.ok(telemetry);
    }
}
