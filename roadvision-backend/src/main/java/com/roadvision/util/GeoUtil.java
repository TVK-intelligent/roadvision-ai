package com.roadvision.util;

import java.math.BigDecimal;

public class GeoUtil {

    private static final double MIN_LAT = 8.0;
    private static final double MAX_LAT = 24.0;
    private static final double MIN_LNG = 102.0;
    private static final double MAX_LNG = 110.0;

    /**
     * Thông tin Tuyến đường & Địa bàn phụ trách
     */
    public static class RouteCorridorInfo {
        private final String code;          // QL1A, QL14, Đường đô thị, v.v.
        private final String name;          // TP. Đà Nẵng, TP. Hà Nội, v.v.
        private final String agency;        // Cơ quan quản lý
        private final Long suggestedStaffId; // ID nhân viên kỹ thuật phụ trách

        public RouteCorridorInfo(String code, String name, String agency, Long suggestedStaffId) {
            this.code = code;
            this.name = name;
            this.agency = agency;
            this.suggestedStaffId = suggestedStaffId;
        }

        public String getCode() { return code; }
        public String getName() { return name; }
        public String getAgency() { return agency; }
        public Long getSuggestedStaffId() { return suggestedStaffId; }
    }

    /**
     * Tự động trích xuất Tuyến đường & Khu vực địa lý dựa trên Địa chỉ & Tọa độ GPS
     */
    public static RouteCorridorInfo resolveCorridor(BigDecimal lat, BigDecimal lng, String address) {
        String addr = address != null ? address.toLowerCase() : "";

        // 1. Nhận diện tuyến đường (Route / Corridor)
        String routeCode = "Đường đô thị";
        if (addr.contains("ql1a") || addr.contains("quốc lộ 1a")) routeCode = "QL1A";
        else if (addr.contains("ql14") || addr.contains("đường hồ chí minh")) routeCode = "QL14";
        else if (addr.contains("ql51") || addr.contains("quốc lộ 51")) routeCode = "QL51";
        else if (addr.contains("ql21") || addr.contains("quốc lộ 21")) routeCode = "QL21";
        else if (addr.contains("ql5") || addr.contains("quốc lộ 5")) routeCode = "QL5";
        else if (addr.contains("cao tốc")) routeCode = "Tuyến Cao tốc";
        else if (addr.contains("đại lộ thăng long")) routeCode = "Đại lộ Thăng Long";
        else if (addr.contains("hải vân")) routeCode = "Đèo Hải Vân";

        // 2. Nhận diện Đô thị / Khu vực hành chính
        String areaName = "Khu vực đô thị";
        if (addr.contains("đà nẵng") || addr.contains("hải châu") || addr.contains("sơn trà") || addr.contains("thanh khê")) {
            areaName = "TP. Đà Nẵng";
        } else if (addr.contains("hà nội") || addr.contains("cầu giấy") || addr.contains("hoàng mai") || addr.contains("ba đình") || addr.contains("đống đa")) {
            areaName = "TP. Hà Nội";
        } else if (addr.contains("hồ chí minh") || addr.contains("hcm") || addr.contains("sài gòn") || addr.contains("thủ đức")) {
            areaName = "TP. Hồ Chí Minh";
        } else if (addr.contains("hải phòng")) {
            areaName = "TP. Hải Phòng";
        } else if (addr.contains("cần thơ")) {
            areaName = "TP. Cần Thơ";
        } else if (addr.contains("nghệ an") || addr.contains("vinh")) {
            areaName = "Tỉnh Nghệ An";
        } else if (addr.contains("huế")) {
            areaName = "Tỉnh Thừa Thiên Huế";
        } else if (addr.contains("đắk lắk") || addr.contains("buôn ma thuột")) {
            areaName = "Tỉnh Đắk Lắk";
        } else if (addr.contains("hà nam") || addr.contains("phủ lý")) {
            areaName = "Tỉnh Hà Nam";
        } else if (address != null && address.contains(",")) {
            String[] parts = address.split(",");
            if (parts.length >= 2) {
                areaName = parts[parts.length - 2].trim() + ", " + parts[parts.length - 1].trim();
            } else {
                areaName = address.trim();
            }
        }

        return new RouteCorridorInfo(routeCode, areaName, "Ban Quản lý & Bảo trì Đô thị", 2L);
    }

    /**
     * Kiểm tra tọa độ GPS có nằm trong lãnh thổ Việt Nam hay không
     */
    public static boolean isWithinGeoBounds(BigDecimal lat, BigDecimal lng) {
        if (lat == null || lng == null) return false;
        double dLat = lat.doubleValue();
        double dLng = lng.doubleValue();
        return dLat >= MIN_LAT && dLat <= MAX_LAT && dLng >= MIN_LNG && dLng <= MAX_LNG;
    }

    /**
     * Tính khoảng cách đường chim bay (mét) giữa 2 tọa độ GPS theo công thức Haversine
     */
    public static double distanceInMeters(double lat1, double lng1, double lat2, double lng2) {
        final double R = 6371000.0;
        double phi1 = Math.toRadians(lat1);
        double phi2 = Math.toRadians(lat2);
        double deltaPhi = Math.toRadians(lat2 - lat1);
        double deltaLambda = Math.toRadians(lng2 - lng1);

        double a = Math.sin(deltaPhi / 2.0) * Math.sin(deltaPhi / 2.0)
                + Math.cos(phi1) * Math.cos(phi2)
                * Math.sin(deltaLambda / 2.0) * Math.sin(deltaLambda / 2.0);
        double c = 2.0 * Math.atan2(Math.sqrt(a), Math.sqrt(1.0 - a));

        return R * c;
    }
}
