package com.roadvision.ai.verify;

import com.roadvision.ai.config.AiPipelineProperties;
import com.roadvision.ai.postprocess.DetectionBox;
import org.junit.jupiter.api.Test;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class DetectionVerifierRoadContextTest {

    private BufferedImage createSolidBackground(int w, int h, Color bg) {
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setColor(bg);
        g.fillRect(0, 0, w, h);
        g.dispose();
        return img;
    }

    @Test
    void acceptsObstacleOnGrayAsphaltWithoutSidewalkWarning() {
        AiPipelineProperties props = new AiPipelineProperties();
        DetectionVerifier verifier = new DetectionVerifier(props);
        BufferedImage asphalt = createSolidBackground(400, 400, new Color(95, 95, 95));

        DetectionBox box = new DetectionBox(3, "ROAD_OBSTACLE", 0.55f, 150f, 200f, 230f, 280f);
        VerificationResult res = verifier.verify(List.of(box), asphalt);

        assertEquals(1, res.acceptedBoxes().size());
        assertFalse(res.reviewReason().contains("cỏ/vỉa hè"));
    }

    @Test
    void suppressesLowConfObstacleOnGreenLawnAndFlagsBorderline() {
        AiPipelineProperties props = new AiPipelineProperties();
        DetectionVerifier verifier = new DetectionVerifier(props);
        BufferedImage lawn = createSolidBackground(400, 400, new Color(40, 160, 45));

        DetectionBox lowConf = new DetectionBox(3, "ROAD_OBSTACLE", 0.40f, 150f, 200f, 220f, 270f);
        VerificationResult lowRes = verifier.verify(List.of(lowConf), lawn);
        assertTrue(lowRes.acceptedBoxes().isEmpty(), "Low-conf obstacle on grass should be filtered");

        DetectionBox midConf = new DetectionBox(3, "ROAD_OBSTACLE", 0.55f, 150f, 200f, 220f, 270f);
        VerificationResult midRes = verifier.verify(List.of(midConf), lawn);
        assertEquals(1, midRes.acceptedBoxes().size());
        assertTrue(midRes.needsManualReview());
        assertTrue(midRes.reviewReason().contains("cỏ/vỉa hè"));
    }

    @Test
    void keepsLargeFallenTreeEvenWhenCoveringMostOfFrame() {
        AiPipelineProperties props = new AiPipelineProperties();
        DetectionVerifier verifier = new DetectionVerifier(props);
        BufferedImage lawn = createSolidBackground(400, 400, new Color(40, 160, 45));

        // areaRatio = (300*250)/(400*400) = 0.468 >= 0.20 -> must not be dropped by foot heuristic
        DetectionBox largeTree = new DetectionBox(3, "ROAD_OBSTACLE", 0.55f, 50f, 120f, 350f, 370f);
        VerificationResult res = verifier.verify(List.of(largeTree), lawn);

        assertEquals(1, res.acceptedBoxes().size());
    }
}
