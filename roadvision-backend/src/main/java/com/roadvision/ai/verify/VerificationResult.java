package com.roadvision.ai.verify;

import com.roadvision.ai.postprocess.DetectionBox;

import java.util.List;

/**
 * Output of rule-based verification on YOLO detections.
 */
public record VerificationResult(
        List<DetectionBox> acceptedBoxes,
        boolean needsManualReview,
        String reviewReason
) {}
