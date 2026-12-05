#include "../native/Meter.h"
#include <assert.h>
#include <math.h>
#include <stdio.h>

int main(void) {
    IQMeter *meter = iq_meter_create(); assert(meter);
    float samples[] = { 0.5f, -0.5f, 0.5f, -0.5f };
    AudioBufferList list = { .mNumberBuffers = 1,
        .mBuffers = {{ .mNumberChannels = 2, .mDataByteSize = sizeof samples, .mData = samples }} };
    AudioTimeStamp timestamp = {0};
    iq_audio_callback(0, &timestamp, &list, &timestamp, &list, &timestamp, meter);
    assert(iq_meter_snapshot(meter).callbacks == 0);
    iq_meter_enable(meter);
    iq_audio_callback(0, &timestamp, &list, &timestamp, &list, &timestamp, meter);
    IQMeterSnapshot snapshot = iq_meter_snapshot(meter);
    assert(snapshot.callbacks == 1 && snapshot.samples == 4);
    assert(fabsf(snapshot.peak - 0.5f) < 0.00001f);
    assert(fabsf(snapshot.rms - 0.5f) < 0.00001f);
    assert(snapshot.last_callback_ticks > 0);
    samples[0] = NAN; samples[1] = INFINITY;
    iq_audio_callback(0, &timestamp, &list, &timestamp, &list, &timestamp, meter);
    snapshot = iq_meter_snapshot(meter);
    assert(isfinite(snapshot.rms) && snapshot.samples == 6);
    iq_meter_disable(meter);
    for (int i = 0; i < 100; i++) iq_audio_callback(0, &timestamp, &list, &timestamp, &list, &timestamp, meter);
    assert(iq_meter_snapshot(meter).callbacks == 2);
    iq_meter_destroy(meter);
    puts("PASS: real-time meter arithmetic, finite values, and disabled-callback gate.");
}
