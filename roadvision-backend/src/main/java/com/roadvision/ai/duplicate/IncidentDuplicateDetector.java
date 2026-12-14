package com.roadvision.ai.duplicate;

import com.roadvision.ai.config.AiPipelineProperties;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.awt.image.BufferedImage;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/**
 * Combines Haversine GPS distance + time window + perceptual hash similarity to detect duplicate incidents.
 */
@Service
@RequiredArgsConstructor
public class IncidentDuplicateDetector {

    public record ExistingIncidentCandidate(
            Long incidentId,
            double latitude,
            double longitude,
            Long imagePHash,
            LocalDateTime createdAt
    ) {}

    private final AiPipelineProperties props;

    public Optional<Long> findDuplicateIncidentId(
            double lat,
            double lng,
            BufferedImage newImage,
            List<ExistingIncidentCandidate> recentCandidates
    ) {
        if (newImage == null || recentCandidates == null || recentCandidates.isEmpty()) {
            return Optional.empty();
        }
        long newHash = PerceptualHashUtil.computeDHash64(newImage);
        LocalDateTime cutoff = LocalDateTime.now().minusHours(props.getDuplicateWindowHours());

        Long bestMatchId = null;
        int bestHamming = Integer.MAX_VALUE;

        for (ExistingIncidentCandidate c : recentCandidates) {
            if (c.createdAt() != null && c.createdAt().isBefore(cutoff)) continue;
            double distMeters = haversineMeters(lat, lng, c.latitude(), c.longitude());
            if (distMeters > props.getDuplicateRadiusMeters()) continue;

            if (c.imagePHash() != null) {
                int hamming = PerceptualHashUtil.hammingDistance(newHash, c.imagePHash());
                if (hamming <= props.getDuplicatePhashMaxDistance() && hamming < bestHamming) {
                    bestHamming = hamming;
                    bestMatchId = c.incidentId();
                }
            }
        }
        return Optional.ofNullable(bestMatchId);
    }

    public static double haversineMeters(double lat1, double lon1, double lat2, double lon2) {
        final double R = 6_371_000.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
}
