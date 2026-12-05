#include "Meter.h"
#include <assert.h>
#include <mach/mach_time.h>
#include <math.h>
#include <stdatomic.h>
#include <stdlib.h>
#include <string.h>

// Only bounded arithmetic and lock-free atomics run on the audio callback.
// This milestone deliberately exports measurements, never PCM or recordings.
struct IQMeter {
    atomic_bool enabled;
    atomic_uint_fast64_t callbacks;
    atomic_uint_fast64_t samples;
    atomic_uint_fast64_t last_callback_ticks;
    atomic_uint peak_bits;
    atomic_uint rms_bits;
};

static unsigned bits(float value) {
    unsigned result;
    memcpy(&result, &value, sizeof result);
    return result;
}
static float value(unsigned word) {
    float result;
    memcpy(&result, &word, sizeof result);
    return result;
}
IQMeter *iq_meter_create(void) {
    IQMeter *m = calloc(1, sizeof *m);
    if (!m) return NULL;
    atomic_init(&m->enabled, false);
    atomic_init(&m->callbacks, 0);
    atomic_init(&m->samples, 0);
    atomic_init(&m->last_callback_ticks, 0);
    atomic_init(&m->peak_bits, 0);
    atomic_init(&m->rms_bits, 0);
    if (!atomic_is_lock_free(&m->callbacks) || !atomic_is_lock_free(&m->peak_bits) ||
        !atomic_is_lock_free(&m->enabled)) { free(m); return NULL; }
    return m;
}
void iq_meter_enable(IQMeter *m) { atomic_store(&m->enabled, true); }
void iq_meter_disable(IQMeter *m) { atomic_store(&m->enabled, false); }
void iq_meter_destroy(IQMeter *m) { free(m); }
IQMeterSnapshot iq_meter_snapshot(const IQMeter *m) {
    return (IQMeterSnapshot){
        .callbacks = atomic_load(&m->callbacks),
        .samples = atomic_load(&m->samples),
        .peak = value(atomic_load(&m->peak_bits)),
        .rms = value(atomic_load(&m->rms_bits)),
        .last_callback_ticks = atomic_load(&m->last_callback_ticks),
        .enabled = atomic_load(&m->enabled)
    };
}
OSStatus iq_audio_callback(AudioObjectID device, const AudioTimeStamp *now,
    const AudioBufferList *input, const AudioTimeStamp *input_time,
    AudioBufferList *output, const AudioTimeStamp *output_time, void *context) {
    (void)device; (void)now; (void)input_time; (void)output; (void)output_time;
    IQMeter *m = context;
    if (!m || !input || !atomic_load(&m->enabled)) return noErr;
    double squares = 0;
    float peak = 0;
    uint64_t samples = 0;
    for (UInt32 b = 0; b < input->mNumberBuffers; b++) {
        const AudioBuffer *buffer = &input->mBuffers[b];
        if (!buffer->mData) continue;
        const float *data = buffer->mData;
        size_t count = buffer->mDataByteSize / sizeof(float);
        for (size_t i = 0; i < count; i++) {
            float x = data[i];
            if (!isfinite(x)) continue;
            float magnitude = fabsf(x);
            if (magnitude > peak) peak = magnitude;
            squares += (double)x * x;
            samples++;
        }
    }
    // A stop concurrent with arithmetic must suppress publication too.
    if (!atomic_load(&m->enabled)) return noErr;
    atomic_store(&m->peak_bits, bits(peak));
    atomic_store(&m->rms_bits, bits(samples ? (float)sqrt(squares / samples) : 0));
    atomic_fetch_add(&m->samples, samples);
    atomic_fetch_add(&m->callbacks, 1);
    atomic_store(&m->last_callback_ticks, mach_absolute_time());
    return noErr;
}
