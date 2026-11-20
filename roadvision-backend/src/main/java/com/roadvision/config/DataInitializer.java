package com.roadvision.config;

import com.roadvision.entity.Team;
import com.roadvision.entity.User;
import com.roadvision.entity.*;
import com.roadvision.enums.Role;
import com.roadvision.enums.TeamType;
import com.roadvision.enums.*;
import com.roadvision.repository.IncidentInspectionRepository;
import com.roadvision.repository.IncidentRepository;
import com.roadvision.repository.TeamRepository;
import com.roadvision.repository.UserRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Slf4j
@Configuration
public class DataInitializer implements CommandLineRunner {

    private final UserRepository userRepository;
    private final TeamRepository teamRepository;
    private final IncidentRepository incidentRepository;
    private final IncidentInspectionRepository incidentInspectionRepository;
    private final PasswordEncoder passwordEncoder;

    @PersistenceContext
    private EntityManager entityManager;

    public DataInitializer(
            UserRepository userRepository,
            TeamRepository teamRepository,
            IncidentRepository incidentRepository,
            IncidentInspectionRepository incidentInspectionRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.userRepository = userRepository;
        this.teamRepository = teamRepository;
        this.incidentRepository = incidentRepository;
        this.incidentInspectionRepository = incidentInspectionRepository;
        this.passwordEncoder = passwordEncoder;
    }

    private record ProvinceSeed(String id, String name, String shortName, double lat, double lng, String address) {}

    private static final List<ProvinceSeed> PROVINCES_34 = List.of(
            // 6 Thành phố trực thuộc Trung ương
            new ProvinceSeed("HANOI", "TP. Hà Nội", "Hà Nội", 21.0285, 105.8542, "Số 1 Hoàng Diệu, Phường Điện Biên, Quận Ba Đình, TP. Hà Nội"),
            new ProvinceSeed("TPHCM", "TP. Hồ Chí Minh", "TP. Hồ Chí Minh", 10.7769, 106.7009, "Số 86 Lê Thánh Tôn, Quận 1, TP. Hồ Chí Minh"),
            new ProvinceSeed("HAIPHONG", "TP. Hải Phòng", "Hải Phòng", 20.8449, 106.6881, "Số 18 Hoàng Diệu, Quận Hồng Bàng, TP. Hải Phòng"),
            new ProvinceSeed("DANANG", "TP. Đà Nẵng", "Đà Nẵng", 16.0712, 108.2205, "Số 24 Trần Phú, Quận Hải Châu, TP. Đà Nẵng"),
            new ProvinceSeed("CANTHO", "TP. Cần Thơ", "Cần Thơ", 10.0452, 105.7469, "Số 1 Đại lộ Hòa Bình, Quận Ninh Kiều, TP. Cần Thơ"),
            new ProvinceSeed("HUE", "TP. Huế", "Huế", 16.4637, 107.5909, "Số 14 Lê Lợi, Phường Vĩnh Ninh, TP. Huế"),

            // 9 Tỉnh giữ nguyên hiện trạng
            new ProvinceSeed("LAICHAU", "Tỉnh Lai Châu", "Lai Châu", 22.3964, 103.4684, "Đường Trần Phú, Phường Tân Phong, TP. Lai Châu"),
            new ProvinceSeed("DIENBIEN", "Tỉnh Điện Biên", "Điện Biên", 21.3857, 103.0188, "Đường Võ Nguyên Giáp, Phường Mường Thanh, TP. Điện Biên Phủ"),
            new ProvinceSeed("SONLA", "Tỉnh Sơn La", "Sơn La", 21.3283, 103.9148, "Đường Hoàng Quốc Việt, Phường Chiềng Cơi, TP. Sơn La"),
            new ProvinceSeed("CAOBANG", "Tỉnh Cao Bằng", "Cao Bằng", 22.6657, 106.2573, "Đường Bế Văn Đàn, Phường Hợp Giang, TP. Cao Bằng"),
            new ProvinceSeed("LANGSON", "Tỉnh Lạng Sơn", "Lạng Sơn", 21.8537, 106.7615, "Đường Hùng Vương, Phường Chi Lăng, TP. Lạng Sơn"),
            new ProvinceSeed("QUANGNINH", "Tỉnh Quảng Ninh", "Quảng Ninh", 20.9505, 107.0734, "Đường Nguyễn Văn Cừ, Phường Hồng Hà, TP. Hạ Long"),
            new ProvinceSeed("THANHHOA", "Tỉnh Thanh Hóa", "Thanh Hóa", 19.8067, 105.7852, "Đại lộ Lê Lợi, Phường Điện Biên, TP. Thanh Hóa"),
            new ProvinceSeed("NGHEAN", "Tỉnh Nghệ An", "Nghệ An", 18.6734, 105.6813, "Đường Trường Thi, Phường Trường Thi, TP. Vinh"),
            new ProvinceSeed("HATINH", "Tỉnh Hà Tĩnh", "Hà Tĩnh", 18.3432, 105.9059, "Đường Phan Đình Phùng, Phường Nam Hà, TP. Hà Tĩnh"),

            // 19 Tỉnh hình thành sau khi sáp nhập / hợp nhất
            new ProvinceSeed("TUYENQUANG", "Tỉnh Tuyên Quang (Hà Giang - Tuyên Quang)", "Tuyên Quang", 21.8236, 105.2144, "Đường Bình Thuận, Phường Tân Quang, TP. Tuyên Quang"),
            new ProvinceSeed("LAOCAI", "Tỉnh Lào Cai (Lào Cai - Yên Bái)", "Lào Cai", 22.4856, 103.9707, "Đường Hoàng Liên, Phường Cốc Lếu, TP. Lào Cai"),
            new ProvinceSeed("THAINGUYEN", "Tỉnh Thái Nguyên (Bắc Kạn - Thái Nguyên)", "Thái Nguyên", 21.5942, 105.8482, "Đường Đội Cấn, Phường Trưng Vương, TP. Thái Nguyên"),
            new ProvinceSeed("PHUTHO", "Tỉnh Phú Thọ (Vĩnh Phúc - Hòa Bình - Phú Thọ)", "Phú Thọ", 21.3227, 105.3289, "Đường Hùng Vương, Phường Gia Cẩm, TP. Việt Trì, Phú Thọ"),
            new ProvinceSeed("BACNINH", "Tỉnh Bắc Ninh (Bắc Giang - Bắc Ninh)", "Bắc Ninh", 21.1861, 106.0763, "Đường Lý Thái Tổ, Phường Suối Hoa, TP. Bắc Ninh"),
            new ProvinceSeed("HUNGYEN", "Tỉnh Hưng Yên (Thái Bình - Hưng Yên)", "Hưng Yên", 20.6462, 106.0511, "Đường Quảng Trường, Phường Hiến Nam, TP. Hưng Yên"),
            new ProvinceSeed("NINHBINH", "Tỉnh Ninh Bình (Hà Nam - Nam Định - Ninh Bình)", "Ninh Bình", 20.2506, 105.9744, "Đường Lê Hồng Phong, Phường Vân Giang, TP. Ninh Bình"),
            new ProvinceSeed("QUANGTRI", "Tỉnh Quảng Trị (Quảng Bình - Quảng Trị)", "Quảng Trị", 16.8164, 107.1004, "Đường Hùng Vương, Phường 1, TP. Đông Hà, Quảng Trị"),
            new ProvinceSeed("QUANGNGAI", "Tỉnh Quảng Ngãi (Kon Tum - Quảng Ngãi)", "Quảng Ngãi", 15.1205, 108.7923, "Đường Quang Trung, Phường Lê Hồng Phong, TP. Quảng Ngãi"),
            new ProvinceSeed("GIALAI", "Tỉnh Gia Lai (Bình Định - Gia Lai)", "Gia Lai", 13.9833, 108.0000, "Đường Trần Hưng Đạo, Phường Tây Sơn, TP. Pleiku, Gia Lai"),
            new ProvinceSeed("KHANHHOA", "Tỉnh Khánh Hòa (Ninh Thuận - Khánh Hòa)", "Khánh Hòa", 12.2388, 109.1967, "Đường Trần Phú, Phường Lộc Thọ, TP. Nha Trang, Khánh Hòa"),
            new ProvinceSeed("LAMDONG", "Tỉnh Lâm Đồng (Đắk Nông - Bình Thuận - Lâm Đồng)", "Lâm Đồng", 11.9404, 108.4583, "Đường Trần Phú, Phường 3, TP. Đà Lạt, Lâm Đồng"),
            new ProvinceSeed("DAKLAK", "Tỉnh Đắk Lắk (Phú Yên - Đắk Lắk)", "Đắk Lắk", 12.6667, 108.0500, "Đường Lê Duẩn, Phường Tân An, TP. Buôn Ma Thuột, Đắk Lắk"),
            new ProvinceSeed("DONGNAI", "Tỉnh Đồng Nai (Đồng Nai - Bình Phước)", "Đồng Nai", 10.9574, 106.8427, "Đường Nguyễn Ái Quốc, Phường Trung Dũng, TP. Biên Hòa, Đồng Nai"),
            new ProvinceSeed("TAYNINH", "Tỉnh Tây Ninh (Tây Ninh - Long An)", "Tây Ninh", 11.3100, 106.0989, "Đường 30 Tháng 4, Phường 3, TP. Tây Ninh"),
            new ProvinceSeed("VINHLONG", "Tỉnh Vĩnh Long (Bến Tre - Vĩnh Long - Trà Vinh)", "Vĩnh Long", 10.2537, 105.9722, "Đường Phạm Hùng, Phường 9, TP. Vĩnh Long"),
            new ProvinceSeed("DONGTHAP", "Tỉnh Đồng Tháp (Tiền Giang - Đồng Tháp)", "Đồng Tháp", 10.4578, 105.6334, "Đường Lý Thường Kiệt, Phường 1, TP. Cao Lãnh, Đồng Tháp"),
            new ProvinceSeed("ANGIANG", "Tỉnh An Giang (Kiên Giang - An Giang)", "An Giang", 10.3759, 105.4185, "Đường Tôn Đức Thắng, Phường Mỹ Bình, TP. Long Xuyên, An Giang"),
            new ProvinceSeed("CAMAU", "Tỉnh Cà Mau (Bạc Liêu - Cà Mau)", "Cà Mau", 9.1768, 105.1500, "Đường Trần Hưng Đạo, Phường 5, TP. Cà Mau")
    );

