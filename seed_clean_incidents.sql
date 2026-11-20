-- =====================================================================
-- ROADVISION SEED STANDARDIZED DATA: 7-STAGE INCIDENT LIFECYCLE (100% HÀ NỘI)
-- Dọn dẹp dữ liệu rác, nạp dữ liệu chuẩn hóa toàn diện 7 giai đoạn
-- =====================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

TRUNCATE TABLE ai_detections;
TRUNCATE TABLE assignments;
TRUNCATE TABLE feedbacks;
TRUNCATE TABLE incident_evidences;
TRUNCATE TABLE incident_inspections;
TRUNCATE TABLE incident_upvotes;
TRUNCATE TABLE resolutions;
TRUNCATE TABLE patrol_sessions;
TRUNCATE TABLE notifications;
TRUNCATE TABLE incidents;

-- =====================================================================
-- 1. GIAI ĐOẠN 1: TIẾP NHẬN PHẢN ÁNH (SUBMITTED)
-- =====================================================================

-- #1: SUBMITTED - Ổ gà Phố Thái Hà
INSERT INTO incidents (id, ticket_code, citizen_id, title, description, image_url, category, status, severity, latitude, longitude, original_latitude, original_longitude, address, route_corridor, zone_name, upvote_count, rework_count, created_at, updated_at)
VALUES (1, '#RC-1011', (SELECT id FROM users WHERE email = 'citizen.an@gmail.com'),
  'Ổ gà đọng nước ngập sâu giữa làn xe cơ giới Phố Thái Hà',
  'Ổ gà kích thước khoảng 80cm x 60cm sâu 7cm, sau trận mưa bị nước che lấp khiến nhiều người đi xe máy bị té ngã.',
  '/uploads/incidents/large_pothole_crater.jpg',
  'POTHOLE', 'SUBMITTED', 'MEDIUM',
  21.01230000, 105.81950000, 21.01230000, 105.81950000,
  'Số 168 Phố Thái Hà, Phường Trung Liệt, Quận Đống Đa, Hà Nội',
  'HANOI', 'Khu vực Phía Bắc & Trung tâm - Hà Nội',
  3, 0, NOW() - INTERVAL 2 HOUR, NOW() - INTERVAL 2 HOUR);

-- =====================================================================
-- 2. GIAI ĐOẠN 2: AI SCAN & THẨM ĐỊNH (AI_ANALYZED & VERIFIED)
-- =====================================================================

-- #2: AI_ANALYZED - Nứt mai rùa Cầu vượt Mai Dịch
INSERT INTO incidents (id, ticket_code, citizen_id, title, description, image_url, category, status, severity, latitude, longitude, original_latitude, original_longitude, address, route_corridor, zone_name, upvote_count, rework_count, created_at, updated_at)
VALUES (2, '#RC-2022', (SELECT id FROM users WHERE email = 'citizen.hung@gmail.com'),
  'Nứt mai rùa diện rộng trên mặt cầu vượt Mai Dịch',
  'Mặt đường bê tông nhựa xuất hiện vệt nứt ngang kèm chân chim kéo dài hơn 5m, nguy cơ bong bật ổ gà khi xe tải trọng lớn đi qua.',
  '/uploads/incidents/alligator_crack_bridge.png',
  'ROAD_CRACK', 'AI_ANALYZED', 'MEDIUM',
  21.03670000, 105.77890000, 21.03670000, 105.77890000,
  'Mặt cầu vượt Mai Dịch, Đường Phạm Hùng, Quận Cầu Giấy, Hà Nội',
  'HANOI', 'Khu vực Phía Bắc & Trung tâm - Hà Nội',
  5, 0, NOW() - INTERVAL 3 HOUR, NOW() - INTERVAL 2 HOUR);

INSERT INTO ai_detections (incident_id, class_name, confidence, bbox_x, bbox_y, bbox_width, bbox_height, raw_predictions_json, inference_ms)
VALUES (2, 'ROAD_CRACK', 0.8900, 95, 32, 140, 188, '[{"className":"ROAD_CRACK","confidence":0.890,"x":95,"y":32,"width":140,"height":188}]', 42);

