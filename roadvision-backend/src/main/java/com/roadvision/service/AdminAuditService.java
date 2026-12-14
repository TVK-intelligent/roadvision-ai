package com.roadvision.service;

import com.roadvision.entity.AdminAuditLog;
import com.roadvision.repository.AdminAuditLogRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

@Slf4j
@Service
@RequiredArgsConstructor
public class AdminAuditService {

    private final AdminAuditLogRepository adminAuditLogRepository;

    public void record(String action, String targetType, String targetId, String details) {
        String actor = "SYSTEM";
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getName() != null && !auth.getName().isBlank()) {
            actor = auth.getName();
        }
        try {
            adminAuditLogRepository.save(AdminAuditLog.builder()
                    .actorEmail(actor)
                    .action(action)
                    .targetType(targetType)
                    .targetId(targetId)
                    .details(details)
                    .build());
        } catch (Exception e) {
            log.warn("Could not persist AdminAuditLog [{}]: {}", action, e.getMessage());
        }
        log.info("[ADMIN_AUDIT] actor={}, action={}, target={}:{}, details={}",
                actor, action, targetType, targetId, details);
    }
}
