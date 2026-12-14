package com.roadvision.controller;

import com.roadvision.dto.AiChatRequest;
import com.roadvision.dto.AiChatResponse;
import com.roadvision.security.PublicIpRateLimiter;
import com.roadvision.service.GeminiChatService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/ai/chat")
@RequiredArgsConstructor
@Tag(name = "AI Chat Assistant", description = "Trợ lý AI Gemini hỗ trợ người dân và cán bộ giao thông RoadVision")
public class AiChatController {

    private final GeminiChatService geminiChatService;
    private final PublicIpRateLimiter publicIpRateLimiter;

    @PostMapping
    @Operation(summary = "Gửi tin nhắn hỏi đáp với Trợ lý AI RoadVision (Hỗ trợ tra cứu sự cố RAG và tư vấn nghiệp vụ)")
    public ResponseEntity<AiChatResponse> chat(@RequestBody AiChatRequest request, HttpServletRequest httpRequest) {
        if (!publicIpRateLimiter.tryAcquire("ai-chat", httpRequest, 12, 60_000L)) {
            return ResponseEntity.status(429).body(AiChatResponse.builder()
                    .reply("Bạn đang gửi quá nhiều câu hỏi liên tiếp. Vui lòng thử lại sau 1 phút.")
                    .build());
        }
        return ResponseEntity.ok(geminiChatService.chat(request));
    }
}
