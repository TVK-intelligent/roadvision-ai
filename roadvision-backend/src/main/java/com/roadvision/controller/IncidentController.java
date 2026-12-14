package com.roadvision.controller;

import com.roadvision.dto.*;
import com.roadvision.entity.User;
import com.roadvision.entity.UserReputationTransaction;
import com.roadvision.enums.Category;
import com.roadvision.enums.IncidentStatus;
import com.roadvision.enums.Role;
import com.roadvision.security.JwtTokenProvider;
import com.roadvision.service.IncidentService;
import com.roadvision.service.UserService;
import io.swagger.v3.oas.annotations.Operation;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/incidents")
@RequiredArgsConstructor
@Tag(name = "Incident Management", description = "Các API cốt lõi trong chu trình 7 giai đoạn xử lý sự cố hạ tầng đường bộ RoadVision")
public class IncidentController {

    private final IncidentService incidentService;
    private final UserService userService;
    private final JwtTokenProvider jwtTokenProvider;
    private final com.roadvision.service.AiInferenceService aiInferenceService;
    private final com.roadvision.ai.queue.InferenceQueueService inferenceQueueService;
    private final com.roadvision.ai.verify.DetectionVerifier detectionVerifier;
    private final com.roadvision.security.PublicIpRateLimiter publicIpRateLimiter;

    /**
     * PHA 1 & 2: Tiếp nhận phản ánh từ người dân & AI tự động phân tích
     */
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('CITIZEN', 'ADMIN')")
    @Operation(summary = "Pha 1 & 2: Nộp phản ánh sự cố kèm ảnh hiện trường và GPS (Kích hoạt AI ONNX Runtime)")
    public ResponseEntity<IncidentResponse> createIncident(
            @RequestHeader("Authorization") String authHeader,
            @RequestParam("image") MultipartFile image,
            @RequestParam("latitude") BigDecimal latitude,
            @RequestParam("longitude") BigDecimal longitude,
            @RequestParam(value = "originalLatitude", required = false) BigDecimal originalLatitude,
            @RequestParam(value = "originalLongitude", required = false) BigDecimal originalLongitude,
            @RequestParam(value = "gpsAccuracy", required = false) Double gpsAccuracy,
            @RequestParam(value = "title", required = false) String title,
            @RequestParam(value = "description", required = false) String description,
            @RequestParam(value = "address", required = false) String address,
            @RequestParam(value = "category", required = false) Category category,
            @RequestParam(value = "categories", required = false) java.util.List<String> categories,
            @RequestParam(value = "threshold", required = false) Float threshold) {

        Long citizenId = getUserIdFromHeader(authHeader);

        java.util.List<Category> parsedCategories = new java.util.ArrayList<>();
        if (categories != null) {
            for (String c : categories) {
                if (c != null && !c.isBlank()) {
                    for (String part : c.split(",")) {
                        try {
                            Category cat = Category.valueOf(part.trim());
                            if (!parsedCategories.contains(cat)) {
                                parsedCategories.add(cat);
                            }
                        } catch (Exception ignored) {}
                    }
                }
            }
        }
        if (category != null && !parsedCategories.contains(category)) {
            parsedCategories.add(category);
        }

        Category effectiveCategory = category;
        if (parsedCategories.size() > 1) {
            effectiveCategory = Category.COMPLEX_DAMAGE;
        }

        IncidentCreateRequest request = IncidentCreateRequest.builder()
                .title(title)
                .description(description)
                .latitude(latitude)
                .longitude(longitude)
                .originalLatitude(originalLatitude != null ? originalLatitude : latitude)
                .originalLongitude(originalLongitude != null ? originalLongitude : longitude)
                .gpsAccuracy(gpsAccuracy)
                .address(address)
                .category(effectiveCategory)
                .categories(parsedCategories)
                .customThreshold(threshold)
                .build();

        IncidentResponse response = incidentService.createIncident(request, image, citizenId);
        return new ResponseEntity<>(response, HttpStatus.CREATED);
    }

