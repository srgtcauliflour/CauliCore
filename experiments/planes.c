/* Test-only DX2 transform peer and DX3/DX4/DX5 block reader. No preset support or FC1 mode allocation.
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

static void undo(uint8_t *x, const uint8_t *planes, size_t n, unsigned width, unsigned mode) {
    size_t k = 0;
    for (size_t col = 0; col < width; col++) {
        for (size_t i = col; i < n; i += width) x[i] = planes[k++];
    }
    /* Invert first differences once or twice in row order. */
    for (unsigned pass = 1; pass < mode; pass++)
        for (size_t i = width; i < n; i++) x[i] = (uint8_t)(x[i]+x[i-width]);
}

static size_t block_length(const uint8_t *p) {
    return 1u + p[0] + 256u*p[1];
}

/* DX3 through DX5 use one digest for the complete file. Stage all output until it passes. */
static int decode_blocks(const uint8_t *p, size_t size) {
    if (size < 40 || p[3] != 0) return 1;
    size_t n = 0;
    for (unsigned i = 0; i < 4; i++) n |= (size_t)p[4+i] << (8*i);
    if (!n || n > LIMIT) return 1;
    uint8_t *x = malloc(n), *scratch = malloc(65536), digest[32];
    size_t pos = 40, at = 0;
    int rc = 1;
    if (!x || !scratch) goto done;
    while (pos < size) {
        if (size-pos < 6) goto done;
        unsigned mode = p[pos], width = p[pos+1];
        size_t len = block_length(p+pos+2), bytes = block_length(p+pos+4);
        pos += 6;
        if (len > n-at || (len < 1024 && len != n-at) || bytes > size-pos) goto done;
        if (mode == 0 || mode >= 4) {
            if (width) goto done;
        } else if (!valid(mode,width,len)) goto done;
        if (mode > 6) goto done;
        if (mode == 5 || mode == 6) {
            if (p[2] == '3' || bytes < 3 || bytes >= len || len < 1024) goto done;
            size_t source = p[pos] + 256u*p[pos+1] + 65536u*p[pos+2];
            if (source > at || len > at-source) goto done;
            if (mode == 5) {
                if (bytes != 3) goto done;
                memcpy(x+at,x+source,len);
            } else {
                if (p[2] != '5' || bytes == 3) goto done;
                uLongf cap = (uLong)len;
                uLong used = (uLong)(bytes-3);
                if (uncompress2(scratch,&cap,p+pos+3,&used) != Z_OK ||
                    cap != len || used != bytes-3) goto done;
                for (size_t i = 0; i < len; i++)
                    x[at+i] = (uint8_t)(x[source+i]+scratch[i]);
            }
        } else if (mode == 0) {
            if (bytes != len) goto done;
            memcpy(x+at,p+pos,len);
        } else {
            uLongf cap = (uLong)len;
            uLong used = (uLong)bytes;
            uint8_t *dest = mode == 4 ? x+at : scratch;
            if (bytes >= len || uncompress2(dest,&cap,p+pos,&used) != Z_OK ||
                cap != len || used != bytes) goto done;
            if (mode != 4) undo(x+at,scratch,len,width,mode);
        }
        pos += bytes;
        at += len;
    }
    if (at != n) goto done;
    fc_sha256(x,n,digest);
    if (!memcmp(digest,p+8,32)) rc = fwrite(x,1,n,stdout) != n;
done:
    free(scratch);
    free(x);
    return rc;
}

static int decode(const uint8_t *p, size_t size) {
    if (size >= 3 && !memcmp(p,"DX",2) && p[2] >= '3' && p[2] <= '5')
        return decode_blocks(p,size);
    if (size <= HEADER || memcmp(p,"DX2",3)) return 1;
    size_t n = 0;
    for (unsigned i = 0; i < 4; i++) n |= (size_t)p[4+i] << (8*i);
    unsigned mode = p[3], width = p[40];
    if (!valid(mode,width,n)) return 1;
    uint8_t *planes = malloc(n), *x = malloc(n), digest[32];
    uLongf len = (uLong)n;
    uLong used = (uLong)(size-HEADER);
    int rc = 1;
    if (!planes || !x) goto done;
    if (uncompress2(planes,&len,p+HEADER,&used) != Z_OK || len != n || used != size-HEADER)
        goto done;
    undo(x,planes,n,width,mode);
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
