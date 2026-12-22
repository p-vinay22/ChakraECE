export const modes = {
 normal:["Natural","Unfiltered camera colour."],
 night:["Night boost","Amplifies low light and maps it to green. Needs existing light."],
 thermal:["Thermal-style","False colours based on visible brightness. No temperature measurement."],
 motion:["Motion","Highlights changes between frames. Moving the phone also triggers this mode."],
 edges:["Edges","Bright outlines mark sudden brightness changes."],
 mono:["Mono","Shows visible brightness in grayscale."],
 negative:["Negative","Inverts each colour channel."],
 contrast:["High contrast","Makes bright and dark regions easier to tell apart."]
};
const palette=[[8,12,34],[48,35,125],[158,29,121],[240,87,52],[255,183,37],[255,253,224]];
const clamp=n=>Math.max(0,Math.min(255,n));
export function processPixels(data,w,h,mode,gain=3,previous=null,scratch=null){
 if(mode==="normal")return null;
 const gray=scratch?.length===w*h?scratch:new Uint8Array(w*h);
 for(let p=0,i=0;p<gray.length;p++,i+=4)gray[p]=(54*data[i]+183*data[i+1]+19*data[i+2])>>8;
 for(let p=0,i=0;p<gray.length;p++,i+=4){
  const y=gray[p];let r,g,b;
  switch(mode){
   case "night":g=clamp(y*gain);r=g*.21;b=g*.41;break;
   case "thermal":{const t=y*5/255,k=Math.min(4,Math.floor(t)),u=t-k,a=palette[k],z=palette[k+1];r=a[0]+(z[0]-a[0])*u;g=a[1]+(z[1]-a[1])*u;b=a[2]+(z[2]-a[2])*u;break;}
   case "edges":{const x=p%w, right=x+1<w?Math.abs(y-gray[p+1]):0, down=p+w<gray.length?Math.abs(y-gray[p+w]):0;r=g=b=clamp((right+down)*2.4);break;}
   case "motion":{const delta=previous?.length===gray.length?Math.abs(y-previous[p]):0;r=delta>16?255:y*.36;g=delta>16?185:y*.36;b=delta>16?59:y*.36;break;}
   case "negative":r=255-data[i];g=255-data[i+1];b=255-data[i+2];break;
   case "contrast":r=clamp((data[i]-128)*1.9+128);g=clamp((data[i+1]-128)*1.9+128);b=clamp((data[i+2]-128)*1.9+128);break;
   default:r=g=b=y;
  }
  data[i]=r;data[i+1]=g;data[i+2]=b;
 }
 return mode==="motion"?gray:null;
}