    /**
     * PHA 1.5: Quét thử và phân tích ảnh thời gian thực qua YOLOv8 ONNX Runtime (Client Preview)
     */
    @PostMapping(value = "/analyze", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Quét thử và phân tích ảnh thời gian thực qua YOLOv8 ONNX Runtime (Công khai)")
    public ResponseEntity<Map<String, Object>> analyzeImage(
            @RequestParam("image") MultipartFile image,
            @RequestParam(value = "threshold", required = false, defaultValue = "0.25") float threshold,
            jakarta.servlet.http.HttpServletRequest httpRequest) {
        if (!publicIpRateLimiter.tryAcquire("ai-analyze", httpRequest, 20, 60_000L)) {
            return ResponseEntity.status(429).body(Map.of(
                    "message", "Bạn đang quét ảnh quá nhanh. Vui lòng đợi 1 phút rồi thử lại.",
                    "count", 0,
                    "boxes", List.of()
            ));
        }
        if (image == null || image.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Vui lòng chọn tệp ảnh hợp lệ."));
        }
        if (image.getSize() > 5L * 1024 * 1024) {
            return ResponseEntity.badRequest().body(Map.of("message", "Ảnh vượt quá giới hạn tối đa 5MB cho phân tích AI."));
        }
        long start = System.currentTimeMillis();
        List<com.roadvision.util.ImageTensorUtil.BoundingBox> boxes = new ArrayList<>();
        int imgWidth = 0;
        int imgHeight = 0;
        java.awt.image.BufferedImage bimg = null;
        String imageSha256 = null;
        try {
            byte[] bytes = image.getBytes();
            try {
                java.security.MessageDigest digest = java.security.MessageDigest.getInstance("SHA-256");
                byte[] hash = digest.digest(bytes);
                StringBuilder hexString = new StringBuilder();
                for (byte b : hash) {
                    String hex = Integer.toHexString(0xff & b);
                    if (hex.length() == 1) hexString.append('0');
                    hexString.append(hex);
                }
                imageSha256 = hexString.toString();
            } catch (Exception ignored) {}

            bimg = javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(bytes));
            if (bimg != null) {
                imgWidth = bimg.getWidth();
                imgHeight = bimg.getHeight();
                var cached = (imageSha256 != null && threshold >= 0.20f && threshold <= 0.30f)
                        ? aiInferenceService.getCachedInference(imageSha256)
                        : null;
                if (cached != null && !cached.boxes().isEmpty()) {
                    boxes = new ArrayList<>(cached.boxes());
                } else {
                    List<com.roadvision.ai.postprocess.DetectionBox> rawBoxes = inferenceQueueService.submitAndWait(bimg);
                    List<com.roadvision.ai.postprocess.DetectionBox> thresholdFiltered = rawBoxes.stream()
                            .filter(d -> d.confidence() >= threshold)
                            .toList();
                    var vr = detectionVerifier.verify(thresholdFiltered, bimg);
                    for (com.roadvision.ai.postprocess.DetectionBox d : vr.acceptedBoxes()) {
                        int bx = Math.max(0, Math.round(d.x1()));
                        int by = Math.max(0, Math.round(d.y1()));
                        int bw = Math.max(1, Math.min(imgWidth - bx, Math.round(d.x2() - d.x1())));
                        int bh = Math.max(1, Math.min(imgHeight - by, Math.round(d.y2() - d.y1())));
                        boxes.add(com.roadvision.util.ImageTensorUtil.BoundingBox.builder()
                                .className(d.className())
                                .confidence(d.confidence())
                                .x(bx)
                                .y(by)
                                .width(bw)
                                .height(bh)
                                .polygon(d.polygon())
                                .build());
                    }

                    // Fallback 1-tile Road-ROI: chỉ chạy khi Pass 1 không bắt được box nào (hỗ trợ ảnh góc rộng/vết nứt mảnh)
                    if (boxes.isEmpty() && imgWidth >= 120 && imgHeight >= 120) {
                        int roiX = Math.round(imgWidth * 0.08f);
                        int roiY = Math.round(imgHeight * 0.22f);
                        int roiW = Math.min(imgWidth - roiX, Math.round(imgWidth * 0.84f));
                        int roiH = imgHeight - roiY;
                        if (roiW >= 64 && roiH >= 64) {
                            java.awt.image.BufferedImage roiImg = bimg.getSubimage(roiX, roiY, roiW, roiH);
                            List<com.roadvision.ai.postprocess.DetectionBox> roiRaw = inferenceQueueService.submitAndWait(roiImg);
                            List<com.roadvision.ai.postprocess.DetectionBox> roiFiltered = roiRaw.stream()
                                    .filter(d -> d.confidence() >= threshold)
                                    .toList();
                            var roiVr = detectionVerifier.verify(roiFiltered, roiImg);
                            for (com.roadvision.ai.postprocess.DetectionBox d : roiVr.acceptedBoxes()) {
                                int bx = Math.max(0, Math.min(imgWidth - 1, roiX + Math.round(d.x1())));
                                int by = Math.max(0, Math.min(imgHeight - 1, roiY + Math.round(d.y1())));
                                int bw = Math.max(1, Math.min(imgWidth - bx, Math.round(d.x2() - d.x1())));
                                int bh = Math.max(1, Math.min(imgHeight - by, Math.round(d.y2() - d.y1())));
                                java.util.List<int[]> offsetPoly = null;
                                if (d.polygon() != null && !d.polygon().isEmpty()) {
                                    offsetPoly = new java.util.ArrayList<>(d.polygon().size());
                                    for (int[] pt : d.polygon()) {
                                        if (pt != null && pt.length >= 2) {
                                            offsetPoly.add(new int[]{
                                                    Math.max(0, Math.min(imgWidth - 1, roiX + pt[0])),
                                                    Math.max(0, Math.min(imgHeight - 1, roiY + pt[1]))
                                            });
                                        }
                                    }
                                }
                                boxes.add(com.roadvision.util.ImageTensorUtil.BoundingBox.builder()
                                        .className(d.className())
                                        .confidence(d.confidence())
                                        .x(bx)
                                        .y(by)
                                        .width(bw)
                                        .height(bh)
                                        .polygon(offsetPoly)
                                        .build());
                            }
                        }
                    }
                }
            }
        } catch (com.roadvision.ai.queue.InferenceOverloadException overload) {
            return ResponseEntity.status(429).body(Map.of(
                    "message", overload.getMessage(),
                    "count", 0,
                    "boxes", List.of()
            ));
        } catch (Exception e) {
            // empty boxes
        }

        com.roadvision.util.ImageTensorUtil.BoundingBox best = aiInferenceService.emptyDetection();
        if (!boxes.isEmpty()) {
            // Ưu tiên sự cố nguy hiểm khẩn cấp cản trở giao thông làm nhãn đại diện:
            // 1. ROAD_OBSTACLE (cây đổ, sạt lở, rào chắn sập cản đường)
            // 2. ROAD_FLOODING (ngập úng diện rộng)
            // 3. POTHOLE (ổ gà sụt lún)
            // 4. ROAD_CRACK (vết rạn nứt)
            best = boxes.stream().min(java.util.Comparator.comparingInt(b -> {
                return switch (b.getClassName()) {
                    case "ROAD_OBSTACLE" -> 0;
                    case "ROAD_FLOODING" -> 1;
                    case "POTHOLE" -> 2;
                    default -> 3;
                };
            })).orElse(boxes.get(0));
        }

        String estimatedSeverity = aiInferenceService.calculateSeverity(boxes, imgWidth, imgHeight);

        // Chỉ lưu bộ nhớ đệm khi threshold nằm trong vùng chuẩn mặc định để chống cache poisoning
        if (imageSha256 != null && !boxes.isEmpty() && threshold >= 0.20f && threshold <= 0.30f) {
            aiInferenceService.cacheInference(imageSha256, boxes, imgWidth, imgHeight, estimatedSeverity);
        }

        // Tính tổng diện tích hư hại % trên ảnh & đếm theo từng loại (classCounts)
        long totalArea = 0;
        java.util.Map<String, Integer> classCounts = new java.util.LinkedHashMap<>();
        for (com.roadvision.util.ImageTensorUtil.BoundingBox b : boxes) {
            totalArea += (long) b.getWidth() * b.getHeight();
            classCounts.put(b.getClassName(), classCounts.getOrDefault(b.getClassName(), 0) + 1);
        }
        double footprintPercent = (imgWidth > 0 && imgHeight > 0)
                ? ((double) totalArea / (imgWidth * imgHeight)) * 100.0
                : 0.0;

        String obstacleDetail = null;
        String incidentDetail = null;
        if (bimg != null && best != null) {
            incidentDetail = aiInferenceService.classifyIncidentDetail(bimg, best);
            if ("ROAD_OBSTACLE".equals(best.getClassName())) {
                obstacleDetail = incidentDetail;
            }
        }

        Map<String, Object> res = new HashMap<>();
        res.put("className", best.getClassName());
        res.put("confidence", best.getConfidence());
        res.put("obstacleDetail", obstacleDetail);
        res.put("incidentDetail", incidentDetail);
        res.put("bboxX", best.getX());
        res.put("bboxY", best.getY());
        res.put("bboxWidth", best.getWidth());
        res.put("bboxHeight", best.getHeight());
        res.put("count", boxes.size());
        res.put("boxes", boxes);
        res.put("classCounts", classCounts);
        res.put("estimatedSeverity", estimatedSeverity);
        res.put("footprintPercent", Math.round(footprintPercent * 10.0) / 10.0);
        res.put("activeThreshold", threshold);
        res.put("imageWidth", imgWidth);
        res.put("imageHeight", imgHeight);
        res.put("inferenceMs", System.currentTimeMillis() - start);
        return ResponseEntity.ok(res);
    }