-- #3: VERIFIED - Hố ga mất nắp Ga Giáp Bát (+50đ uy tín)
INSERT INTO incidents (id, ticket_code, citizen_id, title, description, image_url, category, status, severity, latitude, longitude, original_latitude, original_longitude, address, route_corridor, zone_name, upvote_count, rework_count, created_at, updated_at)
VALUES (3, '#RC-2530', (SELECT id FROM users WHERE email = 'citizen.an@gmail.com'),
  'Hố ga mất nắp nguy hiểm trước cổng Ga Giáp Bát',
  'Miệng hố ga sâu khoảng 1.5m bị mất nắp sắt, các phương tiện đi lại qua đoạn Giải Phóng dễ bị lọt bánh xe vào ban đêm.',
  '/uploads/incidents/manhole_hazard.jpg',
  'POTHOLE', 'VERIFIED', 'HIGH',
  20.98223400, 105.84234500, 20.98223400, 105.84234500,
  'Km 188+300 Quốc lộ 1A (Trước Ga Giáp Bát), Phường Giáp Bát, Quận Hoàng Mai, Hà Nội',
  'HANOI', 'Khu vực Phía Nam - Hà Nội',
  8, 0, NOW() - INTERVAL 5 HOUR, NOW() - INTERVAL 1 HOUR);

INSERT INTO ai_detections (incident_id, class_name, confidence, bbox_x, bbox_y, bbox_width, bbox_height, raw_predictions_json, inference_ms)
VALUES (3, 'POTHOLE', 0.9350, 100, 180, 520, 480, '[{"className":"POTHOLE","confidence":0.935,"x":100,"y":180,"width":520,"height":480}]', 45);

-- =====================================================================
-- 3. GIAI ĐOẠN 3 & 4: KHẢO SÁT HIỆN TRƯỜNG (INSPECTION)
-- =====================================================================

-- #4: INSPECTION_ASSIGNED - Hầm chui dân sinh Đại lộ Thăng Long
INSERT INTO incidents (id, ticket_code, citizen_id, title, description, image_url, category, status, severity, inspection_team_id, latitude, longitude, original_latitude, original_longitude, address, route_corridor, zone_name, upvote_count, rework_count, created_at, updated_at)
VALUES (4, '#RC-3033', (SELECT id FROM users WHERE email = 'citizen.an@gmail.com'),
  'Nước ngập cục bộ 40cm dưới hầm chui dân sinh Đại lộ Thăng Long',
  'Sau cơn mưa to, cống thoát nước bị nghẹt rác khiến ngập sâu, xe máy và ô tô nhỏ không thể lưu thông.',
  '/uploads/incidents/urban_flood_underpass.jpg',
  'ROAD_FLOODING', 'INSPECTION_ASSIGNED', 'HIGH',
  (SELECT id FROM teams WHERE name LIKE '%Đội Khảo Sát 1%Hà Nội%' LIMIT 1),
  20.99870000, 105.74560000, 20.99870000, 105.74560000,
  'Hầm chui số 3, Km 8+500 Đại lộ Thăng Long, Huyện Hoài Đức, Hà Nội',
  'HANOI', 'Khu vực Phía Bắc & Trung tâm - Hà Nội',
  6, 0, NOW() - INTERVAL 7 HOUR, NOW() - INTERVAL 3 HOUR);

INSERT INTO ai_detections (incident_id, class_name, confidence, bbox_x, bbox_y, bbox_width, bbox_height, inference_ms)
VALUES (4, 'ROAD_FLOODING', 0.9400, 100, 180, 720, 480, 50);

