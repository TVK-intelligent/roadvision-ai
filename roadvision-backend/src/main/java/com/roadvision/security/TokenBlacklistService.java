package com.roadvision.security;

import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * In-memory JWT revocation blacklist for explicit logout and token rotation.
 */
@Component
public class TokenBlacklistService {

    private final Map<String, Long> revokedTokens = new ConcurrentHashMap<>();

    public void revoke(String token, long ttlMs) {
        if (token == null || token.isBlank()) return;
        long expiresAt = System.currentTimeMillis() + Math.max(60_000L, ttlMs);
        revokedTokens.put(token, expiresAt);
        if (revokedTokens.size() > 5000) {
            long now = System.currentTimeMillis();
            revokedTokens.entrySet().removeIf(e -> e.getValue() < now);
        }
    }

    public boolean isRevoked(String token) {
        if (token == null || token.isBlank()) return false;
        Long expiresAt = revokedTokens.get(token);
        if (expiresAt == null) return false;
        if (expiresAt < System.currentTimeMillis()) {
            revokedTokens.remove(token);
            return false;
        }
        return true;
    }
}
