package com.roadvision.ai.queue;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtSession;
import com.roadvision.ai.config.AiPipelineProperties;
import com.roadvision.ai.config.OnnxModelManager;
import com.roadvision.ai.postprocess.DetectionBox;
import com.roadvision.ai.postprocess.NmsPostProcessor;
import com.roadvision.ai.preprocess.ImagePreprocessor;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.awt.image.BufferedImage;
import java.nio.FloatBuffer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.*;

/**
 * Bounded inference queue with dynamic batching and backpressure protection.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class InferenceQueueService {

    private final AiPipelineProperties props;
    private final OnnxModelManager modelManager;
    private final ImagePreprocessor preprocessor;
    private final NmsPostProcessor nmsPostProcessor;

    private BlockingQueue<InferenceTask> queue;
    private ExecutorService batchDispatcher;
    private volatile boolean running = true;

    @PostConstruct
    public void start() {
        this.queue = new ArrayBlockingQueue<>(Math.max(1, props.getQueueCapacity()));
        this.batchDispatcher = Executors.newSingleThreadExecutor(r -> {
            Thread t = new Thread(r, "onnx-dynamic-batcher");
            t.setDaemon(true);
            return t;
        });
        batchDispatcher.submit(this::dispatchLoop);
    }

    public CompletableFuture<List<DetectionBox>> submitAsync(BufferedImage image) {
        if (!modelManager.isLoaded() || modelManager.getSession() == null) {
            throw new IllegalStateException("ONNX Runtime model is not loaded");
        }
        ImagePreprocessor.PreprocessedImage pre = preprocessor.preprocess(image, modelManager.getInputSize());
        CompletableFuture<List<DetectionBox>> future = new CompletableFuture<>();
        InferenceTask task = new InferenceTask(pre, future);
        try {
            boolean accepted = queue.offer(task, props.getEnqueueTimeoutMs(), TimeUnit.MILLISECONDS);
            if (!accepted) {
                throw new InferenceOverloadException("AI inference queue saturated (capacity=" + props.getQueueCapacity() + ")");
            }
            return future;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while queuing inference task", e);
        }
    }

    public List<DetectionBox> submitAndWait(BufferedImage image) {
        CompletableFuture<List<DetectionBox>> future = submitAsync(image);
        try {
            return future.get(props.getInferenceTimeoutMs(), TimeUnit.MILLISECONDS);
        } catch (TimeoutException e) {
            future.cancel(true);
            throw new InferenceOverloadException("AI inference timed out after " + props.getInferenceTimeoutMs() + "ms");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while waiting for AI inference", e);
        } catch (ExecutionException e) {
            throw new IllegalStateException("AI inference failed", e.getCause());
        }
    }

    public int getQueueSize() {
        return queue == null ? 0 : queue.size();
    }

    private void dispatchLoop() {
        List<InferenceTask> batch = new ArrayList<>(Math.max(1, props.getMaxBatchSize()));
        while (running) {
            try {
                batch.clear();
                InferenceTask first = queue.poll(200, TimeUnit.MILLISECONDS);
                if (first == null) continue;
                batch.add(first);

                long deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(props.getMaxWaitMs());
                while (batch.size() < props.getMaxBatchSize()) {
                    long remainingNs = deadline - System.nanoTime();
                    if (remainingNs <= 0) break;
                    InferenceTask next = queue.poll(remainingNs, TimeUnit.NANOSECONDS);
                    if (next == null) break;
                    batch.add(next);
                }
                executeBatch(batch);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            } catch (Exception e) {
                log.error("Unexpected error in dynamic batch dispatcher", e);
            }
        }
    }

    private void executeBatch(List<InferenceTask> batch) {
        int n = batch.size();
        int s = modelManager.getInputSize();
        if (!modelManager.isSupportsDynamicBatch() && n > 1) {
            // Static batch=1 ONNX fallback: process drained batch items sequentially on the shared session
            long[] singleShape = new long[]{1, 3, s, s};
            FloatBuffer singleBuf = FloatBuffer.allocate(3 * s * s);
            for (InferenceTask task : batch) {
                singleBuf.clear();
                singleBuf.put(task.image().chwData());
                singleBuf.rewind();
                try (OnnxTensor inputTensor = OnnxTensor.createTensor(modelManager.getEnv(), singleBuf, singleShape);
                     OrtSession.Result result = modelManager.getSession().run(
                             Collections.singletonMap(modelManager.getInputName(), inputTensor))) {
                    float[][][] output = (float[][][]) result.get(0).getValue();
                    float[][][][] protoBatch = (result.size() > 1 && result.get(1).getValue() instanceof float[][][][] p) ? p : null;
                    task.future().complete(nmsPostProcessor.process(output[0], protoBatch != null ? protoBatch[0] : null, task.image()));
                } catch (Exception e) {
                    task.future().completeExceptionally(e);
                }
            }
            return;
        }

        int singleLen = 3 * s * s;
        FloatBuffer batchBuf = FloatBuffer.allocate(n * singleLen);
        for (InferenceTask task : batch) {
            batchBuf.put(task.image().chwData());
        }
        batchBuf.rewind();

        long[] shape = new long[]{n, 3, s, s};
        try (OnnxTensor inputTensor = OnnxTensor.createTensor(modelManager.getEnv(), batchBuf, shape);
             OrtSession.Result result = modelManager.getSession().run(
                     Collections.singletonMap(modelManager.getInputName(), inputTensor))) {

            float[][][] output = (float[][][]) result.get(0).getValue();
            float[][][][] protoBatch = (result.size() > 1 && result.get(1).getValue() instanceof float[][][][] p) ? p : null;
            for (int i = 0; i < n; i++) {
                InferenceTask task = batch.get(i);
                try {
                    List<DetectionBox> boxes = nmsPostProcessor.process(
                            output[i],
                            protoBatch != null && i < protoBatch.length ? protoBatch[i] : null,
                            task.image()
                    );
                    task.future().complete(boxes);
                } catch (Exception ex) {
                    task.future().completeExceptionally(ex);
                }
            }
        } catch (Exception e) {
            for (InferenceTask task : batch) {
                task.future().completeExceptionally(e);
            }
        }
    }

    @PreDestroy
    public void stop() {
        running = false;
        if (batchDispatcher != null) {
            batchDispatcher.shutdownNow();
            try {
                batchDispatcher.awaitTermination(2, TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
    }
}