-- #5: INSPECTING - Ngã tư Cầu Giấy
INSERT INTO incidents (id, ticket_code, citizen_id, title, description, image_url, category, status, severity, inspection_team_id, latitude, longitude, original_latitude, original_longitude, address, route_corridor, zone_name, upvote_count, rework_count, created_at, updated_at)
VALUES (5, '#RC-4044', (SELECT id FROM users WHERE email = 'citizen.an@gmail.com'),
  'Ổ gà sâu mép đường ngã tư Cầu Giấy - Trần Thái Tông',
  'Ổ gà kích thước xấp xỉ 1.2m x 0.9m, sâu 8cm, đọng đá dăm cạnh làn rẽ phải nguy hiểm cho xe máy.',
  '/uploads/incidents/large_pothole_crater.jpg',
  'POTHOLE', 'INSPECTING', 'CRITICAL',
  (SELECT id FROM teams WHERE name LIKE '%Đội Khảo Sát 1%Hà Nội%' LIMIT 1),
  21.03450000, 105.79230000, 21.03450000, 105.79230000,
  'Ngã tư Cầu Giấy - Trần Thái Tông, Phường Dịch Vọng Hậu, Quận Cầu Giấy, Hà Nội',
  'HANOI', 'Khu vực Phía Bắc & Trung tâm - Hà Nội',
  11, 0, NOW() - INTERVAL 8 HOUR, NOW() - INTERVAL 1 HOUR);

INSERT INTO ai_detections (incident_id, class_name, confidence, bbox_x, bbox_y, bbox_width, bbox_height, raw_predictions_json, inference_ms)
VALUES (5, 'POTHOLE', 0.9120, 230, 430, 460, 320, '[{"className":"POTHOLE","confidence":0.912,"x":230,"y":430,"width":460,"height":320}]', 48);

-- #6: INSPECTED - Hố sụt lún ngã tư Khuất Duy Tiến (Đã lập biên bản 3D)
INSERT INTO incidents (id, ticket_code, citizen_id, title, description, image_url, category, status, severity, inspection_team_id, latitude, longitude, original_latitude, original_longitude, address, route_corridor, zone_name, upvote_count, rework_count, created_at, updated_at)
VALUES (6, '#RC-5055', (SELECT id FROM users WHERE email = 'citizen.an@gmail.com'),
  'Hố sụt lún nguy hiểm ngã tư Khuất Duy Tiến - Nguyễn Trãi',
  'Hố sụt kích thước 2.5m x 1.8m sâu 8cm trên làn xe tải rẽ lên Vành Đai 3, đã hoàn tất khảo sát trắc địa hiện trường.',
  '/uploads/incidents/large_pothole_crater.jpg',
  'POTHOLE', 'INSPECTED', 'HIGH',
  (SELECT id FROM teams WHERE name LIKE '%Đội Khảo Sát 1%Hà Nội%' LIMIT 1),
  20.99870000, 105.79890000, 20.99870000, 105.79890000,
  'Ngã tư Khuất Duy Tiến - Nguyễn Trãi, Phường Thanh Xuân Bắc, Quận Thanh Xuân, Hà Nội',
  'HANOI', 'Khu vực Phía Bắc & Trung tâm - Hà Nội',
  15, 0, NOW() - INTERVAL 14 HOUR, NOW() - INTERVAL 3 HOUR);

INSERT INTO ai_detections (incident_id, class_name, confidence, bbox_x, bbox_y, bbox_width, bbox_height, raw_predictions_json, inference_ms)
VALUES (6, 'POTHOLE', 0.9500, 90, 170, 700, 500, '[{"className":"POTHOLE","confidence":0.950,"x":90,"y":170,"width":700,"height":500}]', 52);

INSERT INTO incident_inspections (incident_id, inspection_team_id, inspector_id, actual_latitude, actual_longitude, confirmed_category, actual_severity, estimated_size, traffic_impact, proposed_solution, notes, inspection_status, gps_accuracy, inspected_at, created_at, updated_at)
VALUES (6,
  (SELECT id FROM teams WHERE name LIKE '%Đội Khảo Sát 1%Hà Nội%' LIMIT 1),
  (SELECT id FROM users WHERE email = 'ks.hanoi.1@roadcare.gov.vn'),
  20.99875000, 105.79895000, 'POTHOLE', 'HIGH',
  '2.5m x 1.8m x 8.0cm (S = 4.50 m², V = 0.36 m³ ~ 0.86 tấn BTN)',
  'Chiếm 1/2 làn rẽ xe tải, nguy cơ ùn ứ kéo dài giờ cao điểm',
  'Cào bóc sâu 8cm, tưới nhựa dính bám 0.5kg/m2, thảm bù BTNC 12.5 đầm lèn K98',
  'Bố trí cọc tiêu rào chắn từ xa 100m và đèn xoay cảnh báo ban đêm',
  'SUBMITTED', 2.5, NOW() - INTERVAL 3 HOUR, NOW() - INTERVAL 3 HOUR, NOW() - INTERVAL 3 HOUR);

