#include "caulicore.h"
#include "digest.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define CHECK(expr) do { if(!(expr)){fprintf(stderr,"failed at line %d: %s\n",__LINE__,#expr);exit(1);} } while(0)
static uint32_t state=19379;
static uint32_t rnd(void){state^=state<<13;state^=state>>17;state^=state<<5;return state;}
static void bytes(uint8_t *p,size_t n){while(n--)*p++=(uint8_t)rnd();}
static void check(fc_buf c,uint8_t *x,size_t n,uint8_t *y,size_t m){
    fc_buf z,t,r;
    CHECK(!fc_text(c.data,c.size,&t));
    CHECK(!fc_parse(t.data,t.size,&r));
    CHECK(r.size==c.size && !memcmp(r.data,c.data,c.size));
    CHECK(!fc_restore(r.data,r.size,y,m,n,&z));
    CHECK(z.size==n && !memcmp(z.data,x,n));
    fc_free(&z);fc_free(&t);fc_free(&r);
    if(n)CHECK(fc_restore(c.data,c.size,y,m,n-1,&z)==FC_LIMIT && !z.data);
}
int main(void){
    uint8_t x[4096],y[8192],hash[32];
    fc_buf c,z;
    fc_sha256((const uint8_t*)"abc",3,hash);
    CHECK(!memcmp(hash,"\xba\x78\x16\xbf\x8f\x01\xcf\xea\x41\x41\x40\xde\x5d\xae\x22\x23\xb0\x03\x61\xa3\x96\x17\x7a\x9c\xb4\x10\xff\x61\xf2\x00\x15\xad",32));
    for(size_t i=0;i<12000;i++){
        size_t n=i<256?i:rnd()%sizeof(x);
        size_t w=rnd()%(n+1),added=rnd()%(w+1),removed=rnd()%1024;
        size_t pos=rnd()%(n-added+1),m=n-added+removed;
        bytes(x,n);if(i%5==0)memset(x,255,n);
        memcpy(y,x,pos);bytes(y+pos,removed);memcpy(y+pos+removed,x+pos+added,n-pos-added);
        CHECK(!fc_repair(x,n,w,&c));check(c,x,n,y,m);fc_free(&c);
    }
    for(size_t i=0;i<600;i++){
        size_t n=i<128?i:rnd()%sizeof(x);
        bytes(x,n);
        if(i%3==0)for(size_t j=17;j<n;j++)x[j]=x[j%17];
        if(i%3==1)for(size_t j=0;j<n;j++)x[j]=(uint8_t)((j%4)?0:j/4);
        memcpy(y,x,n);if(n)y[n/2]^=1;
        CHECK(!fc_pack(x,n,NULL,0,&c));check(c,x,n,NULL,0);fc_free(&c);
        CHECK(!fc_pack(x,n,y,n,&c));check(c,x,n,y,n);
        if(c.data[3]==FC_DELTA){y[0]^=7;CHECK(fc_restore(c.data,c.size,y,n,n,&z)==FC_BASE);y[0]^=7;}
        c.data[8]^=1;CHECK(fc_restore(c.data,c.size,y,n,n,&z)!=0 && !z.data);
        fc_free(&c);
    }
    bytes(x,4096);memcpy(y,x,4096);y[0]^=4;y[4000]^=2;
    CHECK(!fc_repair(x,4096,64,&c));
    CHECK(fc_restore(c.data,c.size,y,4096,4096,&z)!=0 && !z.data);
    CHECK(fc_restore(c.data,c.size,NULL,0,4096,&z)==FC_BASE);
    fc_free(&c);
    CHECK(fc_repair(x,10,11,&c)==FC_LIMIT);
    for(int j=0;j<20000;j++){
        size_t n=rnd()%256;bytes(x,256);memcpy(x,"FC1",3);
        x[3]=(uint8_t)(rnd()%5);x[4]=rnd()%256;x[5]=x[6]=x[7]=0;
        if(n>=72 && x[3]==2)fc_sha256(y,256,x+40);
        int e=fc_restore(x,n,y,256,256,&z);
        if(!e)fc_free(&z);else CHECK(!z.data);
        memcpy(x,"FC1.",4);if(!fc_parse(x,n,&c))fc_free(&c);
    }
    puts("PASS: 12000 repair, 1200 pack, negative checks, 20000 malformed input trials");
    return 0;
}
