package com.roadvision.service;

import com.roadvision.dto.NotificationDTO;
import com.roadvision.entity.Incident;
import com.roadvision.entity.Notification;
import com.roadvision.entity.NotificationRead;
import com.roadvision.repository.NotificationReadRepository;
import com.roadvision.repository.NotificationRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final NotificationReadRepository notificationReadRepository;
    private final SimpMessagingTemplate messagingTemplate;

    private volatile boolean emergencyActive = false;
    private volatile String emergencyTitle = null;
    private volatile String emergencyMessage = null;
    private volatile LocalDateTime emergencyTime = null;

    /**
     * Phát lệnh khẩn cấp toàn hệ thống (Emergency Broadcast) từ Ban Quản Lý (Admin)
     */
    @Transactional
    public NotificationDTO broadcastEmergency(String title, String message, boolean active) {
        this.emergencyActive = active;
        this.emergencyTime = LocalDateTime.now();
        String type = active ? "URGENT" : "INFO";
        String actualTitle = (title != null && !title.isBlank())
                ? title
                : (active ? "LỆNH BÁO ĐỘNG KHẨN CẤP ĐÔ THỊ" : "HỦY LỆNH BÁO ĐỘNG KHẨN CẤP");
        String actualMsg = (message != null && !message.isBlank())
                ? message
                : (active ? "Ban Quản lý phát lệnh khẩn: Yêu cầu mọi tổ tuần kiểm và đội thi công ưu tiên xử lý ngay các sự cố sụt lún, ngập úng nguy hiểm (CRITICAL)!"
                          : "Ban Quản lý thông báo: Chế độ báo động khẩn cấp đô thị đã được dỡ bỏ. Các tổ đội quay lại tiến độ tiêu chuẩn.");

        this.emergencyTitle = active ? actualTitle : null;
        this.emergencyMessage = active ? actualMsg : null;

        Notification noti = Notification.builder()
                .title(actualTitle)
                .message(actualMsg)
                .type(type)
                .targetRole("ROLE_STAFF")
                .targetUserId(null)
                .build();
        noti = notificationRepository.save(noti);

        NotificationDTO dto = toDTO(noti);
        try {
            messagingTemplate.convertAndSend("/topic/notifications/staff", dto);
            Map<String, Object> payload = new HashMap<>();
            payload.put("active", active);
            payload.put("title", actualTitle);
            payload.put("message", actualMsg);
            payload.put("timestamp", emergencyTime.toString());
            messagingTemplate.convertAndSend("/topic/emergency-broadcast", payload);
            log.info("Đã phát lệnh khẩn cấp qua WebSocket toàn hệ thống: {} (Active: {})", actualTitle, active);
        } catch (Exception e) {
            log.warn("Lỗi khi gửi WebSocket broadcast khẩn cấp: {}", e.getMessage());
        }
        return dto;
    }

    public Map<String, Object> getEmergencyStatus() {
        Map<String, Object> res = new HashMap<>();
        res.put("active", emergencyActive);
        res.put("title", emergencyTitle);
        res.put("message", emergencyMessage);
        res.put("timestamp", emergencyTime != null ? emergencyTime.toString() : null);
        return res;
    }

    /**
     * Gửi thông báo đến Quản trị viên (ROLE_ADMIN)
     */
    @Transactional
    public void notifyAdmins(String title, String message, String type, Incident incident) {
        Notification noti = Notification.builder()
                .title(title)
                .message(message)
                .type(type)
                .incidentId(incident != null ? incident.getId() : null)
                .ticketCode(incident != null ? incident.getTicketCode() : null)
                .targetRole("ROLE_ADMIN")
                .targetUserId(null)
                .build();
        noti = notificationRepository.save(noti);

        NotificationDTO dto = toDTO(noti);
        try {
            messagingTemplate.convertAndSend("/topic/notifications/admin", dto);
            log.info("Đã gửi WebSocket thông báo đến Quản trị viên: {}", title);
        } catch (Exception e) {
            log.warn("Lỗi khi gửi WebSocket đến Admin: {}", e.getMessage());
        }
    }

    /**
     * Gửi thông báo đến toàn bộ Kỹ thuật viên (ROLE_STAFF)
     */
    @Transactional
    public void notifyStaff(String title, String message, String type, Incident incident) {
        Notification noti = Notification.builder()
                .title(title)
                .message(message)
                .type(type)
                .incidentId(incident != null ? incident.getId() : null)
                .ticketCode(incident != null ? incident.getTicketCode() : null)
                .targetRole("ROLE_STAFF")
                .targetUserId(null)
                .build();
        noti = notificationRepository.save(noti);

        NotificationDTO dto = toDTO(noti);
        try {
            messagingTemplate.convertAndSend("/topic/notifications/staff", dto);
            log.info("Đã gửi WebSocket thông báo đến Kỹ thuật viên: {}", title);
        } catch (Exception e) {
            log.warn("Lỗi khi gửi WebSocket đến Staff: {}", e.getMessage());
        }
    }

    /**
     * Gửi thông báo trực tiếp đến người dùng cụ thể (Người dân hoặc Kỹ thuật viên cụ thể)
     */
    @Transactional
    public void notifyUser(Long userId, String title, String message, String type, Incident incident) {
        if (userId == null) return;
        Notification noti = Notification.builder()
                .title(title)
                .message(message)
                .type(type)
                .incidentId(incident != null ? incident.getId() : null)
                .ticketCode(incident != null ? incident.getTicketCode() : null)
                .targetRole(null)
                .targetUserId(userId)
                .build();
        noti = notificationRepository.save(noti);

        NotificationDTO dto = toDTO(noti);
        try {
            messagingTemplate.convertAndSend("/topic/notifications/user/" + userId, dto);
            log.info("Đã gửi WebSocket thông báo đến User #{}: {}", userId, title);
        } catch (Exception e) {
            log.warn("Lỗi khi gửi WebSocket đến User #{}: {}", userId, e.getMessage());
        }
    }

    /**
     * Lấy danh sách thông báo cho người dùng
     */
    @Transactional(readOnly = true)
    public Page<NotificationDTO> getNotifications(Long userId, String role, int page, int size) {
        int safeSize = Math.min(Math.max(size, 1), 100);
        Page<Notification> notiPage = notificationRepository.findForUser(userId, role, PageRequest.of(Math.max(page, 0), safeSize));
        List<Long> broadcastIds = notiPage.getContent().stream()
                .filter(n -> n.getTargetUserId() == null)
                .map(Notification::getId)
                .toList();
        Set<Long> readBroadcastIds = (!broadcastIds.isEmpty() && notificationReadRepository != null)
                ? new HashSet<>(notificationReadRepository.findReadNotificationIds(userId, broadcastIds))
                : Collections.emptySet();

        return notiPage.map(n -> {
            NotificationDTO dto = toDTO(n);
            if (n.getTargetUserId() == null) {
                dto.setRead(readBroadcastIds.contains(n.getId()));
            }
            return dto;
        });
    }

    /**
     * Đếm số thông báo chưa đọc
     */
    @Transactional(readOnly = true)
    public long getUnreadCount(Long userId, String role) {
        return notificationRepository.countUnreadForUser(userId, role);
    }

    /**
     * Đánh dấu 1 thông báo là đã đọc (có kiểm tra quyền sở hữu/vai trò chống IDOR;
     * thông báo broadcast lưu trạng thái đọc riêng theo từng user trong bảng notification_reads)
     */
    @Transactional
    public void markAsRead(Long notiId, Long userId, String role) {
        notificationRepository.findById(notiId).ifPresent(n -> {
            boolean isOwner = n.getTargetUserId() != null && n.getTargetUserId().equals(userId);
            boolean isRoleTarget = n.getTargetUserId() == null
                    && (role.equals(n.getTargetRole()) || "ALL".equals(n.getTargetRole()));
            if (!isOwner && !isRoleTarget) {
                throw new org.springframework.security.access.AccessDeniedException("Bạn không có quyền thao tác trên thông báo này");
            }
            if (n.getTargetUserId() != null) {
                n.setRead(true);
                notificationRepository.save(n);
            } else if (notificationReadRepository != null
                    && !notificationReadRepository.existsByNotificationIdAndUserId(n.getId(), userId)) {
                notificationReadRepository.save(NotificationRead.builder()
                        .notificationId(n.getId())
                        .userId(userId)
                        .build());
            }
        });
    }

    /**
     * Đánh dấu tất cả thông báo là đã đọc (chỉ cho user hiện tại, không ảnh hưởng người khác)
     */
    @Transactional
    public void markAllAsRead(Long userId, String role) {
        notificationRepository.markAllPersonalAsReadForUser(userId);
        if (notificationReadRepository != null) {
            List<Long> unreadBroadcastIds = notificationRepository.findUnreadBroadcastIdsForUser(userId, role);
            if (!unreadBroadcastIds.isEmpty()) {
                List<NotificationRead> reads = unreadBroadcastIds.stream()
                        .map(id -> NotificationRead.builder().notificationId(id).userId(userId).build())
                        .toList();
                notificationReadRepository.saveAll(reads);
            }
        }
    }

    private NotificationDTO toDTO(Notification n) {
        return NotificationDTO.builder()
                .id(n.getId())
                .title(n.getTitle())
                .message(n.getMessage())
                .type(n.getType())
                .incidentId(n.getIncidentId())
                .ticketCode(n.getTicketCode())
                .targetRole(n.getTargetRole())
                .targetUserId(n.getTargetUserId())
                .read(n.isRead())
                .createdAt(n.getCreatedAt())
                .build();
    }
}