    private record SectorConfig(int index, String name, double latOffset, double lngOffset, String areaDesc) {}

    private static final List<SectorConfig> SECTORS = List.of(
            new SectorConfig(1, "Bắc & Trung tâm", 0.025, 0.005, "Khu vực Phía Bắc & Trung tâm"),
            new SectorConfig(2, "Phía Nam", -0.030, -0.015, "Khu vực Phía Nam"),
            new SectorConfig(3, "Phía Đông", 0.010, 0.035, "Khu vực Phía Đông"),
            new SectorConfig(4, "Phía Tây", -0.015, -0.035, "Khu vực Phía Tây")
    );

    private static final String[] LAST_NAMES = {
            "Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý"
    };

    private static final String[] MIDDLE_NAMES = {
            "Văn", "Hữu", "Đình", "Quang", "Minh", "Quốc", "Đức", "Thành", "Tuấn", "Hải", "Xuân", "Thanh", "Công", "Trọng", "Duy", "Anh"
    };

    private static final String[] FIRST_NAMES = {
            "An", "Bình", "Cường", "Dũng", "Đạt", "Hải", "Hiếu", "Hoàng", "Hùng", "Huy",
            "Khánh", "Khoa", "Kiên", "Long", "Minh", "Nam", "Nghĩa", "Phong", "Phúc", "Quân",
            "Sơn", "Thắng", "Thịnh", "Thông", "Toàn", "Trí", "Trung", "Tuấn", "Tùng", "Việt"
    };

    private String generateFullName(int seed, boolean isLeader) {
        String last = LAST_NAMES[Math.abs(seed) % LAST_NAMES.length];
        String mid = MIDDLE_NAMES[Math.abs(seed * 7 + 3) % MIDDLE_NAMES.length];
        String first = FIRST_NAMES[Math.abs(seed * 13 + 5) % FIRST_NAMES.length];
        return (isLeader ? "KS. " : "") + last + " " + mid + " " + first;
    }

    @Override
    @Transactional
    public void run(String... args) {
        log.info("Bắt đầu khởi tạo hệ thống 34 tỉnh thành toàn quốc (mỗi tỉnh 4 đội khảo sát + 4 đội thi công)...");

        // 1. Khởi tạo tài khoản Quản trị viên (Admin) & Công dân mẫu (Citizen)
        User admin = createOrUpdateUser(
                "admin@roadcare.gov.vn",
                "KS. Nguyễn Thị Phương Mai (Trưởng Ban Quản Lý Điều Hành)",
                "0909000001",
                Role.ROLE_ADMIN,
                "Quản lý điều hành & Giám sát hạ tầng",
                null,
                false,
                null,
                null
        );

        User citizenAn = createOrUpdateCitizen("citizen.an@gmail.com", "Lê Hoàng An", "0912345678", 850);
        User citizenHung = createOrUpdateCitizen("citizen.hung@gmail.com", "Nguyễn Văn Hùng", "0912345671", 980);
        User citizenLinh = createOrUpdateCitizen("citizen.linh@gmail.com", "Trần Thị Mai Linh", "0912345672", 920);
        createOrUpdateCitizen("citizen.bao@gmail.com", "Phạm Quốc Bảo", "0912345673", 800);
        createOrUpdateCitizen("citizen.trang@gmail.com", "Đặng Thu Trang", "0912345674", 650);

        // 2. Khởi tạo toàn bộ 34 tỉnh x 8 tổ đội = 272 tổ đội và 544 cán bộ kỹ thuật
        seedAll34Provinces();

        // 3. Dọn dẹp tài khoản cũ (khu 1, 2, 3, 4, tuần tra cũ, staff cũ) và các tổ đội không còn thuộc chuẩn 34 tỉnh
        cleanUpOldAccountsAndTeams(admin, citizenAn);

        // 4. Khởi tạo & chuẩn hóa bộ 12 sự cố mẫu 100% tại Hà Nội (Full 7 giai đoạn vòng đời)
        seedStandardHanoiIncidents(admin, citizenAn, citizenHung, citizenLinh);

        log.info("Hoàn tất thiết lập cơ sở dữ liệu: 34 tỉnh thành phủ sóng 100%, 272 tổ đội (4 khảo sát + 4 thi công mỗi tỉnh). Mật khẩu mặc định: 12345678");
    }

