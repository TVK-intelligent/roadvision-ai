package com.roadvision.config;

import com.roadvision.entity.Incident;
import com.roadvision.entity.IncidentInspection;
import com.roadvision.entity.Team;
import com.roadvision.entity.User;
import com.roadvision.enums.Role;
import com.roadvision.enums.TeamType;
import com.roadvision.repository.IncidentInspectionRepository;
import com.roadvision.repository.IncidentRepository;
import com.roadvision.repository.TeamRepository;
import com.roadvision.repository.UserRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;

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

    @Override
    public void run(String... args) {
        log.info("Khởi tạo / Cập nhật tài khoản mẫu với mật khẩu chuẩn '12345678'...");

        // 1. Tài khoản Quản trị viên (Admin)
        createOrUpdateUser(
                "admin@roadcare.gov.vn",
                "KS. Nguyễn Thị Phương Mai (Trưởng Ban Quản Lý Điều Hành)",
                "0909000001",
                Role.ROLE_ADMIN,
                "Quản lý điều hành & Giám sát hạ tầng",
                null,
                false
        );

        // 2. Tài khoản Kỹ thuật viên 4 Khu Quản lý Đường bộ Toàn Quốc
        User staffKhu1 = createOrUpdateUser(
                "staff.khu1@roadcare.gov.vn",
                "Nguyễn Văn Kỹ Thuật (Đội Trưởng Khảo Sát Phía Bắc)",
                "0909000002",
                Role.ROLE_STAFF,
                "Khảo sát hiện trường & Đo đạc rạn nứt, ổ gà",
                null,
                true
        );

        User staffKhu2 = createOrUpdateUser(
                "staff.khu2@roadcare.gov.vn",
                "Lê Văn Miền Trung (Đội Trưởng Ứng Cứu Khẩn Cấp)",
                "0909000003",
                Role.ROLE_STAFF,
                "Ứng cứu sạt lở, ngập úng & chướng ngại vật",
                null,
                true
        );

        User staffKhu3 = createOrUpdateUser(
                "staff.khu3@roadcare.gov.vn",
                "Trần Văn Hiện Trường (Kỹ thuật viên Khảo sát QL14)",
                "0909000004",
                Role.ROLE_STAFF,
                "Khảo sát hiện trạng mặt đường & trắc địa",
                null,
                true
        );

        User staffKhu4 = createOrUpdateUser(
                "staff.khu4@roadcare.gov.vn",
                "Phạm Văn Phương Nam (Đội Trưởng Thi Công Phía Nam)",
                "0909000005",
                Role.ROLE_STAFF,
                "Thi công cào bóc thảm nhựa nóng & hoàn thiện mặt đường",
                null,
                true
        );

        // Alias tương thích cũ
        createOrUpdateUser(
                "staff.nguyen@roadcare.gov.vn",
                "Nguyễn Văn Kỹ Thuật (Đội Cơ Động - Khu QLĐB I)",
                "0909000002",
                Role.ROLE_STAFF,
                "Khảo sát hiện trường & Cơ động phản ứng nhanh",
                null,
                false
        );

        // Thêm các nhân viên chuyên trách thành viên kèm theo của các tổ đội
        User staffMember1 = createOrUpdateUser(
                "staff.member1@roadcare.gov.vn",
                "Hoàng Đình Hải (Kỹ thuật viên Thảm nhựa nóng)",
                "0909000011",
                Role.ROLE_STAFF,
                "Vận hành máy rải thảm bê tông nhựa & đầm nén",
                null,
                false
        );

        User staffMember2 = createOrUpdateUser(
                "staff.member2@roadcare.gov.vn",
                "Đỗ Quốc Tuấn (Kỹ thuật viên Trắc địa & Bay Flycam)",
                "0909000012",
                Role.ROLE_STAFF,
                "Flycam khảo sát & Đo vẽ bình đồ sự cố",
                null,
                false
        );

        User staffMember3 = createOrUpdateUser(
                "staff.member3@roadcare.gov.vn",
                "Vũ Minh Hoàng (Kỹ thuật viên Kiểm định kết cấu đường)",
                "0909000013",
                Role.ROLE_STAFF,
                "Đo độ sâu hố sụt & Thẩm định rạn nứt mặt đường",
                null,
                false
        );

        User staffMember4 = createOrUpdateUser(
                "staff.member4@roadcare.gov.vn",
                "Phan Thành Nam (Kỹ thuật viên Cứu hộ & Giải phóng chướng ngại vật)",
                "0909000014",
                Role.ROLE_STAFF,
                "Cắt tỉa cây đổ, cẩu kéo vật cản & phân luồng khẩn cấp",
                null,
                false
        );

        User staffMember5 = createOrUpdateUser(
                "staff.member5@roadcare.gov.vn",
                "Trịnh Quốc Hùng (Kỹ thuật viên Bơm tiêu úng & Chống sạt trượt)",
                "0909000015",
                Role.ROLE_STAFF,
                "Vận hành máy bơm công suất lớn & xử lý sạt trượt đèo dốc",
                null,
                false
        );

        User staffMember6 = createOrUpdateUser(
                "staff.member6@roadcare.gov.vn",
                "Nguyễn Công Bằng (Kỹ thuật viên Trắc địa đèo dốc)",
                "0909000016",
                Role.ROLE_STAFF,
                "Đo vẽ cao độ mặt đường, rãnh xói & taluy âm",
                null,
                false
        );

        User staffMember7 = createOrUpdateUser(
                "staff.member7@roadcare.gov.vn",
                "Mai Xuân Thắng (Kỹ thuật viên Khảo sát lún nứt QL14)",
                "0909000017",
                Role.ROLE_STAFF,
                "Khảo sát hiện trường & Lập biên bản đo đạc hư hại",
                null,
                false
        );

        User staffMember8 = createOrUpdateUser(
                "staff.member8@roadcare.gov.vn",
                "Đinh Văn Trọng (Kỹ thuật viên Cào bóc mặt đường)",
                "0909000018",
                Role.ROLE_STAFF,
                "Vận hành máy cào bóc bê tông nhựa & tái chế nguội",
                null,
                false
        );

        User staffMember9 = createOrUpdateUser(
                "staff.member9@roadcare.gov.vn",
                "Bùi Anh Khoa (Kỹ thuật viên An toàn giao thông & Thi công)",
                "0909000019",
                Role.ROLE_STAFF,
                "Bố trí rào chắn an toàn, biển cảnh báo & đầm nén vá víu",
                null,
                false
        );

        User staffMember10 = createOrUpdateUser(
                "staff.member10@roadcare.gov.vn",
                "Nguyễn Hữu Trí (Đội Trưởng Khảo Sát Ba Đình)",
                "0909000020",
                Role.ROLE_STAFF,
                "Trắc địa đô thị & Đo vẽ bình đồ sự cố",
                null,
                true
        );

        User staffMember11 = createOrUpdateUser(
                "staff.member11@roadcare.gov.vn",
                "Lê Tuấn Anh (Kỹ thuật viên Khảo sát Ba Đình)",
                "0909000021",
                Role.ROLE_STAFF,
                "Đo kích thước hình học hố sụt & nứt mặt đường",
                null,
                false
        );

        User staffMember12 = createOrUpdateUser(
                "staff.member12@roadcare.gov.vn",
                "Trần Quang Đăng (Đội Trưởng Thi Công Thanh Xuân)",
                "0909000022",
                Role.ROLE_STAFF,
                "Chỉ huy cơ giới hóa thảm nhựa & lu lèn",
                null,
                true
        );

        User staffMember13 = createOrUpdateUser(
                "staff.member13@roadcare.gov.vn",
                "Vũ Đình Cường (Kỹ thuật viên Thi công Thanh Xuân)",
                "0909000023",
                Role.ROLE_STAFF,
                "Vận hành xe tưới nhựa dính bám & đầm cóc",
                null,
                false
        );

        User staffMember14 = createOrUpdateUser(
                "staff.member14@roadcare.gov.vn",
                "Hoàng Trọng Nghĩa (Đội Trưởng Thi Công Ba Đình)",
                "0909000024",
                Role.ROLE_STAFF,
                "Chỉ huy duy tu vá víu & bảo trì hoàn thiện",
                null,
                true
        );

        User staffMember15 = createOrUpdateUser(
                "staff.member15@roadcare.gov.vn",
                "Phạm Duy Khánh (Kỹ thuật viên Thi công Ba Đình)",
                "0909000025",
                Role.ROLE_STAFF,
                "Cân chỉnh nắp hố ga & đan rãnh thoát nước",
                null,
                false
        );

        // 2.3 Tài khoản Tổ Tuần Tra Tuyến Đường (Camera AI)
        User patrolLeader1 = createOrUpdateUser(
                "patrol.khu1@roadcare.gov.vn",
                "Trần Tuần Kiểm (Đội Trưởng Tuần Tra Phía Bắc)",
                "0909000031",
                Role.ROLE_STAFF,
                "Tuần tra Camera AI hành trình & Lập sổ tuần đường",
                null,
                true
        );
        User patrolMember1 = createOrUpdateUser(
                "patrol.member1@roadcare.gov.vn",
                "Ngô Văn Lái Xe (Tuần Tra Phía Bắc)",
                "0909000032",
                Role.ROLE_STAFF,
                "Vận hành xe tuần đường & thiết bị ghi hình AI",
                null,
                false
        );

        User patrolLeader2 = createOrUpdateUser(
                "patrol.khu2@roadcare.gov.vn",
                "Lê Tuần Tuyến (Đội Trưởng Tuần Tra Phía Nam)",
                "0909000033",
                Role.ROLE_STAFF,
                "Tuần tra Camera AI hành trình & Lập sổ tuần đường",
                null,
                true
        );
        User patrolMember2 = createOrUpdateUser(
                "patrol.member2@roadcare.gov.vn",
                "Bùi Văn Lái Xe (Tuần Tra Phía Nam)",
                "0909000034",
                Role.ROLE_STAFF,
                "Vận hành xe tuần đường & thiết bị ghi hình AI",
                null,
                false
        );

        User patrolLeader3 = createOrUpdateUser(
                "patrol.khu3@roadcare.gov.vn",
                "Phạm Camera (Đội Trưởng Tuần Tra Phía Đông)",
                "0909000035",
                Role.ROLE_STAFF,
                "Tuần tra Camera AI hành trình & Lập sổ tuần đường",
                null,
                true
        );
        User patrolMember3 = createOrUpdateUser(
                "patrol.member3@roadcare.gov.vn",
                "Đinh Văn Lái Xe (Tuần Tra Phía Đông)",
                "0909000036",
                Role.ROLE_STAFF,
                "Vận hành xe tuần đường & thiết bị ghi hình AI",
                null,
                false
        );

        User patrolLeader4 = createOrUpdateUser(
                "patrol.khu4@roadcare.gov.vn",
                "Hoàng Hành Trình (Đội Trưởng Tuần Tra Phía Tây)",
                "0909000037",
                Role.ROLE_STAFF,
                "Tuần tra Camera AI hành trình & Lập sổ tuần đường",
                null,
                true
        );
        User patrolMember4 = createOrUpdateUser(
                "patrol.member4@roadcare.gov.vn",
                "Trương Văn Lái Xe (Tuần Tra Phía Tây)",
                "0909000038",
                Role.ROLE_STAFF,
                "Vận hành xe tuần đường & thiết bị ghi hình AI",
                null,
                false
        );

        // 3. Tài khoản Công dân (Citizen)
        createOrUpdateUser(
                "citizen.an@gmail.com",
                "Lê Hoàng An",
                "0912345678",
                Role.ROLE_CITIZEN,
                null,
                null,
                false
        );

        // 4. Khởi tạo / Cập nhật 13 Tổ đội chuyên trách Hà Nội
        initTeamsAndMembers(
                patrolLeader1, patrolLeader2, patrolLeader3, patrolLeader4,
                patrolMember1, patrolMember2, patrolMember3, patrolMember4,
                staffKhu1, staffKhu2, staffKhu3, staffKhu4,
                staffMember1, staffMember2, staffMember3, staffMember4,
                staffMember5, staffMember6, staffMember7, staffMember8, staffMember9,
                staffMember10, staffMember11, staffMember12, staffMember13, staffMember14, staffMember15
        );

        // 5. Khởi tạo dữ liệu đầy đủ cho 33 tỉnh thành còn lại (đạt độ phủ toàn quốc 34/34 tỉnh/thành)
        initNational34Provinces();

        log.info("Khởi tạo tài khoản hệ thống & hoàn tất phủ sóng đầy đủ 34 tỉnh thành toàn quốc! Mật khẩu mẫu: 12345678");
    }

    private record ProvinceSeed(String id, String name, String shortName, double lat, double lng, String address) {}

    private static final List<ProvinceSeed> PROVINCES_33 = List.of(
            new ProvinceSeed("TPHCM", "TP. Hồ Chí Minh", "TP. Hồ Chí Minh", 10.7769, 106.7009, "Số 86 Lê Thánh Tôn, Quận 1, TP. Hồ Chí Minh"),
            new ProvinceSeed("HAIPHONG", "TP. Hải Phòng", "Hải Phòng", 20.8449, 106.6881, "Số 18 Hoàng Diệu, Quận Hồng Bàng, TP. Hải Phòng"),
            new ProvinceSeed("DANANG", "TP. Đà Nẵng", "Đà Nẵng", 16.0712, 108.2205, "Số 24 Trần Phú, Quận Hải Châu, TP. Đà Nẵng"),
            new ProvinceSeed("CANTHO", "TP. Cần Thơ", "Cần Thơ", 10.0452, 105.7469, "Số 1 Đại lộ Hòa Bình, Quận Ninh Kiều, TP. Cần Thơ"),
            new ProvinceSeed("HUE", "TP. Huế", "Huế", 16.4637, 107.5909, "Số 14 Lê Lợi, Phường Vĩnh Ninh, TP. Huế"),
            new ProvinceSeed("LAICHAU", "Tỉnh Lai Châu", "Lai Châu", 22.3964, 103.4684, "Đường Trần Phú, Phường Tân Phong, TP. Lai Châu"),
            new ProvinceSeed("DIENBIEN", "Tỉnh Điện Biên", "Điện Biên", 21.3857, 103.0188, "Đường Võ Nguyên Giáp, Phường Mường Thanh, TP. Điện Biên Phủ"),
            new ProvinceSeed("SONLA", "Tỉnh Sơn La", "Sơn La", 21.3283, 103.9148, "Đường Hoàng Quốc Việt, Phường Chiềng Cơi, TP. Sơn La"),
            new ProvinceSeed("CAOBANG", "Tỉnh Cao Bằng", "Cao Bằng", 22.6657, 106.2573, "Đường Bế Văn Đàn, Phường Hợp Giang, TP. Cao Bằng"),
            new ProvinceSeed("LANGSON", "Tỉnh Lạng Sơn", "Lạng Sơn", 21.8537, 106.7615, "Đường Hùng Vương, Phường Chi Lăng, TP. Lạng Sơn"),
            new ProvinceSeed("QUANGNINH", "Tỉnh Quảng Ninh", "Quảng Ninh", 20.9505, 107.0734, "Đường Nguyễn Văn Cừ, Phường Hồng Hà, TP. Hạ Long"),
            new ProvinceSeed("THANHHOA", "Tỉnh Thanh Hóa", "Thanh Hóa", 19.8067, 105.7852, "Đại lộ Lê Lợi, Phường Điện Biên, TP. Thanh Hóa"),
            new ProvinceSeed("NGHEAN", "Tỉnh Nghệ An", "Nghệ An", 18.6734, 105.6813, "Đường Trường Thi, Phường Trường Thi, TP. Vinh"),
            new ProvinceSeed("HATINH", "Tỉnh Hà Tĩnh", "Hà Tĩnh", 18.3432, 105.9059, "Đường Phan Đình Phùng, Phường Nam Hà, TP. Hà Tĩnh"),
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

    private void initNational34Provinces() {
        log.info("Đang kiểm tra và khởi tạo dữ liệu tổ đội & nhân sự cho toàn bộ 34 tỉnh thành...");
        int userIdx = 100;
        for (ProvinceSeed p : PROVINCES_33) {
            String team1Name = "Đội Khảo Sát & Duy Tu - " + p.shortName();
            String team2Name = "Đội Thi Công Sửa Chữa - " + p.shortName();

            User lead1 = createOrUpdateUser(
                    "leader." + p.id().toLowerCase() + "@roadcare.gov.vn",
                    "KS. Nguyễn Văn " + p.shortName() + " (Đội Trưởng Khảo Sát)",
                    "0909" + String.format("%06d", userIdx++),
                    Role.ROLE_STAFF,
                    "Khảo sát hiện trường & Đo đạc rạn nứt, ổ gà",
                    null,
                    true
            );
            User mem1 = createOrUpdateUser(
                    "staff." + p.id().toLowerCase() + "1@roadcare.gov.vn",
                    "Trần Văn " + p.shortName() + " (Kỹ thuật viên Khảo Sát)",
                    "0909" + String.format("%06d", userIdx++),
                    Role.ROLE_STAFF,
                    "Flycam khảo sát & Đo vẽ bình đồ sự cố",
                    null,
                    false
            );

            Team t1 = createOrUpdateTeam(
                    team1Name,
                    TeamType.INSPECTION,
                    p.id(),
                    p.name(),
                    "Phụ trách tuần tra, khảo sát kỹ thuật, đo đạc nứt sụt và kiểm tra an toàn kết cấu đường bộ tại " + p.name() + ".",
                    p.lat(), p.lng(),
                    p.address(),
                    lead1
            );
            assignUserToTeam(mem1, t1, false);

            User lead2 = createOrUpdateUser(
                    "tc." + p.id().toLowerCase() + "@roadcare.gov.vn",
                    "KS. Lê Hoàng " + p.shortName() + " (Đội Trưởng Thi Công)",
                    "0908" + String.format("%06d", userIdx++),
                    Role.ROLE_STAFF,
                    "Thi công cào bóc thảm nhựa nóng & hoàn thiện mặt đường",
                    null,
                    true
            );
            User mem2 = createOrUpdateUser(
                    "staff." + p.id().toLowerCase() + "2@roadcare.gov.vn",
                    "Phạm Quốc " + p.shortName() + " (Kỹ thuật viên Thi Công)",
                    "0908" + String.format("%06d", userIdx++),
                    Role.ROLE_STAFF,
                    "Vận hành máy rải thảm bê tông nhựa & đầm nén",
                    null,
                    false
            );

            Team t2 = createOrUpdateTeam(
                    team2Name,
                    TeamType.CONSTRUCTION,
                    p.id(),
                    p.name(),
                    "Thi công cào bóc thảm nhựa nóng polymer, cơ giới hóa lu lèn và bảo trì hoàn thiện mặt đường tại " + p.name() + ".",
                    p.lat() + 0.005, p.lng() + 0.005,
                    p.address(),
                    lead2
            );
            assignUserToTeam(mem2, t2, false);
        }
        log.info("Đã đồng bộ hóa thành công dữ liệu tổ đội & nhân sự cho 34/34 tỉnh thành toàn quốc!");
    }

    private void initTeamsAndMembers(
            User pLeader1, User pLeader2, User pLeader3, User pLeader4,
            User pM1, User pM2, User pM3, User pM4,
            User leader1, User leader2, User leader3, User leader4,
            User m1, User m2, User m3, User m4, User m5, User m6, User m7, User m8, User m9,
            User m10, User m11, User m12, User m13, User m14, User m15
    ) {
        log.info("Khởi tạo danh sách 13 tổ đội chuyên trách trọng điểm Hà Nội...");

        // ==========================================
        // NHÓM 1: 4 TỔ TUẦN TRA TUYẾN ĐƯỜNG (PATROL - CAMERA AI)
        // ==========================================
        // P1. TỔ TUẦN TRA 1 - PHÍA BẮC
        Team p1 = createOrUpdateTeam(
                "Tổ Tuần Tra 1 - Phía Bắc",
                TeamType.PATROL,
                "Quận Cầu Giấy, Tây Hồ, Bắc Từ Liêm (Trục Phạm Văn Đồng - Võ Chí Công - QL32)",
                "Phía Bắc Hà Nội",
                "Tuần tra mặt đường bằng camera AI hành trình liên tục, phát hiện sớm ổ gà, rạn nứt, ngập úng tuyến cửa ngõ phía Bắc.",
                21.0550, 105.7820,
                "Số 136 Phạm Văn Đồng, Quận Bắc Từ Liêm, Hà Nội",
                pLeader1
        );
        assignUserToTeam(pM1, p1, false);

        // P2. TỔ TUẦN TRA 2 - PHÍA NAM
        Team p2 = createOrUpdateTeam(
                "Tổ Tuần Tra 2 - Phía Nam",
                TeamType.PATROL,
                "Quận Thanh Xuân, Hoàng Mai, Hà Đông (Trục Giải Phóng - QL1A - Quang Trung)",
                "Phía Nam Hà Nội",
                "Tuần tra lưu động bằng camera AI dọc trục giao thông trọng điểm phía Nam và cửa ngõ Quốc lộ 1A.",
                20.9780, 105.8420,
                "Số 885 Giải Phóng, Quận Hoàng Mai, Hà Nội",
                pLeader2
        );
        assignUserToTeam(pM2, p2, false);

        // P3. TỔ TUẦN TRA 3 - PHÍA ĐÔNG
        Team p3 = createOrUpdateTeam(
                "Tổ Tuần Tra 3 - Phía Đông",
                TeamType.PATROL,
                "Quận Long Biên, Gia Lâm, Hoàn Kiếm (Trục QL5 - Cầu Vĩnh Tuy - Nguyễn Văn Cừ)",
                "Phía Đông Hà Nội",
                "Tuần tra giám sát chất lượng mặt đường cầu vượt sông Hồng, đường cao tốc Hà Nội - Hải Phòng và QL5.",
                21.0480, 105.8860,
                "Số 350 Nguyễn Văn Cừ, Quận Long Biên, Hà Nội",
                pLeader3
        );
        assignUserToTeam(pM3, p3, false);

        // P4. TỔ TUẦN TRA 4 - PHÍA TÂY
        Team p4 = createOrUpdateTeam(
                "Tổ Tuần Tra 4 - Phía Tây",
                TeamType.PATROL,
                "Quận Nam Từ Liêm, Hoài Đức (Trục Đại Lộ Thăng Long - Vành Đai 3 - Lê Trọng Tấn)",
                "Phía Tây Hà Nội",
                "Tuần tra cao tốc đô thị Đại Lộ Thăng Long và tuyến Vành đai 3 trên cao, phát hiện chướng ngại vật rơi vãi và ổ gà tốc độ cao.",
                21.0080, 105.7650,
                "Km 4 Đại Lộ Thăng Long, Quận Nam Từ Liêm, Hà Nội",
                pLeader4
        );
        assignUserToTeam(pM4, p4, false);

        // ==========================================
        // NHÓM 2: 4 TỔ KHẢO SÁT & ĐÁNH GIÁ KỸ THUẬT (INSPECTION)
        // ==========================================

        // 1. TỔ KHẢO SÁT 1 - CẦU GIẤY
        Team t1 = createOrUpdateTeam(
                "Tổ Khảo Sát 1 - Cầu Giấy",
                TeamType.INSPECTION,
                "Quận Cầu Giấy (Trục Cầu Giấy - Xuân Thủy - Duy Tân)",
                "Cầu Giấy, Hà Nội",
                "Tiếp cận hiện trường trong 15-20 phút, đo đạc kích thước hố sụt, trắc địa nứt lún và bay flycam.",
                21.0333, 105.7939,
                "Số 68 Cầu Giấy, Quận Cầu Giấy, Hà Nội",
                leader1
        );
        assignUserToTeam(m2, t1, false);

        // 2. TỔ KHẢO SÁT 2 - ĐỐNG ĐA
        Team t2 = createOrUpdateTeam(
                "Tổ Khảo Sát 2 - Đống Đa",
                TeamType.INSPECTION,
                "Quận Đống Đa (Trục Xã Đàn - Tôn Đức Thắng - Thái Hà)",
                "Đống Đa, Hà Nội",
                "Kiểm định kết cấu nứt vỡ mặt đường, đo độ sâu hố ga và lập biên bản kỹ thuật số.",
                21.0181, 105.8272,
                "Số 226 Xã Đàn, Quận Đống Đa, Hà Nội",
                leader3
        );
        assignUserToTeam(m3, t2, false);

        // 3. TỔ KHẢO SÁT 3 - THANH XUÂN
        Team t3 = createOrUpdateTeam(
                "Tổ Khảo Sát 3 - Thanh Xuân",
                TeamType.INSPECTION,
                "Quận Thanh Xuân (Trục Nguyễn Trãi - Khuất Duy Tiến - Lê Văn Lương)",
                "Thanh Xuân, Hà Nội",
                "Khảo sát hiện trạng trồi lún vệt bánh xe, nứt mai rùa trục giao thông huyết mạch Tây Nam.",
                20.9980, 105.8083,
                "Số 312 Nguyễn Trãi, Quận Thanh Xuân, Hà Nội",
                m6
        );
        assignUserToTeam(m7, t3, false);

        // 4. TỔ KHẢO SÁT 4 - BA ĐÌNH
        Team t4 = createOrUpdateTeam(
                "Tổ Khảo Sát 4 - Ba Đình",
                TeamType.INSPECTION,
                "Quận Ba Đình (Trục Kim Mã - Liễu Giai - Giảng Võ)",
                "Ba Đình, Hà Nội",
                "Khảo sát địa bàn trung tâm hành chính, bảo đảm an toàn giao thông và mỹ quan đô thị.",
                21.0341, 105.8239,
                "Số 12 Kim Mã, Quận Ba Đình, Hà Nội",
                m10
        );
        assignUserToTeam(m11, t4, false);

        // 5. TỔ THI CÔNG 1 - CẦU GIẤY
        Team t5 = createOrUpdateTeam(
                "Tổ Thi Công 1 - Cầu Giấy",
                TeamType.CONSTRUCTION,
                "Quận Cầu Giấy (Trục Phạm Hùng - Duy Tân - Trần Thái Tông)",
                "Cầu Giấy, Hà Nội",
                "Trang bị máy cào bóc 1m, xe rải thảm bê tông nhựa nóng polymer và lu rung 10 tấn.",
                21.0315, 105.7836,
                "Ngõ 19 Duy Tân, Quận Cầu Giấy, Hà Nội",
                leader4
        );
        assignUserToTeam(m1, t5, false);

        // 6. TỔ THI CÔNG 2 - ĐỐNG ĐA
        Team t6 = createOrUpdateTeam(
                "Tổ Thi Công 2 - Đống Đa",
                TeamType.CONSTRUCTION,
                "Quận Đống Đa (Trục Đường Láng - Láng Hạ - Tây Sơn)",
                "Đống Đa, Hà Nội",
                "Đội cơ động vá nhanh ổ gà, sửa chữa vết nứt kết cấu và cân chỉnh nắp hố ga phẳng êm thuận.",
                21.0156, 105.8142,
                "Số 89 Láng Hạ, Quận Đống Đa, Hà Nội",
                m8
        );
        assignUserToTeam(m9, t6, false);

        // 7. TỔ THI CÔNG 3 - THANH XUÂN
        Team t7 = createOrUpdateTeam(
                "Tổ Thi Công 3 - Thanh Xuân",
                TeamType.CONSTRUCTION,
                "Quận Thanh Xuân (Trục Vành Đai 3 dưới thấp - Trường Chinh)",
                "Thanh Xuân, Hà Nội",
                "Thi công cào bóc hoàn trả mặt đường cao tốc và đường đô thị quá tải trọng.",
                20.9912, 105.8175,
                "Số 18 Vũ Tông Phan, Quận Thanh Xuân, Hà Nội",
                m12
        );
        assignUserToTeam(m13, t7, false);

        // 8. TỔ THI CÔNG 4 - BA ĐÌNH
        Team t8 = createOrUpdateTeam(
                "Tổ Thi Công 4 - Ba Đình",
                TeamType.CONSTRUCTION,
                "Quận Ba Đình (Trục Đội Cấn - Hoàng Hoa Thám - Nguyễn Thái Học)",
                "Ba Đình, Hà Nội",
                "Thi công hoàn thiện bê tông nhựa chặt, xử lý mép nối và bảo đảm chất lượng nghiêm ngặt.",
                21.0368, 105.8295,
                "Số 45 Đội Cấn, Quận Ba Đình, Hà Nội",
                m14
        );
        assignUserToTeam(m15, t8, false);

        // 9. ĐỘI CỨU HỘ KHẨN CẤP HÀ NỘI
        Team t9 = createOrUpdateTeam(
                "Đội Cứu Hộ Khẩn Cấp Hà Nội",
                TeamType.EMERGENCY,
                "Toàn thành phố Hà Nội (Cơ động Nút giao Vành Đai 3 - Đại Lộ Thăng Long)",
                "Hà Nội (Khẩn cấp 24/7)",
                "Đội trực chiến 24/7, chuyên xử lý sự cố CRITICAL trong 4 giờ: cây đổ, ngập hầm chui, hố sụt lớn.",
                21.0022, 105.7895,
                "Nút giao Đại Lộ Thăng Long & Vành Đai 3, Hà Nội",
                leader2
        );
        assignUserToTeam(m4, t9, false);
        assignUserToTeam(m5, t9, false);
    }

    private Team createOrUpdateTeam(
            String name, TeamType teamType, String corridor, String zoneName,
            String description, Double lat, Double lng, String baseAddress, User leader
    ) {
        Team team = teamRepository.findAll().stream()
                .filter(t -> t.getName().equalsIgnoreCase(name)
                        || (t.getTeamType() == teamType && t.getName().contains("Phía Bắc") && name.contains("Phía Bắc"))
                        || (t.getTeamType() == teamType && t.getName().contains("Phía Nam") && name.contains("Phía Nam"))
                        || (t.getTeamType() == teamType && t.getName().contains("Phía Đông") && name.contains("Phía Đông"))
                        || (t.getTeamType() == teamType && t.getName().contains("Phía Tây") && name.contains("Phía Tây"))
                        || (t.getZoneName() != null && t.getZoneName().equalsIgnoreCase(zoneName) && t.getTeamType() == teamType)
                        || (t.getName().contains("Cầu Giấy") && name.contains("Cầu Giấy") && t.getTeamType() == teamType)
                        || (t.getName().contains("Đống Đa") && name.contains("Đống Đa") && t.getTeamType() == teamType)
                        || (t.getName().contains("Thanh Xuân") && name.contains("Thanh Xuân") && t.getTeamType() == teamType)
                        || (t.getName().contains("Ba Đình") && name.contains("Ba Đình") && t.getTeamType() == teamType)
                        || (t.getName().toLowerCase().contains("khẩn cấp") && name.toLowerCase().contains("khẩn cấp")))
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

    private User createOrUpdateUser(String email, String fullName, String phone, Role role, String specialization, Team team, boolean isTeamLeader) {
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
                    .build();
        }
        return userRepository.save(user);
    }
}
