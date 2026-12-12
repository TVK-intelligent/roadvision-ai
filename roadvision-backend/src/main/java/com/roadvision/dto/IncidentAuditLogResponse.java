package com.roadvision.dto;

import com.roadvision.enums.IncidentStatus;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class IncidentAuditLogResponse {
    private Long id;
    private Long incidentId;
    private String action;
    private IncidentStatus fromStatus;
    private IncidentStatus toStatus;
    private Long actorId;
    private String actorName;
    private String actorRole;
    private String notes;
    private LocalDateTime createdAt;
}