    private void seedAll34Provinces() {
        log.info("Tiến hành khởi tạo / đồng bộ 272 tổ đội và 544 cán bộ chuyên trách cho 34 tỉnh thành...");

        int provIdx = 0;
        for (ProvinceSeed p : PROVINCES_34) {
            provIdx++;
            for (SectorConfig sec : SECTORS) {
                int secIdx = sec.index();

                // -----------------------------------------------------------------
                // A. ĐỘI KHẢO SÁT (INSPECTION) - Sector secIdx
                // -----------------------------------------------------------------
                String ksTeamName = "Đội Khảo Sát " + secIdx + " (" + sec.name() + ") - " + p.shortName();
                String ksLeaderEmail = "ks." + p.id().toLowerCase() + "." + secIdx + "@roadcare.gov.vn";
                String ksMemberEmail = "staff." + p.id().toLowerCase() + ".ks" + secIdx + "@roadcare.gov.vn";

                int ksSeed = provIdx * 100 + secIdx * 10 + 1;
                String ksLeaderName = generateFullName(ksSeed, true) + " (Đội Trưởng Khảo Sát " + secIdx + " - " + p.shortName() + ")";
                String ksMemberName = generateFullName(ksSeed + 5, false) + " (Kỹ thuật viên Khảo Sát " + secIdx + " - " + p.shortName() + ")";

                String ksPhoneLeader = String.format("0909%02d%02d01", provIdx, secIdx);
                String ksPhoneMember = String.format("0909%02d%02d02", provIdx, secIdx);

                User ksLeader = createOrUpdateUser(
                        ksLeaderEmail,
                        ksLeaderName,
                        ksPhoneLeader,
                        Role.ROLE_STAFF,
                        "Khảo sát hiện trường & Đo đạc rạn nứt, ổ gà",
                        null,
                        true,
                        p.id(),
                        sec.areaDesc() + " - " + p.shortName()
                );

                User ksMember = createOrUpdateUser(
                        ksMemberEmail,
                        ksMemberName,
                        ksPhoneMember,
                        Role.ROLE_STAFF,
                        "Trắc địa Flycam & Đo vẽ bình đồ sự cố",
                        null,
                        false,
                        p.id(),
                        sec.areaDesc() + " - " + p.shortName()
                );

                double ksLat = p.lat() + sec.latOffset();
                double ksLng = p.lng() + sec.lngOffset();
                String ksAddress = "Trạm Khảo Sát Kỹ Thuật " + sec.name() + ", " + p.address();

                Team ksTeam = createOrUpdateTeam(
                        ksTeamName,
                        TeamType.INSPECTION,
                        p.id(),
                        sec.areaDesc() + " - " + p.shortName(),
                        "Đội chuyên trách khảo sát kỹ thuật hiện trường, trắc địa nứt lún, đo đạc kích thước hình học hố sụt và thẩm định hạ tầng tại địa bàn " + sec.name() + ", " + p.name() + ".",
                        ksLat,
                        ksLng,
                        ksAddress,
                        ksLeader
                );

                assignUserToTeam(ksMember, ksTeam, false);

                // -----------------------------------------------------------------
                // B. ĐỘI THI CÔNG (CONSTRUCTION) - Sector secIdx
                // -----------------------------------------------------------------
                String tcTeamName = "Đội Thi Công " + secIdx + " (" + sec.name() + ") - " + p.shortName();
                String tcLeaderEmail = "tc." + p.id().toLowerCase() + "." + secIdx + "@roadcare.gov.vn";
                String tcMemberEmail = "staff." + p.id().toLowerCase() + ".tc" + secIdx + "@roadcare.gov.vn";

                int tcSeed = provIdx * 100 + secIdx * 10 + 2;
                String tcLeaderName = generateFullName(tcSeed, true) + " (Đội Trưởng Thi Công " + secIdx + " - " + p.shortName() + ")";
                String tcMemberName = generateFullName(tcSeed + 7, false) + " (Kỹ thuật viên Thi Công " + secIdx + " - " + p.shortName() + ")";

                String tcPhoneLeader = String.format("0908%02d%02d01", provIdx, secIdx);
                String tcPhoneMember = String.format("0908%02d%02d02", provIdx, secIdx);

                User tcLeader = createOrUpdateUser(
                        tcLeaderEmail,
                        tcLeaderName,
                        tcPhoneLeader,
                        Role.ROLE_STAFF,
                        "Chỉ huy cơ giới hóa thảm nhựa & lu lèn hoàn thiện",
                        null,
                        true,
                        p.id(),
                        sec.areaDesc() + " - " + p.shortName()
                );

                User tcMember = createOrUpdateUser(
                        tcMemberEmail,
                        tcMemberName,
                        tcPhoneMember,
                        Role.ROLE_STAFF,
                        "Vận hành máy rải thảm bê tông nhựa & đầm nén",
                        null,
                        false,
                        p.id(),
                        sec.areaDesc() + " - " + p.shortName()
                );

                double tcLat = p.lat() + sec.latOffset() + 0.003;
                double tcLng = p.lng() + sec.lngOffset() + 0.003;
                String tcAddress = "Trạm Cơ Giới Thi Công " + sec.name() + ", " + p.address();

                Team tcTeam = createOrUpdateTeam(
                        tcTeamName,
                        TeamType.CONSTRUCTION,
                        p.id(),
                        sec.areaDesc() + " - " + p.shortName(),
                        "Đội cơ giới hóa thi công cào bóc thảm nhựa nóng polymer, cơ giới lu lèn đầm nén và bảo trì hoàn thiện mặt đường tại địa bàn " + sec.name() + ", " + p.name() + ".",
                        tcLat,
                        tcLng,
                        tcAddress,
                        tcLeader
                );

                assignUserToTeam(tcMember, tcTeam, false);
            }
        }
    }

