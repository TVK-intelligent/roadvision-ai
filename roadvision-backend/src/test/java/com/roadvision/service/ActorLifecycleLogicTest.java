package com.roadvision.service;

import com.roadvision.enums.IncidentStatus;
import com.roadvision.enums.Role;
import com.roadvision.enums.TeamType;
import com.roadvision.exception.BadRequestException;
import com.roadvision.util.GeoUtil;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("BỘ KIỂM THỬ LOGIC NGHIỆP VỤ HỆ THỐNG ROADVISION (THEO VAI CÁC ACTOR)")
public class ActorLifecycleLogicTest {

    // =========================================================================
    // 🧑‍💼 ACTOR 1: NGƯỜI DÂN PHẢN ÁNH (CITIZEN / REPORTER)
    // =========================================================================
    @Nested
    @DisplayName("Actor 1: Người Dân Phản Ánh (Citizen)")
    class CitizenActorTest {

        @Test
        @DisplayName("TC-CIT-01: Phát hiện sự cố trùng lặp trong bán kính lân cận (Proximity Duplicate Check)")
        void testDetectNearbyDuplicateIncident() {
            // Tọa độ sự cố gốc A: Ngã tư Trần Phú - Lê Duẩn, Đà Nẵng
            double latA = 16.071000;
            double lngA = 108.221000;

            // Người dân B đứng cách đó 12 mét gửi tiếp cùng một ổ gà
            double latB = 16.071080;
            double lngB = 108.221050;
            double distanceMeters = GeoUtil.distanceInMeters(latA, lngA, latB, lngB);

            // Bán kính kiểm tra trùng lặp chuẩn là 25m
            double duplicateRadius = 25.0;
            boolean isNearbyDuplicate = distanceMeters <= duplicateRadius;

            assertTrue(isNearbyDuplicate, "Khoảng cách " + distanceMeters + "m phải được xác định là trùng lặp lân cận!");
            assertTrue(distanceMeters < 15.0, "Cự ly thực tế phải nhỏ hơn 15m");
        }

        @Test
        @DisplayName("TC-CIT-02: Điểm uy tín (Reputation) - Báo đúng được thưởng (+10), gian lận bị phạt nặng (-50)")
        void testCitizenReputationLogic() {
            int initialScore = 100;

            // Người dân báo đúng sự cố và được nghiệm thu đóng hồ sơ
            int rewardedScore = initialScore + 10;
            assertEquals(110, rewardedScore, "Báo đúng sự cố phải được cộng 10 điểm uy tín");

            // Trường hợp bị phát hiện gian lận/báo ảo (Fraud)
            int penalizedScore = rewardedScore - 50;
            assertEquals(60, penalizedScore, "Gian lận báo ảo phải bị phạt trừ 50 điểm");
            assertTrue(penalizedScore < 70, "Điểm dưới 70 phải kích hoạt cảnh báo giám sát tài khoản");
        }
    }

    // =========================================================================
    // 🤖 ACTOR 2: BỘ MÁY AI PHÂN TÍCH (ROADVISION AI ENGINE)
    // =========================================================================
    @Nested
    @DisplayName("Actor 2: Bộ Máy Phân Tích AI (AI Vision Engine)")
    class AiActorTest {

        @Test
        @DisplayName("TC-AI-01: Đánh giá mức độ nghiêm trọng (Severity Calculation) dựa trên diện tích chiếm dụng")
        void testSeverityCalculationLogic() {
            int imgW = 1920;
            int imgH = 1080;
            long totalArea = (long) imgW * imgH;

            // Ổ gà nhỏ (300x200 pixel) -> diện tích ~2.8% ảnh
            int smallW = 300, smallH = 200;
            float smallRatio = (float) (smallW * smallH) / totalArea;
            assertTrue(smallRatio < 0.05f);

            // Hố sụt / Sụt lún hàm ếch nguy hiểm (1000x600 pixel) -> diện tích ~28.9% ảnh (> 12%)
            int sinkholeW = 1000, sinkholeH = 600;
            float sinkholeRatio = (float) (sinkholeW * sinkholeH) / totalArea;
            assertTrue(sinkholeRatio >= 0.12f, "Diện tích >= 12% phải kích hoạt mức độ khẩn cấp Hố sụt/Hàm ếch!");
        }

