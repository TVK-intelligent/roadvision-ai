package com.roadvision.ai.postprocess;

import com.roadvision.ai.config.AiPipelineProperties;
import com.roadvision.ai.preprocess.ImagePreprocessor.PreprocessedImage;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class NmsPostProcessorSegTest {

    @Test
    void decodesBBoxOnlyWithoutPolygon() {
        AiPipelineProperties props = new AiPipelineProperties();
        props.setConfidenceThreshold(0.25f);
        props.setIouThreshold(0.45f);
        NmsPostProcessor nms = new NmsPostProcessor(props);

        float[][] raw = new float[8][1];
        raw[0][0] = 400f; // cx
        raw[1][0] = 400f; // cy
        raw[2][0] = 200f; // bw
        raw[3][0] = 100f; // bh
        raw[4][0] = 0.85f; // POTHOLE

        PreprocessedImage meta = new PreprocessedImage(new float[0], 800, 800, 800, 1.0f, 0, 0);
        List<DetectionBox> out = nms.process(raw, meta);

        assertEquals(1, out.size());
        assertEquals("POTHOLE", out.get(0).className());
        assertNull(out.get(0).polygon());
    }

    @Test
    void decodesYolo11SegMaskAndExtractsPolygon() {
        AiPipelineProperties props = new AiPipelineProperties();
        props.setConfidenceThreshold(0.25f);
        props.setIouThreshold(0.45f);
        NmsPostProcessor nms = new NmsPostProcessor(props);

        int numMaskCoeffs = 32;
        float[][] raw = new float[4 + 4 + numMaskCoeffs][1];
        raw[0][0] = 400f;
        raw[1][0] = 400f;
        raw[2][0] = 240f;
        raw[3][0] = 160f;
        raw[4][0] = 0.91f; // POTHOLE
        raw[8][0] = 2.0f;  // first mask coeff active

        float[][][] protos = new float[numMaskCoeffs][200][200];
        // Activate a tilted oval region in prototype channel 0 inside [70..130, 80..120]
        for (int py = 85; py <= 115; py++) {
            for (int px = 75; px <= 125; px++) {
                double dx = (px - 100.0) / 22.0;
                double dy = (py - 100.0) / 14.0;
                if (dx * dx + dy * dy <= 1.0) {
                    protos[0][py][px] = 1.5f;
                } else {
                    protos[0][py][px] = -1.5f;
                }
            }
        }

        PreprocessedImage meta = new PreprocessedImage(new float[0], 1600, 1200, 800, 0.5f, 0, 100);
        List<DetectionBox> out = nms.process(raw, protos, meta);

        assertEquals(1, out.size());
        DetectionBox box = out.get(0);
        assertEquals("POTHOLE", box.className());
        assertNotNull(box.polygon(), "Segmentation polygon should be extracted");
        assertTrue(box.polygon().size() >= 3, "Polygon must have at least 3 vertices");
        for (int[] pt : box.polygon()) {
            assertTrue(pt[0] >= box.x1() - 1 && pt[0] <= box.x2() + 1);
            assertTrue(pt[1] >= box.y1() - 1 && pt[1] <= box.y2() + 1);
        }
    }
}
