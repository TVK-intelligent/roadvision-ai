package com.roadvision.ai.config;

import ai.onnxruntime.NodeInfo;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtSession;
import ai.onnxruntime.TensorInfo;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.Resource;
import org.springframework.core.io.ResourceLoader;
import org.springframework.stereotype.Component;

import java.io.InputStream;
import java.nio.FloatBuffer;
import java.util.Collections;

/**
 * Singleton ONNX Runtime session manager initialized once on application startup.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class OnnxModelManager {

    private final AiPipelineProperties props;
    private final ResourceLoader resourceLoader;

    @Getter private OrtEnvironment env;
    @Getter private OrtSession session;
    @Getter private String inputName;
    @Getter private int inputSize;
    @Getter private boolean supportsDynamicBatch = false;
    @Getter private boolean loaded = false;

    @PostConstruct
    public void init() {
        try {
            this.env = OrtEnvironment.getEnvironment();
            OrtSession.SessionOptions opts = new OrtSession.SessionOptions();
            opts.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT);
            opts.setIntraOpNumThreads(Math.max(1, props.getIntraOpThreads()));
            opts.setInterOpNumThreads(Math.max(1, props.getInterOpThreads()));
            opts.setMemoryPatternOptimization(true);
            opts.setCPUArenaAllocator(true);

            Resource resource = resourceLoader.getResource(props.getModelPath());
            if (!resource.exists()) {
                log.warn("ONNX model resource not found at {}", props.getModelPath());
                return;
            }
            byte[] modelBytes;
            try (InputStream is = resource.getInputStream()) {
                modelBytes = is.readAllBytes();
            }

            this.session = env.createSession(modelBytes, opts);
            this.inputName = session.getInputNames().iterator().next();
            NodeInfo nodeInfo = session.getInputInfo().get(inputName);
            if (nodeInfo != null && nodeInfo.getInfo() instanceof TensorInfo tInfo) {
                long[] shape = tInfo.getShape();
                this.inputSize = (shape != null && shape.length >= 4 && shape[2] > 0)
                        ? (int) shape[2]
                        : props.getInputSize();
                this.supportsDynamicBatch = (shape != null && shape.length >= 1 && shape[0] <= 0);
            } else {
                this.inputSize = props.getInputSize();
                this.supportsDynamicBatch = false;
            }

            // Warmup to pre-allocate arena buffers
            FloatBuffer dummy = FloatBuffer.allocate(3 * inputSize * inputSize);
            try (var t = ai.onnxruntime.OnnxTensor.createTensor(env, dummy, new long[]{1, 3, inputSize, inputSize});
                 var ignored = session.run(Collections.singletonMap(inputName, t))) {
                // Warmup completed
            }
            this.loaded = true;
            log.info("OnnxModelManager ready: input={}, size={}x{}, dynamicBatch={}, intraThreads={}, interThreads={}",
                    inputName, inputSize, inputSize, supportsDynamicBatch, props.getIntraOpThreads(), props.getInterOpThreads());
        } catch (Exception e) {
            log.error("Failed to initialize OnnxModelManager from {}: {}", props.getModelPath(), e.getMessage());
            this.loaded = false;
        }
    }

    @PreDestroy
    public void shutdown() {
        try {
            if (session != null) {
                session.close();
                session = null;
            }
            // Note: OrtEnvironment.getEnvironment() is a process-wide singleton; closing it prematurely can crash native threads.
        } catch (Exception e) {
            log.warn("Error closing ONNX Runtime session", e);
        }
    }
}