-- =====================================================================
-- 4. GIAI ĐOẠN 5: GIAO THI CÔNG (ASSIGNED)
-- =====================================================================

-- #7: ASSIGNED - Rạn nứt Vành Đai 3 trên cao
INSERT INTO incidents (id, ticket_code, citizen_id, title, description, image_url, category, status, severity, inspection_team_id, assigned_team_id, planned_deadline, work_plan, safety_notes, latitude, longitude, original_latitude, original_longitude, address, route_corridor, zone_name, upvote_count, rework_count, created_at, updated_at)
VALUES (7, '#RC-6066', (SELECT id FROM users WHERE email = 'citizen.an@gmail.com'),
  'Rạn nứt kéo dài bề mặt đường Vành Đai 3 trên cao',
  'Vết nứt dọc nối dài dọc tim đường nhánh rẽ gây ngấm nước vào móng đường, đã được Admin duyệt phương án thi công.',
  '/uploads/incidents/longitudinal_crack_highway.jpg',
  'ROAD_CRACK', 'ASSIGNED', 'HIGH',
  (SELECT id FROM teams WHERE name LIKE '%Đội Khảo Sát 1%Hà Nội%' LIMIT 1),
  (SELECT id FROM teams WHERE name LIKE '%Đội Thi Công 1%Hà Nội%' LIMIT 1),
  NOW() + INTERVAL 48 HOUR,
  'Cắt rãnh theo vết nứt, làm sạch bằng máy nén khí, rót matit chèn khe chuyên dụng Polyurethane',
  'Đặt cọc tiêu phân luồng và đèn xoay cảnh báo trong suốt quá trình trám vá ban đêm',
  20.97120000, 105.82340000, 20.97120000, 105.82340000,
  'Km 24+300 Đường Vành Đai 3 trên cao, Phường Hoàng Liệt, Quận Hoàng Mai, Hà Nội',
  'HANOI', 'Khu vực Phía Nam - Hà Nội',
  7, 0, NOW() - INTERVAL 18 HOUR, NOW() - INTERVAL 4 HOUR);

INSERT INTO ai_detections (incident_id, class_name, confidence, bbox_x, bbox_y, bbox_width, bbox_height, inference_ms)
VALUES (7, 'ROAD_CRACK', 0.9080, 93, 51, 143, 115, 45);

INSERT INTO assignments (incident_id, assigned_by_admin_id, assigned_to_staff_id, verified_category, priority, notes, assigned_at)
VALUES (7,
  (SELECT id FROM users WHERE email = 'admin@roadcare.gov.vn'),
  (SELECT id FROM users WHERE email = 'tc.hanoi.1@roadcare.gov.vn'),
  'ROAD_CRACK', 'HIGH', 'Tập kết máy nén khí và hoàn thành thi công trước 05h sáng.', NOW() - INTERVAL 4 HOUR);

-- =====================================================================
-- 5. GIAI ĐOẠN 6: THI CÔNG HIỆN TRƯỜNG (IN_PROGRESS)
-- =====================================================================

