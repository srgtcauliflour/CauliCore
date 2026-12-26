/* Test-only DX2 transform peer. No preset support or FC1 mode allocation.
   stdin -> stdout. With two arguments, encode the requested mode and width.
   Without arguments, decode a single packet. */
#include "digest.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <zlib.h>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif
#define LIMIT (16u * 1024u * 1024u)
#define HEADER 41u

static int valid(unsigned mode, unsigned width, size_t n) {
    return mode >= 1 && mode <= 3 && width >= 1 && width <= 64 && width < n && n <= LIMIT;
}

static int encode(const uint8_t *x, size_t n, unsigned mode, unsigned width) {
    if (!valid(mode,width,n)) return 1;
    uLongf len = compressBound((uLong)n);
    uint8_t *planes = malloc(n), *p = malloc(HEADER + len);
    size_t k = 0;
    int rc = 1;
    if (!planes || !p) goto done;
    for (size_t col = 0; col < width; col++) {
        for (size_t i = col; i < n; i += width) {
            int value = x[i];
            if (mode >= 2 && i >= width) value -= x[i-width];
            if (mode == 3 && i >= width) value -= x[i-width];
            if (mode == 3 && i >= 2*width) value += x[i-2*width];
            planes[k++] = (uint8_t)value;
        }
    }
    memcpy(p,"DX2",3);
    p[3] = (uint8_t)mode;
    for (unsigned i = 0; i < 4; i++) p[4+i] = (uint8_t)(n >> (8*i));
    fc_sha256(x,n,p+8);
    p[40] = (uint8_t)width;
    if (compress2(p+HEADER,&len,planes,(uLong)n,6) == Z_OK)
        rc = fwrite(p,1,HEADER+len,stdout) != HEADER+len;
done:
    free(p);
    free(planes);
    return rc;
}

static int decode(const uint8_t *p, size_t size) {
    if (size <= HEADER || memcmp(p,"DX2",3)) return 1;
    size_t n = 0;
    for (unsigned i = 0; i < 4; i++) n |= (size_t)p[4+i] << (8*i);
    unsigned mode = p[3], width = p[40];
    if (!valid(mode,width,n)) return 1;
    uint8_t *planes = malloc(n), *x = malloc(n), digest[32];
    uLongf len = (uLong)n;
    uLong used = (uLong)(size-HEADER);
    size_t k = 0;
    int rc = 1;
    if (!planes || !x) goto done;
    if (uncompress2(planes,&len,p+HEADER,&used) != Z_OK || len != n || used != size-HEADER)
        goto done;
    for (size_t col = 0; col < width; col++) {
        for (size_t i = col; i < n; i += width) x[i] = planes[k++];
    }
    /* Invert first differences once or twice in row order. */
    for (unsigned pass = 1; pass < mode; pass++)
        for (size_t i = width; i < n; i++) x[i] = (uint8_t)(x[i]+x[i-width]);
    fc_sha256(x,n,digest);
    if (!memcmp(digest,p+8,32)) rc = fwrite(x,1,n,stdout) != n;
done:
    free(x);
    free(planes);
    return rc;
}

int main(int argc, char **argv) {
#ifdef _WIN32
    if (_setmode(_fileno(stdin),_O_BINARY)<0 || _setmode(_fileno(stdout),_O_BINARY)<0) return 1;
#endif
    if (argc != 1 && argc != 3) return 1;
    size_t cap = argc == 1 ? 2*LIMIT : LIMIT;
    uint8_t *buf = malloc(cap+1);
    if (!buf) return 1;
    size_t n = fread(buf,1,cap+1,stdin);
    int rc = 1;
    if (n <= cap && !ferror(stdin)) {
        if (argc == 1) rc = decode(buf,n);
        else rc = encode(buf,n,(unsigned)strtoul(argv[1],NULL,10),(unsigned)strtoul(argv[2],NULL,10));
    }
    free(buf);
    return rc || fflush(stdout) != 0;
}
