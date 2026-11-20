package com.roadvision.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AiChatResponse {
    private String reply;
    private LocalDateTime timestamp;
    private List<String> suggestions;
    private List<ReferencedIncident> referencedIncidents;
    private UiWidget widget;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ReferencedIncident {
        private Long id;
        private String trackingCode;
        private String title;
        private String status;
        private String address;
        private String category;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UiWidget {
        private String type; // KPI_STATS, SLA_ALERT, TASK_PRIORITY, REWORK_ALERT, CITIZEN_REPUTATION
        private String title;
        private List<WidgetStatItem> stats;
        private String actionUrl;
        private String actionLabel;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class WidgetStatItem {
        private String label;
        private String value;
        private String color; // blue, rose, amber, emerald, slate
        private String subtext;
    }
}