-- #8: IN_PROGRESS - Ổ voi ĐH Hà Nội (Đường Nguyễn Trãi)
INSERT INTO incidents (id, ticket_code, citizen_id, title, description, image_url, category, status, severity, assigned_team_id, planned_deadline, planned_start_date, work_plan, safety_notes, latitude, longitude, original_latitude, original_longitude, address, route_corridor, zone_name, upvote_count, rework_count, created_at, updated_at)
VALUES (8, '#RC-7077', (SELECT id FROM users WHERE email = 'citizen.an@gmail.com'),
  'Ổ voi sụt lún trước cổng Trường Đại học Hà Nội (Đường Nguyễn Trãi)',
  'Ổ voi kích thước lớn đường kính 1.8m, sâu 10cm, Đội Thi Công 1 Hà Nội đang cào bóc lu lèn tại hiện trường.',
  '/uploads/incidents/large_pothole_crater.jpg',
  'POTHOLE', 'IN_PROGRESS', 'CRITICAL',
  (SELECT id FROM teams WHERE name LIKE '%Đội Thi Công 1%Hà Nội%' LIMIT 1),
  NOW() + INTERVAL 8 HOUR, NOW() - INTERVAL 2 HOUR,
  'Dùng máy cào bóc vuông vắn 2.2m x 2.2m, lu lèn móng cấp phối đá dăm loại 1, tưới nhựa thấm bám 1.0kg/m2, thảm bê tông nhựa nóng C19 dày 7cm đầm chặt K98',
  'Bố trí 2 nhân viên cầm cờ hiệu điều tiết giao thông và rào chắn phản quang',
  20.98920000, 105.79150000, 20.98920000, 105.79150000,
  'Km 9+100 Đường Nguyễn Trãi (Trước cổng ĐH Hà Nội), Phường Trung Văn, Quận Nam Từ Liêm, Hà Nội',
  'HANOI', 'Khu vực Phía Bắc & Trung tâm - Hà Nội',
  18, 0, NOW() - INTERVAL 24 HOUR, NOW() - INTERVAL 2 HOUR);

INSERT INTO ai_detections (incident_id, class_name, confidence, bbox_x, bbox_y, bbox_width, bbox_height, inference_ms)
VALUES (8, 'POTHOLE', 0.9500, 90, 170, 700, 500, 52);

INSERT INTO assignments (incident_id, assigned_by_admin_id, assigned_to_staff_id, verified_category, priority, notes, assigned_at)
VALUES (8,
  (SELECT id FROM users WHERE email = 'admin@roadcare.gov.vn'),
  (SELECT id FROM users WHERE email = 'tc.hanoi.1@roadcare.gov.vn'),
  'POTHOLE', 'CRITICAL', 'Ưu tiên thi công khẩn cấp xử lý ổ voi hoàn trả mặt đường trước 6h sáng.', NOW() - INTERVAL 6 HOUR);

INSERT INTO incident_evidences (incident_id, stage, image_url, uploader_id, notes, latitude, longitude, rework_iteration, created_at)
VALUES (8, 'PROGRESS', '/uploads/incidents/fresh_asphalt_patch.jpg',
  (SELECT id FROM users WHERE email = 'tc.hanoi.1@roadcare.gov.vn'),
  'Đang lu lèn lớp đá dăm móng K98 và chuẩn bị tưới nhựa dính bám',
  20.98920000, 105.79150000, 0, NOW() - INTERVAL 1 HOUR);

-- =====================================================================
-- 6. GIAI ĐOẠN 7: NGHIỆM THU, REWORK & ĐÓNG (PENDING, REWORK, CLOSED)
-- =====================================================================

-- #9: PENDING_ACCEPTANCE - Cầu Nhật Tân (Chờ Admin duyệt)
INSERT INTO incidents (id, ticket_code, citizen_id, title, description, image_url, category, status, severity, assigned_team_id, latitude, longitude, original_latitude, original_longitude, address, route_corridor, zone_name, upvote_count, rework_count, created_at, updated_at)
VALUES (9, '#RC-8088', (SELECT id FROM users WHERE email = 'citizen.an@gmail.com'),
  'Ổ gà sâu đoạn dốc Cầu Nhật Tân hướng về Tây Hồ',
  'Mặt cầu đoạn khe chuyển tiếp mố bị bong bật, tổ thi công đã hoàn tất thảm bù nhựa phẳng đẹp và nộp ảnh nghiệm thu.',
  '/uploads/incidents/pothole_mountain.jpg',
  'POTHOLE', 'PENDING_ACCEPTANCE', 'HIGH',
  (SELECT id FROM teams WHERE name LIKE '%Đội Thi Công 1%Hà Nội%' LIMIT 1),
  21.08900000, 105.81780000, 21.08900000, 105.81780000,
  'Mố Bắc Cầu Nhật Tân, Phường Phú Thượng, Quận Tây Hồ, Hà Nội',
  'HANOI', 'Khu vực Phía Nam - Hà Nội',
  12, 0, NOW() - INTERVAL 36 HOUR, NOW() - INTERVAL 1 HOUR);

