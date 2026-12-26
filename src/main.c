#include "caulicore.h"
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include <errno.h>
static int load(const char *name,size_t limit,fc_buf *b){
    FILE *f=fopen(name,"rb");
    if(!f){perror(name);return 0;}
    long n;
    if(fseek(f,0,SEEK_END)||(n=ftell(f))<0||(size_t)n>limit||fseek(f,0,SEEK_SET)){
        fprintf(stderr,"Unreadable file or input too large: %s\n",name);fclose(f);return 0;
    }
    b->size=(size_t)n;b->data=malloc(n?(size_t)n:1);
    int ok=b->data && fread(b->data,1,b->size,f)==b->size;
    fclose(f);
    if(!ok)fprintf(stderr,"Could not load %s\n",name);
    return ok;
}
static int save(const char *name,fc_buf b){
    FILE *f=fopen(name,"wbx");
    if(!f){perror(name);return 0;}
    int ok=fwrite(b.data,1,b.size,f)==b.size;
    if(fclose(f)||!ok){remove(name);fprintf(stderr,"Write failed\n");return 0;}
    return 1;
}
static int usage(void){
    fprintf(stderr,"CauliCore FC1\n"
        "  caulicore pack INPUT CODE [--base OLD] [--text] [--no-dict | --legacy | --quick]\n"
        "  caulicore repair INPUT CODE WIDTH [--text]\n"
        "  caulicore restore CODE OUTPUT [--base OLD] [--max BYTES]\n"
        "Outputs must be new paths. Width counts target bytes in one changed region.\n");
    return 2;
}
static int parse_size(const char *v,size_t *result){
    char *end;
    errno=0;
    unsigned long n=strtoul(v,&end,10);
    if(!*v || *end || errno || n>FC_MAX || *v<'0'||*v>'9')return 0;
    *result=(size_t)n;return 1;
}
int main(int argc,char **argv){
    if(argc<4)return usage();
    int pack=!strcmp(argv[1],"pack"),repair=!strcmp(argv[1],"repair"),restore=!strcmp(argv[1],"restore");
    const char *ref=NULL;
    int dict=1,legacy=0,quick=0,txt=0,status=1,e;
    size_t width=0,limit=FC_MAX;
    if(!pack && !repair && !restore)return usage();
    if(repair && (argc<5 || !parse_size(argv[4],&width)))return usage();
    for(int i=repair?5:4;i<argc;i++){
        if(!restore && !strcmp(argv[i],"--text"))txt=1;
        else if(pack && !strcmp(argv[i],"--no-dict"))dict=0;
        else if(pack && !strcmp(argv[i],"--quick"))quick=1;
        else if(pack && !strcmp(argv[i],"--legacy"))legacy=1;
        else if(!repair && !strcmp(argv[i],"--base") && i+1<argc)ref=argv[++i];
        else if(restore && !strcmp(argv[i],"--max") && i+1<argc){
            if(!parse_size(argv[++i],&limit))return usage();
        }else return usage();
    }
    if(quick && (legacy || !dict))return usage();
    fc_buf in={0},base={0},out={0},extra={0};
    if(!load(argv[2],restore?2*FC_MAX:FC_MAX,&in) || (ref && !load(ref,FC_MAX,&base)))goto done;
    if(restore){
        fc_buf code=in;
        if(in.size>=4 && !memcmp(in.data,"FC1.",4)){
            e=fc_parse(in.data,in.size,&extra);if(e)goto error;
            code=extra;
        }
        e=fc_restore(code.data,code.size,base.data,base.size,limit,&out);
        if(e)goto error;
        if(!save(argv[3],out))goto done;
        printf("Verified %zu bytes\n",out.size);
    }else{
        if(repair)e=fc_repair(in.data,in.size,width,&out);
        else if(quick)e=fc_quick(in.data,in.size,base.data,base.size,&out);
        else if(legacy)e=fc_pack(in.data,in.size,base.data,base.size,&out);
        else e=fc_adaptive(in.data,in.size,base.data,base.size,dict,&out);
        if(e)goto error;
        if(txt){e=fc_text(out.data,out.size,&extra);if(e)goto error;}
        if(!save(argv[3],txt?extra:out))goto done;
        const char *modes[]={"raw","recipe","delta","repair","deflate","D1","D1+deflate","predict+deflate"};
        printf("%s: %zu original bytes, %zu code bytes",modes[out.data[3]],in.size,out.size);
        if(txt)printf(", %zu characters",extra.size);
        puts("");
    }
    status=0;goto done;
error:
    fprintf(stderr,"CauliCore: %s\n",fc_error(e));
done:
    fc_free(&in);fc_free(&base);fc_free(&out);fc_free(&extra);return status;
}
