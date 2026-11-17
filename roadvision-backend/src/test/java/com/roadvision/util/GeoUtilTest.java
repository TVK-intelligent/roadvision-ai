package com.roadvision.util;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("Kiểm thử Chuẩn hóa Hệ thống Định vị Địa lý & Tuyến đường (GeoUtil)")
public class GeoUtilTest {

    @Test
    @DisplayName("Kiểm tra tọa độ GPS nằm trong lãnh thổ Việt Nam")
    public void testIsWithinGeoBounds() {
        // Tọa độ Hà Nội
        assertTrue(GeoUtil.isWithinGeoBounds(new BigDecimal("21.0285"), new BigDecimal("105.8542")));

        // Tọa độ Đà Nẵng
        assertTrue(GeoUtil.isWithinGeoBounds(new BigDecimal("16.0712"), new BigDecimal("108.2205")));

        // Tọa độ TP. Hồ Chí Minh
        assertTrue(GeoUtil.isWithinGeoBounds(new BigDecimal("10.7769"), new BigDecimal("106.7009")));

        // Tọa độ Đảo Phú Quốc
        assertTrue(GeoUtil.isWithinGeoBounds(new BigDecimal("10.2289"), new BigDecimal("103.9572")));

        // Tọa độ ngoài lãnh thổ (Tokyo, New York, Null)
        assertFalse(GeoUtil.isWithinGeoBounds(new BigDecimal("35.6762"), new BigDecimal("139.6503")));
        assertFalse(GeoUtil.isWithinGeoBounds(new BigDecimal("40.7128"), new BigDecimal("-74.0060")));
        assertFalse(GeoUtil.isWithinGeoBounds(null, new BigDecimal("105.8542")));
        assertFalse(GeoUtil.isWithinGeoBounds(new BigDecimal("21.0285"), null));
    }

    @Test
    @DisplayName("Kiểm tra công thức Haversine tính cự ly đường chim bay chuẩn xác")
    public void testDistanceInMeters() {
        // Cự ly từ Cầu Rồng Đà Nẵng (16.0611, 108.2272) đến Bán đảo Sơn Trà (16.1219, 108.2869) ~ 9.2 km
        double distanceDanang = GeoUtil.distanceInMeters(16.0611, 108.2272, 16.1219, 108.2869);
        assertTrue(distanceDanang > 8000 && distanceDanang < 10500, "Khoảng cách phải xấp xỉ ~9.2km, thực tế: " + distanceDanang);

        // Cự ly cùng một điểm phải bằng 0 mét
        double zeroDist = GeoUtil.distanceInMeters(16.0712, 108.2205, 16.0712, 108.2205);
        assertEquals(0.0, zeroDist, 0.001);

        // Cự ly từ Hồ Gươm (21.0287, 105.8523) đến Ga Giáp Bát (20.9782, 105.8436) ~ 5.7 km
        double distanceHanoi = GeoUtil.distanceInMeters(21.0287, 105.8523, 20.9782, 105.8436);
        assertTrue(distanceHanoi > 5000 && distanceHanoi < 6500, "Khoảng cách phải xấp xỉ ~5.7km, thực tế: " + distanceHanoi);
    }

    @Test
    @DisplayName("Kiểm tra trích xuất thông tin Đô thị Đà Nẵng (Không chứa rác fix cứng Khu 1, 2, 3, 4)")
    public void testResolveCorridorDanang() {
        String address = "Số 12 Lê Duẩn, Phường Hải Châu 1, Quận Hải Châu, TP. Đà Nẵng";
        BigDecimal lat = new BigDecimal("16.0712");
        BigDecimal lng = new BigDecimal("108.2205");

        GeoUtil.RouteCorridorInfo info = GeoUtil.resolveCorridor(lat, lng, address);

        assertNotNull(info);
        assertEquals("TP. Đà Nẵng", info.getName());
        assertEquals("Đường đô thị", info.getCode());
        assertFalse(info.getCode().contains("KHU_"), "Mã tuyến không được chứa rác fix cứng KHU_");
        assertFalse(info.getName().contains("Khu QLĐB I"), "Tên khu vực không được gán cứng Khu QLĐB I");
    }

    @Test
    @DisplayName("Kiểm tra trích xuất Quốc lộ 1A và Hà Nội")
    public void testResolveCorridorNationalHighway1A() {
        String address = "Km 188+300 Quốc lộ 1A (Trước Ga Giáp Bát), Quận Hoàng Mai, Hà Nội";
        BigDecimal lat = new BigDecimal("20.9782");
        BigDecimal lng = new BigDecimal("105.8436");

        GeoUtil.RouteCorridorInfo info = GeoUtil.resolveCorridor(lat, lng, address);

        assertNotNull(info);
        assertEquals("QL1A", info.getCode());
        assertEquals("TP. Hà Nội", info.getName());
    }

    @Test
    @DisplayName("Kiểm tra trích xuất Tuyến Cao tốc và Đại lộ Thăng Long")
    public void testResolveCorridorThangLongHighway() {
        String address = "Hầm chui số 3, Km 8+500 Đại lộ Thăng Long, Huyện Hoài Đức, Hà Nội";
        BigDecimal lat = new BigDecimal("21.0080");
        BigDecimal lng = new BigDecimal("105.7650");

        GeoUtil.RouteCorridorInfo info = GeoUtil.resolveCorridor(lat, lng, address);

        assertNotNull(info);
        assertEquals("Đại lộ Thăng Long", info.getCode());
        assertEquals("TP. Hà Nội", info.getName());
    }

    @Test
    @DisplayName("Kiểm tra trích xuất Quốc lộ 51 và TP. Hồ Chí Minh")
    public void testResolveCorridorHighway51HCM() {
        String address = "Km 2+100 Quốc lộ 51, Phường Long Bình Tân, TP. Thủ Đức, TP. Hồ Chí Minh";
        BigDecimal lat = new BigDecimal("10.8500");
        BigDecimal lng = new BigDecimal("106.7720");

        GeoUtil.RouteCorridorInfo info = GeoUtil.resolveCorridor(lat, lng, address);

        assertNotNull(info);
        assertEquals("QL51", info.getCode());
        assertEquals("TP. Hồ Chí Minh", info.getName());
    }

    @Test
    @DisplayName("Kiểm tra phân giải địa chỉ tự do có dấu phẩy (Fallback an toàn không ném Exception)")
    public void testResolveCorridorGenericAddress() {
        String address = "Số 48 Ngõ 10 Phố Nguyễn Văn Tuyết, Phường Trung Liệt, Quận Đống Đa, Hà Nội";
        GeoUtil.RouteCorridorInfo info = GeoUtil.resolveCorridor(null, null, address);

        assertNotNull(info);
        assertNotNull(info.getCode());
        assertNotNull(info.getName());
        assertEquals("TP. Hà Nội", info.getName());
    }
}