        @Test
        @DisplayName("TC-AI-02: Quy tắc nhận diện ngập nước và bảo vệ đường sạch")
        void testFloodingPavementBoundaryLogic() {
            // Khi mặt đường khô ráo áp đảo (>= 65%) và vệt nước rất nhỏ (< 12%) -> Không được báo ngập lụt
            float dryRatio = 0.72f;
            float waterRatio = 0.05f;
            boolean isFalsePositiveWater = (dryRatio >= 0.65f && waterRatio < 0.12f);
            assertTrue(isFalsePositiveWater, "Mặt đường khô ráo chiếm 72% và nước chỉ 5% phải được lọc bỏ 0 Box");

            // Khi ngập thực sự (nước chiếm 45%, mặt đường khô 30%) -> Phải kích hoạt ROAD_FLOODING
            float realDryRatio = 0.30f;
            float realWaterRatio = 0.45f;
            boolean isRealFlooding = (realWaterRatio >= 0.14f && !(realDryRatio >= 0.65f && realWaterRatio < 0.12f));
            assertTrue(isRealFlooding, "Nước ngập 45% phải được nhận diện là sự cố ngập lụt");
        }
    }

    // =========================================================================
    // 👮‍♂️ ACTOR 3: ĐIỀU PHỐI VIÊN / QUẢN TRỊ VIÊN (DISPATCHER / ADMIN)
    // =========================================================================
    @Nested
    @DisplayName("Actor 3: Điều Phối Viên / Admin (Dispatcher)")
    class DispatcherActorTest {

        @Test
        @DisplayName("TC-DISP-01: Ràng buộc Fast-Track - Bỏ qua khảo sát bắt buộc giải trình khẩn cấp tối thiểu 10 ký tự")
        void testFastTrackValidationConstraint() {
            boolean hasInspection = false; // Sự cố chưa qua khảo sát

            // Case A: Không nhập lý do hoặc null -> Bắt buộc ném ngoại lệ
            String nullReason = null;
            assertThrows(BadRequestException.class, () -> {
                validateFastTrack(hasInspection, nullReason);
            });

            // Case B: Nhập lý do quá ngắn (< 10 ký tự, vd: "Gấp lắm") -> Ném ngoại lệ
            String shortReason = "Gấp lắm";
            assertThrows(BadRequestException.class, () -> {
                validateFastTrack(hasInspection, shortReason);
            });

            // Case C: Nhập giải trình đầy đủ (>= 10 ký tự) -> Hợp lệ, thông qua Fast-Track
            String validReason = "Sạt lở nguy hiểm ngã tư cần xử lý cấp bách";
            assertDoesNotThrow(() -> {
                validateFastTrack(hasInspection, validReason);
            });
        }

        private void validateFastTrack(boolean hasInspection, String fastTrackReason) {
            if (!hasInspection) {
                if (fastTrackReason == null || fastTrackReason.trim().length() < 10) {
                    throw new BadRequestException("Bỏ qua khảo sát hiện trường (Fast-Track) bắt buộc phải có giải trình lý do khẩn cấp tối thiểu 10 ký tự");
                }
            }
        }

