#ifndef IQ_METER_H
#define IQ_METER_H
#include <CoreAudio/CoreAudio.h>
#include <stdbool.h>
#include <stdint.h>

typedef struct IQMeter IQMeter;
typedef struct {
    uint64_t callbacks;
    uint64_t samples;
    float peak;
    float rms;
    uint64_t last_callback_ticks;
    bool enabled;
} IQMeterSnapshot;

IQMeter * _Nullable iq_meter_create(void);
void iq_meter_enable(IQMeter * _Nonnull meter);
void iq_meter_disable(IQMeter * _Nonnull meter);
void iq_meter_destroy(IQMeter * _Nonnull meter);
IQMeterSnapshot iq_meter_snapshot(const IQMeter * _Nonnull meter);
OSStatus iq_audio_callback(AudioObjectID device, const AudioTimeStamp * _Nonnull now,
    const AudioBufferList * _Nonnull input, const AudioTimeStamp * _Nonnull input_time,
    AudioBufferList * _Nonnull output, const AudioTimeStamp * _Nonnull output_time, void * _Nullable context);
#endif
