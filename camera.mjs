import {modes,processPixels} from "./camera-fx.mjs";
const $=id=>document.getElementById(id);
const view=$("view"),ctx=view.getContext("2d",{willReadFrequently:true}),video=$("video");
let source="off",mode="normal",stream=null,facing="environment",revision=0,last=0,
    request=0,frozen=false,hasFrame=false,lit=false,torchBusy=false,prev=null,buffer=null;
const note=s=>$("status").textContent=s;
function sync(){
 const pending=source==="pending", active=source==="camera"||source==="sample";
 $("start").disabled=pending||source==="camera";$("demo").disabled=source==="sample";
 $("stop").disabled=source==="off";$("flip").disabled=source!=="camera";
 const track=stream?.getVideoTracks()[0];
 $("torch").disabled=!track?.getCapabilities?.().torch||torchBusy;
 $("torch").setAttribute("aria-pressed",lit);
 $("save").disabled=!hasFrame;$("hold").disabled=!hasFrame;
 $("hold").setAttribute("aria-pressed",frozen);$("hold").textContent=frozen?"Resume":"Freeze";
 $("gain").disabled=frozen||mode!=="night";$("quality").disabled=frozen;
 $("badge").textContent=(source==="off"?"STANDBY":pending?"WAITING FOR CAMERA":
 (source==="sample"?"SAMPLE":"CAMERA")+" / "+modes[mode][0]+(frozen?" / FROZEN":"")).toUpperCase();
 for(const b of $("modes").children){b.disabled=frozen;b.setAttribute("aria-pressed",b.dataset.mode===mode);}
}
function clearMotion(){prev=null;buffer=null;}
function stop(message="Camera stopped."){
 ++revision;cancelAnimationFrame(request);request=0;source="off";frozen=false;hasFrame=false;lit=false;torchBusy=false;
 const old=stream;stream=null;old?.getTracks().forEach(t=>t.stop());video.pause();video.srcObject=null;
 clearMotion();ctx.clearRect(0,0,view.width,view.height);note(message);sync();
}
async function start(switching=false){
 const wanted=switching?(facing==="user"?"environment":"user"):facing;
 stop("Checking camera access…");
 if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){
  note("Camera needs HTTPS or localhost. You can still try the sample.");return;
 }
 source="pending";sync();const token=revision;
 try{
  const next=await navigator.mediaDevices.getUserMedia({audio:false,video:{
    facingMode:switching?{exact:wanted}:{ideal:wanted},width:{ideal:640},height:{ideal:480},frameRate:{ideal:24,max:30}}});
  if(token!==revision||document.hidden){next.getTracks().forEach(t=>t.stop());return;}
  stream=next;video.srcObject=stream;await video.play();
  if(token!==revision)return;
  const track=stream.getVideoTracks()[0];facing=track.getSettings().facingMode||wanted;
  track.addEventListener("ended",()=>{if(token===revision)stop("Camera disconnected. Start it again to reconnect.");});
  source="camera";note("Live preview. Frames stay on this device.");sync();run();
 }catch(error){
  if(token!==revision)return;
  const messages={NotAllowedError:"Camera permission was denied. Allow it in browser site settings, or try the sample.",
    NotFoundError:"No matching camera found. Try the sample or start the camera again.",
    OverconstrainedError:"That camera is unavailable. Tap Start camera to return to the default.",
    NotReadableError:"The camera is busy or unavailable. Close other camera apps and retry."};
  stop(messages[error.name]||"Could not start the camera. Try the sample or retry.");
 }
}
function drawSample(w,h,t){
 const grad=ctx.createLinearGradient(0,0,w,h);grad.addColorStop(0,"#040b14");grad.addColorStop(1,"#4a6069");
 ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
 for(let i=0;i<7;i++){const y=i*31+12;ctx.fillStyle=i%2?"#29454a":"#111e29";ctx.fillRect(w*.08,y,w*.36,14);}
 const x=w*(.53+.24*Math.sin(t/1000));
 ctx.fillStyle="#f4b555";ctx.beginPath();ctx.arc(x,h*.48,h*.17,0,Math.PI*2);ctx.fill();
 ctx.fillStyle="#fff8ea";ctx.fillRect(w*.12,h*.73,w*.22,h*.13);
 ctx.fillStyle="#397694";ctx.fillRect(w*.63,h*.74,w*.22,h*.15);
}
function frame(time){
 request=requestAnimationFrame(frame);
 if(frozen||document.hidden||time-last<66)return;last=time;
 const isCam=source==="camera";if(isCam&&video.readyState<2)return;
 const ow=isCam?video.videoWidth:480,oh=isCam?video.videoHeight:270;
 if(!ow||!oh)return;
 const scale=Math.min(1,Number($("quality").value)/Math.max(ow,oh));
 const w=Math.max(1,Math.round(ow*scale)),h=Math.max(1,Math.round(oh*scale));
 if(view.width!==w||view.height!==h){view.width=w;view.height=h;clearMotion();}
 if(isCam)ctx.drawImage(video,0,0,w,h);else drawSample(w,h,time);
 if(mode!=="normal"){
  const pixels=ctx.getImageData(0,0,w,h);
  if(!buffer||buffer.length!==w*h)buffer=new Uint8Array(w*h);
  const past=prev;prev=processPixels(pixels.data,w,h,mode,Number($("gain").value),prev,buffer);
  if(mode==="motion")buffer=past;ctx.putImageData(pixels,0,0);
 }
 if(!hasFrame){hasFrame=true;sync();}
}
function run(){cancelAnimationFrame(request);last=0;request=requestAnimationFrame(frame);}
for(const [key,[label]] of Object.entries(modes)){
 const b=document.createElement("button");b.textContent=label;b.dataset.mode=key;
 b.addEventListener("click",()=>{mode=key;clearMotion();$("explain").textContent=modes[key][1];sync();});
 $("modes").append(b);
}
$("explain").textContent=modes.normal[1];
$("start").onclick=()=>start();$("flip").onclick=()=>start(true);
$("stop").onclick=()=>stop();
$("demo").onclick=()=>{stop();source="sample";note("Animated sample · no camera permission required.");sync();run();};
$("torch").onclick=async()=>{
 const track=stream?.getVideoTracks()[0],token=revision;
 if(!track?.getCapabilities?.().torch||torchBusy)return;
 torchBusy=true;sync();
 try{await track.applyConstraints({advanced:[{torch:!lit}]});if(token===revision){
  const observed=track.getSettings().torch;lit=typeof observed==="boolean"?observed:!lit;
  note(lit?"Torch on.":"Torch off.");
 }}catch{if(token===revision)note("This camera could not change its torch setting.");}
 finally{if(token===revision){torchBusy=false;sync();}}
};
$("gain").oninput=()=>{$("amount").value=Number($("gain").value).toFixed(1)+"×";};
$("hold").onclick=()=>{frozen=!frozen;clearMotion();sync();};
$("save").onclick=()=>{const label=mode;view.toBlob(blob=>{
 if(!blob){note("Could not save this frame.");return;}
 const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;
 a.download="chakraece-"+label+"-"+Date.now()+".png";document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),10000);
},"image/png");};
document.addEventListener("visibilitychange",()=>{if(document.hidden&&source!=="off")stop("Preview stopped when you left the page.");});
window.addEventListener("pagehide",()=>stop());
sync();