INSERT INTO ai_detections (incident_id, class_name, confidence, bbox_x, bbox_y, bbox_width, bbox_height, inference_ms)
VALUES (9, 'POTHOLE', 0.9200, 230, 430, 460, 320, 48);

INSERT INTO assignments (incident_id, assigned_by_admin_id, assigned_to_staff_id, verified_category, priority, notes, assigned_at)
VALUES (9,
  (SELECT id FROM users WHERE email = 'admin@roadcare.gov.vn'),
  (SELECT id FROM users WHERE email = 'tc.hanoi.1@roadcare.gov.vn'),
  'POTHOLE', 'HIGH', 'Sửa chữa dứt điểm khe chuyển tiếp mố cầu.', NOW() - INTERVAL 24 HOUR);

INSERT INTO resolutions (incident_id, staff_id, proof_image_url, notes, resolved_at, ai_verification_confidence, ai_verification_status, ai_verification_notes)
VALUES (9,
  (SELECT id FROM users WHERE email = 'tc.hanoi.1@roadcare.gov.vn'),
  '/uploads/incidents/fresh_asphalt_patch.jpg',
  'Đã cào bóc xử lý bù phụ mặt đường 2m x 1.5m bằng bê tông nhựa nóng C12.5 đầm lèn K98, bằng phẳng êm thuận đạt chuẩn.',
  NOW() - INTERVAL 1 HOUR, 0.9650, 'AI_VERIFIED_CLEAN', 'Thẩm định nghiệm thu AI: Đạt chuẩn hoàn trả mặt đường, không còn hư hỏng sót lại.');

INSERT INTO incident_evidences (incident_id, stage, image_url, uploader_id, notes, latitude, longitude, rework_iteration, created_at)
VALUES (9, 'AFTER_WORK', '/uploads/incidents/fresh_asphalt_patch.jpg',
  (SELECT id FROM users WHERE email = 'tc.hanoi.1@roadcare.gov.vn'),
  'Mặt vá sau khi lu lèn hoàn thiện bằng phẳng đạt chuẩn K98',
  21.08900000, 105.81780000, 0, NOW() - INTERVAL 1 HOUR);

-- #10: CLOSED - Pháp Vân (Nghiệm thu 5 sao)
INSERT INTO incidents (id, ticket_code, citizen_id, title, description, image_url, category, status, severity, assigned_team_id, latitude, longitude, original_latitude, original_longitude, address, route_corridor, zone_name, upvote_count, rework_count, resolved_at, closed_at, created_at, updated_at)
VALUES (10, '#RC-1010', (SELECT id FROM users WHERE email = 'citizen.an@gmail.com'),
  'Ổ voi sụt lún mặt đường gom cao tốc Pháp Vân - Cầu Giẽ',
  'Ổ voi kích thước lớn gây nguy cơ mất ATGT, tổ đội đã hoàn tất cào bóc thảm nhựa bù phụ và nhận đánh giá 5 sao từ công dân.',
  '/uploads/incidents/large_pothole_crater.jpg',
  'POTHOLE', 'CLOSED', 'HIGH',
  (SELECT id FROM teams WHERE name LIKE '%Đội Thi Công 1%Hà Nội%' LIMIT 1),
  20.89540000, 105.86780000, 20.89540000, 105.86780000,
  'Km 192+400 Đường gom Cao tốc Pháp Vân - Cầu Giẽ, Huyện Thường Tín, Hà Nội',
  'HANOI', 'Khu vực Phía Bắc & Trung tâm - Hà Nội',
  20, 0,
  NOW() - INTERVAL 8 HOUR, NOW() - INTERVAL 2 HOUR,
  NOW() - INTERVAL 72 HOUR, NOW() - INTERVAL 2 HOUR);