    private void cleanUpOldAccountsAndTeams(User admin, User citizen) {
        log.info("Tiến hành kiểm tra và xóa toàn bộ các tài khoản khu 1 2 3 4, tài khoản tuần tra cũ và tổ đội không hợp lệ...");

        // Tìm fallback leader và team để chuyển tiếp các ràng buộc nếu có
        User fallbackKSLeader = userRepository.findByEmail("ks.hanoi.1@roadcare.gov.vn").orElse(admin);
        Team fallbackKSTeam = teamRepository.findAll().stream()
                .filter(t -> t.getName().contains("Đội Khảo Sát 1 (Bắc & Trung tâm) - Hà Nội"))
                .findFirst()
                .orElse(null);

        User fallbackTCLeader = userRepository.findByEmail("tc.hanoi.1@roadcare.gov.vn").orElse(admin);
        Team fallbackTCTeam = teamRepository.findAll().stream()
                .filter(t -> t.getName().contains("Đội Thi Công 1 (Bắc & Trung tâm) - Hà Nội"))
                .findFirst()
                .orElse(null);

        // Danh sách users cần xóa: tài khoản cũ khu 1..4, tuần tra cũ, staff cũ không theo chuẩn mới
        List<User> allUsers = userRepository.findAll();
        List<User> usersToDelete = allUsers.stream()
                .filter(u -> {
                    if (u.getRole() == Role.ROLE_CITIZEN || "admin@roadcare.gov.vn".equalsIgnoreCase(u.getEmail())) return false;
                    String em = u.getEmail().toLowerCase();
                    boolean isNewKSLeader = em.matches("^ks\\.[a-z0-9]+\\.[1-4]@roadcare\\.gov\\.vn$");
                    boolean isNewTCLeader = em.matches("^tc\\.[a-z0-9]+\\.[1-4]@roadcare\\.gov\\.vn$");
                    boolean isNewKSMember = em.matches("^staff\\.[a-z0-9]+\\.ks[1-4]@roadcare\\.gov\\.vn$");
                    boolean isNewTCMember = em.matches("^staff\\.[a-z0-9]+\\.tc[1-4]@roadcare\\.gov\\.vn$");
                    return !(isNewKSLeader || isNewTCLeader || isNewKSMember || isNewTCMember);
                })
                .toList();

        // Danh sách teams cần xóa:
        List<Team> allTeams = teamRepository.findAll();
        List<Team> teamsToDelete = allTeams.stream()
                .filter(t -> {
                    if (t.getTeamType() == TeamType.PATROL) return true;
                    String name = t.getName();
                    boolean isNewInspection = name.startsWith("Đội Khảo Sát 1") || name.startsWith("Đội Khảo Sát 2") || name.startsWith("Đội Khảo Sát 3") || name.startsWith("Đội Khảo Sát 4");
                    boolean isNewConstruction = name.startsWith("Đội Thi Công 1") || name.startsWith("Đội Thi Công 2") || name.startsWith("Đội Thi Công 3") || name.startsWith("Đội Thi Công 4");
                    return !(isNewInspection || isNewConstruction);
                })
                .toList();

        if (usersToDelete.isEmpty() && teamsToDelete.isEmpty()) {
            log.info("Không có tài khoản hoặc tổ đội cũ nào cần xóa. Hệ thống đã chuẩn hóa.");
            return;
        }

        log.info("Tìm thấy {} tài khoản cũ và {} tổ đội cũ cần gỡ bỏ. Đang xử lý an toàn dữ liệu...", usersToDelete.size(), teamsToDelete.size());

        try {
            entityManager.createNativeQuery("SET FOREIGN_KEY_CHECKS = 0").executeUpdate();

            // Xóa dữ liệu các phiên tuần tra camera AI cũ đã bãi bỏ
            entityManager.createNativeQuery("DELETE FROM patrol_sessions").executeUpdate();

            if (!usersToDelete.isEmpty()) {
                List<Long> oldUserIds = usersToDelete.stream().map(User::getId).toList();

                // Chuyển việc được giao cho cán bộ cũ sang Đội trưởng Khảo sát Hà Nội
                entityManager.createQuery("UPDATE Assignment a SET a.assignedToStaff = :fallbackStaff, a.assignedByAdmin = :admin WHERE a.assignedToStaff.id IN :uids")
                        .setParameter("fallbackStaff", fallbackKSLeader)
                        .setParameter("admin", admin)
                        .setParameter("uids", oldUserIds)
                        .executeUpdate();

                // Chuyển nghiệm thu từ cán bộ cũ sang Đội trưởng Thi công Hà Nội
                entityManager.createQuery("UPDATE Resolution r SET r.staff = :fallbackStaff WHERE r.staff.id IN :uids")
                        .setParameter("fallbackStaff", fallbackTCLeader)
                        .setParameter("uids", oldUserIds)
                        .executeUpdate();

                // Chuyển biên bản khảo sát sang Đội trưởng Khảo sát Hà Nội
                entityManager.createQuery("UPDATE IncidentInspection i SET i.inspector = :fallbackStaff, i.approvedByAdmin = :admin WHERE i.inspector.id IN :uids")
                        .setParameter("fallbackStaff", fallbackKSLeader)
                        .setParameter("admin", admin)
                        .setParameter("uids", oldUserIds)
                        .executeUpdate();

                // Chuyển người báo cáo cũ (nếu có tài khoản mẫu test) sang công dân mẫu
                entityManager.createQuery("UPDATE Incident inc SET inc.citizen = :citizen WHERE inc.citizen.id IN :uids")
                        .setParameter("citizen", citizen)
                        .setParameter("uids", oldUserIds)
                        .executeUpdate();

                entityManager.createQuery("UPDATE Incident inc SET inc.fastTrackApprovedBy = :admin WHERE inc.fastTrackApprovedBy.id IN :uids")
                        .setParameter("admin", admin)
                        .setParameter("uids", oldUserIds)
                        .executeUpdate();

                // Dọn các bản ghi phụ thuộc khác liên quan đến user cũ
                entityManager.createNativeQuery("DELETE FROM incident_upvotes WHERE user_id IN (:uids)")
                        .setParameter("uids", oldUserIds)
                        .executeUpdate();

                entityManager.createNativeQuery("DELETE FROM user_reputation_transactions WHERE user_id IN (:uids)")
                        .setParameter("uids", oldUserIds)
                        .executeUpdate();

                entityManager.createNativeQuery("DELETE FROM user_violations WHERE user_id IN (:uids) OR revoked_by IN (:uids)")
                        .setParameter("uids", oldUserIds)
                        .executeUpdate();

                entityManager.createNativeQuery("DELETE FROM feedbacks WHERE citizen_id IN (:uids)")
                        .setParameter("uids", oldUserIds)
                        .executeUpdate();

                if (fallbackKSLeader != null && fallbackKSLeader.getId() != null) {
                    entityManager.createNativeQuery("UPDATE incident_evidences SET uploader_id = " + fallbackKSLeader.getId() + " WHERE uploader_id IN (:uids)")
                            .setParameter("uids", oldUserIds)
                            .executeUpdate();
                }

                // Gỡ quan hệ user và team
                entityManager.createNativeQuery("UPDATE users SET team_id = NULL WHERE id IN (:uids)")
                        .setParameter("uids", oldUserIds)
                        .executeUpdate();

                entityManager.createNativeQuery("UPDATE teams SET leader_id = NULL WHERE leader_id IN (:uids)")
                        .setParameter("uids", oldUserIds)
                        .executeUpdate();

                // Xóa tài khoản cũ
                entityManager.createNativeQuery("DELETE FROM users WHERE id IN (:uids)")
                        .setParameter("uids", oldUserIds)
                        .executeUpdate();

                log.info("Đã xóa hoàn toàn {} tài khoản cũ (bao gồm khu 1, 2, 3, 4, tuần tra cũ, staff cũ).", oldUserIds.size());
            }

            if (!teamsToDelete.isEmpty()) {
                List<Long> oldTeamIds = teamsToDelete.stream().map(Team::getId).toList();

                if (fallbackKSTeam != null) {
                    entityManager.createQuery("UPDATE Incident inc SET inc.inspectionTeam = :ksTeam WHERE inc.inspectionTeam.id IN :tids")
                            .setParameter("ksTeam", fallbackKSTeam)
                            .setParameter("tids", oldTeamIds)
                            .executeUpdate();

                    entityManager.createQuery("UPDATE IncidentInspection i SET i.inspectionTeam = :ksTeam WHERE i.inspectionTeam.id IN :tids")
                            .setParameter("ksTeam", fallbackKSTeam)
                            .setParameter("tids", oldTeamIds)
                            .executeUpdate();
                }

                if (fallbackTCTeam != null) {
                    entityManager.createQuery("UPDATE Incident inc SET inc.assignedTeam = :tcTeam WHERE inc.assignedTeam.id IN :tids")
                            .setParameter("tcTeam", fallbackTCTeam)
                            .setParameter("tids", oldTeamIds)
                            .executeUpdate();
                }

                entityManager.createNativeQuery("UPDATE users SET team_id = NULL WHERE team_id IN (:tids)")
                        .setParameter("tids", oldTeamIds)
                        .executeUpdate();

                entityManager.createNativeQuery("DELETE FROM teams WHERE id IN (:tids)")
                        .setParameter("tids", oldTeamIds)
                        .executeUpdate();

                log.info("Đã xóa hoàn toàn {} tổ đội cũ không thuộc quy chuẩn 34 tỉnh.", oldTeamIds.size());
            }

            entityManager.createNativeQuery("SET FOREIGN_KEY_CHECKS = 1").executeUpdate();
            log.info("Dọn dẹp tài khoản & tổ đội cũ hoàn tất an toàn!");
        } catch (Exception ex) {
            log.warn("Lưu ý trong quá trình dọn dẹp dữ liệu cũ: {}", ex.getMessage());
            try {
                entityManager.createNativeQuery("SET FOREIGN_KEY_CHECKS = 1").executeUpdate();
            } catch (Exception ignored) {}
        }
    }

    private Team createOrUpdateTeam(
            String name, TeamType teamType, String corridor, String zoneName,
            String description, Double lat, Double lng, String baseAddress, User leader
    ) {
        Team team = teamRepository.findAll().stream()
                .filter(t -> t.getName().equalsIgnoreCase(name))
                .findFirst()
                .orElseGet(() -> Team.builder().name(name).build());

        team.setName(name);
        team.setTeamType(teamType);
        team.setCorridor(corridor);
        team.setZoneName(zoneName);
        team.setDescription(description);
        team.setBaseLatitude(lat);
        team.setBaseLongitude(lng);
        team.setBaseAddress(baseAddress);
        team.setIsActive(true);
        if (leader != null) {
            team.setLeader(leader);
        }
        Team saved = teamRepository.save(team);
        if (leader != null) {
            leader.setTeam(saved);
            leader.setIsTeamLeader(true);
            userRepository.save(leader);
        }
        return saved;
    }

    private void assignUserToTeam(User user, Team team, boolean isTeamLeader) {
        if (user != null && team != null) {
            user.setTeam(team);
            user.setIsTeamLeader(isTeamLeader);
            userRepository.save(user);
        }
    }

    private User createOrUpdateCitizen(String email, String fullName, String phone, int reputationScore) {
        User citizen = createOrUpdateUser(email, fullName, phone, Role.ROLE_CITIZEN, null, null, false, null, null);
        citizen.setReputationScore(reputationScore);
        return userRepository.save(citizen);
    }

