import { useEffect, useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';

export function SameAngleCamera({ referencePhotoUrl, photo, onCapture }: { referencePhotoUrl?: string; photo: File | null; onCapture: (file: File | null) => void }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    if (!navigator.mediaDevices?.getUserMedia) {
      setMessage('Live camera capture is unavailable in this browser. Gallery uploads are disabled.');
      return () => { active = false; };
    }
    void navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }).then(stream => {
      if (!active) { stream.getTracks().forEach(track => track.stop()); return; }
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setMessage('');
    }).catch(() => setMessage('Camera permission was unavailable. Allow camera access and try again. Gallery uploads are disabled.'));
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [open]);

  async function capture() {
    const video = videoRef.current;
    if (!video?.videoWidth || !video.videoHeight) { setMessage('The camera is still starting. Try again in a moment.'); return; }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob) { setMessage('The photo could not be captured. Please try again.'); return; }
    onCapture(new File([blob], 'field-photo-' + Date.now() + '.jpg', { type: 'image/jpeg' }));
    setOpen(false);
    setMessage('Photo captured on this device. It can be saved while offline.');
  }

  return <div className="same-angle-camera">
    <div className="same-angle-heading"><div><div className="eyebrow"><Camera size={14}/> Same-angle guide</div><p className="small muted">Match the frame with the previous verified site photo.</p></div>{photo&&<button type="button" className="link-button" onClick={()=>onCapture(null)}>Clear photo</button>}</div>
    {open&&<div className="same-angle-stage"><video ref={videoRef} autoPlay playsInline muted aria-label="Live rear camera preview"/>{referencePhotoUrl&&<img src={referencePhotoUrl} className="same-angle-overlay" alt="Previous verified photo alignment guide"/>}<span className="same-angle-opacity">40% reference</span></div>}
    <div className="toolbar same-angle-actions">{open?<><button type="button" className="btn btn-primary" onClick={()=>void capture()}><Camera size={16}/> Capture photo</button><button type="button" className="btn" onClick={()=>setOpen(false)}><X size={16}/> Close camera</button></>:<button type="button" className="btn btn-primary" onClick={()=>{setMessage('');setOpen(true)}}><Camera size={16}/> Open camera</button>}
    </div>
    {referencePhotoUrl?<div className="small muted">The guide photo is cached on this device for offline use.</div>:<div className="small muted">No verified reference photo is cached for this site yet. Camera capture still works offline.</div>}
    {photo&&<div className="notice section-gap">Photo ready: {photo.name}</div>}
    {message&&<div className="small muted section-gap" role="status">{message}</div>}
  </div>;
}