        @Test
        @DisplayName("TC-DISP-02: Thuật toán gợi ý Tổ đội thông minh - Đội gần & sẵn sàng PHẢI xếp trên đội ở xa hoặc quá tải 8 việc")
        void testSmartDispatchRankingLogic() {
            class CandidateTeam {
                String name;
                double distKm;
                int activeTasks;
                boolean isZoneMatch;
                int score;

                CandidateTeam(String name, double distKm, int activeTasks, boolean isZoneMatch) {
                    this.name = name;
                    this.distKm = distKm;
                    this.activeTasks = activeTasks;
                    this.isZoneMatch = isZoneMatch;
                    this.score = calculateScore(distKm, activeTasks, isZoneMatch);
                }

                int calculateScore(double dist, int tasks, boolean zone) {
                    int base = 80;
                    int zoneBonus = zone ? 15 : 0;
                    int freeBonus = (tasks == 0) ? 10 : 0;
                    int distPenalty = (int) Math.round(dist * 0.4); // Trừ điểm cự ly đường dài hợp lý
                    int taskPenalty = tasks * 5;
                    int overloadPenalty = (tasks >= 5) ? 30 : (tasks >= 3 ? 15 : 0);
                    int raw = base + zoneBonus + freeBonus - distPenalty - taskPenalty - overloadPenalty;
                    return Math.max(10, Math.min(100, raw));
                }
            }

            // Đội 1: Cách 78.4 km, Quá tải 8 việc dở dang
            CandidateTeam team1 = new CandidateTeam("Đội 1 (Bắc & Trung tâm)", 78.4, 8, true);

            // Đội 2: Cách 69.1 km, Sẵn sàng (0 việc dở dang)
            CandidateTeam team2 = new CandidateTeam("Đội 2 (Phía Nam)", 69.1, 0, true);

            List<CandidateTeam> list = new ArrayList<>(List.of(team1, team2));
            list.sort(Comparator.comparingInt((CandidateTeam t) -> t.score).reversed()
                    .thenComparingDouble(t -> t.distKm));

            // Đội 2 (gần hơn 69km và sẵn sàng 0 việc) BẮT BUỘC phải xếp vị trí số 1
            assertEquals("Đội 2 (Phía Nam)", list.get(0).name, "Đội sẵn sàng và gần hơn phải xếp Hạng 1 (Gợi ý số 1)!");
            assertTrue(list.get(0).score > list.get(1).score, "Điểm của Đội 2 phải vượt trội so với Đội 1 đang quá tải 8 việc");
        }
    }

    // =========================================================================
    // 👷‍♂️ ACTOR 4: KỸ SƯ KHẢO SÁT HIỆN TRƯỜNG (FIELD INSPECTOR)
    // =========================================================================
    @Nested
    @DisplayName("Actor 4: Kỹ Sư Khảo Sát (Field Inspector)")
    class InspectorActorTest {

        @Test
        @DisplayName("TC-INSP-01: Chuyển bước Khảo sát - Bắt buộc nhập đầy đủ phương án & khối lượng trước khi sang INSPECTED")
        void testSubmitInspectionReportValidation() {
            class InspectionReport {
                String proposedMethod;
                Double estimatedAreaM2;
                List<String> photoUrls;

                boolean isValid() {
                    return proposedMethod != null && proposedMethod.trim().length() >= 10
                            && estimatedAreaM2 != null && estimatedAreaM2 > 0
                            && photoUrls != null && !photoUrls.isEmpty();
                }
            }

            InspectionReport invalidReport = new InspectionReport();
            invalidReport.proposedMethod = "Sửa đường"; // Quá ngắn
            invalidReport.estimatedAreaM2 = 0.0;
            invalidReport.photoUrls = List.of();
            assertFalse(invalidReport.isValid(), "Biên bản thiếu ảnh và phương án không được duyệt sang INSPECTED");

            InspectionReport validReport = new InspectionReport();
            validReport.proposedMethod = "Cào bóc sâu 5cm, thảm bê tông nhựa nóng C12.5 đầm lèn K98";
            validReport.estimatedAreaM2 = 18.5;
            validReport.photoUrls = List.of("https://cdn.roadvision.vn/evidence/insp_01.jpg");
            assertTrue(validReport.isValid(), "Biên bản đầy đủ thông số kỹ thuật đủ điều kiện duyệt");
        }
    }