    /**
     * PHA 3: Quản trị viên lấy danh sách hàng đợi điều phối (Dispatch Queue)
     */
    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'STAFF')")
    @Operation(summary = "Pha 3: Quản trị viên lấy danh sách sự cố theo bộ lọc (Hàng đợi điều phối)")
    public ResponseEntity<Page<IncidentResponse>> getIncidents(
            @RequestParam(value = "status", required = false) IncidentStatus status,
            @RequestParam(value = "statuses", required = false) java.util.List<IncidentStatus> statuses,
            @RequestParam(value = "category", required = false) Category category,
            @RequestParam(value = "search", required = false) String search,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size) {

        Pageable pageable = PageRequest.of(page, size, Sort.by("createdAt").descending());
        return ResponseEntity.ok(incidentService.getFilteredIncidents(status, statuses, category, search, pageable));
    }

    /**
     * Tra cứu nhanh phản ánh công khai theo mã phiếu (#RC-...) hoặc ID
     */
    @GetMapping("/lookup/{code}")
    @Operation(summary = "Tra cứu nhanh phản ánh theo mã phiếu (#RC-...) hoặc ID")
    public ResponseEntity<IncidentResponse> lookupIncident(@PathVariable("code") String code) {
        return ResponseEntity.ok(sanitizeForPublic(incidentService.getIncidentByTicketOrId(code)));
    }

    /**
     * Xem chi tiết hồ sơ sự cố (Detailed Dossier)
     */
    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('CITIZEN', 'ADMIN', 'STAFF')")
    @Operation(summary = "Xem toàn cảnh hồ sơ chi tiết một sự cố (Detailed Dossier #RC-...)")
    public ResponseEntity<IncidentResponse> getIncidentById(@PathVariable("id") Long id) {
        return ResponseEntity.ok(incidentService.getIncidentById(id));
    }

    /**
     * Lấy danh sách sự cố do chính người dân đang đăng nhập tạo ra
     */
    @GetMapping("/my")
    @PreAuthorize("hasRole('CITIZEN')")
    @Operation(summary = "Người dân xem danh sách các phản ánh do chính mình gửi")
    public ResponseEntity<Page<IncidentResponse>> getMyReports(
            @RequestHeader("Authorization") String authHeader,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "10") int size) {

        Long citizenId = getUserIdFromHeader(authHeader);
        Pageable pageable = PageRequest.of(page, size, Sort.by("createdAt").descending());
        return ResponseEntity.ok(incidentService.getMyIncidents(citizenId, pageable));
    }

    /**
     * Lấy danh sách sự cố được phân công cho nhân viên kỹ thuật đang đăng nhập
     */
    @GetMapping("/assigned-to-me")
    @PreAuthorize("hasRole('STAFF')")
    @Operation(summary = "Kỹ thuật viên hiện trường xem danh sách nhiệm vụ được giao")
    public ResponseEntity<Page<IncidentResponse>> getAssignedToMe(
            @RequestHeader("Authorization") String authHeader,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "10") int size) {

        Long staffId = getUserIdFromHeader(authHeader);
        Pageable pageable = PageRequest.of(page, size, Sort.by("createdAt").descending());
        return ResponseEntity.ok(incidentService.getAssignedToStaff(staffId, pageable));
    }

    /**
     * PHA 2.5: Quản trị viên thẩm định và xác nhận sự cố hợp lệ (VERIFIED)
     */
    @PostMapping("/{id}/verify")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Pha 2.5: Quản trị viên thẩm định và xác nhận sự cố hợp lệ (VERIFIED)")
    public ResponseEntity<IncidentResponse> verifyIncident(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id) {

        Long adminId = getUserIdFromHeader(authHeader);
        return ResponseEntity.ok(incidentService.verifyIncident(id, adminId));
    }

    /**
     * PHA 4.5: Quản trị viên phê duyệt nghiệm thu mặt đường (RESOLVED)
     */
    @PostMapping("/{id}/approve-inspection")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Pha 4.5: Quản trị viên kiểm tra đối chiếu Before/After và phê duyệt nghiệm thu (RESOLVED)")
    public ResponseEntity<IncidentResponse> approveInspection(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id,
            @RequestBody(required = false) Map<String, String> body) {

        Long adminId = getUserIdFromHeader(authHeader);
        String notes = body != null ? body.get("notes") : null;
        return ResponseEntity.ok(incidentService.approveInspection(id, notes, adminId));
    }

    /**
     * PHA 3: Quản trị viên từ chối tiếp nhận sự cố
     */
    @PostMapping("/{id}/reject")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Pha 3: Quản trị viên từ chối tiếp nhận sự cố rác hoặc sai quy định")
    public ResponseEntity<IncidentResponse> rejectIncident(
            @PathVariable("id") Long id,
            @Valid @RequestBody RejectionRequest request) {

        return ResponseEntity.ok(incidentService.rejectIncident(id, request));
    }

    /**
     * PHA 4: Kỹ thuật viên chuyển trạng thái khi có mặt tại hiện trường (IN_PROGRESS)
     */
    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAnyRole('STAFF', 'ADMIN')")
    @Operation(summary = "Pha 4: Cập nhật trạng thái tiến độ (Bắt đầu thi công IN_PROGRESS)")
    public ResponseEntity<IncidentResponse> updateStatus(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id,
            @RequestBody Map<String, String> body) {

        Long userId = getUserIdFromHeader(authHeader);
        IncidentStatus status = IncidentStatus.valueOf(body.get("status"));
        String reason = body.get("reason");
        return ResponseEntity.ok(incidentService.updateStatus(id, status, userId, reason));
    }

    /**
     * PHA 5: Đóng hồ sơ sự cố (Admin hoặc Citizen sau khi đã nghiệm thu đạt chuẩn RESOLVED)
     * Đánh giá chất lượng (Feedback) là tùy chọn, không bắt buộc để đóng phiếu.
     */
    @PostMapping("/{id}/close")
    @PreAuthorize("hasAnyRole('CITIZEN', 'ADMIN')")
    @Operation(summary = "Pha 5: Đóng hồ sơ sự cố sau khi đã nghiệm thu đạt chuẩn (RESOLVED -> CLOSED)")
    public ResponseEntity<IncidentResponse> closeIncident(
            @RequestHeader("Authorization") String authHeader,
            org.springframework.security.core.Authentication authentication,
            @PathVariable("id") Long id,
            @Valid @RequestBody(required = false) FeedbackRequest request) {

        Long userId = getUserIdFromHeader(authHeader);
        Role userRole = resolveRoleFromAuthentication(authentication);
        return ResponseEntity.ok(incidentService.closeIncident(id, request, userId, userRole));
    }

    /**
     * Đánh giá chất lượng phục vụ của người dân (Citizen Feedback & Rating)
     * Độc lập với Incident Status: Người dân có thể đánh giá bất kỳ lúc nào sau khi sự cố RESOLVED hoặc CLOSED
     */
    @PostMapping("/{id}/feedback")
    @PreAuthorize("hasRole('CITIZEN')")
    @Operation(summary = "Người dân đánh giá 1-5 sao và để lại nhận xét (sau khi sự cố đã RESOLVED hoặc CLOSED)")
    public ResponseEntity<IncidentResponse> submitFeedback(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id,
            @Valid @RequestBody FeedbackRequest request) {

        Long userId = getUserIdFromHeader(authHeader);
        return ResponseEntity.ok(incidentService.submitFeedback(id, request, userId));
    }

    /**
     * PHA 5: Người dân gửi khiếu nại nghiệm thu chưa đạt (Dispute)
     */
    @PostMapping("/{id}/dispute")
    @PreAuthorize("hasAnyRole('CITIZEN', 'ADMIN')")
    @Operation(summary = "Pha 5: Người dân khiếu nại mặt đường chưa đạt chuẩn hoặc AI cảnh báo lỗi sót lại")
    public ResponseEntity<IncidentResponse> disputeIncident(
            @RequestHeader("Authorization") String authHeader,
            org.springframework.security.core.Authentication authentication,
            @PathVariable("id") Long id,
            @Valid @RequestBody DisputeRequest request) {

        Long userId = getUserIdFromHeader(authHeader);
        Role userRole = resolveRoleFromAuthentication(authentication);
        return ResponseEntity.ok(incidentService.disputeIncident(id, request, userId, userRole));
    }

    @GetMapping("/disputes")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Admin lấy danh sách các sự cố đang bị khiếu nại (DISPUTED)")
    public ResponseEntity<Page<IncidentResponse>> getDisputedIncidents(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        Pageable pageable = PageRequest.of(page, size, Sort.by("updatedAt").descending());
        return ResponseEntity.ok(incidentService.getDisputedIncidents(pageable));
    }

    @PostMapping("/{id}/resolve-dispute")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Admin giải quyết khiếu nại: REOPEN (yêu cầu thi công lại) hoặc DISMISS (bác bỏ, giữ đóng hồ sơ)")
    public ResponseEntity<IncidentResponse> resolveDispute(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id,
            @RequestBody Map<String, String> body) {
        Long adminId = getUserIdFromHeader(authHeader);
        return ResponseEntity.ok(incidentService.resolveDispute(id, body.get("decision"), body.get("note"), adminId));
    }

    private Role resolveRoleFromAuthentication(org.springframework.security.core.Authentication authentication) {
        if (authentication != null && authentication.getAuthorities() != null) {
            return authentication.getAuthorities().stream()
                    .map(a -> a.getAuthority())
                    .filter(auth -> auth != null && auth.startsWith("ROLE_"))
                    .map(Role::valueOf)
                    .findFirst()
                    .orElse(Role.ROLE_CITIZEN);
        }
        return Role.ROLE_CITIZEN;
    }

    /**
     * Công dân cập nhật thông tin phản ánh khi còn ở trạng thái PENDING
     */
    @PutMapping("/{id}")
    @PreAuthorize("hasRole('CITIZEN')")
    @Operation(summary = "Công dân sửa thông tin phản ánh khi phản ánh đang chờ tiếp nhận (chưa điều phối)")
    public ResponseEntity<IncidentResponse> updateCitizenIncident(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id,
            @Valid @RequestBody CitizenIncidentUpdateRequest request) {
        Long citizenId = getUserIdFromHeader(authHeader);
        return ResponseEntity.ok(incidentService.updateCitizenIncident(id, request, citizenId));
    }

    /**
     * Công dân tự thu hồi phản ánh khi còn ở trạng thái chờ tiếp nhận
     */
    @PostMapping("/{id}/withdraw")
    @PreAuthorize("hasRole('CITIZEN')")
    @Operation(summary = "Công dân thu hồi phản ánh khi phản ánh đang chờ tiếp nhận (chưa điều phối)")
    public ResponseEntity<IncidentResponse> withdrawCitizenIncident(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id) {
        Long citizenId = getUserIdFromHeader(authHeader);
        return ResponseEntity.ok(incidentService.withdrawCitizenIncident(id, citizenId));
    }

    /**
     * PHA 5: Quản trị viên bác bỏ nghiệm thu và ra lệnh thi công lại (Rework Order)
     */
    @PostMapping("/{id}/rework")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Pha 5: Quản trị viên bác bỏ nghiệm thu và ra lệnh thi công lại cho Kỹ thuật viên")
    public ResponseEntity<IncidentResponse> reworkIncident(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id,
            @Valid @RequestBody ReworkRequest request) {

        Long adminId = getUserIdFromHeader(authHeader);
        return ResponseEntity.ok(incidentService.reworkIncident(id, request, adminId));
    }

    /**
     * API Công khai: Lấy chỉ số tổng quan cho trang chủ và bản đồ công cộng
     */
    @GetMapping("/public-stats")
    @Operation(summary = "API công khai cung cấp số liệu thống kê cho trang chủ")
    public ResponseEntity<Map<String, Object>> getPublicStats() {
        return ResponseEntity.ok(incidentService.getPublicStats());
    }

    /**
     * API Công khai: Lấy danh sách toàn bộ sự cố có tọa độ để vẽ bản đồ số hóa GIS
     */
    @GetMapping("/public-map")
    @Operation(summary = "API công khai cung cấp danh sách sự cố hợp lệ kèm tọa độ hiển thị trên bản đồ số GIS (loại bỏ REJECTED/WITHDRAWN/DUPLICATE và ẩn PII)")
    public ResponseEntity<List<IncidentResponse>> getPublicMapIncidents() {
        List<IncidentResponse> visible = incidentService.getAllIncidentsForMap().stream()
                .filter(i -> i.getStatus() != IncidentStatus.REJECTED
                        && i.getStatus() != IncidentStatus.WITHDRAWN
                        && i.getStatus() != IncidentStatus.DUPLICATE)
                .map(this::sanitizeForPublic)
                .toList();
        return ResponseEntity.ok(visible);
    }

    private IncidentResponse sanitizeForPublic(IncidentResponse r) {
        if (r == null) return null;
        r.setReporterPhone(null);
        r.setCitizenId(null);
        r.setReporterName("Công dân");
        r.setRejectionReason(null);
        r.setFastTrackReason(null);
        return r;
    }

    /**
     * PHA 1.8: Kiểm tra sự cố tương tự gần kề (Spatial Deduplication)
     */
    @GetMapping("/check-nearby")
    @Operation(summary = "Pha 1.8: Kiểm tra xem tại tọa độ GPS có sự cố tương tự trong bán kính lân cận không")
    public ResponseEntity<NearbyIncidentCheckResponse> checkNearby(
            @RequestParam("latitude") BigDecimal latitude,
            @RequestParam("longitude") BigDecimal longitude,
            @RequestParam(value = "category", required = false) Category category,
            @RequestParam(value = "radius", required = false, defaultValue = "25.0") Double radius) {
        return ResponseEntity.ok(incidentService.checkNearbyDuplicate(latitude, longitude, category, radius));
    }

    /**
     * PHA 1.9: Đồng tình với sự cố đã có (+1 Upvote)
     */
    @PostMapping("/{id}/upvote")
    @PreAuthorize("hasRole('CITIZEN')")
    @Operation(summary = "Pha 1.9: Người dân bấm đồng tình (+1 Upvote) với sự cố đã được báo cáo")
    public ResponseEntity<IncidentResponse> upvoteIncident(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id) {
        Long userId = getUserIdFromHeader(authHeader);
        return ResponseEntity.ok(incidentService.upvoteIncident(id, userId));
    }

    // =========================================================================
    // CÁC ENDPOINT CHO LUỒNG 7 GIAI ĐOẠN ĐỒ ÁN ROADVISION
    // =========================================================================

    @PostMapping("/{id}/assign-inspection")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Giai đoạn 3 & 4: Admin giao nhiệm vụ khảo sát hiện trường cho Tổ Khảo sát")
    public ResponseEntity<IncidentResponse> assignInspection(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id,
            @Valid @RequestBody InspectionAssignRequest request) {
        Long adminId = getUserIdFromHeader(authHeader);
        return ResponseEntity.ok(incidentService.assignInspection(id, request, adminId));
    }

    @PostMapping("/{id}/start-inspection")
    @PreAuthorize("hasAnyRole('STAFF', 'ADMIN')")
    @Operation(summary = "Giai đoạn 4: Nhân viên khảo sát xác nhận đã đến vị trí và bắt đầu khảo sát")
    public ResponseEntity<IncidentResponse> startInspection(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id) {
        Long staffId = getUserIdFromHeader(authHeader);
        return ResponseEntity.ok(incidentService.startInspecting(id, staffId));
    }

    @PostMapping(value = "/{id}/inspection-report", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('STAFF', 'ADMIN')")
    @Operation(summary = "Giai đoạn 4: Nhân viên gửi báo cáo khảo sát hiện trường, ảnh hiện trạng, đo đạc & phương án")
    public ResponseEntity<IncidentResponse> submitInspectionReport(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id,
            @Valid @RequestPart("data") InspectionReportRequest request,
            @RequestPart(value = "photos", required = false) List<MultipartFile> photos) {
        Long staffId = getUserIdFromHeader(authHeader);
        return ResponseEntity.ok(incidentService.submitInspectionReport(id, request, photos, staffId));
    }

    @PostMapping("/{id}/assign-construction")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Giai đoạn 5: Admin giao nhiệm vụ thi công cho Tổ Thi công chuyên trách")
    public ResponseEntity<IncidentResponse> assignConstruction(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id,
            @Valid @RequestBody ConstructionAssignRequest request) {
        Long adminId = getUserIdFromHeader(authHeader);
        return ResponseEntity.ok(incidentService.assignConstruction(id, request, adminId));
    }

    @PostMapping("/{id}/reject-inspection-report")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Giai đoạn 5: Admin từ chối phương án khảo sát và yêu cầu đo đạc/bổ sung số liệu")
    public ResponseEntity<IncidentResponse> rejectInspectionReport(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id,
            @RequestBody Map<String, String> request) {
        Long adminId = getUserIdFromHeader(authHeader);
        String reason = request != null ? request.get("reason") : null;
        return ResponseEntity.ok(incidentService.requestInspectionRevision(id, reason, adminId));
    }

    @PostMapping("/{id}/report-delay")
    @PreAuthorize("hasAnyRole('STAFF', 'ADMIN')")
    @Operation(summary = "Giai đoạn 6: Kỹ thuật viên giải trình lý do chậm tiến độ thi công")
    public ResponseEntity<IncidentResponse> reportDelay(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id,
            @RequestBody Map<String, String> request) {
        Long staffId = getUserIdFromHeader(authHeader);
        String delayReason = request != null ? request.get("delayReason") : null;
        return ResponseEntity.ok(incidentService.reportDelayReason(id, delayReason, staffId));
    }

    @PostMapping("/{id}/start-construction")
    @PreAuthorize("hasAnyRole('STAFF', 'ADMIN')")
    @Operation(summary = "Giai đoạn 6: Tổ đội bắt đầu triển khai thi công tại hiện trường (IN_PROGRESS)")
    public ResponseEntity<IncidentResponse> startConstruction(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id) {
        Long staffId = getUserIdFromHeader(authHeader);
        return ResponseEntity.ok(incidentService.startConstruction(id, staffId));
    }

    @PostMapping(value = "/{id}/evidence", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('STAFF', 'ADMIN')")
    @Operation(summary = "Giai đoạn 6: Tổ đội tải lên bằng chứng theo giai đoạn (BEFORE_WORK, PROGRESS, AFTER_WORK, REWORK)")
    public ResponseEntity<EvidenceResponse> uploadEvidence(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id,
            @RequestParam("stage") com.roadvision.enums.EvidenceStage stage,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "notes", required = false) String notes,
            @RequestParam(value = "latitude", required = false) BigDecimal latitude,
            @RequestParam(value = "longitude", required = false) BigDecimal longitude) {
        Long staffId = getUserIdFromHeader(authHeader);
        return ResponseEntity.ok(incidentService.uploadEvidence(id, stage, file, notes, latitude, longitude, staffId));
    }

    @PostMapping(value = "/{id}/submit-acceptance", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('STAFF', 'ADMIN')")
    @Operation(summary = "Giai đoạn 6: Tổ đội nộp ảnh hoàn thành & báo cáo nghiệm thu có AI quét (PENDING_ACCEPTANCE)")
    public ResponseEntity<IncidentResponse> submitAcceptanceMultipart(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id,
            @RequestParam(value = "file", required = false) MultipartFile file,
            @RequestParam(value = "notes", required = false) String notes,
            @RequestParam(value = "latitude", required = false) BigDecimal latitude,
            @RequestParam(value = "longitude", required = false) BigDecimal longitude,
            @RequestParam(value = "actualMaterialsJson", required = false) String actualMaterialsJson) {
        Long staffId = getUserIdFromHeader(authHeader);
        return ResponseEntity.ok(incidentService.submitForAcceptance(id, file, notes, latitude, longitude, actualMaterialsJson, staffId));
    }

    @PostMapping(value = "/{id}/submit-acceptance")
    @PreAuthorize("hasAnyRole('STAFF', 'ADMIN')")
    @Operation(summary = "Giai đoạn 6: Tổ đội hoàn tất thi công và gửi hồ sơ chờ Admin nghiệm thu (PENDING_ACCEPTANCE)")
    public ResponseEntity<IncidentResponse> submitAcceptance(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id,
            @RequestBody(required = false) Map<String, String> body) {
        Long staffId = getUserIdFromHeader(authHeader);
        String notes = body != null ? body.get("notes") : null;
        return ResponseEntity.ok(incidentService.submitForAcceptance(id, notes, staffId));
    }

    @PostMapping("/{id}/review-acceptance")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Giai đoạn 7: Admin thẩm định nghiệm thu (Đạt -> CLOSED, Không đạt -> REWORK_REQUIRED)")
    public ResponseEntity<IncidentResponse> reviewAcceptance(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id,
            @Valid @RequestBody AcceptanceReviewRequest request) {
        Long adminId = getUserIdFromHeader(authHeader);
        return ResponseEntity.ok(incidentService.reviewAcceptance(id, request, adminId));
    }

    @GetMapping("/{id}/audit-logs")
    @PreAuthorize("hasAnyRole('CITIZEN', 'ADMIN', 'STAFF')")
    @Operation(summary = "Lấy lịch sử luân chuyển trạng thái và ghi chú thẩm định của hồ sơ sự cố")
    public ResponseEntity<List<IncidentAuditLogResponse>> getAuditLogs(@PathVariable("id") Long id) {
        return ResponseEntity.ok(incidentService.getAuditLogs(id));
    }

    @GetMapping("/leaderboard/citizens")
    @Operation(summary = "Bảng xếp hạng thi đua công dân theo tháng và điểm uy tín tích lũy dài hạn")
    public ResponseEntity<List<CitizenLeaderboardResponse>> getCitizenLeaderboard(
            @RequestParam(name = "period", defaultValue = "month") String period) {
        return ResponseEntity.ok(incidentService.getCitizenLeaderboard(period));
    }

    @GetMapping("/reputation/transactions")
    @Operation(summary = "Lấy lịch sử biến động sổ cái điểm uy tín của người dùng đang đăng nhập")
    public ResponseEntity<List<UserReputationTransaction>> getMyReputationTransactions(
            @RequestHeader("Authorization") String authHeader) {
        Long userId = getUserIdFromHeader(authHeader);
        return ResponseEntity.ok(incidentService.getUserReputationTransactions(userId));
    }

    @PostMapping("/{id}/reverse-fraud")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Admin thu hồi điểm thưởng và áp dụng phạt vi phạm khi phát hiện gian lận sau duyệt")
    public ResponseEntity<IncidentResponse> reverseFraud(
            @RequestHeader("Authorization") String authHeader,
            @PathVariable("id") Long id,
            @Valid @RequestBody FraudReversalRequest request) {
        Long adminId = getUserIdFromHeader(authHeader);
        return ResponseEntity.ok(incidentService.reverseFraudIncident(id, request, adminId));
    }

    private Long getUserIdFromHeader(String authHeader) {
        String token = authHeader.substring(7);
        return jwtTokenProvider.extractUserId(token);
    }
}
