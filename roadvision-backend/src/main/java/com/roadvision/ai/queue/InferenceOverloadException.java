package com.roadvision.ai.queue;

/**
 * Thrown when the bounded inference queue is saturated or inference times out.
 */
public class InferenceOverloadException extends RuntimeException {
    public InferenceOverloadException(String message) {
        super(message);
    }
}
