#include "Meter.h"
#include <assert.h>
#include <mach/mach_time.h>
#include <math.h>
#include <stdatomic.h>
#include <stdlib.h>
#include <string.h>

// Only bounded arithmetic and lock-free atomics run on the audio callback.
// A preallocated SPSC ring passes mono PCM to on-device recognition off callback.
struct IQMeter {
    atomic_bool enabled;
    atomic_uint_fast64_t callbacks;
    atomic_uint_fast64_t samples;
    atomic_uint_fast64_t last_callback_ticks;
    atomic_uint peak_bits;
    atomic_uint rms_bits;
    float *ring;
    uint32_t ring_capacity;
    atomic_uint_fast64_t write_index;
    atomic_uint_fast64_t read_index;
    atomic_uint_fast64_t dropped_frames;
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
    atomic_init(&m->write_index, 0);
    atomic_init(&m->read_index, 0);
    atomic_init(&m->dropped_frames, 0);
    if (!atomic_is_lock_free(&m->callbacks) || !atomic_is_lock_free(&m->peak_bits) ||
        !atomic_is_lock_free(&m->enabled)) { free(m); return NULL; }
    return m;
}
void iq_meter_enable(IQMeter *m) { atomic_store(&m->enabled, true); }
void iq_meter_disable(IQMeter *m) { atomic_store(&m->enabled, false); }
void iq_meter_destroy(IQMeter *m) {
    if (m->ring) { memset(m->ring, 0, m->ring_capacity * sizeof(float)); free(m->ring); }
    free(m);
}
bool iq_meter_configure_stream(IQMeter *m, uint32_t sample_rate) {
    if (atomic_load(&m->enabled) || m->ring || sample_rate < 8000 || sample_rate > 192000) return false;
    m->ring_capacity = sample_rate * 2; // Two seconds; the analyzer queue is bounded separately.
    m->ring = calloc(m->ring_capacity, sizeof(float));
    return m->ring != NULL;
}
uint32_t iq_meter_read_mono(IQMeter *m, float *destination, uint32_t capacity) {
    if (!m->ring || !atomic_load(&m->enabled)) return 0;
    uint64_t read = atomic_load_explicit(&m->read_index, memory_order_relaxed);
    uint64_t write = atomic_load_explicit(&m->write_index, memory_order_acquire);
    uint32_t count = (uint32_t)fmin((double)(write - read), capacity);
    for (uint32_t i = 0; i < count; i++) {
        destination[i] = m->ring[(read + i) % m->ring_capacity];
        m->ring[(read + i) % m->ring_capacity] = 0;
    }
    atomic_store_explicit(&m->read_index, read + count, memory_order_release);
    return count;
}
uint64_t iq_meter_dropped_frames(const IQMeter *m) { return atomic_load(&m->dropped_frames); }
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
    if (m->ring && input->mNumberBuffers > 0) {
        uint32_t frames = UINT32_MAX;
        for (UInt32 b = 0; b < input->mNumberBuffers; b++) {
            const AudioBuffer *buffer = &input->mBuffers[b];
            if (!buffer->mData || buffer->mNumberChannels == 0) { frames = 0; break; }
            uint32_t available = buffer->mDataByteSize / (sizeof(float) * buffer->mNumberChannels);
            if (available < frames) frames = available;
        }
        uint64_t write = atomic_load_explicit(&m->write_index, memory_order_relaxed);
        uint64_t read = atomic_load_explicit(&m->read_index, memory_order_acquire);
        uint32_t room = m->ring_capacity - (uint32_t)(write - read);
        uint32_t accepted = frames < room ? frames : room;
        for (uint32_t frame = 0; frame < accepted; frame++) {
            double total = 0; uint32_t channels = 0;
            for (UInt32 b = 0; b < input->mNumberBuffers; b++) {
                const AudioBuffer *buffer = &input->mBuffers[b];
                const float *data = buffer->mData;
                for (uint32_t channel = 0; channel < buffer->mNumberChannels; channel++) {
                    float x = data[frame * buffer->mNumberChannels + channel];
                    total += isfinite(x) ? x : 0;
                    channels++;
                }
            }
            m->ring[(write + frame) % m->ring_capacity] = channels ? (float)(total / channels) : 0;
        }
        atomic_store_explicit(&m->write_index, write + accepted, memory_order_release);
        atomic_fetch_add(&m->dropped_frames, frames - accepted);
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