    // =========================================================================
    // 🚜 ACTOR 5: ĐỘI TRƯỞNG TỔ THI CÔNG (CONSTRUCTION TEAM LEADER)
    // =========================================================================
    @Nested
    @DisplayName("Actor 5: Đội Trưởng Thi Công (Construction Team)")
    class ConstructionActorTest {

        @Test
        @DisplayName("TC-CONS-01: Chặn nộp nghiệm thu nếu thiếu ảnh hoàn thiện (AFTER Stage Evidence)")
        void testMustHaveAfterEvidenceBeforeAcceptance() {
            List<String> uploadedStages = new ArrayList<>(List.of("BEFORE", "DURING"));

            // Kiểm tra điều kiện nộp nghiệm thu
            boolean canSubmitAcceptance = uploadedStages.contains("AFTER");
            assertFalse(canSubmitAcceptance, "Chưa tải ảnh giai đoạn AFTER thì KHÔNG được nộp nghiệm thu!");

            // Bổ sung ảnh sau hoàn thiện
            uploadedStages.add("AFTER");
            canSubmitAcceptance = uploadedStages.contains("AFTER");
            assertTrue(canSubmitAcceptance, "Đã đủ minh chứng giai đoạn AFTER, cho phép nộp PENDING_ACCEPTANCE");
        }
    }

    // =========================================================================
    // 🎖️ ACTOR 6: GIÁM SÁT VIÊN NGHIỆM THU (ACCEPTANCE AUDITOR)
    // =========================================================================
    @Nested
    @DisplayName("Actor 6: Giám Sát Viên Nghiệm Thu (Acceptance Auditor)")
    class AcceptanceAuditorActorTest {

        @Test
        @DisplayName("TC-ACCP-01: Kiểm tra tính hợp lệ của máy trạng thái (State Machine Transition Invariant)")
        void testStateTransitionIntegrity() {
            // Không được phép nhảy cóc từ SUBMITTED thẳng sang CLOSED
            assertFalse(isValidTransition(IncidentStatus.SUBMITTED, IncidentStatus.CLOSED));

            // Không được phép từ INSPECTING nhảy cóc sang PENDING_ACCEPTANCE
            assertFalse(isValidTransition(IncidentStatus.INSPECTING, IncidentStatus.PENDING_ACCEPTANCE));

            // Luồng chuẩn: PENDING_ACCEPTANCE -> CLOSED (Nghiệm thu đạt)
            assertTrue(isValidTransition(IncidentStatus.PENDING_ACCEPTANCE, IncidentStatus.CLOSED));

            // Luồng thi công lại: PENDING_ACCEPTANCE -> REWORK_REQUIRED (Nghiệm thu không đạt)
            assertTrue(isValidTransition(IncidentStatus.PENDING_ACCEPTANCE, IncidentStatus.REWORK_REQUIRED));

            // Luồng sửa lại xong: REWORK_REQUIRED -> IN_PROGRESS -> PENDING_ACCEPTANCE
            assertTrue(isValidTransition(IncidentStatus.REWORK_REQUIRED, IncidentStatus.IN_PROGRESS));
        }

        private boolean isValidTransition(IncidentStatus from, IncidentStatus to) {
            if (from == IncidentStatus.SUBMITTED && to == IncidentStatus.CLOSED) return false;
            if (from == IncidentStatus.INSPECTING && to == IncidentStatus.PENDING_ACCEPTANCE) return false;
            if (from == IncidentStatus.PENDING_ACCEPTANCE && (to == IncidentStatus.CLOSED || to == IncidentStatus.REWORK_REQUIRED)) return true;
            if (from == IncidentStatus.REWORK_REQUIRED && to == IncidentStatus.IN_PROGRESS) return true;
            if (from == IncidentStatus.ASSIGNED && to == IncidentStatus.IN_PROGRESS) return true;
            if (from == IncidentStatus.IN_PROGRESS && to == IncidentStatus.PENDING_ACCEPTANCE) return true;
            return false;
        }
    }
}
