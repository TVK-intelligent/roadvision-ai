package com.roadvision.ai.verify;

import com.roadvision.ai.config.AiPipelineProperties;
import com.roadvision.ai.postprocess.DetectionBox;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.awt.image.BufferedImage;
import java.util.ArrayList;
import java.util.List;

/**
 * Secondary rule-based verification layer for suspicious or borderline detections.
 */
@Component
@RequiredArgsConstructor
public class DetectionVerifier {

    private final AiPipelineProperties props;

    public VerificationResult verify(List<DetectionBox> boxes, BufferedImage image) {
        if (boxes == null || boxes.isEmpty() || image == null) {
            return new VerificationResult(List.of(), true, "Không có đối tượng đạt ngưỡng tin cậy");
        }
        List<DetectionBox> accepted = new ArrayList<>();
        boolean needsReview = false;
        List<String> reasons = new ArrayList<>();

        int w = image.getWidth();
        int h = image.getHeight();

        for (DetectionBox box : boxes) {
            float areaRatio = box.areaRatio(w, h);
            float bw = box.x2() - box.x1();
            float bh = box.y2() - box.y1();
            float aspectRatio = Math.max(bw, bh) / Math.max(1f, Math.min(bw, bh));

            if (areaRatio < 0.0005f || (!"ROAD_FLOODING".equals(box.className()) && areaRatio > 0.88f)) {
                continue;
            }
            if ("POTHOLE".equals(box.className()) && aspectRatio > 6.0f && box.confidence() < props.getSuspectHighConf()) {
                continue;
            }
            // Vạch sơn kẻ đường trắng/vàng sáng đều ở độ tin cậy thấp (< 0.45) không thể là ổ gà tối/sâu
            if ("POTHOLE".equals(box.className()) && box.confidence() < 0.45f && isBrightUniformPaint(image, box)) {
                continue;
            }
            // Kiểm tra ngữ cảnh mặt đường cho ROAD_OBSTACLE cỡ nhỏ/độ tin cậy chưa cao (tránh báo nhầm cây đứng/đồ ven vỉa hè)
            if ("ROAD_OBSTACLE".equals(box.className())
                    && areaRatio < 0.20f
                    && box.confidence() < props.getSuspectHighConf()) {
                if (box.y2() < h * 0.25f) {
                    if (box.confidence() < 0.45f) {
                        continue;
                    }
                    needsReview = true;
                    reasons.add(String.format("ROAD_OBSTACLE nằm ở vùng trên khung hình (conf=%.2f)", box.confidence()));
                } else if (isFootOnGreenOrSidewalk(image, box)) {
                    if (box.confidence() < 0.45f) {
                        continue;
                    }
                    needsReview = true;
                    reasons.add(String.format("ROAD_OBSTACLE có dấu hiệu nằm trên cỏ/vỉa hè (conf=%.2f)", box.confidence()));
                }
            }
            if (box.confidence() < props.getSuspectHighConf()) {
                needsReview = true;
                String band = box.confidence() >= props.getSuspectLowConf() ? "nghi ngờ" : "độ tin cậy thấp";
                reasons.add(String.format("%s %s (conf=%.2f)", box.className(), band, box.confidence()));
            }
            accepted.add(box);
        }

        if (accepted.isEmpty()) {
            needsReview = true;
            reasons.add("Các khung hình bị loại bởi bộ lọc kích thước/tỷ lệ bất thường");
        }
        return new VerificationResult(accepted, needsReview, String.join("; ", reasons));
    }

    private boolean isBrightUniformPaint(BufferedImage image, DetectionBox box) {
        int x1 = Math.max(0, Math.round(box.x1()));
        int y1 = Math.max(0, Math.round(box.y1()));
        int x2 = Math.min(image.getWidth(), Math.round(box.x2()));
        int y2 = Math.min(image.getHeight(), Math.round(box.y2()));
        if (x2 <= x1 || y2 <= y1) return false;

        int stepX = Math.max(1, (x2 - x1) / 16);
        int stepY = Math.max(1, (y2 - y1) / 16);
        long sumLuma = 0;
        int darkCount = 0;
        int brightCount = 0;
        int samples = 0;
        for (int y = y1; y < y2; y += stepY) {
            for (int x = x1; x < x2; x += stepX) {
                int rgb = image.getRGB(x, y);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int b = rgb & 0xFF;
                double luma = 0.299 * r + 0.587 * g + 0.114 * b;
                sumLuma += (long) luma;
                if (luma < 65) darkCount++;
                if (luma > 170) brightCount++;
                samples++;
            }
        }
        if (samples == 0) return false;
        double avgLuma = (double) sumLuma / samples;
        double darkRatio = (double) darkCount / samples;
        double brightRatio = (double) brightCount / samples;
        return (avgLuma > 135.0 && darkRatio < 0.12) || (brightRatio >= 0.10 && darkRatio < 0.08);
    }

    /**
     * Checks a thin strip directly below the detection box foot to see if the object sits on
     * green grass/foliage or saturated colored sidewalk tiles rather than neutral gray asphalt.
     */
    private boolean isFootOnGreenOrSidewalk(BufferedImage image, DetectionBox box) {
        int imgW = image.getWidth();
        int imgH = image.getHeight();
        int x1 = Math.max(0, Math.round(box.x1()));
        int x2 = Math.min(imgW, Math.round(box.x2()));
        int yStart = Math.min(imgH - 1, Math.max(0, Math.round(box.y2())));
        int yEnd = Math.min(imgH, yStart + 14);
        if (x2 <= x1 || yEnd <= yStart + 2) return false;

        int stepX = Math.max(1, (x2 - x1) / 16);
        int stepY = Math.max(1, (yEnd - yStart) / 6);
        int nonRoadCount = 0;
        int asphaltCount = 0;
        int samples = 0;
        float[] hsv = new float[3];

        for (int y = yStart; y < yEnd; y += stepY) {
            for (int x = x1; x < x2; x += stepX) {
                int rgb = image.getRGB(x, y);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int b = rgb & 0xFF;
                java.awt.Color.RGBtoHSB(r, g, b, hsv);
                float hueDeg = hsv[0] * 360f;
                float sat = hsv[1];
                float val = hsv[2];

                boolean isGreenGrass = sat > 0.28f && val > 0.18f && hueDeg >= 65f && hueDeg <= 165f;
                boolean isColoredTile = sat > 0.42f && val > 0.25f && (hueDeg <= 45f || hueDeg >= 330f);
                boolean isNeutralAsphalt = sat < 0.20f && val >= 0.12f && val <= 0.72f;

                if (isGreenGrass || isColoredTile) {
                    nonRoadCount++;
                } else if (isNeutralAsphalt) {
                    asphaltCount++;
                }
                samples++;
            }
        }
        if (samples == 0) return false;
        double nonRoadRatio = (double) nonRoadCount / samples;
        double asphaltRatio = (double) asphaltCount / samples;
        return nonRoadRatio >= 0.50 && asphaltRatio < 0.30;
    }
}
