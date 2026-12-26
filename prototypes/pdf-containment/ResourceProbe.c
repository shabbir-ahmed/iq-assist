// Qualification-only kernel behavior probe; not linked into app/native helpers.
#include <sys/resource.h>
#include <unistd.h>
#include <stdlib.h>
#include <stdio.h>
#include <string.h>
#include <stdint.h>
#include <errno.h>
int main(int argc, char **argv) {
    if (argc != 2) return 64;
    struct rlimit core = {0,0};
    if (setrlimit(RLIMIT_CORE, &core) != 0) return 65;
    if (strcmp(argv[1], "cpu") == 0) {
        struct rlimit cpu = {1,1}, readback;
        if (setrlimit(RLIMIT_CPU,&cpu) || getrlimit(RLIMIT_CPU,&readback) || readback.rlim_cur != 1 || readback.rlim_max != 1) return 66;
        puts("{\"cpuSoft\":1,\"cpuHard\":1}"); fflush(stdout);
        while (1) { (void)getpid(); }
    }
    if (strcmp(argv[1], "memory") == 0) {
        struct rlimit limit = {16*1024*1024,16*1024*1024}, readback;
        int applied = setrlimit(RLIMIT_AS,&limit), error = errno;
        if (getrlimit(RLIMIT_AS,&readback)) return 67;
        if (applied != 0) {
            printf("{\"requestedLimit\":16777216,\"setSucceeded\":false,\"errno\":%d,\"touchedBytes\":0}\n",error);
            return 0;
        }
        size_t count = 64*1024*1024;
        volatile unsigned char *bytes = malloc(count);
        if (bytes) { for (size_t i=0; i<count; i++) bytes[i]=(unsigned char)i; }
        printf("{\"setSucceeded\":true,\"requestedLimit\":%llu,\"readbackLimit\":%llu,\"touchedBytes\":%zu}\n",(unsigned long long)limit.rlim_max,(unsigned long long)readback.rlim_max,bytes?count:0);
        free((void *)bytes); return 0;
    }
    return 64;
}