INSERT INTO ai_detections (incident_id, class_name, confidence, bbox_x, bbox_y, bbox_width, bbox_height, inference_ms)
VALUES (10, 'POTHOLE', 0.9500, 90, 170, 700, 500, 40);

INSERT INTO assignments (incident_id, assigned_by_admin_id, assigned_to_staff_id, verified_category, priority, notes, assigned_at)
VALUES (10,
  (SELECT id FROM users WHERE email = 'admin@roadcare.gov.vn'),
  (SELECT id FROM users WHERE email = 'tc.hanoi.1@roadcare.gov.vn'),
  'POTHOLE', 'HIGH', 'Khẩn trương xử lý ổ voi hoàn trả mặt đường an toàn.', NOW() - INTERVAL 48 HOUR);

INSERT INTO resolutions (incident_id, staff_id, proof_image_url, notes, resolved_at, ai_verification_confidence, ai_verification_status, ai_verification_notes)
VALUES (10,
  (SELECT id FROM users WHERE email = 'tc.hanoi.1@roadcare.gov.vn'),
  '/uploads/incidents/fresh_asphalt_patch.jpg',
  'Đã xử lý cào bóc bù phụ mặt đường 2.2m x 1.8m bằng bê tông nhựa nóng C12.5 đầm lèn K98, hoàn trả mặt đường sạch sẽ bằng phẳng an toàn.',
  NOW() - INTERVAL 8 HOUR, 0.9900, 'AI_VERIFIED_CLEAN', 'Thẩm định nghiệm thu AI: Đạt chuẩn hoàn trả mặt đường, không còn hư hỏng sót lại.');

INSERT INTO feedbacks (incident_id, citizen_id, rating, comments, created_at)
VALUES (10, (SELECT id FROM users WHERE email = 'citizen.an@gmail.com'), 5,
  'Lực lượng phản ứng rất nhanh! Cảm ơn các cán bộ đã hoàn trả mặt đường êm thuận cho người dân.',
  NOW() - INTERVAL 4 HOUR);

-- #11: REWORK_REQUIRED - Quốc lộ 1A Ngọc Hồi (Bắt làm lại)
INSERT INTO incidents (id, ticket_code, citizen_id, title, description, image_url, category, status, severity, assigned_team_id, rework_reason, rework_count, latitude, longitude, original_latitude, original_longitude, address, route_corridor, zone_name, upvote_count, created_at, updated_at)
VALUES (11, '#RC-9099', (SELECT id FROM users WHERE email = 'citizen.an@gmail.com'),
  'Vết rạn nứt kết cấu mặt đường Quốc lộ 1A Ngọc Hồi',
  'Vết nứt chân rết nguy cơ ảnh hưởng lớp móng, công trình bị Admin từ chối nghiệm thu do mặt vá chênh cao > 2cm.',
  '/uploads/incidents/alligator_crack_bridge.png',
  'ROAD_CRACK', 'REWORK_REQUIRED', 'HIGH',
  (SELECT id FROM teams WHERE name LIKE '%Đội Thi Công 1%Hà Nội%' LIMIT 1),
  'Vết vá chưa phẳng, chênh cao > 2cm so với mặt đường cũ gây xóc xe, mép vá chưa được quét nhũ tương chống thấm mép. Yêu cầu cào phẳng và thảm lại bù mép.',
  1,
  20.92340000, 105.84560000, 20.92340000, 105.84560000,
  'Km 190+200 Quốc lộ 1A, Xã Ngọc Hồi, Huyện Thanh Trì, Hà Nội',
  'HANOI', 'Khu vực Phía Bắc & Trung tâm - Hà Nội',
  7, NOW() - INTERVAL 48 HOUR, NOW() - INTERVAL 2 HOUR);

INSERT INTO ai_detections (incident_id, class_name, confidence, bbox_x, bbox_y, bbox_width, bbox_height, inference_ms)
VALUES (11, 'ROAD_CRACK', 0.8900, 95, 32, 140, 188, 42);

