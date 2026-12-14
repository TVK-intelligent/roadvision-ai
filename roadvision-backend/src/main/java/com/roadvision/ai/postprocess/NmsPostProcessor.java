package com.roadvision.ai.postprocess;

import com.roadvision.ai.config.AiPipelineProperties;
import com.roadvision.ai.preprocess.ImagePreprocessor.PreprocessedImage;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Confidence pre-filtering and class-aware Non-Maximum Suppression (NMS).
 */
@Component
@RequiredArgsConstructor
public class NmsPostProcessor {

    public static final String[] CLASS_NAMES = {
            "POTHOLE", "ROAD_CRACK", "ROAD_FLOODING", "ROAD_OBSTACLE"
    };

    private final AiPipelineProperties props;

    public List<DetectionBox> process(float[][] rawOutput, PreprocessedImage meta) {
        return process(rawOutput, null, meta);
    }

    public List<DetectionBox> process(float[][] rawOutput, float[][][] maskProtos, PreprocessedImage meta) {
        if (rawOutput == null || rawOutput.length < 5 || rawOutput[0].length == 0) {
            return List.of();
        }
        int numChannels = rawOutput.length;
        int numBoxes = rawOutput[0].length;
        boolean hasSeg = maskProtos != null && maskProtos.length > 0 && numChannels > 4 + maskProtos.length;
        int numMaskCoeffs = hasSeg ? maskProtos.length : 0;
        int numClasses = Math.min(CLASS_NAMES.length, numChannels - 4 - numMaskCoeffs);
        if (numClasses <= 0) {
            return List.of();
        }
        float minConf = props.getConfidenceThreshold();

        record Candidate(DetectionBox box, int anchorIdx) {}
        Map<Integer, List<Candidate>> perClass = new HashMap<>();
        for (int b = 0; b < numBoxes; b++) {
            int bestCls = -1;
            float bestConf = minConf;
            for (int c = 0; c < numClasses; c++) {
                float score = rawOutput[4 + c][b];
                if (score >= bestConf) {
                    bestConf = score;
                    bestCls = c;
                }
            }
            if (bestCls < 0) continue;

            float cx = rawOutput[0][b];
            float cy = rawOutput[1][b];
            float bw = rawOutput[2][b];
            float bh = rawOutput[3][b];

            float x1 = clamp(((cx - bw / 2f) - meta.padX()) / meta.scale(), 0f, meta.origW());
            float y1 = clamp(((cy - bh / 2f) - meta.padY()) / meta.scale(), 0f, meta.origH());
            float x2 = clamp(((cx + bw / 2f) - meta.padX()) / meta.scale(), 0f, meta.origW());
            float y2 = clamp(((cy + bh / 2f) - meta.padY()) / meta.scale(), 0f, meta.origH());
            if (x2 - x1 < 2f || y2 - y1 < 2f) continue;

            perClass.computeIfAbsent(bestCls, k -> new ArrayList<>())
                    .add(new Candidate(new DetectionBox(bestCls, CLASS_NAMES[bestCls], bestConf, x1, y1, x2, y2), b));
        }

        List<DetectionBox> finalBoxes = new ArrayList<>();
        for (List<Candidate> clsCandidates : perClass.values()) {
            clsCandidates.sort((a, b) -> Float.compare(b.box().confidence(), a.box().confidence()));
            boolean[] suppressed = new boolean[clsCandidates.size()];
            for (int i = 0; i < clsCandidates.size(); i++) {
                if (suppressed[i]) continue;
                Candidate keep = clsCandidates.get(i);
                DetectionBox keepBox = keep.box();
                if (hasSeg) {
                    float[] coeffs = new float[numMaskCoeffs];
                    int maskOffset = 4 + numClasses;
                    for (int m = 0; m < numMaskCoeffs; m++) {
                        coeffs[m] = rawOutput[maskOffset + m][keep.anchorIdx()];
                    }
                    List<int[]> polygon = extractMaskPolygon(coeffs, maskProtos, keepBox, meta);
                    if (polygon != null && polygon.size() >= 3) {
                        keepBox = new DetectionBox(
                                keepBox.classId(), keepBox.className(), keepBox.confidence(),
                                keepBox.x1(), keepBox.y1(), keepBox.x2(), keepBox.y2(), polygon
                        );
                    }
                }
                finalBoxes.add(keepBox);
                for (int j = i + 1; j < clsCandidates.size(); j++) {
                    if (!suppressed[j] && iou(keep.box(), clsCandidates.get(j).box()) > props.getIouThreshold()) {
                        suppressed[j] = true;
                    }
                }
            }
        }
        finalBoxes.sort((a, b) -> Float.compare(b.confidence(), a.confidence()));
        return finalBoxes;
    }