    private User createOrUpdateUser(
            String email, String fullName, String phone, Role role,
            String specialization, Team team, boolean isTeamLeader,
            String corridor, String zoneName
    ) {
        Optional<User> existing = userRepository.findByEmail(email);
        User user;
        if (existing.isPresent()) {
            user = existing.get();
            user.setPassword(passwordEncoder.encode("12345678"));
            user.setFullName(fullName);
            user.setPhone(phone);
            user.setRole(role);
            if (specialization != null) user.setSpecialization(specialization);
            if (team != null) user.setTeam(team);
            user.setIsTeamLeader(isTeamLeader);
            user.setIsActive(true);
            if (corridor != null) user.setCorridor(corridor);
            if (zoneName != null) user.setZoneName(zoneName);
        } else {
            user = User.builder()
                    .email(email)
                    .password(passwordEncoder.encode("12345678"))
                    .fullName(fullName)
                    .phone(phone)
                    .role(role)
                    .specialization(specialization)
                    .team(team)
                    .isTeamLeader(isTeamLeader)
                    .isActive(true)
                    .corridor(corridor)
                    .zoneName(zoneName)
                    .build();
        }
        return userRepository.save(user);
    }

    private void seedStandardHanoiIncidents(User admin, User citizenAn, User citizenHung, User citizenLinh) {
        log.info("Tiến hành dọn dẹp và khởi tạo bộ 12 sự cố chuẩn 100% tại Hà Nội (Full 7 giai đoạn vòng đời)...");

        try {
            entityManager.createNativeQuery("SET FOREIGN_KEY_CHECKS = 0").executeUpdate();
            entityManager.createNativeQuery("TRUNCATE TABLE ai_detections").executeUpdate();
            entityManager.createNativeQuery("TRUNCATE TABLE assignments").executeUpdate();
            entityManager.createNativeQuery("TRUNCATE TABLE feedbacks").executeUpdate();
            entityManager.createNativeQuery("TRUNCATE TABLE incident_evidences").executeUpdate();
            entityManager.createNativeQuery("TRUNCATE TABLE incident_inspections").executeUpdate();
            entityManager.createNativeQuery("TRUNCATE TABLE incident_upvotes").executeUpdate();
            entityManager.createNativeQuery("TRUNCATE TABLE resolutions").executeUpdate();
            entityManager.createNativeQuery("TRUNCATE TABLE patrol_sessions").executeUpdate();
            entityManager.createNativeQuery("TRUNCATE TABLE notifications").executeUpdate();
            entityManager.createNativeQuery("TRUNCATE TABLE incidents").executeUpdate();
            entityManager.createNativeQuery("SET FOREIGN_KEY_CHECKS = 1").executeUpdate();
            entityManager.flush();
        } catch (Exception ex) {
            log.warn("Lưu ý khi dọn dẹp bảng sự cố: {}", ex.getMessage());
            try {
                entityManager.createNativeQuery("SET FOREIGN_KEY_CHECKS = 1").executeUpdate();
            } catch (Exception ignored) {}
        }

        Team ksHanoi1 = teamRepository.findAll().stream()
                .filter(t -> t.getName().contains("Đội Khảo Sát 1") && t.getName().contains("Hà Nội"))
                .findFirst().orElse(null);

        Team tcHanoi1 = teamRepository.findAll().stream()
                .filter(t -> t.getName().contains("Đội Thi Công 1") && t.getName().contains("Hà Nội"))
                .findFirst().orElse(null);

        User ksLeaderHanoi1 = userRepository.findByEmail("ks.hanoi.1@roadcare.gov.vn").orElse(admin);
        User tcLeaderHanoi1 = userRepository.findByEmail("tc.hanoi.1@roadcare.gov.vn").orElse(admin);

        LocalDateTime now = LocalDateTime.now();

        // ---------------------------------------------------------------------
        // #1: SUBMITTED - Thái Hà
        // ---------------------------------------------------------------------
        Incident inc1 = saveIncident(Incident.builder()
                .ticketCode("#RC-1011")
                .citizen(citizenAn)
                .title("Ổ gà đọng nước ngập sâu giữa làn xe cơ giới Phố Thái Hà")
                .description("Ổ gà kích thước khoảng 80cm x 60cm sâu 7cm, sau trận mưa bị nước che lấp khiến nhiều người đi xe máy bị té ngã.")
                .imageUrl("/uploads/incidents/large_pothole_crater.jpg")
                .category(Category.POTHOLE)
                .status(IncidentStatus.SUBMITTED)
                .severity(Severity.MEDIUM)
                .latitude(BigDecimal.valueOf(21.01230000))
                .longitude(BigDecimal.valueOf(105.81950000))
                .originalLatitude(BigDecimal.valueOf(21.01230000))
                .originalLongitude(BigDecimal.valueOf(105.81950000))
                .address("Số 168 Phố Thái Hà, Phường Trung Liệt, Quận Đống Đa, Hà Nội")
                .routeCorridor("HANOI")
                .zoneName("Khu vực Phía Bắc & Trung tâm - Hà Nội")
                .upvoteCount(3)
                .reworkCount(0)
                .build());

        // ---------------------------------------------------------------------
        // #2: AI_ANALYZED - Mai Dịch
        // ---------------------------------------------------------------------
        Incident inc2 = saveIncident(Incident.builder()
                .ticketCode("#RC-2022")
                .citizen(citizenHung)
                .title("Nứt mai rùa diện rộng trên mặt cầu vượt Mai Dịch")
                .description("Mặt đường bê tông nhựa xuất hiện vệt nứt ngang kèm chân chim kéo dài hơn 5m, nguy cơ bong bật ổ gà khi xe tải trọng lớn đi qua.")
                .imageUrl("/uploads/incidents/alligator_crack_bridge.png")
                .category(Category.ROAD_CRACK)
                .status(IncidentStatus.AI_ANALYZED)
                .severity(Severity.MEDIUM)
                .latitude(BigDecimal.valueOf(21.03670000))
                .longitude(BigDecimal.valueOf(105.77890000))
                .originalLatitude(BigDecimal.valueOf(21.03670000))
                .originalLongitude(BigDecimal.valueOf(105.77890000))
                .address("Mặt cầu vượt Mai Dịch, Đường Phạm Hùng, Quận Cầu Giấy, Hà Nội")
                .routeCorridor("HANOI")
                .zoneName("Khu vực Phía Bắc & Trung tâm - Hà Nội")
                .upvoteCount(5)
                .reworkCount(0)
                .build());
        saveAiDetection(inc2, "ROAD_CRACK", 0.8900, 95, 32, 140, 188, 42);

        // ---------------------------------------------------------------------
        // #3: VERIFIED - Ga Giáp Bát (+50đ uy tín công dân)
        // ---------------------------------------------------------------------
        Incident inc3 = saveIncident(Incident.builder()
                .ticketCode("#RC-2530")
                .citizen(citizenAn)
                .title("Hố ga mất nắp nguy hiểm trước cổng Ga Giáp Bát")
                .description("Miệng hố ga sâu khoảng 1.5m bị mất nắp sắt, các phương tiện đi lại qua đoạn Giải Phóng dễ bị lọt bánh xe vào ban đêm.")
                .imageUrl("/uploads/incidents/manhole_hazard.jpg")
                .category(Category.POTHOLE)
                .status(IncidentStatus.VERIFIED)
                .severity(Severity.HIGH)
                .latitude(BigDecimal.valueOf(20.98223400))
                .longitude(BigDecimal.valueOf(105.84234500))
                .originalLatitude(BigDecimal.valueOf(20.98223400))
                .originalLongitude(BigDecimal.valueOf(105.84234500))
                .address("Km 188+300 Quốc lộ 1A (Trước Ga Giáp Bát), Phường Giáp Bát, Quận Hoàng Mai, Hà Nội")
                .routeCorridor("HANOI")
                .zoneName("Khu vực Phía Nam - Hà Nội")
                .upvoteCount(8)
                .reworkCount(0)
                .build());
        saveAiDetection(inc3, "POTHOLE", 0.9350, 100, 180, 520, 480, 45);

        // ---------------------------------------------------------------------
        // #4: INSPECTION_ASSIGNED - Hầm chui Đại lộ Thăng Long
        // ---------------------------------------------------------------------
        Incident inc4 = saveIncident(Incident.builder()
                .ticketCode("#RC-3033")
                .citizen(citizenAn)
                .title("Nước ngập cục bộ 40cm dưới hầm chui dân sinh Đại lộ Thăng Long")
                .description("Sau cơn mưa to, cống thoát nước bị nghẹt rác khiến ngập sâu, xe máy và ô tô nhỏ không thể lưu thông.")
                .imageUrl("/uploads/incidents/urban_flood_underpass.jpg")
                .category(Category.ROAD_FLOODING)
                .status(IncidentStatus.INSPECTION_ASSIGNED)
                .severity(Severity.HIGH)
                .inspectionTeam(ksHanoi1)
                .latitude(BigDecimal.valueOf(20.99870000))
                .longitude(BigDecimal.valueOf(105.74560000))
                .originalLatitude(BigDecimal.valueOf(20.99870000))
                .originalLongitude(BigDecimal.valueOf(105.74560000))
                .address("Hầm chui số 3, Km 8+500 Đại lộ Thăng Long, Huyện Hoài Đức, Hà Nội")
                .routeCorridor("HANOI")
                .zoneName("Khu vực Phía Bắc & Trung tâm - Hà Nội")
                .upvoteCount(6)
                .reworkCount(0)
                .build());
        saveAiDetection(inc4, "ROAD_FLOODING", 0.9400, 100, 180, 720, 480, 50);

        // ---------------------------------------------------------------------
        // #5: INSPECTING - Cầu Giấy
        // ---------------------------------------------------------------------
        Incident inc5 = saveIncident(Incident.builder()
                .ticketCode("#RC-4044")
                .citizen(citizenAn)
                .title("Ổ gà sâu mép đường ngã tư Cầu Giấy - Trần Thái Tông")
                .description("Ổ gà kích thước xấp xỉ 1.2m x 0.9m, sâu 8cm, đọng đá dăm cạnh làn rẽ phải nguy hiểm cho xe máy.")
                .imageUrl("/uploads/incidents/large_pothole_crater.jpg")
                .category(Category.POTHOLE)
                .status(IncidentStatus.INSPECTING)
                .severity(Severity.CRITICAL)
                .inspectionTeam(ksHanoi1)
                .latitude(BigDecimal.valueOf(21.03450000))
                .longitude(BigDecimal.valueOf(105.79230000))
                .originalLatitude(BigDecimal.valueOf(21.03450000))
                .originalLongitude(BigDecimal.valueOf(105.79230000))
                .address("Ngã tư Cầu Giấy - Trần Thái Tông, Phường Dịch Vọng Hậu, Quận Cầu Giấy, Hà Nội")
                .routeCorridor("HANOI")
                .zoneName("Khu vực Phía Bắc & Trung tâm - Hà Nội")
                .upvoteCount(11)
                .reworkCount(0)
                .build());
        saveAiDetection(inc5, "POTHOLE", 0.9120, 230, 430, 460, 320, 48);

        // ---------------------------------------------------------------------
        // #6: INSPECTED - Khuất Duy Tiến (Đã lập biên bản khảo sát 3D)
        // ---------------------------------------------------------------------
        Incident inc6 = saveIncident(Incident.builder()
                .ticketCode("#RC-5055")
                .citizen(citizenAn)
                .title("Hố sụt lún nguy hiểm ngã tư Khuất Duy Tiến - Nguyễn Trãi")
                .description("Hố sụt kích thước 2.5m x 1.8m sâu 8cm trên làn xe tải rẽ lên Vành Đai 3, đã hoàn tất khảo sát trắc địa hiện trường.")
                .imageUrl("/uploads/incidents/large_pothole_crater.jpg")
                .category(Category.POTHOLE)
                .status(IncidentStatus.INSPECTED)
                .severity(Severity.HIGH)
                .inspectionTeam(ksHanoi1)
                .latitude(BigDecimal.valueOf(20.99870000))
                .longitude(BigDecimal.valueOf(105.79890000))
                .originalLatitude(BigDecimal.valueOf(20.99870000))
                .originalLongitude(BigDecimal.valueOf(105.79890000))
                .address("Ngã tư Khuất Duy Tiến - Nguyễn Trãi, Phường Thanh Xuân Bắc, Quận Thanh Xuân, Hà Nội")
                .routeCorridor("HANOI")
                .zoneName("Khu vực Phía Bắc & Trung tâm - Hà Nội")
                .upvoteCount(15)
                .reworkCount(0)
                .build());
        saveAiDetection(inc6, "POTHOLE", 0.9500, 90, 170, 700, 500, 52);
        saveInspection(inc6, ksLeaderHanoi1, ksHanoi1, 20.99875000, 105.79895000, Category.POTHOLE, Severity.HIGH,
                "2.5m x 1.8m x 8.0cm (S = 4.50 m², V = 0.36 m³ ~ 0.86 tấn BTN)",
                "Chiếm 1/2 làn rẽ xe tải, nguy cơ ùn ứ kéo dài giờ cao điểm",
                "Cào bóc sâu 8cm, tưới nhựa dính bám 0.5kg/m2, thảm bù BTNC 12.5 đầm lèn K98",
                "Bố trí cọc tiêu rào chắn từ xa 100m và đèn xoay cảnh báo ban đêm");

        // ---------------------------------------------------------------------
        // #7: ASSIGNED - Vành Đai 3 trên cao
        // ---------------------------------------------------------------------
        Incident inc7 = saveIncident(Incident.builder()
                .ticketCode("#RC-6066")
                .citizen(citizenAn)
                .title("Rạn nứt kéo dài bề mặt đường Vành Đai 3 trên cao")
                .description("Vết nứt dọc nối dài dọc tim đường nhánh rẽ gây ngấm nước vào móng đường, đã được Admin duyệt phương án thi công.")
                .imageUrl("/uploads/incidents/longitudinal_crack_highway.jpg")
                .category(Category.ROAD_CRACK)
                .status(IncidentStatus.ASSIGNED)
                .severity(Severity.HIGH)
                .inspectionTeam(ksHanoi1)
                .assignedTeam(tcHanoi1)
                .plannedDeadline(now.plusHours(48))
                .workPlan("Cắt rãnh theo vết nứt, làm sạch bằng máy nén khí, rót matit chèn khe chuyên dụng Polyurethane")
                .safetyNotes("Đặt cọc tiêu phân luồng và đèn xoay cảnh báo trong suốt quá trình trám vá ban đêm")
                .latitude(BigDecimal.valueOf(20.97120000))
                .longitude(BigDecimal.valueOf(105.82340000))
                .originalLatitude(BigDecimal.valueOf(20.97120000))
                .originalLongitude(BigDecimal.valueOf(105.82340000))
                .address("Km 24+300 Đường Vành Đai 3 trên cao, Phường Hoàng Liệt, Quận Hoàng Mai, Hà Nội")
                .routeCorridor("HANOI")
                .zoneName("Khu vực Phía Nam - Hà Nội")
                .upvoteCount(7)
                .reworkCount(0)
                .build());
        saveAiDetection(inc7, "ROAD_CRACK", 0.9080, 93, 51, 143, 115, 45);
        saveAssignment(inc7, admin, tcLeaderHanoi1, "ROAD_CRACK", Priority.HIGH, "Tập kết máy nén khí và hoàn thành thi công trước 05h sáng.");

        // ---------------------------------------------------------------------
        // #8: IN_PROGRESS - ĐH Hà Nội (Đường Nguyễn Trãi)
        // ---------------------------------------------------------------------
        Incident inc8 = saveIncident(Incident.builder()
                .ticketCode("#RC-7077")
                .citizen(citizenAn)
                .title("Ổ voi sụt lún trước cổng Trường Đại học Hà Nội (Đường Nguyễn Trãi)")
                .description("Ổ voi kích thước lớn đường kính 1.8m, sâu 10cm, Đội Thi Công 1 Hà Nội đang cào bóc lu lèn tại hiện trường.")
                .imageUrl("/uploads/incidents/large_pothole_crater.jpg")
                .category(Category.POTHOLE)
                .status(IncidentStatus.IN_PROGRESS)
                .severity(Severity.CRITICAL)
                .assignedTeam(tcHanoi1)
                .plannedDeadline(now.plusHours(8))
                .plannedStartDate(now.minusHours(2))
                .workPlan("Dùng máy cào bóc vuông vắn 2.2m x 2.2m, lu lèn móng cấp phối đá dăm loại 1, tưới nhựa thấm bám 1.0kg/m2, thảm bê tông nhựa nóng C19 dày 7cm đầm chặt K98")
                .safetyNotes("Bố trí 2 nhân viên cầm cờ hiệu điều tiết giao thông và rào chắn phản quang")
                .latitude(BigDecimal.valueOf(20.98920000))
                .longitude(BigDecimal.valueOf(105.79150000))
                .originalLatitude(BigDecimal.valueOf(20.98920000))
                .originalLongitude(BigDecimal.valueOf(105.79150000))
                .address("Km 9+100 Đường Nguyễn Trãi (Trước cổng ĐH Hà Nội), Phường Trung Văn, Quận Nam Từ Liêm, Hà Nội")
                .routeCorridor("HANOI")
                .zoneName("Khu vực Phía Bắc & Trung tâm - Hà Nội")
                .upvoteCount(18)
                .reworkCount(0)
                .build());
        saveAiDetection(inc8, "POTHOLE", 0.9500, 90, 170, 700, 500, 52);
        saveAssignment(inc8, admin, tcLeaderHanoi1, "POTHOLE", Priority.CRITICAL, "Ưu tiên thi công khẩn cấp xử lý ổ voi hoàn trả mặt đường trước 6h sáng.");
        saveEvidence(inc8, EvidenceStage.PROGRESS, "/uploads/incidents/fresh_asphalt_patch.jpg", tcLeaderHanoi1, "Đang lu lèn lớp đá dăm móng K98 và chuẩn bị tưới nhựa dính bám");

        // ---------------------------------------------------------------------
        // #9: PENDING_ACCEPTANCE - Cầu Nhật Tân (Chờ Admin nghiệm thu)
        // ---------------------------------------------------------------------
        Incident inc9 = saveIncident(Incident.builder()
                .ticketCode("#RC-8088")
                .citizen(citizenAn)
                .title("Ổ gà sâu đoạn dốc Cầu Nhật Tân hướng về Tây Hồ")
                .description("Mặt cầu đoạn khe chuyển tiếp mố bị bong bật, tổ thi công đã hoàn tất thảm bù nhựa phẳng đẹp và nộp ảnh nghiệm thu.")
                .imageUrl("/uploads/incidents/pothole_mountain.jpg")
                .category(Category.POTHOLE)
                .status(IncidentStatus.PENDING_ACCEPTANCE)
                .severity(Severity.HIGH)
                .assignedTeam(tcHanoi1)
                .latitude(BigDecimal.valueOf(21.08900000))
                .longitude(BigDecimal.valueOf(105.81780000))
                .originalLatitude(BigDecimal.valueOf(21.08900000))
                .originalLongitude(BigDecimal.valueOf(105.81780000))
                .address("Mố Bắc Cầu Nhật Tân, Phường Phú Thượng, Quận Tây Hồ, Hà Nội")
                .routeCorridor("HANOI")
                .zoneName("Khu vực Phía Nam - Hà Nội")
                .upvoteCount(12)
                .reworkCount(0)
                .build());
        saveAiDetection(inc9, "POTHOLE", 0.9200, 230, 430, 460, 320, 48);
        saveAssignment(inc9, admin, tcLeaderHanoi1, "POTHOLE", Priority.HIGH, "Sửa chữa dứt điểm khe chuyển tiếp mố cầu.");
        saveResolution(inc9, tcLeaderHanoi1, "/uploads/incidents/fresh_asphalt_patch.jpg",
                "Đã cào bóc xử lý bù phụ mặt đường 2m x 1.5m bằng bê tông nhựa nóng C12.5 đầm lèn K98, bằng phẳng êm thuận đạt chuẩn.");
        saveEvidence(inc9, EvidenceStage.AFTER_WORK, "/uploads/incidents/fresh_asphalt_patch.jpg", tcLeaderHanoi1, "Mặt vá sau khi lu lèn hoàn thiện bằng phẳng đạt chuẩn K98");

        // ---------------------------------------------------------------------
        // #10: CLOSED - Pháp Vân (Đã nghiệm thu 5 sao)
        // ---------------------------------------------------------------------
        Incident inc10 = saveIncident(Incident.builder()
                .ticketCode("#RC-1010")
                .citizen(citizenAn)
                .title("Ổ voi sụt lún mặt đường gom cao tốc Pháp Vân - Cầu Giẽ")
                .description("Ổ voi kích thước lớn gây nguy cơ mất ATGT, tổ đội đã hoàn tất cào bóc thảm nhựa bù phụ và nhận đánh giá 5 sao từ công dân.")
                .imageUrl("/uploads/incidents/large_pothole_crater.jpg")
                .category(Category.POTHOLE)
                .status(IncidentStatus.CLOSED)
                .severity(Severity.HIGH)
                .assignedTeam(tcHanoi1)
                .latitude(BigDecimal.valueOf(20.89540000))
                .longitude(BigDecimal.valueOf(105.86780000))
                .originalLatitude(BigDecimal.valueOf(20.89540000))
                .originalLongitude(BigDecimal.valueOf(105.86780000))
                .address("Km 192+400 Đường gom Cao tốc Pháp Vân - Cầu Giẽ, Huyện Thường Tín, Hà Nội")
                .routeCorridor("HANOI")
                .zoneName("Khu vực Phía Bắc & Trung tâm - Hà Nội")
                .upvoteCount(20)
                .reworkCount(0)
                .resolvedAt(now.minusHours(8))
                .closedAt(now.minusHours(2))
                .build());
        saveAiDetection(inc10, "POTHOLE", 0.9500, 90, 170, 700, 500, 40);
        saveAssignment(inc10, admin, tcLeaderHanoi1, "POTHOLE", Priority.HIGH, "Khẩn trương xử lý ổ voi hoàn trả mặt đường an toàn.");
        saveResolution(inc10, tcLeaderHanoi1, "/uploads/incidents/fresh_asphalt_patch.jpg",
                "Đã xử lý cào bóc bù phụ mặt đường 2.2m x 1.8m bằng bê tông nhựa nóng C12.5 đầm lèn K98, hoàn trả mặt đường sạch sẽ bằng phẳng an toàn.");
        saveFeedback(inc10, citizenAn, 5, "Lực lượng phản ứng rất nhanh! Cảm ơn các cán bộ đã hoàn trả mặt đường êm thuận cho người dân.");

        // ---------------------------------------------------------------------
        // #11: REWORK_REQUIRED - Quốc lộ 1A Ngọc Hồi (Bắt làm lại)
        // ---------------------------------------------------------------------
        Incident inc11 = saveIncident(Incident.builder()
                .ticketCode("#RC-9099")
                .citizen(citizenAn)
                .title("Vết rạn nứt kết cấu mặt đường Quốc lộ 1A Ngọc Hồi")
                .description("Vết nứt chân rết nguy cơ ảnh hưởng lớp móng, công trình bị Admin từ chối nghiệm thu do mặt vá chênh cao > 2cm.")
                .imageUrl("/uploads/incidents/alligator_crack_bridge.png")
                .category(Category.ROAD_CRACK)
                .status(IncidentStatus.REWORK_REQUIRED)
                .severity(Severity.HIGH)
                .assignedTeam(tcHanoi1)
                .reworkReason("Vết vá chưa phẳng, chênh cao > 2cm so với mặt đường cũ gây xóc xe, mép vá chưa được quét nhũ tương chống thấm mép. Yêu cầu cào phẳng và thảm lại bù mép.")
                .reworkCount(1)
                .latitude(BigDecimal.valueOf(20.92340000))
                .longitude(BigDecimal.valueOf(105.84560000))
                .originalLatitude(BigDecimal.valueOf(20.92340000))
                .originalLongitude(BigDecimal.valueOf(105.84560000))
                .address("Km 190+200 Quốc lộ 1A, Xã Ngọc Hồi, Huyện Thanh Trì, Hà Nội")
                .routeCorridor("HANOI")
                .zoneName("Khu vực Phía Bắc & Trung tâm - Hà Nội")
                .upvoteCount(7)
                .build());
        saveAiDetection(inc11, "ROAD_CRACK", 0.8900, 95, 32, 140, 188, 42);
        saveAssignment(inc11, admin, tcLeaderHanoi1, "ROAD_CRACK", Priority.HIGH, "Yêu cầu lu lèn và cào phẳng lại bề mặt bảo đảm độ êm thuận.");

        // ---------------------------------------------------------------------
        // #12: AI_ANALYZED (POTENTIAL_DUPLICATE) - Cảnh báo trùng lặp không gian
        // ---------------------------------------------------------------------
        Incident inc12 = saveIncident(Incident.builder()
                .ticketCode("#RC-1313")
                .citizen(citizenLinh)
                .title("Hố sâu nguy hiểm ngã tư Giải Phóng - Kim Đồng (Cảnh báo trùng lặp)")
                .description("Hệ thống AI Spatial Deduplication phát hiện trùng lặp vị trí trong bán kính 15m với phản ánh #RC-2530 gửi trước đó.")
                .imageUrl("/uploads/incidents/large_pothole_crater.jpg")
                .category(Category.POTHOLE)
                .status(IncidentStatus.AI_ANALYZED)
                .severity(Severity.CRITICAL)
                .flag("POTENTIAL_DUPLICATE")
                .latitude(BigDecimal.valueOf(20.98210000))
                .longitude(BigDecimal.valueOf(105.84150000))
                .originalLatitude(BigDecimal.valueOf(20.98210000))
                .originalLongitude(BigDecimal.valueOf(105.84150000))
                .address("Ngã tư Giải Phóng - Kim Đồng, Quận Hoàng Mai, Hà Nội")
                .routeCorridor("HANOI")
                .zoneName("Khu vực Phía Nam - Hà Nội")
                .upvoteCount(9)
                .reworkCount(0)
                .build());
        saveAiDetection(inc12, "POTHOLE", 0.9250, 212, 410, 520, 310, 46);

        // ---------------------------------------------------------------------
        // THÔNG BÁO HỆ THỐNG MẪU (NOTIFICATIONS)
        // ---------------------------------------------------------------------
        saveNotification("Sự cố mới tiếp nhận", "Công dân Lê Hoàng An vừa gửi phản ánh ổ gà tại Phố Thái Hà (#RC-1011)", "WARNING", "ROLE_ADMIN", inc1.getId(), "#RC-1011");
        saveNotification("Nhiệm vụ khảo sát mới", "Đội Khảo Sát 1 được phân công khảo sát hiện trường hầm chui Đại lộ Thăng Long (#RC-3033)", "INFO", "ROLE_STAFF", inc4.getId(), "#RC-3033");
        saveNotification("Lệnh thi công khẩn cấp", "Đội Thi Công 1 tiếp nhận nhiệm vụ khắc phục ổ voi trước ĐH Hà Nội (#RC-7077)", "URGENT", "ROLE_STAFF", inc8.getId(), "#RC-7077");
        saveNotification("Yêu cầu thi công lại", "Admin yêu cầu thi công lại vết nứt QL1A Ngọc Hồi (#RC-9099) do chưa đạt độ phẳng", "URGENT", "ROLE_STAFF", inc11.getId(), "#RC-9099");
        saveNotification("Nghiệm thu hoàn tất", "Sự cố cây đổ tại đường gom Pháp Vân (#RC-1010) đã hoàn tất và nhận đánh giá 5 sao", "SUCCESS", "ROLE_ADMIN", inc10.getId(), "#RC-1010");

        log.info("Khởi tạo thành công 12 sự cố chuẩn Hà Nội phủ trọn vẹn chu trình 7 giai đoạn!");
    }