INSERT INTO assignments (incident_id, assigned_by_admin_id, assigned_to_staff_id, verified_category, priority, notes, assigned_at)
VALUES (11,
  (SELECT id FROM users WHERE email = 'admin@roadcare.gov.vn'),
  (SELECT id FROM users WHERE email = 'tc.hanoi.1@roadcare.gov.vn'),
  'ROAD_CRACK', 'HIGH', 'Yêu cầu lu lèn và cào phẳng lại bề mặt bảo đảm độ êm thuận.', NOW() - INTERVAL 30 HOUR);

-- #12: AI_ANALYZED (POTENTIAL_DUPLICATE) - Cảnh báo trùng lặp không gian
INSERT INTO incidents (id, ticket_code, citizen_id, title, description, image_url, category, status, severity, flag, latitude, longitude, original_latitude, original_longitude, address, route_corridor, zone_name, upvote_count, rework_count, created_at, updated_at)
VALUES (12, '#RC-1313', (SELECT id FROM users WHERE email = 'citizen.linh@gmail.com'),
  'Hố sâu nguy hiểm ngã tư Giải Phóng - Kim Đồng (Cảnh báo trùng lặp)',
  'Hệ thống AI Spatial Deduplication phát hiện trùng lặp vị trí trong bán kính 15m với phản ánh #RC-2530 gửi trước đó.',
  '/uploads/incidents/large_pothole_crater.jpg',
  'POTHOLE', 'AI_ANALYZED', 'CRITICAL',
  'POTENTIAL_DUPLICATE',
  20.98210000, 105.84150000, 20.98210000, 105.84150000,
  'Ngã tư Giải Phóng - Kim Đồng, Quận Hoàng Mai, Hà Nội',
  'HANOI', 'Khu vực Phía Nam - Hà Nội',
  9, 0, NOW() - INTERVAL 4 HOUR, NOW() - INTERVAL 2 HOUR);

INSERT INTO ai_detections (incident_id, class_name, confidence, bbox_x, bbox_y, bbox_width, bbox_height, inference_ms)
VALUES (12, 'POTHOLE', 0.9250, 212, 410, 520, 310, 46);

-- =====================================================================
-- THÔNG BÁO HỆ THỐNG MẪU (NOTIFICATIONS)
-- =====================================================================

INSERT INTO notifications (title, message, type, target_role, is_read, incident_id, ticket_code, created_at)
VALUES 
  ('Sự cố mới tiếp nhận', 'Công dân Lê Hoàng An vừa gửi phản ánh ổ gà tại Phố Thái Hà (#RC-1011)', 'WARNING', 'ROLE_ADMIN', false, 1, '#RC-1011', NOW() - INTERVAL 1 HOUR),
  ('Nhiệm vụ khảo sát mới', 'Đội Khảo Sát 1 được phân công khảo sát hiện trường hầm chui Đại lộ Thăng Long (#RC-3033)', 'INFO', 'ROLE_STAFF', false, 4, '#RC-3033', NOW() - INTERVAL 4 HOUR),
  ('Lệnh thi công khẩn cấp', 'Đội Thi Công 1 tiếp nhận nhiệm vụ khắc phục ổ voi trước ĐH Hà Nội (#RC-7077)', 'URGENT', 'ROLE_STAFF', false, 8, '#RC-7077', NOW() - INTERVAL 1 HOUR),
  ('Yêu cầu thi công lại', 'Admin yêu cầu thi công lại vết nứt QL1A Ngọc Hồi (#RC-9099) do chưa đạt độ phẳng', 'URGENT', 'ROLE_STAFF', false, 11, '#RC-9099', NOW() - INTERVAL 2 HOUR),
  ('Nghiệm thu hoàn tất', 'Sự cố cây đổ tại đường gom Pháp Vân (#RC-1010) đã hoàn tất và nhận đánh giá 5 sao', 'SUCCESS', 'ROLE_ADMIN', true, 10, '#RC-1010', NOW() - INTERVAL 2 HOUR);

SET FOREIGN_KEY_CHECKS = 1;
