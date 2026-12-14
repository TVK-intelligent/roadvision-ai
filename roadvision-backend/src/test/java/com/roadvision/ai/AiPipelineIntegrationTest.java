package com.roadvision.ai;

import com.roadvision.ai.config.AiPipelineProperties;
import com.roadvision.ai.config.OnnxModelManager;
import com.roadvision.ai.duplicate.IncidentDuplicateDetector;
import com.roadvision.ai.duplicate.PerceptualHashUtil;
import com.roadvision.ai.postprocess.DetectionBox;
import com.roadvision.ai.postprocess.NmsPostProcessor;
import com.roadvision.ai.preprocess.ImagePreprocessor;
import com.roadvision.ai.queue.InferenceOverloadException;
import com.roadvision.ai.queue.InferenceQueueService;
import com.roadvision.ai.verify.DetectionVerifier;
import com.roadvision.ai.verify.VerificationResult;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.DefaultResourceLoader;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.File;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;

import static org.junit.jupiter.api.Assertions.*;

class AiPipelineIntegrationTest {

    @Test
    void testEndToEndPipelineOnDownloadedObjectsAndGitData() throws Exception {
        AiPipelineProperties props = new AiPipelineProperties();
        props.setMaxBatchSize(4);
        props.setMaxWaitMs(40);
        props.setQueueCapacity(32);

        OnnxModelManager manager = new OnnxModelManager(props, new DefaultResourceLoader());
        manager.init();
        assertTrue(manager.isLoaded(), "ONNX model should load at startup");
        assertEquals(800, manager.getInputSize());

        ImagePreprocessor preprocessor = new ImagePreprocessor();
        NmsPostProcessor nms = new NmsPostProcessor(props);
        InferenceQueueService queueService = new InferenceQueueService(props, manager, preprocessor, nms);
        queueService.start();

        DetectionVerifier verifier = new DetectionVerifier(props);
        IncidentDuplicateDetector duplicateDetector = new IncidentDuplicateDetector(props);

        try {
            // 1. Collect decodable images from C:\Users\trank\Downloads\dôituong
            File doiTuongDir = new File("C:\\Users\\trank\\Downloads\\dôituong");
            List<File> decodedFiles = new ArrayList<>();
            List<BufferedImage> images = new ArrayList<>();
            int webpSkipped = 0;

            if (doiTuongDir.exists() && doiTuongDir.isDirectory()) {
                File[] files = doiTuongDir.listFiles();
                if (files != null) {
                    for (File f : files) {
                        if (!f.isFile()) continue;
                        BufferedImage img = ImageIO.read(f);
                        if (img != null) {
                            decodedFiles.add(f);
                            images.add(img);
                        } else {
                            webpSkipped++;
                        }
                    }
                }
            }
            // Also include 2 git-tracked Vietnam samples if needed
            File gitPothole = new File("workflow/ai_training/custom_vietnam_potholes/images/vn_manhole_02.jpg");
            if (gitPothole.exists()) {
                BufferedImage img = ImageIO.read(gitPothole);
                if (img != null) {
                    decodedFiles.add(gitPothole);
                    images.add(img);
                }
            }
            assertFalse(images.isEmpty(), "Should have at least 1 decodable test image");

            // 2. Submit all images concurrently to exercise Dynamic Batching
            long t0 = System.currentTimeMillis();
            List<CompletableFuture<List<DetectionBox>>> futures = new ArrayList<>();
            for (BufferedImage img : images) {
                futures.add(queueService.submitAsync(img));
            }
            CompletableFuture.allOf(futures.toArray(new CompletableFuture[0])).join();
            long elapsedMs = System.currentTimeMillis() - t0;

            System.out.printf("=== PIPELINE TEST RESULTS (%d decoded images, %d webp skipped by Java ImageIO, total=%dms) ===%n",
                    images.size(), webpSkipped, elapsedMs);
            for (int i = 0; i < images.size(); i++) {
                List<DetectionBox> boxes = futures.get(i).get();
                VerificationResult vr = verifier.verify(boxes, images.get(i));
                String top = vr.acceptedBoxes().isEmpty()
                        ? "NONE"
                        : String.format("%s(%.2f)", vr.acceptedBoxes().get(0).className(), vr.acceptedBoxes().get(0).confidence());
                System.out.printf("  [%s] boxes=%d, verified=%d, top=%s, manualReview=%s%n",
                        decodedFiles.get(i).getName(), boxes.size(), vr.acceptedBoxes().size(), top, vr.needsManualReview());
            }

            // 3. Test DetectionVerifier borderline suspect rule (0.35 <= conf < 0.65)
            BufferedImage sampleImg = images.get(0);
            List<DetectionBox> suspectBoxes = List.of(
                    new DetectionBox(0, "POTHOLE", 0.48f, 100f, 100f, 220f, 200f)
            );
            VerificationResult vrSuspect = verifier.verify(suspectBoxes, sampleImg);
            assertTrue(vrSuspect.needsManualReview(), "Borderline 0.48 confidence must trigger manual review");
            assertEquals(1, vrSuspect.acceptedBoxes().size());

            // 4. Test Duplicate Detection (GPS Haversine <= 35m + dHash <= 10)
            long hash0 = PerceptualHashUtil.computeDHash64(sampleImg);
            var existing = List.of(new IncidentDuplicateDetector.ExistingIncidentCandidate(
                    999L, 21.02850, 105.85420, hash0, LocalDateTime.now().minusHours(2)
            ));
            Optional<Long> dupHit = duplicateDetector.findDuplicateIncidentId(21.02860, 105.85425, sampleImg, existing);
            assertTrue(dupHit.isPresent(), "Same image within ~12m must be detected as duplicate");
            assertEquals(999L, dupHit.get());

            Optional<Long> dupMissFar = duplicateDetector.findDuplicateIncidentId(21.03500, 105.85420, sampleImg, existing);
            assertTrue(dupMissFar.isEmpty(), "Image > 500m away must NOT be flagged as duplicate");

            // 5. Test Backpressure on bounded queue (capacity=1, tiny enqueue timeout)
            AiPipelineProperties tightProps = new AiPipelineProperties();
            tightProps.setQueueCapacity(1);
            tightProps.setEnqueueTimeoutMs(1);
            tightProps.setMaxWaitMs(500);
            InferenceQueueService tightQueue = new InferenceQueueService(tightProps, manager, preprocessor, nms);
            tightQueue.start();
            try {
                // Fill queue without starting fast drain, or flood synchronously
                boolean sawOverload = false;
                try {
                    for (int k = 0; k < 20; k++) {
                        tightQueue.submitAsync(sampleImg);
                    }
                } catch (InferenceOverloadException ex) {
                    sawOverload = true;
                }
                assertTrue(sawOverload, "Bounded queue must trigger InferenceOverloadException under burst");
            } finally {
                tightQueue.stop();
            }
        } finally {
            queueService.stop();
            manager.shutdown();
        }
    }
}
