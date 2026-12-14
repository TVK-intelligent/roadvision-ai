package com.roadvision.ai.queue;

import com.roadvision.ai.postprocess.DetectionBox;
import com.roadvision.ai.preprocess.ImagePreprocessor.PreprocessedImage;

import java.util.List;
import java.util.concurrent.CompletableFuture;

/**
 * Queued inference unit carrying preprocessed image data and a completion future.
 */
public record InferenceTask(
        PreprocessedImage image,
        CompletableFuture<List<DetectionBox>> future
) {}
