package com.roadvision.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.roadvision.dto.SystemSettingsDto;
import com.roadvision.entity.SystemSetting;
import com.roadvision.entity.User;
import com.roadvision.exception.BadRequestException;
import com.roadvision.repository.SystemSettingRepository;
import com.roadvision.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class SystemSettingService {

    public static final String KEY_SYSTEM_CONFIG = "SYSTEM_CONFIG";
    public static final String KEY_INCIDENT_CATEGORIES = "INCIDENT_CATEGORIES";

    private final SystemSettingRepository systemSettingRepository;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    private volatile Map<String, Object> cachedConfig;
    private volatile List<Map<String, Object>> cachedCategories;

    public static Map<String, Object> defaultConfig() {
        Map<String, Object> cfg = new LinkedHashMap<>();
        cfg.put("aiConfidenceThreshold", 70);
        cfg.put("duplicateRadiusMeters", 25);
        cfg.put("blurFaceAndLicensePlates", true);
        cfg.put("autoAiAnalysisOnSubmit", true);
        cfg.put("autoSeverityClassification", true);

        cfg.put("slaCriticalHours", 4);
        cfg.put("slaNormalHours", 48);
        cfg.put("maxReworkAttempts", 3);
        cfg.put("autoSuggestNearestTeam", true);
        cfg.put("allowDirectConstruction", true);

        cfg.put("enableRealtimeWebsocket", true);
        cfg.put("emailCitizenOnResolved", true);
        cfg.put("emergencyWeatherAlerts", true);
        cfg.put("supportHotline", "1900-6868");
        cfg.put("notificationEmailSender", "hotline@roadcare.gov.vn");

        cfg.put("maintenanceMode", false);
        cfg.put("sessionTimeoutMinutes", 60);
        cfg.put("enableRateLimitReport", true);

        cfg.put("enableAuditLog", true);
        cfg.put("logRetentionDays", 90);
        cfg.put("autoBackupSchedule", "Hàng ngày (02:00 AM)");
        return cfg;
    }

    public static List<Map<String, Object>> defaultCategories() {
        List<Map<String, Object>> list = new ArrayList<>();
        list.add(categoryItem("POTHOLE", "Ổ gà & Hố sụt lún", true, "HIGH", 24));
        list.add(categoryItem("ROAD_CRACK", "Vết nứt & Rạn mặt đường", true, "MEDIUM", 48));
        list.add(categoryItem("ROAD_FLOODING", "Điểm ngập úng", true, "CRITICAL", 12));
        list.add(categoryItem("ROAD_OBSTACLE", "Chướng ngại vật & Cây đổ", true, "HIGH", 6));
        list.add(categoryItem("COMPLEX_DAMAGE", "Đa sự cố kết hợp", true, "CRITICAL", 72));
        return list;
    }

    private static Map<String, Object> categoryItem(String code, String name, boolean enabled, String defaultSeverity, int estimatedHours) {
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("code", code);
        item.put("name", name);
        item.put("enabled", enabled);
        item.put("defaultSeverity", defaultSeverity);
        item.put("estimatedHours", estimatedHours);
        return item;
    }

    @Transactional(readOnly = true)
    public SystemSettingsDto getSettings() {
        Optional<SystemSetting> cfgRow = systemSettingRepository.findBySettingKey(KEY_SYSTEM_CONFIG);
        Optional<SystemSetting> catRow = systemSettingRepository.findBySettingKey(KEY_INCIDENT_CATEGORIES);

        Map<String, Object> mergedConfig = defaultConfig();
        if (cfgRow.isPresent()) {
            try {
                Map<String, Object> saved = objectMapper.readValue(
                        cfgRow.get().getSettingValue(),
                        new TypeReference<Map<String, Object>>() {}
                );
                mergedConfig.putAll(saved);
            } catch (Exception e) {
                log.warn("Không thể đọc SYSTEM_CONFIG từ DB, dùng mặc định: {}", e.getMessage());
            }
        }

        List<Map<String, Object>> categories = defaultCategories();
        if (catRow.isPresent()) {
            try {
                categories = objectMapper.readValue(
                        catRow.get().getSettingValue(),
                        new TypeReference<List<Map<String, Object>>>() {}
                );
            } catch (Exception e) {
                log.warn("Không thể đọc INCIDENT_CATEGORIES từ DB, dùng mặc định: {}", e.getMessage());
            }
        }

        cachedConfig = Collections.unmodifiableMap(new LinkedHashMap<>(mergedConfig));
        cachedCategories = Collections.unmodifiableList(new ArrayList<>(categories));

        LocalDateTime updatedAt = cfgRow.map(SystemSetting::getUpdatedAt)
                .orElseGet(() -> catRow.map(SystemSetting::getUpdatedAt).orElse(null));
        String updatedByName = cfgRow.map(SystemSetting::getUpdatedBy)
                .map(User::getFullName)
                .orElseGet(() -> catRow.map(SystemSetting::getUpdatedBy).map(User::getFullName).orElse(null));

        return SystemSettingsDto.builder()
                .config(mergedConfig)
                .categories(categories)
                .updatedAt(updatedAt)
                .updatedByName(updatedByName)
                .build();
    }

    @Transactional
    public SystemSettingsDto updateSettings(SystemSettingsDto request, String actorEmail) {
        if (request == null || (request.getConfig() == null && request.getCategories() == null)) {
            throw new BadRequestException("Dữ liệu cài đặt không được để trống");
        }

        User actor = actorEmail != null ? userRepository.findByEmail(actorEmail).orElse(null) : null;

        Map<String, Object> finalConfig = cachedConfig != null ? new LinkedHashMap<>(cachedConfig) : defaultConfig();
        List<Map<String, Object>> finalCategories = cachedCategories != null ? new ArrayList<>(cachedCategories) : defaultCategories();

        if (request.getConfig() != null) {
            validateConfig(request.getConfig());
            Map<String, Object> merged = defaultConfig();
            merged.putAll(request.getConfig());
            saveJsonSetting(KEY_SYSTEM_CONFIG, merged, actor);
            cachedConfig = Collections.unmodifiableMap(new LinkedHashMap<>(merged));
            finalConfig = merged;
        }

        if (request.getCategories() != null) {
            saveJsonSetting(KEY_INCIDENT_CATEGORIES, request.getCategories(), actor);
            cachedCategories = Collections.unmodifiableList(new ArrayList<>(request.getCategories()));
            finalCategories = request.getCategories();
        }

        return SystemSettingsDto.builder()
                .config(finalConfig)
                .categories(finalCategories)
                .updatedAt(LocalDateTime.now())
                .updatedByName(actor != null ? actor.getFullName() : null)
                .build();
    }

    @Transactional
    public SystemSettingsDto resetSettings(String actorEmail) {
        User actor = actorEmail != null ? userRepository.findByEmail(actorEmail).orElse(null) : null;
        Map<String, Object> defCfg = defaultConfig();
        List<Map<String, Object>> defCat = defaultCategories();
        saveJsonSetting(KEY_SYSTEM_CONFIG, defCfg, actor);
        saveJsonSetting(KEY_INCIDENT_CATEGORIES, defCat, actor);
        cachedConfig = Collections.unmodifiableMap(new LinkedHashMap<>(defCfg));
        cachedCategories = Collections.unmodifiableList(new ArrayList<>(defCat));
        return SystemSettingsDto.builder()
                .config(defCfg)
                .categories(defCat)
                .updatedAt(LocalDateTime.now())
                .updatedByName(actor != null ? actor.getFullName() : null)
                .build();
    }

    public double getDuplicateRadiusMeters() {
        Map<String, Object> cfg = getCachedOrLoadConfig();
        Object val = cfg.get("duplicateRadiusMeters");
        if (val instanceof Number n) {
            double r = n.doubleValue();
            return (r >= 5 && r <= 500) ? r : 25.0;
        }
        return 25.0;
    }

    public int getSlaCriticalHours() {
        Map<String, Object> cfg = getCachedOrLoadConfig();
        Object val = cfg.get("slaCriticalHours");
        if (val instanceof Number n) {
            int h = n.intValue();
            return (h >= 1 && h <= 72) ? h : 4;
        }
        return 4;
    }

    public boolean isMaintenanceMode() {
        Map<String, Object> cfg = getCachedOrLoadConfig();
        return Boolean.TRUE.equals(cfg.get("maintenanceMode"));
    }

    private Map<String, Object> getCachedOrLoadConfig() {
        Map<String, Object> cfg = cachedConfig;
        if (cfg == null) {
            try {
                getSettings();
                cfg = cachedConfig;
            } catch (Exception e) {
                return defaultConfig();
            }
        }
        return cfg != null ? cfg : defaultConfig();
    }

    private void validateConfig(Map<String, Object> cfg) {
        validateIntRange(cfg, "aiConfidenceThreshold", 10, 99, "Ngưỡng tin cậy AI phải từ 10% đến 99%");
        validateIntRange(cfg, "duplicateRadiusMeters", 5, 500, "Bán kính chống trùng lặp phải từ 5m đến 500m");
        validateIntRange(cfg, "slaCriticalHours", 1, 72, "SLA khẩn cấp phải từ 1 đến 72 giờ");
        validateIntRange(cfg, "slaNormalHours", 1, 720, "SLA tiêu chuẩn phải từ 1 đến 720 giờ");
        validateIntRange(cfg, "maxReworkAttempts", 1, 10, "Số lần yêu cầu làm lại tối đa phải từ 1 đến 10");
        validateIntRange(cfg, "sessionTimeoutMinutes", 5, 1440, "Thời gian phiên phải từ 5 đến 1440 phút");
        validateIntRange(cfg, "logRetentionDays", 7, 3650, "Thời gian lưu nhật ký phải từ 7 đến 3650 ngày");
    }

    private void validateIntRange(Map<String, Object> cfg, String key, int min, int max, String errorMessage) {
        if (!cfg.containsKey(key) || cfg.get(key) == null) return;
        Object raw = cfg.get(key);
        if (!(raw instanceof Number num)) {
            throw new BadRequestException(errorMessage);
        }
        int val = num.intValue();
        if (val < min || val > max) {
            throw new BadRequestException(errorMessage);
        }
    }

    private void saveJsonSetting(String key, Object value, User actor) {
        try {
            String json = objectMapper.writeValueAsString(value);
            SystemSetting entity = systemSettingRepository.findBySettingKey(key)
                    .orElseGet(() -> SystemSetting.builder().settingKey(key).build());
            entity.setSettingValue(json);
            entity.setUpdatedBy(actor);
            systemSettingRepository.save(entity);
        } catch (Exception e) {
            throw new BadRequestException("Không thể tuần tự hóa cấu hình hệ thống: " + e.getMessage());
        }
    }
}