    private Incident saveIncident(Incident incident) {
        return incidentRepository.save(incident);
    }

    private void saveAiDetection(Incident incident, String className, double conf, int x, int y, int w, int h, int ms) {
        AiDetection d = AiDetection.builder()
                .incident(incident)
                .className(className)
                .confidence(BigDecimal.valueOf(conf))
                .bboxX(x)
                .bboxY(y)
                .bboxWidth(w)
                .bboxHeight(h)
                .inferenceMs(ms)
                .rawPredictionsJson(String.format("[{\"className\":\"%s\",\"confidence\":%.3f,\"x\":%d,\"y\":%d,\"width\":%d,\"height\":%d}]", className, conf, x, y, w, h))
                .build();
        entityManager.persist(d);
    }

    private void saveAssignment(Incident incident, User admin, User staff, String verifiedCategory, Priority priority, String notes) {
        Assignment a = Assignment.builder()
                .incident(incident)
                .assignedByAdmin(admin)
                .assignedToStaff(staff)
                .verifiedCategory(verifiedCategory)
                .priority(priority)
                .notes(notes)
                .assignedAt(LocalDateTime.now().minusHours(4))
                .build();
        entityManager.persist(a);
    }

    private void saveInspection(Incident incident, User inspector, Team team, double lat, double lng, Category cat, Severity sev, String size, String impact, String solution, String notes) {
        IncidentInspection insp = IncidentInspection.builder()
                .incident(incident)
                .inspector(inspector)
                .inspectionTeam(team)
                .actualLatitude(BigDecimal.valueOf(lat))
                .actualLongitude(BigDecimal.valueOf(lng))
                .confirmedCategory(cat)
                .actualSeverity(sev)
                .estimatedSize(size)
                .trafficImpact(impact)
                .proposedSolution(solution)
                .notes(notes)
                .inspectionStatus("SUBMITTED")
                .gpsAccuracy(BigDecimal.valueOf(2.5))
                .inspectedAt(LocalDateTime.now().minusHours(3))
                .build();
        entityManager.persist(insp);
    }

