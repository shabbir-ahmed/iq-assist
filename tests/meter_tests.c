#include "../native/Meter.h"
#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>
#include <stdatomic.h>
#include <sched.h>

typedef struct { IQMeter *meter; atomic_bool done; } ConcurrentTest;
static void *produce(void *context) {
    ConcurrentTest *test=context;
    float samples[]={0.25f,0.25f,0.25f,0.25f};
    AudioBufferList list={.mNumberBuffers=1,.mBuffers={{2,sizeof samples,samples}}};
    AudioTimeStamp time={0};
    for(int i=0;i<100000;i++) iq_audio_callback(0,&time,&list,&time,&list,&time,test->meter);
    atomic_store(&test->done,true); return NULL;
}
static void concurrent_ring_test(void) {
    ConcurrentTest test={.meter=iq_meter_create()}; atomic_init(&test.done,false);
    assert(test.meter && iq_meter_configure_stream(test.meter,8000)); iq_meter_enable(test.meter);
    pthread_t producer; assert(pthread_create(&producer,NULL,produce,&test)==0);
    float values[257]; uint64_t consumed=0;
    while(!atomic_load(&test.done) || consumed+iq_meter_dropped_frames(test.meter)<200000) {
        uint32_t n=iq_meter_read_mono(test.meter,values,257);
        for(uint32_t i=0;i<n;i++) assert(fabsf(values[i]-0.25f)<0.00001f);
        consumed+=n; if(n==0) sched_yield();
    }
    pthread_join(producer,NULL);
    assert(consumed+iq_meter_dropped_frames(test.meter)==200000);
    iq_meter_disable(test.meter); iq_meter_destroy(test.meter);
    puts("PASS: concurrent producer/consumer PCM integrity and complete drop accounting.");
}

static void ring_tests(void) {
    IQMeter *meter = iq_meter_create(); assert(meter);
    assert(iq_meter_configure_stream(meter, 8000));
    assert(!iq_meter_configure_stream(meter, 8000));
    float stereo[] = {0.2f, 0.6f, -0.4f, 0.2f};
    AudioBufferList list = {.mNumberBuffers=1, .mBuffers={{.mNumberChannels=2,.mDataByteSize=sizeof stereo,.mData=stereo}}};
    AudioTimeStamp time={0};
    iq_meter_enable(meter);
    iq_audio_callback(0,&time,&list,&time,&list,&time,meter);
    float mono[2]; assert(iq_meter_read_mono(meter,mono,2)==2);
    assert(fabsf(mono[0]-0.4f)<0.00001f && fabsf(mono[1]+0.1f)<0.00001f);
    float left[]={0.2f,-0.4f},right[]={0.6f,0.2f};
    struct { UInt32 count; AudioBuffer buffers[2]; } planar={2,{{1,sizeof left,left},{1,sizeof right,right}}};
    iq_audio_callback(0,&time,(AudioBufferList*)&planar,&time,&list,&time,meter);
    assert(iq_meter_read_mono(meter,mono,2)==2);
    assert(fabsf(mono[0]-0.4f)<0.00001f && fabsf(mono[1]+0.1f)<0.00001f);
    for(int i=0;i<10000;i++) iq_audio_callback(0,&time,&list,&time,&list,&time,meter);
    assert(iq_meter_dropped_frames(meter)==4000);
    iq_meter_disable(meter); assert(iq_meter_read_mono(meter,mono,2)==0);
    iq_meter_destroy(meter);
    puts("PASS: interleaved/planar downmix, bounded PCM ring, overflow accounting, disabled reads.");
}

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
    ring_tests();
    concurrent_ring_test();
}
