/* Optional Linux comparison with a separate TransferMate checkout.
   Uses temporary files. Only run with non-sensitive test fixtures. */
#include "caulicore.h"
#include "TMCodec.h"
#include <stdlib.h>
#include <string.h>
#include <time.h>
#define REQUIRE(x) do { if(!(x)){fprintf(stderr,"failed line %d: %s\n",__LINE__,#x);exit(1);} } while(0)

static FILE *stream(fc_buf b){
    FILE *f=tmpfile();
    REQUIRE(f && fwrite(b.data,1,b.size,f)==b.size);
    REQUIRE(!fseek(f,0,SEEK_SET));
    return f;
}
static void verify(fc_buf packet,fc_buf original){
    fc_buf out;
    REQUIRE(fc_restore(packet.data,packet.size,NULL,0,original.size,&out)==FC_OK);
    REQUIRE(out.size==original.size && !memcmp(out.data,original.data,out.size));
    fc_free(&out);
}
static long transfer(fc_buf input,const char *name,fc_buf *original){
    FILE *src=stream(input),*code=tmpfile(),*out=tmpfile();
    TMInfo info;
    REQUIRE(code && out && tm_encode(src,code,name,NULL,NULL)==TM_OK);
    long chars=ftell(code);
    REQUIRE(chars>0 && !fseek(code,0,SEEK_SET));
    REQUIRE(tm_decode(code,out,&info,input.size,NULL,NULL)==TM_OK);
    REQUIRE(!strcmp(info.name,name) && info.size==input.size);
    REQUIRE(ftell(out)==(long)input.size && !fseek(out,0,SEEK_SET));
    fc_buf received={malloc(input.size+1),input.size};
    REQUIRE(received.data && fread(received.data,1,input.size,out)==input.size);
    REQUIRE(!memcmp(input.data,received.data,input.size));
    if(original)verify(received,*original);
    fc_free(&received);
    fclose(src);fclose(code);fclose(out);
    return chars;
}
static void compare(const char *path){
    FILE *f=fopen(path,"rb");
    REQUIRE(f && !fseek(f,0,SEEK_END));
    long n=ftell(f);
    REQUIRE(n>=0 && (size_t)n<=FC_MAX && !fseek(f,0,SEEK_SET));
    fc_buf x={malloc((size_t)n+1),(size_t)n},full,quick,text;
    REQUIRE(x.data && fread(x.data,1,x.size,f)==x.size);
    fclose(f);
    double ms[2]={0,0};
    for(int i=0;i<10;i++){
        int fast=(i^(i>>1))&1;
        fc_buf *p=fast?&quick:&full;
        clock_t start=clock();
        int status=fast?fc_quick(x.data,x.size,NULL,0,p):fc_adaptive(x.data,x.size,NULL,0,1,p);
        ms[fast]+=1000.0*(clock()-start)/CLOCKS_PER_SEC/5;
        REQUIRE(status==FC_OK);
        verify(*p,x);
        if(i<8)fc_free(p);
    }
    REQUIRE(fc_text(full.data,full.size,&text)==FC_OK);
    FILE *code=stream(text);
    TMInfo info;
    REQUIRE(tm_inspect(code,&info)==TM_INVALID);
    fclose(code);
    const char *name=strrchr(path,'/');
    name=name?name+1:path;
    long direct=transfer(x,name,NULL);
    long wrapped=transfer(full,"payload.ccore",&x);
    printf("%s,%zu,%zu,%zu,%.3f,%.3f,%zu,%ld,%ld\n",name,x.size,full.size,quick.size,
        ms[0],ms[1],text.size,direct,wrapped);
    fc_free(&text);fc_free(&full);fc_free(&quick);fc_free(&x);
}
int main(int argc,char **argv){
    puts("name,input,full,quick,full_ms,quick_ms,fc_chars,tm_chars,wrapped_chars");
    for(int i=1;i<argc;i++)compare(argv[i]);
    return argc<2;
}