    /**
     * Decodes a YOLO11-seg instance mask inside the post-NMS bounding box and extracts an ordered boundary polygon.
     */
    private List<int[]> extractMaskPolygon(
            float[] coeffs,
            float[][][] protos,
            DetectionBox box,
            PreprocessedImage meta
    ) {
        int numCoeffs = coeffs.length;
        int mh = protos[0].length;
        int mw = protos[0][0].length;
        int targetSize = Math.max(1, meta.targetSize());
        float sx = (float) mw / targetSize;
        float sy = (float) mh / targetSize;

        int px1 = Math.max(0, Math.min(mw - 1, (int) Math.floor((box.x1() * meta.scale() + meta.padX()) * sx)));
        int py1 = Math.max(0, Math.min(mh - 1, (int) Math.floor((box.y1() * meta.scale() + meta.padY()) * sy)));
        int px2 = Math.max(px1 + 1, Math.min(mw, (int) Math.ceil((box.x2() * meta.scale() + meta.padX()) * sx)));
        int py2 = Math.max(py1 + 1, Math.min(mh, (int) Math.ceil((box.y2() * meta.scale() + meta.padY()) * sy)));

        int rw = px2 - px1;
        int rh = py2 - py1;
        if (rw < 2 || rh < 2) return null;

        boolean[][] mask = new boolean[rh][rw];
        int startR = -1, startC = -1;
        for (int r = 0; r < rh; r++) {
            int py = py1 + r;
            for (int c = 0; c < rw; c++) {
                int px = px1 + c;
                float logit = 0f;
                for (int m = 0; m < numCoeffs; m++) {
                    logit += coeffs[m] * protos[m][py][px];
                }
                if (logit > 0f) { // sigmoid(logit) > 0.5
                    mask[r][c] = true;
                    if (startR < 0) {
                        startR = r;
                        startC = c;
                    }
                }
            }
        }
        if (startR < 0) return null;

        // Moore-Neighbor contour tracing on the binary sub-mask
        int[] dr = {-1, -1, 0, 1, 1, 1, 0, -1};
        int[] dc = {0, 1, 1, 1, 0, -1, -1, -1};
        List<int[]> contour = new ArrayList<>();
        int curR = startR, curC = startC;
        int enterDir = 7; // came from top-left
        int maxSteps = rw * rh * 4;
        for (int step = 0; step < maxSteps; step++) {
            contour.add(new int[]{curC, curR});
            int searchDir = (enterDir + 1) & 7;
            boolean found = false;
            for (int k = 0; k < 8; k++) {
                int dir = (searchDir + k) & 7;
                int nr = curR + dr[dir];
                int nc = curC + dc[dir];
                if (nr >= 0 && nr < rh && nc >= 0 && nc < rw && mask[nr][nc]) {
                    curR = nr;
                    curC = nc;
                    enterDir = (dir + 4) & 7;
                    found = true;
                    break;
                }
            }
            if (!found || (curR == startR && curC == startC && contour.size() > 2)) {
                break;
            }
        }
        if (contour.size() < 3) return null;

        // Subsample / simplify to <= 28 points and map back to original image coordinates
        int stride = Math.max(1, contour.size() / 28);
        List<int[]> poly = new ArrayList<>(Math.min(28, contour.size()));
        for (int i = 0; i < contour.size(); i += stride) {
            int[] pt = contour.get(i);
            float protoX = px1 + pt[0] + 0.5f;
            float protoY = py1 + pt[1] + 0.5f;
            int origX = Math.round(clamp((protoX / sx - meta.padX()) / meta.scale(), box.x1(), box.x2()));
            int origY = Math.round(clamp((protoY / sy - meta.padY()) / meta.scale(), box.y1(), box.y2()));
            poly.add(new int[]{origX, origY});
        }
        return poly.size() >= 3 ? poly : null;
    }

    public static float iou(DetectionBox a, DetectionBox b) {
        float ix1 = Math.max(a.x1(), b.x1());
        float iy1 = Math.max(a.y1(), b.y1());
        float ix2 = Math.min(a.x2(), b.x2());
        float iy2 = Math.min(a.y2(), b.y2());
        float inter = Math.max(0f, ix2 - ix1) * Math.max(0f, iy2 - iy1);
        float union = (a.x2() - a.x1()) * (a.y2() - a.y1()) + (b.x2() - b.x1()) * (b.y2() - b.y1()) - inter;
        return union <= 0f ? 0f : inter / union;
    }

    private static float clamp(float v, float min, float max) {
        return Math.max(min, Math.min(max, v));
    }
}
