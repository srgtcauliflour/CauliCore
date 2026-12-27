#include "transfermate.h"
#include <errno.h>
#include <inttypes.h>
#include <stdlib.h>
#include <string.h>

static int save(FILE *verified, const char *path) {
    FILE *dest=fopen(path,"wbx");
    if (!dest) { perror(path); return 1; }
    unsigned char buf[65536];
    size_t n;
    int failed=0;
    while ((n=fread(buf,1,sizeof buf,verified))) {
        if (fwrite(buf,1,n,dest)!=n) { failed=1; break; }
    }
    if (ferror(verified)) failed=1;
    if (fclose(dest)) failed=1;
    if (failed) {
        fprintf(stderr,"Output failed. Check free space.\n");
        if (remove(path)) perror(path);
    }
    return failed;
}

int main(int argc, char **argv) {
    bool pack=argc>=4 && !strcmp(argv[1],"pack");
    bool large=pack && argc==5 && !strcmp(argv[4],"--tc2");
    bool restore=argc==6 && !strcmp(argv[1],"restore") && !strcmp(argv[4],"--max");
    if (!(pack && argc==4) && !large && !restore) {
        fprintf(stderr,"caulishare pack INPUT CODE [--tc2]\n"
                       "caulishare restore CODE OUTPUT --max BYTES\n");
        return 2;
    }
    uint64_t limit=0;
    if (restore) {
        char *end;
        errno=0;
        uintmax_t n=strtoumax(argv[5],&end,10);
        if (errno || *end || argv[5][0]<'0' || argv[5][0]>'9' || n>UINT64_MAX) {
            fprintf(stderr,"Invalid output limit\n");
            return 2;
        }
        limit=(uint64_t)n;
    }
    FILE *source=fopen(argv[2],"rb"), *result=NULL;
    if (!source) { perror(argv[2]); return 1; }
    TMStatus s;
    TMInfo info;
    if (restore) s=cc_tm_decode(source,&result,&info,limit,NULL,NULL);
    else {
        const char *name=strrchr(argv[2],'/');
        name=name?name+1:argv[2];
        s=large?cc_tm_encode_large(source,&result,name,NULL,NULL):
                cc_tm_encode(source,&result,name,false,NULL,NULL);
    }
    fclose(source);
    if (s!=TM_OK) {
        fprintf(stderr,"%s\n",s==TM_LIMIT?"Output exceeds limit":
            s==TM_IO?"Read or staging error. Check TMPDIR and free space.":
            s==TM_MEMORY?"Out of memory":"Invalid name, unsupported code or damaged data");
        return 1;
    }
    int failed=save(result,argv[3]);
    if (!failed && restore) printf("Verified %" PRIu64 " bytes\n",info.size);
    if (!failed && pack) {
        char prefix[4]={0};
        rewind(result);
        if (fread(prefix,1,3,result)==3) printf("Selected %s\n",prefix);
    }
    fclose(result);
    return failed;
}
