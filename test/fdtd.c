/* Equazione delle onde in 3D risolta su griglia (differenze finite). Nessuna formula di ritardo o fase:
   si accendono due sorgenti e si guarda cosa arriva davanti e dietro. Campo libero: ci si ferma prima delle riflessioni. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#define NX 200
#define NY 128
#define NZ 128
#define AT(i,j,k) (((i)*NY+(j))*NZ+(k))
static double pulse(double t){ double s=.0022,u=(t-.011)/s; return (1-u*u)*exp(-u*u/2); }
static int ST; static double dt,dx=.125,c=343;
static void run(int n,const int*si,const double*tau,const double*pol,int rf,int rb,double*of,double*ob){
  size_t M=(size_t)NX*NY*NZ; float*a=calloc(M,4),*b=calloc(M,4); float l=(float)(c*c*dt*dt/dx/dx);
  for(int s=0;s<ST;s++){
    for(int i=1;i<NX-1;i++)for(int j=1;j<NY-1;j++){ float*A=a+AT(i,j,0),*B=b+AT(i,j,0);
      for(int k=1;k<NZ-1;k++) A[k]=2*B[k]-A[k]+l*(B[k+1]+B[k-1]+B[k+NZ]+B[k-NZ]+B[k+NY*NZ]+B[k-NY*NZ]-6*B[k]); }
    for(int q=0;q<n;q++) a[AT(si[q],NY/2,NZ/2)]+=(float)(pol[q]*pulse(s*dt-tau[q]));
    float*t=a;a=b;b=t; of[s]=b[AT(rf,NY/2,NZ/2)]; ob[s]=b[AT(rb,NY/2,NZ/2)];
  } free(a);free(b); }
static double mag(const double*p,double f){ double r=0,m=0; for(int s=0;s<ST;s++){ r+=p[s]*cos(2*M_PI*f*s*dt); m-=p[s]*sin(2*M_PI*f*s*dt);} return hypot(r,m); }
int main(void){
  dt=.55*dx/c; ST=(int)(.0475/dt); int F=100+6,B=F-12,rf=F+32,rb=B-32; double g=1.5,T=g/c; int bad=0,n=0;
  double*u=calloc(ST,8),*v=calloc(ST,8),*x=calloc(ST,8),*y=calloc(ST,8); double z=0,one=1; run(1,&F,&z,&one,rf,rb,u,v);
  int si[2]={F,B};
  for(int m=0;m<2;m++){ double tau[2]={m?T:0,m?0:T},pol[2]={1,m?1:-1}; run(2,si,tau,pol,rf,rb,x,y);
    for(double f=40;f<=100;f+=10){ double w=2*M_PI*f,dF=4,dR=4+g;
      double pf=hypot(1/dF*cos(w*tau[0])+pol[1]/(dF+g)*cos(w*(g/c+tau[1])),1/dF*sin(w*tau[0])+pol[1]/(dF+g)*sin(w*(g/c+tau[1])))*dF;
      double pb=hypot(1/dR*cos(w*(g/c+tau[0]))+pol[1]/4*cos(w*tau[1]),1/dR*sin(w*(g/c+tau[0]))+pol[1]/4*sin(w*tau[1]))*dR;
      double mf=mag(x,f)/mag(u,f),mb=mag(y,f)/mag(v,f); int ok=fabs(mf-pf)<.06&&fabs(mb-pb)<.06; n+=2; bad+=!ok;
      printf("%-9s %3.0f Hz  davanti %.2f / %.2f   dietro %.2f / %.2f %s\n",m?"end-fire":"gradiente",f,mf,pf,mb,pb,ok?"":"<-- ERRORE"); } }
  printf("Equazione delle onde 3D: %d confronti, %d errori (simulato / formula, rispetto a un sub solo)\n",n,bad); return bad>0; }
