package com.roadvision.ai.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

/**
 * Configuration properties for the 7-step ONNX Runtime inference pipeline.
 */
@Data
@Configuration
@ConfigurationProperties(prefix = "roadvision.ai.pipeline")
public class AiPipelineProperties {
    private String modelPath = "classpath:models/yolo11_multiclass_roadcare.onnx";
    private int inputSize = 800;
    private int intraOpThreads = 4;
    private int interOpThreads = 2;

    private int queueCapacity = 64;
    private long enqueueTimeoutMs = 150;
    private int maxBatchSize = 4;
    private long maxWaitMs = 25;
    private long inferenceTimeoutMs = 5000;

    private float confidenceThreshold = 0.18f;
    private float iouThreshold = 0.45f;
    private float suspectLowConf = 0.35f;
    private float suspectHighConf = 0.65f;

    private double duplicateRadiusMeters = 35.0;
    private long duplicateWindowHours = 72;
    private int duplicatePhashMaxDistance = 10;
}
