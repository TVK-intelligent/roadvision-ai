package com.roadvision.service;

import com.roadvision.dto.TeamResponse;
import com.roadvision.entity.Team;
import com.roadvision.entity.User;
import com.roadvision.enums.Role;
import com.roadvision.enums.TeamType;
import com.roadvision.util.GeoUtil;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("Kiểm thử Chuẩn hóa Đề xuất & Điều phối Tổ đội Thông minh (GIS Smart Dispatch)")
public class TeamDispatchSmartRecommendationTest {

    // Helper mô phỏng thuật toán tính điểm đề xuất điều phối chuẩn hóa (Thang 100 điểm)
    private static class DispatchScorer {
        public static int calculateScore(double distKm, int activeTasks, boolean isZoneMatch) {
            int baseScore = 80;
            int zoneBonus = isZoneMatch ? 15 : 0;
            int availableBonus = (activeTasks == 0) ? 10 : 0;
            int distancePenalty = (int) Math.round(distKm * 6); // Trừ 6 điểm mỗi km cự ly
            int taskPenalty = activeTasks * 10;                // Trừ 10 điểm mỗi việc dở dang
            int overloadPenalty = (activeTasks >= 3) ? 20 : 0;  // Phạt quá tải nếu >= 3 việc

            int rawScore = baseScore + zoneBonus + availableBonus - distancePenalty - taskPenalty - overloadPenalty;
            return Math.min(100, Math.max(10, rawScore));
        }
    }

    @Test
    @DisplayName("Tổ đội gần nhất và rảnh việc phải đạt điểm cao nhất (Top 1 Recommendation)")
    public void testNearestAndFreeTeamGetsHighestRank() {
        // Tọa độ sự cố xảy ra tại đường Bạch Đằng, Hải Châu, Đà Nẵng
        double incidentLat = 16.0680;
        double incidentLng = 108.2230;

        // Tổ 1: Trụ sở tại Lê Duẩn, Hải Châu, Đà Nẵng (Cách ~1.2 km, đang rảnh 0 việc)
        double team1Lat = 16.0712;
        double team1Lng = 108.2205;
        double dist1Km = GeoUtil.distanceInMeters(incidentLat, incidentLng, team1Lat, team1Lng) / 1000.0;
        int score1 = DispatchScorer.calculateScore(dist1Km, 0, true);

        // Tổ 2: Trụ sở tại Cẩm Lệ, Đà Nẵng (Cách ~6.5 km, đang có 1 việc)
        double team2Lat = 16.0220;
        double team2Lng = 108.1980;
        double dist2Km = GeoUtil.distanceInMeters(incidentLat, incidentLng, team2Lat, team2Lng) / 1000.0;
        int score2 = DispatchScorer.calculateScore(dist2Km, 1, true);

        // Tổ 3: Trụ sở tại Hà Nội (Cách ~600 km)
        double team3Lat = 21.0285;
        double team3Lng = 105.8542;
        double dist3Km = GeoUtil.distanceInMeters(incidentLat, incidentLng, team3Lat, team3Lng) / 1000.0;
        int score3 = DispatchScorer.calculateScore(dist3Km, 0, false);

        // Khẳng định
        assertTrue(dist1Km < 2.0, "Cự ly Tổ 1 phải dưới 2km");
        assertTrue(score1 > score2, "Tổ 1 gần và rảnh việc phải có điểm cao hơn Tổ 2");
        assertTrue(score2 > score3, "Tổ 2 cùng thành phố phải có điểm cao hơn Tổ 3 ở tỉnh khác");
        assertTrue(score1 >= 85, "Tổ 1 điểm phải xuất sắc (>= 85 điểm), thực tế: " + score1);
        assertEquals(10, score3, "Tổ 3 cự ly quá xa phải chạm đáy sàn 10 điểm");
    }

    @Test
    @DisplayName("Kiểm tra xử phạt tổ đội quá tải (>= 3 nhiệm vụ dở dang)")
    public void testOverloadPenaltyApplied() {
        // Cùng cự ly 2 km
        double distKm = 2.0;

        // Tổ rảnh việc (0 việc)
        int scoreFree = DispatchScorer.calculateScore(distKm, 0, true);

        // Tổ bình thường (1 việc)
        int scoreNormal = DispatchScorer.calculateScore(distKm, 1, true);

        // Tổ quá tải (3 việc dở dang)
        int scoreOverloaded = DispatchScorer.calculateScore(distKm, 3, true);

        // Chênh lệch điểm
        assertTrue(scoreFree > scoreNormal);
        assertTrue(scoreNormal > scoreOverloaded);
        // Quá tải phải bị trừ thêm ít nhất 20 điểm phạt
        assertTrue((scoreNormal - scoreOverloaded) >= 20, "Tổ quá tải phải bị phạt điểm rõ rệt");
    }

    @Test
    @DisplayName("Kiểm tra lọc tổ đội chính xác theo loại nhiệm vụ (INSPECTION vs CONSTRUCTION)")
    public void testFilterByTeamType() {
        List<Team> teams = new ArrayList<>();

        teams.add(Team.builder().id(1L).name("Tổ Khảo Sát 1").teamType(TeamType.INSPECTION).isActive(true).build());
        teams.add(Team.builder().id(2L).name("Tổ Tuần Tra 1").teamType(TeamType.PATROL).isActive(true).build());
        teams.add(Team.builder().id(3L).name("Tổ Thi Công 1").teamType(TeamType.CONSTRUCTION).isActive(true).build());
        teams.add(Team.builder().id(4L).name("Tổ Thi Công 2").teamType(TeamType.CONSTRUCTION).isActive(true).build());

        // Pha 1: Cần khảo sát / thẩm định sự cố -> Lọc tổ INSPECTION hoặc PATROL
        List<Team> inspectionCandidates = teams.stream()
                .filter(t -> t.getTeamType() == TeamType.INSPECTION || t.getTeamType() == TeamType.PATROL)
                .toList();

        assertEquals(2, inspectionCandidates.size());
        assertTrue(inspectionCandidates.stream().allMatch(t -> t.getTeamType() == TeamType.INSPECTION || t.getTeamType() == TeamType.PATROL));

        // Pha 2: Cần duy tu, sửa chữa mặt đường -> Lọc tổ CONSTRUCTION
        List<Team> constructionCandidates = teams.stream()
                .filter(t -> t.getTeamType() == TeamType.CONSTRUCTION)
                .toList();

        assertEquals(2, constructionCandidates.size());
        assertTrue(constructionCandidates.stream().allMatch(t -> t.getTeamType() == TeamType.CONSTRUCTION));
    }

    @Test
    @DisplayName("Kiểm tra tính nhất quán khi lưu tọa độ trụ sở trạm đóng quân trên Entity Team")
    public void testTeamBaseCoordinatesPersistence() {
        Team team = Team.builder()
                .id(10L)
                .name("Đội Duy Tu Cầu Đường Hải Châu")
                .teamType(TeamType.CONSTRUCTION)
                .baseAddress("Số 45 Trần Phú, Phường Hải Châu 1, Quận Hải Châu, TP. Đà Nẵng")
                .baseLatitude(16.071245)
                .baseLongitude(108.220589)
                .isActive(true)
                .build();

        assertNotNull(team.getBaseLatitude());
        assertNotNull(team.getBaseLongitude());
        assertNotNull(team.getBaseAddress());

        assertEquals(16.071245, team.getBaseLatitude(), 0.000001);
        assertEquals(108.220589, team.getBaseLongitude(), 0.000001);
        assertTrue(team.getBaseAddress().contains("Hải Châu"));
    }
}