    private void saveResolution(Incident incident, User staff, String proofImg, String notes) {
        Resolution r = Resolution.builder()
                .incident(incident)
                .staff(staff)
                .proofImageUrl(proofImg)
                .notes(notes)
                .aiVerificationStatus("AI_VERIFIED_CLEAN")
                .aiVerificationConfidence(BigDecimal.valueOf(0.9650))
                .aiVerificationNotes("Thẩm định nghiệm thu AI: Đạt chuẩn hoàn trả mặt đường, không còn hư hỏng sót lại.")
                .resolvedAt(LocalDateTime.now().minusHours(1))
                .build();
        entityManager.persist(r);
    }

    private void saveFeedback(Incident incident, User citizen, int rating, String comments) {
        Feedback f = Feedback.builder()
                .incident(incident)
                .citizen(citizen)
                .rating((short) rating)
                .comments(comments)
                .createdAt(LocalDateTime.now().minusHours(4))
                .build();
        entityManager.persist(f);
    }

    private void saveEvidence(Incident incident, EvidenceStage stage, String imgUrl, User uploader, String notes) {
        IncidentEvidence e = IncidentEvidence.builder()
                .incident(incident)
                .stage(stage)
                .imageUrl(imgUrl)
                .uploader(uploader)
                .notes(notes)
                .latitude(incident.getLatitude())
                .longitude(incident.getLongitude())
                .reworkIteration(0)
                .build();
        entityManager.persist(e);
    }

    private void saveNotification(String title, String message, String type, String targetRole, Long incId, String ticketCode) {
        Notification n = Notification.builder()
                .title(title)
                .message(message)
                .type(type)
                .targetRole(targetRole)
                .incidentId(incId)
                .ticketCode(ticketCode)
                .isRead(false)
                .build();
        entityManager.persist(n);
    }
}