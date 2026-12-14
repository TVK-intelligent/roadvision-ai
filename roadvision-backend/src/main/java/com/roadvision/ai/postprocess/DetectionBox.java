package com.roadvision.ai.postprocess;

import java.util.List;

/**
 * Post-NMS detection bounding box (and optional segmentation polygon) in original image coordinates.
 */
public record DetectionBox(
        int classId,
        String className,
        float confidence,
        float x1,
        float y1,
        float x2,
        float y2,
        List<int[]> polygon
) {
    public DetectionBox(
            int classId,
            String className,
            float confidence,
            float x1,
            float y1,
            float x2,
            float y2
    ) {
        this(classId, className, confidence, x1, y1, x2, y2, null);
    }

    public float areaRatio(int imgW, int imgH) {
        return Math.max(0f, (x2 - x1) * (y2 - y1)) / Math.max(1f, (float) imgW * imgH);
    }
}
